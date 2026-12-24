package app.hevalo.lens

import android.app.Activity
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.CaptureResult
import android.hardware.camera2.TotalCaptureResult
import android.net.Uri
import android.os.SystemClock
import android.util.Size
import android.view.Surface
import android.view.WindowManager
import androidx.annotation.OptIn
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.camera2.interop.Camera2Interop
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.AspectRatio
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.CameraState
import androidx.camera.core.ConcurrentCamera.SingleCameraConfig
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.Preview
import androidx.camera.core.UseCaseGroup
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.lifecycle.awaitInstance
import androidx.core.content.ContextCompat
import androidx.lifecycle.LiveData
import androidx.lifecycle.Observer
import expo.modules.kotlin.types.Enumerable
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeout
import java.io.File
import java.util.UUID
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.ceil
import kotlin.math.log2
import kotlin.math.min

/** The camera that sees what you see, and the one that sees you. */
enum class LensSide(val value: String) : Enumerable {
  BACK("back"),
  FRONT("front")
}

/** How near a side can look, where one is the phone's usual lens. */
class LensZoom(val steps: List<Double>, val least: Double, val most: Double)

/** A photo as it was saved on the phone. */
class LensShot(val uri: String, val width: Int, val height: Int)

/** A photo, or a camera, that has not come by then will not. */
private const val PATIENCE_MS = 6_000L
/** A camera that is open for this long shows, whatever its view says. */
private const val SURELY_SHOWS_MS = 2_500L
/** How long the screen lights a face before the photo, so the camera has settled on it. */
private const val LIGHT_SETTLES_MS = 350L
/** Below the first a face needs a light, above the second it does not; between them nothing changes. */
private const val DARK_BELOW = 3.0
private const val LIGHT_ABOVE = 3.8
private const val LOOK_EVERY_MS = 500L
/** How far a zoom goes: past this a photo is only larger, not nearer, and sooner so beside a second camera. */
private const val MOST_ALONE = 8.0
private const val MOST_IN_PAIR = 6.0

/**
 * The one camera of the app. A page opens the sides it wants, and whatever ran before stops first; the views that show
 * a side (LensView) are given its picture whenever they come. Everything here happens on the main thread.
 */
object LensRun {
  /** It became too dark for a good photo of a face without a light, or light enough again. */
  var onDark: ((Boolean) -> Unit)? = null
  var onButton: (() -> Unit)? = null
  var onLost: (() -> Unit)? = null

  /** One camera with the picture it shows and the photo it takes. */
  private class Eye(val preview: Preview, val photo: ImageCapture) {
    var camera: Camera? = null
  }

  private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
  private val views = mutableMapOf<LensSide, LensView>()
  private val watched = mutableListOf<Pair<LiveData<CameraState>, Observer<CameraState>>>()
  private var eyes: Map<LensSide, Eye> = emptyMap()
  private var provider: ProcessCameraProvider? = null
  private var opening: Job? = null
  private var taking: Job? = null
  private var isDark = false

  /** Every side that was asked for shows. */
  var isOpen = false
    private set

  // region Showing

  /** This view shows its side from now on. */
  fun show(view: LensView) {
    views[view.side] = view
    eyes[view.side]?.preview?.surfaceProvider = view.live.surfaceProvider
  }

  fun leave(view: LensView) {
    if (views[view.side] !== view) return
    views.remove(view.side)
    eyes[view.side]?.preview?.surfaceProvider = null
  }

  // endregion

  // region Opening

  /** Runs these sides and no others. `done` hears of it once each of them shows. */
  fun open(activity: AppCompatActivity, sides: Set<LensSide>, done: (Map<LensSide, LensZoom>?, Throwable?) -> Unit) {
    close()
    opening = scope.launch {
      try {
        val zooms = withTimeout(PATIENCE_MS) { start(activity, sides) }
        isOpen = true
        done(zooms, null)
      } catch (e: Exception) {
        // Another page, or another side, may have opened its own meanwhile.
        if (opening === coroutineContext[Job]) letGo()
        done(null, e)
      }
    }
  }

  fun close() {
    opening?.cancel()
    opening = null
    taking?.cancel()
    taking = null
    letGo()
  }

  private suspend fun start(activity: AppCompatActivity, sides: Set<LensSide>): Map<LensSide, LensZoom> {
    val cameras = ProcessCameraProvider.awaitInstance(activity)
    provider = cameras
    val isPair = sides.size > 1
    eyes = sides.associateWith { eye(it, isPair) }
    for ((side, eye) in eyes) views[side]?.let { eye.preview.surfaceProvider = it.live.surfaceProvider }
    // The other camera of the app may still be bound; two at once are only started from none.
    cameras.unbindAll()
    if (isPair) bindPair(cameras, activity) else bindOne(cameras, activity)

    val since = SystemClock.uptimeMillis()
    while (!shows(SystemClock.uptimeMillis() - since)) delay(30)
    return eyes.mapValues { (side, eye) -> zoomOf(side, eye, isPair) }
  }

  private fun bindOne(cameras: ProcessCameraProvider, activity: AppCompatActivity) {
    val (side, eye) = eyes.entries.first()
    val which = if (side == LensSide.FRONT) CameraSelector.DEFAULT_FRONT_CAMERA else CameraSelector.DEFAULT_BACK_CAMERA
    eye.camera = cameras.bindToLifecycle(activity, which, together(eye)).also { watch(it, activity) }
  }

  private fun bindPair(cameras: ProcessCameraProvider, activity: AppCompatActivity) {
    val pair = cameras.availableConcurrentCameraInfos.firstNotNullOfOrNull { infos ->
      val back = infos.firstOrNull { it.lensFacing == CameraSelector.LENS_FACING_BACK }
      val front = infos.firstOrNull { it.lensFacing == CameraSelector.LENS_FACING_FRONT }
      if (back != null && front != null) mapOf(LensSide.BACK to back, LensSide.FRONT to front) else null
    } ?: throw IllegalStateException("No two cameras of this phone run together")
    val both = cameras.bindToLifecycle(eyes.map { (side, eye) -> SingleCameraConfig(pair.getValue(side).cameraSelector, together(eye), activity) })
    for (camera in both.cameras) {
      val side = if (camera.cameraInfo.lensFacing == CameraSelector.LENS_FACING_FRONT) LensSide.FRONT else LensSide.BACK
      eyes[side]?.camera = camera
      watch(camera, activity)
    }
  }

  private fun together(eye: Eye): UseCaseGroup = UseCaseGroup.Builder().addUseCase(eye.preview).addUseCase(eye.photo).build()

  private fun eye(side: LensSide, isPair: Boolean): Eye {
    val preview = Preview.Builder()
      .setResolutionSelector(near(if (isPair) Size(1280, 960) else Size(1440, 1080)))
      .setTargetRotation(Surface.ROTATION_0)
    // The face is what a light is for, so its side says how dark it is.
    if (side == LensSide.FRONT) watchLight(preview)
    val photo = ImageCapture.Builder()
      .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
      .setJpegQuality(85)
      .setResolutionSelector(near(if (isPair) Size(1920, 1440) else Size(2048, 1536)))
      .setTargetRotation(Surface.ROTATION_0)
      .build()
    return Eye(preview.build(), photo)
  }

  private fun near(size: Size): ResolutionSelector =
    ResolutionSelector.Builder()
      .setAspectRatioStrategy(AspectRatioStrategy(AspectRatio.RATIO_4_3, AspectRatioStrategy.FALLBACK_RULE_AUTO))
      .setResolutionStrategy(ResolutionStrategy(size, ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER))
      .build()

  private fun shows(waited: Long): Boolean = eyes.all { (side, eye) ->
    val state = eye.camera?.cameraInfo?.cameraState?.value
    if (state?.error?.type == CameraState.ErrorType.CRITICAL) throw IllegalStateException("The camera cannot be used now")
    state?.type == CameraState.Type.OPEN && (waited > SURELY_SHOWS_MS || views[side]?.isShowing == true)
  }

  /** What a camera can recover from by itself, such as a call, is waited out; anything worse ends it. */
  private fun watch(camera: Camera, activity: AppCompatActivity) {
    val states = camera.cameraInfo.cameraState
    val watcher = Observer<CameraState> { state ->
      if (isOpen && state.error?.type == CameraState.ErrorType.CRITICAL) {
        close()
        onLost?.invoke()
      }
    }
    states.observe(activity, watcher)
    watched += states to watcher
  }

  /** The camera is let go only while it is ours: the app's other one may have taken it since. */
  private fun letGo() {
    isOpen = false
    isDark = false
    for ((states, watcher) in watched) states.removeObserver(watcher)
    watched.clear()
    for (view in views.values) view.thaw()
    val cameras = provider
    if (cameras != null && eyes.values.any { cameras.isBound(it.photo) }) cameras.unbindAll()
    eyes = emptyMap()
  }

  // endregion

  // region Looking

  private fun zoomOf(side: LensSide, eye: Eye, isPair: Boolean): LensZoom {
    val state = eye.camera?.cameraInfo?.zoomState?.value ?: return LensZoom(listOf(1.0), 1.0, 1.0)
    val least = state.minZoomRatio.toDouble()
    val most = min(if (isPair) MOST_IN_PAIR else MOST_ALONE, state.maxZoomRatio.toDouble())
    // The widest lens is 0.5 on one phone and 0.6 on another, and the button says which.
    val widest = ceil(least * 10) / 10
    val steps = buildList {
      if (side == LensSide.BACK && widest <= 0.7) add(widest)
      add(1.0)
      if (side == LensSide.BACK && most >= 2) add(2.0)
    }
    return LensZoom(steps, least, most)
  }

  fun zoom(side: LensSide, factor: Float) {
    val camera = eyes[side]?.camera ?: return
    val state = camera.cameraInfo.zoomState.value ?: return
    camera.cameraControl.setZoomRatio(factor.coerceIn(state.minZoomRatio, state.maxZoomRatio))
  }

  /** `x` and `y` go from 0 to 1 across and down the side's picture. */
  fun focus(side: LensSide, x: Float, y: Float) {
    val live = views[side]?.live ?: return
    val point = live.meteringPointFactory.createPoint(x * live.width, y * live.height)
    eyes[side]?.camera?.cameraControl?.startFocusAndMetering(FocusMeteringAction.Builder(point).build())
  }

  @OptIn(ExperimentalCamera2Interop::class)
  private fun watchLight(preview: Preview.Builder) {
    var last = 0L
    Camera2Interop.Extender(preview).setSessionCaptureCallback(object : CameraCaptureSession.CaptureCallback() {
      override fun onCaptureCompleted(session: CameraCaptureSession, request: CaptureRequest, result: TotalCaptureResult) {
        val now = SystemClock.uptimeMillis()
        if (now - last < LOOK_EVERY_MS) return
        last = now
        val brightness = brightnessOf(result) ?: return
        scope.launch { noteLight(brightness) }
      }
    })
  }

  /**
   * How bright the scene is, as the exposure value at ISO 100 that the camera settled on: a lit room is about 5, a
   * candle 2. Null on a phone that does not say.
   */
  private fun brightnessOf(result: CaptureResult): Double? {
    val seconds = (result.get(CaptureResult.SENSOR_EXPOSURE_TIME) ?: return null) / 1e9
    val aperture = (result.get(CaptureResult.LENS_APERTURE) ?: return null).toDouble()
    val boost = (result.get(CaptureResult.CONTROL_POST_RAW_SENSITIVITY_BOOST) ?: 100) / 100.0
    val iso = (result.get(CaptureResult.SENSOR_SENSITIVITY) ?: return null) * boost
    if (seconds <= 0 || aperture <= 0 || iso <= 0) return null
    return log2(aperture * aperture / seconds) - log2(iso / 100)
  }

  private fun noteLight(brightness: Double) {
    if (!isOpen || taking != null) return
    val dark = brightness < if (isDark) LIGHT_ABOVE else DARK_BELOW
    if (dark == isDark) return
    isDark = dark
    onDark?.invoke(dark)
  }

  // endregion

  // region Taking

  /** A photo from every side that is open, at the same moment, lit where it is dark when `light` is wanted. */
  fun take(activity: Activity, light: Boolean, done: (Map<LensSide, LensShot>?, Throwable?) -> Unit) {
    if (!isOpen || taking != null) return done(null, null)
    val lightFace = light && isDark && LensSide.FRONT in eyes
    eyes[LensSide.BACK]?.photo?.flashMode = if (light) ImageCapture.FLASH_MODE_AUTO else ImageCapture.FLASH_MODE_OFF
    taking = scope.launch {
      val was = if (lightFace) activity.brighten(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_FULL) else null
      try {
        if (lightFace) delay(LIGHT_SETTLES_MS)
        val shots = withTimeout(PATIENCE_MS) {
          coroutineScope { eyes.map { (side, eye) -> async { side to shoot(activity, side, eye) } }.awaitAll().toMap() }
        }
        taken(coroutineContext[Job])
        done(shots, null)
      } catch (e: Exception) {
        taken(coroutineContext[Job])
        for (view in views.values) view.thaw()
        done(null, e.takeIf { it !is CancellationException })
      } finally {
        was?.let { activity.brighten(it) }
      }
    }
  }

  /** That one is over; the camera may have been closed, and opened again, since. */
  private fun taken(job: Job?) {
    if (taking === job) taking = null
  }

  /** Sets how bright the screen is while this page is up; answers how bright it was. */
  private fun Activity.brighten(brightness: Float): Float {
    val was = window.attributes.screenBrightness
    window.attributes = window.attributes.apply { screenBrightness = brightness }
    return was
  }

  /** One photo in the app's own cache, a face the way a mirror shows it. */
  private suspend fun shoot(activity: Activity, side: LensSide, eye: Eye): LensShot = suspendCancellableCoroutine { waiting ->
    val folder = File(activity.cacheDir, "Camera").apply { mkdirs() }
    val file = File(folder, "${UUID.randomUUID()}.jpg")
    val metadata = ImageCapture.Metadata().apply { isReversedHorizontal = side == LensSide.FRONT }
    val info = eye.photo.resolutionInfo
    val isTurned = info != null && info.rotationDegrees % 180 != 0
    eye.photo.takePicture(
      ImageCapture.OutputFileOptions.Builder(file).setMetadata(metadata).build(),
      ContextCompat.getMainExecutor(activity),
      object : ImageCapture.OnImageSavedCallback {
        /** The picture stands still from the shutter on, so what is seen is what was taken. */
        override fun onCaptureStarted() {
          views[side]?.freeze()
        }

        override fun onImageSaved(output: ImageCapture.OutputFileResults) {
          val size = info?.resolution ?: Size(0, 0)
          val shot = LensShot(Uri.fromFile(file).toString(), if (isTurned) size.height else size.width, if (isTurned) size.width else size.height)
          if (waiting.isActive) waiting.resume(shot)
        }

        override fun onError(exception: ImageCaptureException) {
          if (waiting.isActive) waiting.resumeWithException(exception)
        }
      }
    )
  }

  // endregion
}
