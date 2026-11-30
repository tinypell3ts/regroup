package local.regroup.planner

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.webkit.JavascriptInterface
import androidx.core.content.FileProvider
import java.io.File

// Opens a note's file in the phone's own app for it (a PDF viewer, say).
// Android won't hand another app a plain path, so the file goes through
// the app's file provider, which lends that one file for reading. Only
// the named copies in the cache's open folder can be opened this way.
class FileOpener(private val activity: Activity) {
  /** Opens the file at `path` as `mime`; false if it can't be, or no app takes it. */
  @JavascriptInterface
  fun open(path: String, mime: String): Boolean {
    val folder = File(activity.cacheDir, "open").canonicalFile
    val file = File(path).canonicalFile
    if (!file.isFile || !file.path.startsWith(folder.path + File.separator)) return false
    val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.fileprovider", file)
    val intent = Intent(Intent.ACTION_VIEW).apply {
      setDataAndType(uri, mime.ifBlank { "application/octet-stream" })
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    return try {
      activity.startActivity(intent)
      true
    } catch (e: ActivityNotFoundException) {
      false
    }
  }
}
