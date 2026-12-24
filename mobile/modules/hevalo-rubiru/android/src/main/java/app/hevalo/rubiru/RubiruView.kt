package app.hevalo.rubiru

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.graphics.Outline
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.util.Size
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.Surface
import android.view.View
import android.view.ViewGroup
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.widget.FrameLayout
import androidx.appcompat.app.AppCompatActivity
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
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LiveData
import androidx.lifecycle.Observer
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.Promise
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.cancel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeout
import java.io.File
import java.util.UUID
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/** How long the screen lights the face before the photo, so the camera has settled on it. */
private const val LIGHT_SETTLES_MS = 350L
/** A photo that has not come by then will not. */
private const val PATIENCE_MS = 6_000L
private const val MOST_ZOOM = 6f
/** The ring where the view was made sharp, in points. */
private const val RING = 72f

/**
 * What the back camera sees, with the face from the front one over it where the finished picture will have it. Two
 * fingers bring the view nearer, a tap makes it sharp there. The buttons over it are the app's own.
 */
@SuppressLint("ViewConstructor")
class RubiruView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onReady by EventDispatcher<Unit>()
  private val onBroken by EventDispatcher<Unit>()

  private val density = resources.displayMetrics.density
  private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
  private val viewPreview = PreviewView(context)
  private val facePreview = PreviewView(context)
  /** The face, cut round, and the white edge outside it. */
  private val faceView = FrameLayout(context)
  private val frameView = FrameLayout(context)
  private val ring = View(context)
  private var small = SmallPlace()
  private var flash = RubiruFlash.OFF

  private var provider: ProcessCameraProvider? = null
  private var viewPhoto: ImageCapture? = null
  private var facePhoto: ImageCapture? = null
  private var viewCamera: Camera? = null
  private val open = mutableSetOf<Int>()
  private val watched = mutableListOf<Pair<LiveData<CameraState>, Observer<CameraState>>>()
  private var isStarted = false
  private var isBroken = false
  private var isTaking = false

  // The camera's own views ask to be laid out again as their pictures arrive, which the app's layout would not hear.
  override val shouldUseAndroidLayout = true

  init {
    setBackgroundColor(Color.BLACK)
    for (preview in listOf(viewPreview, facePreview)) {
      // Drawn as part of the page, so the small one can be cut round and lie over the large one.
      preview.implementationMode = PreviewView.ImplementationMode.COMPATIBLE
      preview.scaleType = PreviewView.ScaleType.FILL_CENTER
    }
    frameView.setBackgroundColor(Color.WHITE)
    faceView.setBackgroundColor(Color.BLACK)
    round(frameView) { small.radius }
    round(faceView) { max(0f, small.radius - small.edge) }
    faceView.addView(facePreview, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
    frameView.addView(faceView)
    ring.background = GradientDrawable().apply {
      shape = GradientDrawable.OVAL
      setStroke(px(2f), Color.WHITE)
    }
    ring.alpha = 0f
    addView(viewPreview)
    addView(frameView)
    addView(ring)
  }

  fun setSmall(place: SmallPlace) {
    small = place
    faceView.invalidateOutline()
    frameView.invalidateOutline()
    requestLayout()
  }

  fun setFlash(next: RubiruFlash) {
    flash = next
    viewPhoto?.flashMode = next.mode
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    if (!isStarted) {
      isStarted = true
      scope.launch { start() }
    }
  }

  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    val width = MeasureSpec.getSize(widthMeasureSpec)
    val height = MeasureSpec.getSize(heightMeasureSpec)
    setMeasuredDimension(width, height)
    viewPreview.measure(exactly(width), exactly(height))
    frameView.measure(exactly(px(small.width)), exactly(px(small.height)))
    ring.measure(exactly(px(RING)), exactly(px(RING)))
  }

  override fun onLayout(changed: Boolean, left: Int, top: Int, right: Int, bottom: Int) {
    viewPreview.layout(0, 0, right - left, bottom - top)
    val edge = px(small.edge)
    (faceView.layoutParams as FrameLayout.LayoutParams).setMargins(edge, edge, edge, edge)
    frameView.measure(exactly(px(small.width)), exactly(px(small.height)))
    frameView.layout(px(small.x), px(small.y), px(small.x) + frameView.measuredWidth, px(small.y) + frameView.measuredHeight)
    ring.layout(0, 0, px(RING), px(RING))
  }

  // region Starting

  private suspend fun start() {
    try {
      val activity = appContext.throwingActivity as AppCompatActivity
      val cameras = ProcessCameraProvider.awaitInstance(context)
      provider = cameras
      val pair = cameras.availableConcurrentCameraInfos.firstNotNullOfOrNull { infos ->
        val back = infos.firstOrNull { it.lensFacing == CameraSelector.LENS_FACING_BACK }
        val front = infos.firstOrNull { it.lensFacing == CameraSelector.LENS_FACING_FRONT }
        if (back != null && front != null) back to front else null
      } ?: return giveUp()

      val forView = photo().also { it.flashMode = flash.mode }
      val forFace = photo()
      viewPhoto = forView
      facePhoto = forFace
      // One camera of the app's other pages may still be bound; two at once are only started from none.
      cameras.unbindAll()
      val both = cameras.bindToLifecycle(
        listOf(
          SingleCameraConfig(pair.first.cameraSelector, together(preview(viewPreview), forView), activity),
          SingleCameraConfig(pair.second.cameraSelector, together(preview(facePreview), forFace), activity)
        )
      )
      viewCamera = both.cameras.firstOrNull { it.cameraInfo.lensFacing == CameraSelector.LENS_FACING_BACK }
      for (camera in both.cameras) {
        val side = camera.cameraInfo.lensFacing
        val states = camera.cameraInfo.cameraState
        val watcher = Observer<CameraState> { state -> noteState(side, state) }
        states.observe(activity, watcher)
        watched += states to watcher
      }
    } catch (e: CancellationException) {
      throw e
    } catch (e: Exception) {
      giveUp()
    }
  }

  private fun together(preview: Preview, photo: ImageCapture): UseCaseGroup =
    UseCaseGroup.Builder().addUseCase(preview).addUseCase(photo).build()

  private fun preview(into: PreviewView): Preview =
    Preview.Builder()
      .setResolutionSelector(near(Size(1280, 960)))
      .setTargetRotation(Surface.ROTATION_0)
      .build()
      .also { it.surfaceProvider = into.surfaceProvider }

  private fun photo(): ImageCapture =
    ImageCapture.Builder()
      .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
      .setJpegQuality(80)
      .setResolutionSelector(near(Size(1920, 1440)))
      .setTargetRotation(Surface.ROTATION_0)
      .build()

  private fun near(size: Size): ResolutionSelector =
    ResolutionSelector.Builder()
      .setAspectRatioStrategy(AspectRatioStrategy(AspectRatio.RATIO_4_3, AspectRatioStrategy.FALLBACK_RULE_AUTO))
      .setResolutionStrategy(ResolutionStrategy(size, ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER))
      .build()

  private fun noteState(side: Int, state: CameraState) {
    if (state.type == CameraState.Type.OPEN) {
      if (open.add(side) && open.size == 2) onReady(Unit)
      return
    }
    open.remove(side)
    // What the camera can recover from by itself, such as a call, is waited out.
    if (state.error?.type == CameraState.ErrorType.CRITICAL) giveUp()
  }

  private fun giveUp() {
    if (isBroken) return
    isBroken = true
    letGo()
    onBroken(Unit)
  }

  /** The cameras are let go only while they are ours: another page may have taken them since. */
  private fun letGo() {
    for ((states, watcher) in watched) states.removeObserver(watcher)
    watched.clear()
    val cameras = provider ?: return
    if (listOfNotNull(viewPhoto, facePhoto).any { cameras.isBound(it) }) cameras.unbindAll()
  }

  fun release() {
    scope.cancel()
    letGo()
  }

  // endregion

  // region Taking

  fun take(bright: Boolean, promise: Promise) {
    val forView = viewPhoto
    val forFace = facePhoto
    if (isTaking || isBroken || forView == null || forFace == null || open.size < 2) {
      promise.reject(RubiruNotTakenException(null))
      return
    }
    isTaking = true
    scope.launch {
      val was = if (bright) light(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_FULL) else null
      try {
        if (bright) delay(LIGHT_SETTLES_MS)
        val (view, face) = withTimeout(PATIENCE_MS) {
          coroutineScope {
            val face = async { forFace.shoot(mirrored = true) }
            val view = async { forView.shoot(mirrored = false) }
            view.await() to face.await()
          }
        }
        promise.resolve(mapOf("view" to view, "face" to face))
      } catch (e: Exception) {
        promise.reject(RubiruNotTakenException(e))
      } finally {
        was?.let { light(it) }
        isTaking = false
      }
    }
  }

  /** Sets how bright the screen is, for this page only; answers how bright it was. */
  private fun light(brightness: Float): Float? {
    val window = appContext.currentActivity?.window ?: return null
    val was = window.attributes.screenBrightness
    window.attributes = window.attributes.apply { screenBrightness = brightness }
    return was
  }

  /** One photo in the app's own cache, a face the way a mirror shows it. */
  private suspend fun ImageCapture.shoot(mirrored: Boolean): Map<String, Any> = suspendCancellableCoroutine { waiting ->
    val folder = File(context.cacheDir, "Camera").apply { mkdirs() }
    val file = File(folder, "${UUID.randomUUID()}.jpg")
    val metadata = ImageCapture.Metadata().apply { isReversedHorizontal = mirrored }
    val options = ImageCapture.OutputFileOptions.Builder(file).setMetadata(metadata).build()
    val turned = resolutionInfo?.let { it.rotationDegrees % 180 != 0 } == true
    val size = resolutionInfo?.resolution
    takePicture(
      options,
      ContextCompat.getMainExecutor(context),
      object : ImageCapture.OnImageSavedCallback {
        override fun onImageSaved(output: ImageCapture.OutputFileResults) {
          val width = (if (turned) size?.height else size?.width) ?: 0
          val height = (if (turned) size?.width else size?.height) ?: 0
          if (waiting.isActive) waiting.resume(mapOf("uri" to Uri.fromFile(file).toString(), "width" to width, "height" to height))
        }

        override fun onError(exception: ImageCaptureException) {
          if (waiting.isActive) waiting.resumeWithException(exception)
        }
      }
    )
  }

  // endregion

  // region Fingers

  private val pinch = ScaleGestureDetector(
    context,
    object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
      override fun onScale(detector: ScaleGestureDetector): Boolean {
        val zoom = viewCamera?.cameraInfo?.zoomState?.value ?: return false
        val most = min(MOST_ZOOM, zoom.maxZoomRatio)
        viewCamera?.cameraControl?.setZoomRatio((zoom.zoomRatio * detector.scaleFactor).coerceIn(zoom.minZoomRatio, max(zoom.minZoomRatio, most)))
        return true
      }
    }
  )

  private val tap = GestureDetector(
    context,
    object : GestureDetector.SimpleOnGestureListener() {
      override fun onDown(e: MotionEvent) = true

      override fun onSingleTapUp(e: MotionEvent): Boolean {
        val point = viewPreview.meteringPointFactory.createPoint(e.x, e.y)
        viewCamera?.cameraControl?.startFocusAndMetering(FocusMeteringAction.Builder(point).build())
        ring.animate().cancel()
        ring.translationX = e.x - ring.width / 2f
        ring.translationY = e.y - ring.height / 2f
        ring.alpha = 1f
        ring.animate().alpha(0f).setStartDelay(700).setDuration(300).start()
        return true
      }
    }
  )

  @SuppressLint("ClickableViewAccessibility")
  override fun onTouchEvent(event: MotionEvent): Boolean {
    pinch.onTouchEvent(event)
    if (!pinch.isInProgress) tap.onTouchEvent(event)
    return true
  }

  // endregion

  private fun px(points: Float): Int = (points * density).roundToInt()

  private fun exactly(size: Int): Int = MeasureSpec.makeMeasureSpec(size, MeasureSpec.EXACTLY)

  private fun round(view: View, radius: () -> Float) {
    view.outlineProvider = object : ViewOutlineProvider() {
      override fun getOutline(view: View, outline: Outline) {
        outline.setRoundRect(0, 0, view.width, view.height, radius() * density)
      }
    }
    view.clipToOutline = true
  }
}
