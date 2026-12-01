package local.regroup.planner

import android.app.Activity
import android.os.Process
import android.os.SystemClock
import android.util.Log
import android.webkit.JavascriptInterface

// How long the app took to open. The page calls
// `window.RegroupStartup.fullyDrawn(steps, pageNow)` once What's on is
// drawn with its tasks: Android then logs its own "Fully drawn" time, and
// this logs the page's steps with how long the process had been running,
// so the time before the page started can be told apart from the page's.
class Startup(private val activity: Activity) {
  @JavascriptInterface
  fun fullyDrawn(steps: String, pageNow: Double) {
    val sinceProcess = SystemClock.elapsedRealtime() - Process.getStartElapsedRealtime()
    val pageStarted = sinceProcess - pageNow.toLong()
    Log.i("RegroupStartup", "fully drawn ${sinceProcess}ms after the process started; page started at ${pageStarted}ms; page steps: $steps")
    activity.runOnUiThread { activity.reportFullyDrawn() }
  }
}
