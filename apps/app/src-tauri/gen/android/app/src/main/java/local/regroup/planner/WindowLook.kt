package local.regroup.planner

import android.app.Activity
import android.webkit.JavascriptInterface
import androidx.core.view.WindowCompat

// The status and navigation bars' icons, following the app's theme: dark
// icons on a light theme, light ones on a dark theme, so they can always
// be read. The page calls `window.RegroupWindow.setDark(...)`.
class WindowLook(private val activity: Activity) {
  @JavascriptInterface
  fun setDark(dark: Boolean) {
    activity.runOnUiThread {
      val bars = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
      bars.isAppearanceLightStatusBars = !dark
      bars.isAppearanceLightNavigationBars = !dark
    }
  }
}
