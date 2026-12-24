package app.hevalo.lens

import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.appcompat.app.AppCompatActivity
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** Hevalo's own camera, as the app asks for it (index.ts says what each call does). */
class HevaloLensModule : Module() {
  private val main = Handler(Looper.getMainLooper())

  override fun definition() = ModuleDefinition {
    Name("HevaloLens")

    Events("onDark", "onButton", "onLost")

    Constant("together") {
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.R && context.packageManager.hasSystemFeature("android.hardware.camera.concurrent")
    }

    OnCreate {
      LensRun.onDark = { dark -> sendEvent("onDark", mapOf("dark" to dark)) }
      LensRun.onButton = { sendEvent("onButton", emptyMap<String, Any>()) }
      LensRun.onLost = { sendEvent("onLost", emptyMap<String, Any>()) }
    }

    OnDestroy {
      main.post { LensRun.close() }
    }

    AsyncFunction("openAsync") { sides: List<LensSide>, promise: Promise ->
      val activity = appContext.throwingActivity as AppCompatActivity
      LensRun.open(activity, sides.toSet()) { zooms, fault ->
        if (zooms == null) {
          promise.reject(LensNotOpenException(fault))
        } else {
          promise.resolve(zooms.entries.associate { (side, zoom) -> side.value to mapOf("steps" to zoom.steps, "least" to zoom.least, "most" to zoom.most) })
        }
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("closeAsync") {
      LensRun.close()
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("takeAsync") { options: TakeOptions, promise: Promise ->
      val activity = appContext.throwingActivity
      LensRun.take(activity, options.light) { shots, fault ->
        if (shots == null) {
          promise.reject(LensNotTakenException(fault))
        } else {
          promise.resolve(shots.entries.associate { (side, shot) -> side.value to mapOf("uri" to shot.uri, "width" to shot.width, "height" to shot.height) })
        }
      }
    }.runOnQueue(Queues.MAIN)

    Function("zoom") { side: LensSide, factor: Double ->
      main.post { LensRun.zoom(side, factor.toFloat()) }
      Unit
    }

    Function("focus") { side: LensSide, x: Double, y: Double ->
      main.post { LensRun.focus(side, x.toFloat(), y.toFloat()) }
      Unit
    }

    View(LensView::class) {
      Prop("side") { view: LensView, side: LensSide ->
        view.side = side
      }
    }
  }
}

class TakeOptions : Record {
  @Field val light: Boolean = false
}

class LensNotOpenException(cause: Throwable?) : CodedException("The camera did not start", cause)

class LensNotTakenException(cause: Throwable?) : CodedException("The photo could not be taken", cause)
