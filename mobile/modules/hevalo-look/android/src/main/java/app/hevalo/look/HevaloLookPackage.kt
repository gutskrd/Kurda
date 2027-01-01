package app.hevalo.look

import android.app.Application
import android.content.Context
import androidx.appcompat.app.AppCompatDelegate
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package

/**
 * Light or dark for what Android draws itself. Told only while the app runs, it is forgotten again when the phone's web
 * engine loads, which the first request makes it do. So it is chosen here, before the app's window opens, where it stays.
 */
class HevaloLookPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> = listOf(BeforeTheWindow())
}

private class BeforeTheWindow : ApplicationLifecycleListener {
  override fun onCreate(application: Application) {
    application.registerComponentCallbacks(PicturesOutOfSight)
    AppCompatDelegate.setDefaultNightMode(
      when (kept(application).getString(LOOK, null)) {
        "light" -> AppCompatDelegate.MODE_NIGHT_NO
        "system" -> AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM
        // Dark until somebody chooses otherwise, as in theme/appearance.ts.
        else -> AppCompatDelegate.MODE_NIGHT_YES
      },
    )
  }
}
