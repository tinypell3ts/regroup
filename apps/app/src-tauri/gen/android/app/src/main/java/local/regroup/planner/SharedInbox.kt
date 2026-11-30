package local.regroup.planner

import android.content.Intent
import android.webkit.JavascriptInterface
import org.json.JSONObject

// What another app shared to Regroup (a link, or text), kept until the
// page takes it. The page asks through `window.RegroupShare.take()`,
// which hands it over once, as JSON: { "text": ..., "subject": ... }.
class SharedInbox {
  private var pending: String? = null

  /** Keeps what a share intent holds; false if it isn't one. */
  @Synchronized
  fun receive(intent: Intent?): Boolean {
    if (intent?.action != Intent.ACTION_SEND || intent.type?.startsWith("text/") != true) return false
    val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.take(MAX_TEXT) ?: return false
    val subject = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.take(MAX_SUBJECT)
    pending = JSONObject().put("text", text).put("subject", subject ?: JSONObject.NULL).toString()
    return true
  }

  @JavascriptInterface
  @Synchronized
  fun take(): String? {
    val taken = pending
    pending = null
    return taken
  }

  private companion object {
    const val MAX_TEXT = 10_000
    const val MAX_SUBJECT = 500
  }
}
