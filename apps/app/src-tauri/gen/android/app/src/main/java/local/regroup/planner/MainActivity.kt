package local.regroup.planner

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private val shared = SharedInbox()
  private var webView: WebView? = null

  override fun onCreate(savedInstanceState: Bundle?) {
    // The app is dark whatever the system theme, so the status and
    // navigation bars always get light icons.
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
    )
    super.onCreate(savedInstanceState)
    // Opened from the share menu. Not when Android brings the app back
    // after closing it, which hands over the same share again.
    if (savedInstanceState == null) take(intent)
  }

  // Shared to while already open: the page is told to look.
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    if (take(intent)) webView?.evaluateJavascript("window.dispatchEvent(new Event('regroup-shared'))", null)
  }

  // Before the page loads, so it can ask for what was shared as it starts.
  override fun onWebViewCreate(webView: WebView) {
    this.webView = webView
    webView.addJavascriptInterface(shared, "RegroupShare")
    webView.addJavascriptInterface(FileOpener(this), "RegroupFiles")
  }

  private fun take(intent: Intent?): Boolean {
    val received = shared.receive(intent)
    // Taken once: the intent isn't handed over again.
    if (received) setIntent(Intent(this, MainActivity::class.java))
    return received
  }
}
