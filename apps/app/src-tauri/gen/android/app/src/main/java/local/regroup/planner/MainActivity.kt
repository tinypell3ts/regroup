package local.regroup.planner

import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge

class MainActivity : TauriActivity() {
  private val shared by lazy { SharedInbox(applicationContext) }
  private var webView: WebView? = null
  private val startup by lazy { Startup(this) }

  override fun onCreate(savedInstanceState: Bundle?) {
    // Light icons to start with, for the dark theme; the page sets them
    // for its own theme as it loads (WindowLook).
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
    )
    super.onCreate(savedInstanceState)
    // The splash screen stays until the page is ready to show.
    startup.holdSplash()
    // Opened from the share menu. Not when Android brings the app back
    // after closing it, which hands over the same share again.
    if (savedInstanceState == null) take(intent)
  }

  // Shared to while already open.
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    take(intent)
  }

  // Before the page loads, so it can ask for what was shared as it starts.
  override fun onWebViewCreate(webView: WebView) {
    this.webView = webView
    webView.addJavascriptInterface(shared, "RegroupShare")
    webView.addJavascriptInterface(FileOpener(this), "RegroupFiles")
    webView.addJavascriptInterface(WindowLook(this), "RegroupWindow")
    webView.addJavascriptInterface(startup, "RegroupStartup")
  }

  // Files are copied off the main thread, then the page is told to look;
  // a page still loading takes it as it starts instead.
  private fun take(intent: Intent?) {
    if (intent == null || !shared.isShare(intent)) return
    // Taken once: the intent isn't handed over again.
    setIntent(Intent(this, MainActivity::class.java))
    Thread {
      if (shared.receive(intent)) runOnUiThread { webView?.evaluateJavascript("window.dispatchEvent(new Event('regroup-shared'))", null) }
    }.start()
  }
}
