package local.regroup.planner

import android.app.Activity
import android.os.Process
import android.os.SystemClock
import android.util.Log
import android.view.ViewTreeObserver
import android.webkit.JavascriptInterface

// The app opening. Android's splash screen stays up until the page is
// ready to show (`window.RegroupStartup.ready()`), so it goes from the
// splash straight to What's on, with no black screen while the page
// loads; it never waits more than HOLD_AT_MOST_MS. Then the page calls
// `fullyDrawn(steps, pageNow)` once What's on is drawn with its tasks:
// Android logs its own "Fully drawn" time, and this logs the page's steps
// with how long the process had been running, so the time before the page
// started can be told apart from the page's.
class Startup(private val activity: Activity) {
  @Volatile private var ready = false

  @JavascriptInterface
  fun ready() {
    ready = true
  }

  @JavascriptInterface
  fun fullyDrawn(steps: String, pageNow: Double) {
    ready = true
    val sinceProcess = SystemClock.elapsedRealtime() - Process.getStartElapsedRealtime()
    val pageStarted = sinceProcess - pageNow.toLong()
    Log.i("RegroupStartup", "fully drawn ${sinceProcess}ms after the process started; page started at ${pageStarted}ms; page steps: $steps")
    activity.runOnUiThread { activity.reportFullyDrawn() }
  }

  /** Holds back the window's first draw, and so keeps the splash screen up, until the page is ready. */
  fun holdSplash() {
    val started = SystemClock.uptimeMillis()
    val view = activity.window.decorView
    view.viewTreeObserver.addOnPreDrawListener(
      object : ViewTreeObserver.OnPreDrawListener {
        override fun onPreDraw(): Boolean {
          if (!ready && SystemClock.uptimeMillis() - started < HOLD_AT_MOST_MS) return false
          view.viewTreeObserver.removeOnPreDrawListener(this)
          return true
        }
      },
    )
  }

  private companion object {
    const val HOLD_AT_MOST_MS = 2000L
  }
}
