@preconcurrency import AVFoundation

/// The two photos as the cameras gave them, JPEG with their orientation inside.
struct RubiruPhotos: Sendable {
  let view: Data
  let face: Data
}

enum RubiruFault: Error {
  case noCamera
  case notTogether
  case notTaken
}

/**
 * The front and the back camera in one session. Everything here runs on `queue`: starting a camera takes long enough
 * to be felt, so the main thread never waits for it.
 */
final class RubiruSession: NSObject, AVCapturePhotoCaptureDelegate, @unchecked Sendable {
  let viewLayer: AVCaptureVideoPreviewLayer
  let faceLayer: AVCaptureVideoPreviewLayer

  /// Both cameras are running; or they could not start, or stopped for good. Called on the main thread.
  var onReady: (@MainActor @Sendable () -> Void)?
  var onBroken: (@MainActor @Sendable () -> Void)?

  private let session: AVCaptureMultiCamSession
  private let queue = DispatchQueue(label: "app.hevalo.rubiru", qos: .userInitiated)
  private let viewOutput = AVCapturePhotoOutput()
  private let faceOutput = AVCapturePhotoOutput()
  private var viewInput: AVCaptureDeviceInput?
  private var faceInput: AVCaptureDeviceInput?
  private var isSetUp = false
  private var isBroken = false
  private var wanted = false
  private var taking: Taking?

  /// The pair being taken: whichever photo comes first waits here for the other.
  private struct Taking {
    let id = UUID()
    var view: Data?
    var face: Data?
    let done: @Sendable (Result<RubiruPhotos, Error>) -> Void
  }

  /// The widths tried in turn, until the phone can run both cameras at that size.
  private static let widths: [Int32] = [1920, 1440, 1280, 1024, 640]
  private static let frame = CMTime(value: 1, timescale: 30)
  private static let mostZoom: CGFloat = 6
  /// A photo that has not come by then will not.
  private static let patience: TimeInterval = 6

  override init() {
    let session = AVCaptureMultiCamSession()
    self.session = session
    viewLayer = AVCaptureVideoPreviewLayer(sessionWithNoConnection: session)
    faceLayer = AVCaptureVideoPreviewLayer(sessionWithNoConnection: session)
    viewLayer.videoGravity = .resizeAspectFill
    faceLayer.videoGravity = .resizeAspectFill
    super.init()
    let center = NotificationCenter.default
    center.addObserver(self, selector: #selector(failed), name: .AVCaptureSessionRuntimeError, object: session)
    center.addObserver(self, selector: #selector(interrupted), name: .AVCaptureSessionWasInterrupted, object: session)
  }

  deinit {
    NotificationCenter.default.removeObserver(self)
  }

  func start() {
    queue.async { [self] in
      wanted = true
      guard !isBroken, !session.isRunning else { return }
      do {
        if !isSetUp {
          try setUp()
          isSetUp = true
        }
        session.startRunning()
        if session.isRunning {
          tell(onReady)
        } else {
          giveUp()
        }
      } catch {
        giveUp()
      }
    }
  }

  func stop() {
    queue.async { [self] in
      wanted = false
      finish(.failure(RubiruFault.notTaken))
      if session.isRunning {
        session.stopRunning()
      }
    }
  }

  /// Both photos at the same moment. `done` is called on the session's own queue.
  func take(flash: AVCaptureDevice.FlashMode, done: @escaping @Sendable (Result<RubiruPhotos, Error>) -> Void) {
    queue.async { [self] in
      guard session.isRunning, taking == nil else {
        done(.failure(RubiruFault.notTaken))
        return
      }
      let pair = Taking(done: done)
      taking = pair
      // Two sets of settings made first, so nothing stands between the two shutters.
      let viewSettings = settings(for: viewOutput, flash: flash)
      let faceSettings = settings(for: faceOutput, flash: .off)
      faceOutput.capturePhoto(with: faceSettings, delegate: self)
      viewOutput.capturePhoto(with: viewSettings, delegate: self)
      queue.asyncAfter(deadline: .now() + Self.patience) { [weak self] in
        guard let self, taking?.id == pair.id else { return }
        finish(.failure(RubiruFault.notTaken))
      }
    }
  }

  var zoom: CGFloat {
    viewInput?.device.videoZoomFactor ?? 1
  }

  func setZoom(_ factor: CGFloat) {
    queue.async { [self] in
      adjust(viewInput?.device) { device in
        let most = min(Self.mostZoom, device.maxAvailableVideoZoomFactor)
        device.videoZoomFactor = max(device.minAvailableVideoZoomFactor, min(most, factor))
      }
    }
  }

  /// Sharp and rightly lit at `point`, in the camera's own coordinates, until the scene changes.
  func focus(at point: CGPoint) {
    queue.async { [self] in
      adjust(viewInput?.device) { device in
        if device.isFocusPointOfInterestSupported, device.isFocusModeSupported(.continuousAutoFocus) {
          device.focusPointOfInterest = point
          device.focusMode = .continuousAutoFocus
        }
        if device.isExposurePointOfInterestSupported, device.isExposureModeSupported(.continuousAutoExposure) {
          device.exposurePointOfInterest = point
          device.exposureMode = .continuousAutoExposure
        }
      }
    }
  }

  // MARK: Setting up

  private func setUp() throws {
    session.beginConfiguration()
    do {
      viewInput = try attach(.back, output: viewOutput, layer: viewLayer, mirrored: false)
      faceInput = try attach(.front, output: faceOutput, layer: faceLayer, mirrored: true)
    } catch {
      session.commitConfiguration()
      throw error
    }
    session.commitConfiguration()
    guard let view = viewInput, let face = faceInput, fit(view, face) else {
      throw RubiruFault.notTogether
    }
  }

  /// One camera, wired by hand to its own photo output and its own preview: a session of two never guesses which is which.
  private func attach(
    _ position: AVCaptureDevice.Position,
    output: AVCapturePhotoOutput,
    layer: AVCaptureVideoPreviewLayer,
    mirrored: Bool
  ) throws -> AVCaptureDeviceInput {
    guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: position) else {
      throw RubiruFault.noCamera
    }
    let input = try AVCaptureDeviceInput(device: device)
    guard session.canAddInput(input) else { throw RubiruFault.notTogether }
    session.addInputWithNoConnections(input)
    guard let port = input.ports(for: .video, sourceDeviceType: device.deviceType, sourceDevicePosition: position).first,
      session.canAddOutput(output)
    else {
      throw RubiruFault.notTogether
    }
    session.addOutputWithNoConnections(output)

    let photo = AVCaptureConnection(inputPorts: [port], output: output)
    guard session.canAddConnection(photo) else { throw RubiruFault.notTogether }
    session.addConnection(photo)
    stand(photo, mirrored: mirrored)

    let live = AVCaptureConnection(inputPort: port, videoPreviewLayer: layer)
    guard session.canAddConnection(live) else { throw RubiruFault.notTogether }
    session.addConnection(live)
    stand(live, mirrored: mirrored)
    return input
  }

  /// Upright as the app is held, and the face the way a mirror shows it.
  private func stand(_ connection: AVCaptureConnection, mirrored: Bool) {
    if #available(iOS 17.0, *) {
      if connection.isVideoRotationAngleSupported(90) {
        connection.videoRotationAngle = 90
      }
    } else if connection.isVideoOrientationSupported {
      connection.videoOrientation = .portrait
    }
    if connection.isVideoMirroringSupported {
      connection.automaticallyAdjustsVideoMirroring = false
      connection.isVideoMirrored = mirrored
    }
  }

  /// The finest size the phone can keep up with on both cameras.
  private func fit(_ view: AVCaptureDeviceInput, _ face: AVCaptureDeviceInput) -> Bool {
    for width in Self.widths {
      guard let large = format(of: view.device, width: width), let small = format(of: face.device, width: width) else { continue }
      session.beginConfiguration()
      use(large, on: view)
      use(small, on: face)
      session.commitConfiguration()
      if session.hardwareCost <= 1 {
        return true
      }
    }
    return false
  }

  /// A 4:3 format `width` wide that this camera can run beside another, at thirty pictures a second.
  private func format(of device: AVCaptureDevice, width: Int32) -> AVCaptureDevice.Format? {
    device.formats.first { format in
      let size = CMVideoFormatDescriptionGetDimensions(format.formatDescription)
      return format.isMultiCamSupported
        && size.width == width
        && size.width * 3 == size.height * 4
        && CMFormatDescriptionGetMediaSubType(format.formatDescription) == kCVPixelFormatType_420YpCbCr8BiPlanarFullRange
        && format.videoSupportedFrameRateRanges.contains { $0.minFrameRate <= 30 && $0.maxFrameRate >= 30 }
    }
  }

  private func use(_ format: AVCaptureDevice.Format, on input: AVCaptureDeviceInput) {
    adjust(input.device) { device in
      device.activeFormat = format
      device.activeVideoMinFrameDuration = Self.frame
    }
    // The cost is reckoned by the fastest the camera might be asked to run, so say that this is the fastest.
    input.videoMinFrameDurationOverride = Self.frame
  }

  private func adjust(_ device: AVCaptureDevice?, _ change: (AVCaptureDevice) -> Void) {
    guard let device, (try? device.lockForConfiguration()) != nil else { return }
    change(device)
    device.unlockForConfiguration()
  }

  // MARK: Taking

  private func settings(for output: AVCapturePhotoOutput, flash: AVCaptureDevice.FlashMode) -> AVCapturePhotoSettings {
    let settings = AVCapturePhotoSettings(format: [
      AVVideoCodecKey: AVVideoCodecType.jpeg,
      AVVideoCompressionPropertiesKey: [AVVideoQualityKey: 0.8]
    ])
    settings.photoQualityPrioritization = .balanced
    if output.supportedFlashModes.contains(flash) {
      settings.flashMode = flash
    }
    return settings
  }

  /// The picture stands still from the shutter on, so what is seen is what was taken.
  func photoOutput(_ output: AVCapturePhotoOutput, didCapturePhotoFor resolvedSettings: AVCaptureResolvedPhotoSettings) {
    let layer = output === faceOutput ? faceLayer : viewLayer
    queue.async { [self] in
      if taking != nil {
        layer.connection?.isEnabled = false
      }
    }
  }

  func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
    let data = error == nil ? photo.fileDataRepresentation() : nil
    let isFace = output === faceOutput
    queue.async { [self] in
      guard var pair = taking else { return }
      guard let data else {
        finish(.failure(RubiruFault.notTaken))
        return
      }
      if isFace {
        pair.face = data
      } else {
        pair.view = data
      }
      taking = pair
      if let view = pair.view, let face = pair.face {
        finish(.success(RubiruPhotos(view: view, face: face)))
      }
    }
  }

  private func finish(_ result: Result<RubiruPhotos, Error>) {
    guard let pair = taking else { return }
    taking = nil
    if case .failure = result {
      viewLayer.connection?.isEnabled = true
      faceLayer.connection?.isEnabled = true
    }
    pair.done(result)
  }

  // MARK: Going wrong

  @objc private func failed(_ note: Notification) {
    let reset = (note.userInfo?[AVCaptureSessionErrorKey] as? AVError)?.code == .mediaServicesWereReset
    queue.async { [self] in
      // The phone restarted its media services: the same session starts again.
      if reset, wanted {
        session.startRunning()
        if session.isRunning { return }
      }
      giveUp()
    }
  }

  /// A call or another app takes the cameras for a while and gives them back by itself; a phone too warm for two does not.
  @objc private func interrupted(_ note: Notification) {
    let raw = note.userInfo?[AVCaptureSessionInterruptionReasonKey] as? Int
    guard raw == AVCaptureSession.InterruptionReason.videoDeviceNotAvailableDueToSystemPressure.rawValue else { return }
    queue.async { [self] in giveUp() }
  }

  private func giveUp() {
    guard !isBroken else { return }
    isBroken = true
    finish(.failure(RubiruFault.notTaken))
    if session.isRunning {
      session.stopRunning()
    }
    tell(onBroken)
  }

  private func tell(_ listener: (@MainActor @Sendable () -> Void)?) {
    guard let listener else { return }
    DispatchQueue.main.async { listener() }
  }
}
