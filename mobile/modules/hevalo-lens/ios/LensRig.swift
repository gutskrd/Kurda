@preconcurrency import AVFoundation
import ExpoModulesCore

/// The camera that sees what you see, and the one that sees you.
enum LensSide: String, Enumerable {
  case back, front
}

/// How near a side can look, where one is the phone's usual lens.
struct LensZoom: Sendable {
  let steps: [Double]
  let least: Double
  let most: Double
}

enum LensFault: Error {
  case noCamera
  case notTogether
  case notOpen
  case notTaken
}

/**
 * The cameras one page shows, wired once: the back one, the front one, or both in one session. Its layers are made on
 * the main thread; everything after that happens on the queue of `LensRun`.
 */
final class LensRig: @unchecked Sendable {
  let session: AVCaptureSession
  let eyes: [LensSide: LensEye]
  private let isPair: Bool
  private var isSetUp = false

  /// The widths tried in turn, until the phone can run both cameras at that size.
  private static let widths: [Int32] = [1920, 1440, 1280, 1024, 640]
  private static let frame = CMTime(value: 1, timescale: 30)

  init(_ sides: Set<LensSide>) {
    let session: AVCaptureSession = sides.count > 1 ? AVCaptureMultiCamSession() : AVCaptureSession()
    self.session = session
    isPair = sides.count > 1
    eyes = Dictionary(uniqueKeysWithValues: sides.map { ($0, LensEye($0, session: session)) })
  }

  func setUp() throws {
    guard !isSetUp else { return }
    session.beginConfiguration()
    do {
      if !isPair, session.canSetSessionPreset(.photo) {
        session.sessionPreset = .photo
      }
      for eye in eyes.values {
        try eye.attach(to: session, alone: !isPair)
      }
    } catch {
      session.commitConfiguration()
      throw error
    }
    session.commitConfiguration()
    if let pair = session as? AVCaptureMultiCamSession, !fit(pair) {
      throw LensFault.notTogether
    }
    isSetUp = true
  }

  /// The finest size the phone can keep up with on both cameras.
  private func fit(_ session: AVCaptureMultiCamSession) -> Bool {
    let inputs = eyes.values.compactMap(\.input)
    for width in Self.widths {
      let formats = inputs.compactMap { input in format(of: input.device, width: width).map { (input, $0) } }
      guard formats.count == inputs.count else { continue }
      session.beginConfiguration()
      for (input, format) in formats {
        use(format, on: input)
      }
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
    input.device.adjust { device in
      device.activeFormat = format
      device.activeVideoMinFrameDuration = Self.frame
    }
    // The cost is reckoned by the fastest the camera might be asked to run, so say that this is the fastest.
    input.videoMinFrameDurationOverride = Self.frame
  }
}

/// One camera with the picture it shows and the photo it takes.
final class LensEye: @unchecked Sendable {
  let side: LensSide
  let layer: AVCaptureVideoPreviewLayer
  let output = AVCapturePhotoOutput()
  private(set) var input: AVCaptureDeviceInput?
  /// The camera's own zoom factor where it is the phone's usual lens: a camera that starts at its widest one needs more.
  private var usual: CGFloat = 1
  private var isAlone = true

  /// How far a zoom goes: past this a photo is only larger, not nearer, and sooner so beside a second camera.
  private static let most = (alone: 8.0, pair: 6.0)

  init(_ side: LensSide, session: AVCaptureSession) {
    self.side = side
    layer = AVCaptureVideoPreviewLayer(sessionWithNoConnection: session)
    layer.videoGravity = .resizeAspectFill
  }

  /// Wired by hand to its own photo output and its own preview: a session of two never guesses which is which.
  func attach(to session: AVCaptureSession, alone: Bool) throws {
    isAlone = alone
    guard let device = Self.device(for: side, alone: alone) else { throw LensFault.noCamera }
    let input = try AVCaptureDeviceInput(device: device)
    guard session.canAddInput(input) else { throw LensFault.notOpen }
    session.addInputWithNoConnections(input)
    guard let port = input.ports(for: .video, sourceDeviceType: device.deviceType, sourceDevicePosition: device.position).first,
      session.canAddOutput(output)
    else {
      throw LensFault.notOpen
    }
    session.addOutputWithNoConnections(output)

    let photo = AVCaptureConnection(inputPorts: [port], output: output)
    guard session.canAddConnection(photo) else { throw LensFault.notOpen }
    session.addConnection(photo)
    stand(photo)

    let live = AVCaptureConnection(inputPort: port, videoPreviewLayer: layer)
    guard session.canAddConnection(live) else { throw LensFault.notOpen }
    session.addConnection(live)
    stand(live)

    // The photo is of the moment the finger landed, not of the one after it.
    if #available(iOS 17.0, *), output.isZeroShutterLagSupported {
      output.isZeroShutterLagEnabled = true
    }
    if device.constituentDevices.contains(where: { $0.deviceType == .builtInUltraWideCamera }), let first = device.virtualDeviceSwitchOverVideoZoomFactors.first {
      usual = CGFloat(first.doubleValue)
    }
    self.input = input
  }

  /// All the lenses at the back as one camera, where only that side runs; two sides at once run on one lens each.
  private static func device(for side: LensSide, alone: Bool) -> AVCaptureDevice? {
    if side == .front {
      return AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .front)
    }
    let several: [AVCaptureDevice.DeviceType] = alone ? [.builtInTripleCamera, .builtInDualWideCamera, .builtInDualCamera] : []
    for type in several + [.builtInWideAngleCamera] {
      if let device = AVCaptureDevice.default(type, for: .video, position: .back) { return device }
    }
    return nil
  }

  /// Upright as the app is held, and the face the way a mirror shows it.
  private func stand(_ connection: AVCaptureConnection) {
    if #available(iOS 17.0, *) {
      if connection.isVideoRotationAngleSupported(90) {
        connection.videoRotationAngle = 90
      }
    } else if connection.isVideoOrientationSupported {
      connection.videoOrientation = .portrait
    }
    if connection.isVideoMirroringSupported {
      connection.automaticallyAdjustsVideoMirroring = false
      connection.isVideoMirrored = side == .front
    }
  }

  // MARK: Looking

  var zoom: LensZoom {
    guard let device = input?.device else { return LensZoom(steps: [1], least: 1, most: 1) }
    let least = Double(device.minAvailableVideoZoomFactor / usual)
    let most = min(isAlone ? Self.most.alone : Self.most.pair, Double(device.maxAvailableVideoZoomFactor / usual))
    let steps = side == .front ? [1] : [0.5, 1, 2].filter { $0 >= least && $0 <= most }
    return LensZoom(steps: steps, least: least, most: most)
  }

  func look(near factor: Double) {
    input?.device.adjust { device in
      let to = max(device.minAvailableVideoZoomFactor, min(device.maxAvailableVideoZoomFactor, CGFloat(factor) * usual))
      if device.isRampingVideoZoom {
        device.cancelVideoZoomRamp()
      }
      // A finger is followed as it moves; a step from one lens to the next glides there.
      if abs(log2(to / device.videoZoomFactor)) > Self.glideFrom {
        device.ramp(toVideoZoomFactor: to, withRate: Self.glideRate)
      } else {
        device.videoZoomFactor = to
      }
    }
  }

  private static let glideFrom: CGFloat = 0.4
  private static let glideRate: Float = 6

  /// Sharp and rightly lit at `point`, in the camera's own coordinates, until the scene changes.
  func look(at point: CGPoint) {
    aim(at: point, untilChanged: true)
  }

  /// As it is when it opens: the usual lens, sharp in the middle, and moving.
  func settle() {
    input?.device.adjust { device in
      if device.isRampingVideoZoom {
        device.cancelVideoZoomRamp()
      }
      device.videoZoomFactor = max(device.minAvailableVideoZoomFactor, min(device.maxAvailableVideoZoomFactor, usual))
    }
    lookAhead()
    layer.connection?.isEnabled = true
  }

  func lookAhead() {
    aim(at: CGPoint(x: 0.5, y: 0.5), untilChanged: false)
  }

  private func aim(at point: CGPoint, untilChanged: Bool) {
    input?.device.adjust { device in
      if device.isFocusPointOfInterestSupported, device.isFocusModeSupported(.continuousAutoFocus) {
        device.focusPointOfInterest = point
        device.focusMode = .continuousAutoFocus
      }
      if device.isExposurePointOfInterestSupported, device.isExposureModeSupported(.continuousAutoExposure) {
        device.exposurePointOfInterest = point
        device.exposureMode = .continuousAutoExposure
      }
      device.isSubjectAreaChangeMonitoringEnabled = untilChanged
    }
  }

  /**
   * How bright the scene is, as the exposure value at ISO 100 that the camera settled on, less what it could not make
   * up for: a lit room is about 5, a candle 2.
   */
  var brightness: Double? {
    guard let device = input?.device else { return nil }
    let time = CMTimeGetSeconds(device.exposureDuration)
    let aperture = Double(device.lensAperture)
    guard time > 0, aperture > 0, device.iso > 0 else { return nil }
    return log2(aperture * aperture / time) - log2(Double(device.iso) / 100) + Double(device.exposureTargetOffset)
  }

  // MARK: Taking

  func settings(light: Bool) -> AVCapturePhotoSettings {
    let settings = AVCapturePhotoSettings(format: [
      AVVideoCodecKey: AVVideoCodecType.jpeg,
      AVVideoCompressionPropertiesKey: [AVVideoQualityKey: 0.95]
    ])
    settings.photoQualityPrioritization = .balanced
    if light, side == .back, output.supportedFlashModes.contains(.auto) {
      settings.flashMode = .auto
    }
    return settings
  }
}

extension AVCaptureDevice {
  func adjust(_ change: (AVCaptureDevice) -> Void) {
    guard (try? lockForConfiguration()) != nil else { return }
    change(self)
    unlockForConfiguration()
  }
}
