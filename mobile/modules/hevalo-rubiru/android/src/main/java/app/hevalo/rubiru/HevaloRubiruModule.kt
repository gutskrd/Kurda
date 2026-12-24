package app.hevalo.rubiru

import android.os.Build
import androidx.camera.core.ImageCapture
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.types.Enumerable

/** Both cameras of an Android phone in one view, and one photo from each at the same moment. */
class HevaloRubiruModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HevaloRubiru")

    Constant("together") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && context.packageManager.hasSystemFeature("android.hardware.camera.concurrent")
    }

    View(RubiruView::class) {
      Events("onReady", "onBroken")

      Prop("small") { view: RubiruView, small: SmallPlace ->
        view.setSmall(small)
      }

      Prop("flash") { view: RubiruView, flash: RubiruFlash ->
        view.setFlash(flash)
      }

      OnViewDestroys { view: RubiruView ->
        view.release()
      }

      AsyncFunction("takeAsync") { view: RubiruView, options: TakeOptions, promise: Promise ->
        view.take(options.bright, promise)
      }.runOnQueue(Queues.MAIN)
    }
  }
}

/** Where the face stands over the view, in points. */
class SmallPlace : Record {
  @Field val x: Float = 0f
  @Field val y: Float = 0f
  @Field val width: Float = 0f
  @Field val height: Float = 0f
  @Field val radius: Float = 0f
  @Field val edge: Float = 0f
}

class TakeOptions : Record {
  @Field val bright: Boolean = false
}

enum class RubiruFlash(val value: String) : Enumerable {
  OFF("off"),
  AUTO("auto"),
  ON("on");

  val mode: Int
    get() = when (this) {
      OFF -> ImageCapture.FLASH_MODE_OFF
      AUTO -> ImageCapture.FLASH_MODE_AUTO
      ON -> ImageCapture.FLASH_MODE_ON
    }
}

class RubiruNotTakenException(cause: Throwable?) : CodedException("The two photos could not be taken", cause)
