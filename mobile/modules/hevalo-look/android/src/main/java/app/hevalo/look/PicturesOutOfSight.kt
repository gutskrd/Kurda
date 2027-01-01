package app.hevalo.look

import android.content.ComponentCallbacks2
import android.content.res.Configuration
import com.facebook.drawee.backends.pipeline.Fresco

/**
 * Lets go of the pictures nobody sees once Hevalo is left. The framework keeps them all, and an app that holds much in the
 * background is the first a small phone ends: it then opens from nothing the next time. Those on the page that stands stay,
 * so nothing is missing on the way back.
 */
internal object PicturesOutOfSight : ComponentCallbacks2 {
  override fun onTrimMemory(level: Int) {
    if (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN && Fresco.hasBeenInitialized()) Fresco.getImagePipeline().clearMemoryCaches()
  }

  override fun onConfigurationChanged(newConfig: Configuration) = Unit

  @Deprecated("Android asks through onTrimMemory")
  override fun onLowMemory() = Unit
}
