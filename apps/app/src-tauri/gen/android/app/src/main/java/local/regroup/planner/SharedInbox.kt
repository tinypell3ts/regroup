package local.regroup.planner

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Log
import android.webkit.JavascriptInterface
import androidx.core.content.IntentCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

// What another app shared to Regroup (a link, text, photos or files),
// kept until the page takes it. Shared files arrive as content:// addresses
// the page can't read, so each is copied into the cache's shared folder,
// where the Rust shell reads it. The page asks through
// `window.RegroupShare.take()`, which hands it over once, as JSON:
// { "text": ..., "subject": ..., "files": [{ "path", "name", "mime", "size", "tooBig" }] }.
class SharedInbox(private val context: Context) {
  private var pending: String? = null

  /** Whether an intent is a share this takes. */
  fun isShare(intent: Intent?): Boolean = intent?.action == Intent.ACTION_SEND || intent?.action == Intent.ACTION_SEND_MULTIPLE

  /** Keeps what a share intent holds, copying its files first; call off the main thread. */
  fun receive(intent: Intent): Boolean {
    val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.take(MAX_TEXT) ?: ""
    val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.take(MAX_SUBJECT)
    val files = JSONArray()
    for (uri in streamsOf(intent).take(MAX_FILES)) copy(uri, intent.type)?.let { files.put(it) }
    if (text.isEmpty() && files.length() == 0) return false
    val shared = JSONObject().put("text", text).put("subject", subject ?: JSONObject.NULL).put("files", files).toString()
    synchronized(this) { pending = shared }
    return true
  }

  @JavascriptInterface
  @Synchronized
  fun take(): String? {
    val taken = pending
    pending = null
    return taken
  }

  private fun streamsOf(intent: Intent): List<Uri> = when (intent.action) {
    Intent.ACTION_SEND_MULTIPLE -> IntentCompat.getParcelableArrayListExtra(intent, Intent.EXTRA_STREAM, Uri::class.java) ?: emptyList()
    else -> listOfNotNull(IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java))
  }

  // Copies one shared file into its own folder in the cache, under its own
  // name; one over the limit isn't copied, and says so. One that can't be
  // read (no permission, say) is left out, and the reason logged.
  private fun copy(uri: Uri, fallbackMime: String?): JSONObject? = try {
    copyOrThrow(uri, fallbackMime)
  } catch (e: Exception) {
    Log.w("Regroup", "couldn't take a shared file: ${e.javaClass.simpleName}")
    null
  }

  private fun copyOrThrow(uri: Uri, fallbackMime: String?): JSONObject? {
    val resolver = context.contentResolver
    var name = "file"
    var declared = -1L
    resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { row ->
      if (row.moveToFirst()) {
        row.getString(0)?.let { name = it.substringAfterLast('/').ifBlank { "file" } }
        if (!row.isNull(1)) declared = row.getLong(1)
      }
    }
    val mime = resolver.getType(uri) ?: fallbackMime ?: "application/octet-stream"
    val described = JSONObject().put("name", name).put("mime", mime)
    if (declared > MAX_FILE) return described.put("path", "").put("size", declared).put("tooBig", true)
    val folder = File(File(context.cacheDir, "shared"), UUID.randomUUID().toString()).apply { mkdirs() }
    val file = File(folder, name)
    var copied = 0L
    resolver.openInputStream(uri)?.use { input ->
      file.outputStream().use { output ->
        val buffer = ByteArray(64 * 1024)
        while (true) {
          val read = input.read(buffer)
          if (read < 0) break
          copied += read
          if (copied > MAX_FILE) break
          output.write(buffer, 0, read)
        }
      }
    } ?: return null
    if (copied > MAX_FILE) {
      file.delete()
      return described.put("path", "").put("size", copied).put("tooBig", true)
    }
    return described.put("path", file.path).put("size", copied).put("tooBig", false)
  }

  private companion object {
    const val MAX_TEXT = 10_000
    const val MAX_SUBJECT = 500
    const val MAX_FILES = 50
    const val MAX_FILE = 25L * 1024 * 1024
  }
}
