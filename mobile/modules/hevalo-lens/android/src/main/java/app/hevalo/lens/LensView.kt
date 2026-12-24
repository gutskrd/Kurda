package app.hevalo.lens

import android.annotation.SuppressLint
import android.content.Context
import android.view.KeyEvent
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.camera.view.PreviewView
import androidx.core.view.ViewCompat
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/** What one side of the camera sees. It only shows: opening and closing the camera is `LensRun`'s, for all of them. */
@SuppressLint("ViewConstructor")
class LensView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  var side = LensSide.BACK
    set(next) {
      if (field == next) return
      LensRun.leave(this)
      field = next
      if (isAttachedToWindow) LensRun.show(this)
    }

  val live = PreviewView(context)
  /** The live picture as it was when the photo was taken, until the photo itself is there. */
  private val still = ImageView(context)

  // The camera's own view asks to be laid out again as its pictures arrive, which the app's layout would not hear.
  override val shouldUseAndroidLayout = true

  /** A volume button takes the photo, as it does in the phone's own camera, and leaves the volume alone. */
  private val keys = ViewCompat.OnUnhandledKeyEventListenerCompat { _, event ->
    val isVolume = event.keyCode == KeyEvent.KEYCODE_VOLUME_UP || event.keyCode == KeyEvent.KEYCODE_VOLUME_DOWN
    if (isVolume && LensRun.isOpen) {
      if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) LensRun.onButton?.invoke()
      true
    } else {
      false
    }
  }

  init {
    // Drawn as part of the page, so it can be cut round, move and lie over another.
    live.implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    live.scaleType = PreviewView.ScaleType.FILL_CENTER
    still.scaleType = ImageView.ScaleType.FIT_XY
    val frame = FrameLayout(context)
    frame.addView(live, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    frame.addView(still, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
    addView(frame, LayoutParams(MATCH_PARENT, MATCH_PARENT))
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    ViewCompat.addOnUnhandledKeyEventListener(this, keys)
    LensRun.show(this)
  }

  override fun onDetachedFromWindow() {
    ViewCompat.removeOnUnhandledKeyEventListener(this, keys)
    LensRun.leave(this)
    super.onDetachedFromWindow()
  }

  val isShowing: Boolean
    get() = live.previewStreamState.value == PreviewView.StreamState.STREAMING

  fun freeze() {
    still.setImageBitmap(live.bitmap)
  }

  fun thaw() {
    still.setImageDrawable(null)
  }
}
