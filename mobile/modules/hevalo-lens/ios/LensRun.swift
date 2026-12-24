@preconcurrency import AVFoundation
import ExpoModulesCore
import UIKit

/**
 * The one camera of the app. A page opens the sides it wants, and whatever ran before stops first; the views that show
 * a side (LensView) are given its picture whenever they come. Starting a camera takes long enough to be felt, so all of
 * that happens on `queue`, and the main thread never waits for it.
 */
final class LensRun: NSObject, AVCapturePhotoCaptureDelegate, @unchecked Sendable {
  static let shared = LensRun()

  typealias Opened = @Sendable (Result<[LensSide: LensZoom], Error>) -> Void
  typealias Taken = @Sendable (Result<[LensSide: Data], Error>) -> Void

  /// It became too dark for a good photo of a face without a light, or light enough again.
  var onDark: (@Sendable (Bool) -> Void)?
  var onButton: (@Sendable () -> Void)?
  var onLost: (@Sendable () -> Void)?

  private let queue = DispatchQueue(label: "app.hevalo.lens", qos: .userInitiated)

  // On the main thread only.
  private var rigs: [Set<LensSide>: LensRig] = [:]
  private var shown: LensRig?
  private let views = NSHashTable<LensView>.weakObjects()
  private var lit: (screen: UIScreen, was: CGFloat)?
  private var lastPress: TimeInterval = 0

  // On `queue` only.
  private var running: LensRig?
  private var opening: Opening?
  private var taking: Taking?
  private var isDark = false
  private var watch: DispatchSourceTimer?

  private final class Opening {
    let since = Date()
    let done: Opened

    init(_ done: @escaping Opened) {
      self.done = done
    }
  }

  /// The photos being taken: whichever comes first waits here for the other.
  private final class Taking {
    var photos: [LensSide: Data] = [:]
    let done: Taken

    init(_ done: @escaping Taken) {
      self.done = done
    }
  }

  /// A photo that has not come by then will not.
  private static let patience: TimeInterval = 6
  /// A session that runs for this long shows, whatever its layers say.
  private static let surelyShows: TimeInterval = 2.5
  /// How long the screen lights a face before the photo, so the camera has settled on it.
  private static let lightSettles: TimeInterval = 0.35
  /// Below the first a face needs a light, above the second it does not; between them nothing changes.
  private static let dark = (below: 3.0, above: 3.8)
  /// Two views hear the same press of a volume button.
  private static let samePress: TimeInterval = 0.15

  override init() {
    super.init()
    let center = NotificationCenter.default
    center.addObserver(self, selector: #selector(failed), name: .AVCaptureSessionRuntimeError, object: nil)
    center.addObserver(self, selector: #selector(interrupted), name: .AVCaptureSessionWasInterrupted, object: nil)
    center.addObserver(self, selector: #selector(sceneChanged), name: .AVCaptureDeviceSubjectAreaDidChange, object: nil)
  }

  // MARK: Showing

  @MainActor
  func show(in view: LensView) {
    views.add(view)
    view.show(shown?.eyes[view.side]?.layer)
  }

  @MainActor
  func leave(_ view: LensView) {
    views.remove(view)
    view.show(nil)
  }

  /// A volume button went down over a view of the camera.
  @MainActor
  func pressed() {
    let now = ProcessInfo.processInfo.systemUptime
    guard shown != nil, now - lastPress > Self.samePress else { return }
    lastPress = now
    onButton?()
  }

  // MARK: Opening

  /// Runs these sides and no others. `done` hears of it once each of them shows.
  func open(_ sides: [LensSide], done: @escaping Opened) {
    let wanted = Set(sides)
    guard !wanted.isEmpty, wanted.count == 1 || AVCaptureMultiCamSession.isMultiCamSupported else {
      done(.failure(LensFault.notTogether))
      return
    }
    DispatchQueue.main.async { [self] in
      let rig = rigs[wanted] ?? LensRig(wanted)
      rigs[wanted] = rig
      shown = rig
      for view in views.allObjects {
        view.show(rig.eyes[view.side]?.layer)
      }
      queue.async { self.start(rig, done: done) }
    }
  }

  private func start(_ rig: LensRig, done: @escaping Opened) {
    drop()
    if let running, running !== rig {
      running.session.stopRunning()
    }
    running = rig
    let ours = Opening(done)
    opening = ours
    do {
      try rig.setUp()
    } catch {
      giveUp()
      return
    }
    for eye in rig.eyes.values {
      eye.settle()
    }
    if !rig.session.isRunning {
      rig.session.startRunning()
    }
    guard rig.session.isRunning else {
      giveUp()
      return
    }
    answer(ours, of: rig)
  }

  private func answer(_ ours: Opening, of rig: LensRig) {
    guard opening === ours else { return }
    let shows = rig.eyes.values.allSatisfy { $0.layer.isPreviewing }
    guard shows || Date().timeIntervalSince(ours.since) > Self.surelyShows else {
      queue.asyncAfter(deadline: .now() + 0.03) { [weak self] in self?.answer(ours, of: rig) }
      return
    }
    opening = nil
    watchLight(of: rig)
    ours.done(.success(rig.eyes.mapValues(\.zoom)))
  }

  func close(done: @escaping @Sendable () -> Void) {
    DispatchQueue.main.async { [self] in
      shown = nil
      queue.async { [self] in
        drop()
        running?.session.stopRunning()
        running = nil
        done()
      }
    }
  }

  /// Whatever was being opened or taken will not come any more.
  private func drop() {
    watch?.cancel()
    watch = nil
    isDark = false
    let late = opening
    opening = nil
    late?.done(.failure(LensFault.notOpen))
    finish(.failure(LensFault.notTaken))
  }

  // MARK: Looking

  func zoom(_ side: LensSide, to factor: Double) {
    queue.async { [self] in running?.eyes[side]?.look(near: factor) }
  }

  /// `place` goes from 0 to 1 across and down the side's picture.
  func focus(_ side: LensSide, at place: CGPoint) {
    DispatchQueue.main.async { [self] in
      guard let eye = shown?.eyes[side] else { return }
      let box = eye.layer.bounds
      let point = eye.layer.captureDevicePointConverted(fromLayerPoint: CGPoint(x: place.x * box.width, y: place.y * box.height))
      queue.async { eye.look(at: point) }
    }
  }

  private func watchLight(of rig: LensRig) {
    guard let eye = rig.eyes[.front] ?? rig.eyes[.back] else { return }
    let timer = DispatchSource.makeTimerSource(queue: queue)
    timer.schedule(deadline: .now() + 0.4, repeating: 0.5)
    timer.setEventHandler { [weak self] in
      guard let self, taking == nil, let now = eye.brightness else { return }
      let dark = isDark ? now < Self.dark.above : now < Self.dark.below
      guard dark != isDark else { return }
      isDark = dark
      onDark?(dark)
    }
    watch = timer
    timer.resume()
  }

  // MARK: Taking

  /// A photo from every side that is open, at the same moment, lit where it is dark when `light` is wanted.
  func take(light: Bool, done: @escaping Taken) {
    queue.async { [self] in
      guard let rig = running, rig.session.isRunning, opening == nil, taking == nil else {
        done(.failure(LensFault.notTaken))
        return
      }
      let ours = Taking(done)
      taking = ours
      queue.asyncAfter(deadline: .now() + Self.patience) { [weak self] in
        guard let self, taking === ours else { return }
        finish(.failure(LensFault.notTaken))
      }
      guard light, isDark, rig.eyes[.front] != nil else {
        shoot(rig, light: light)
        return
      }
      DispatchQueue.main.async { self.lightFace() }
      queue.asyncAfter(deadline: .now() + Self.lightSettles) { [weak self] in
        guard let self, taking === ours else { return }
        shoot(rig, light: light)
      }
    }
  }

  private func shoot(_ rig: LensRig, light: Bool) {
    // The settings of both are made first, so nothing stands between the two shutters.
    let shutters = rig.eyes.values.map { ($0.output, $0.settings(light: light)) }
    for (output, settings) in shutters {
      output.capturePhoto(with: settings, delegate: self)
    }
  }

  @MainActor
  private func lightFace() {
    guard lit == nil, let screen = views.allObjects.compactMap({ $0.window?.windowScene?.screen }).first else { return }
    lit = (screen, screen.brightness)
    screen.brightness = 1
  }

  @MainActor
  private func dimAgain() {
    guard let (screen, was) = lit else { return }
    lit = nil
    screen.brightness = was
  }

  /// The picture stands still from the shutter on, so what is seen is what was taken.
  func photoOutput(_ output: AVCapturePhotoOutput, didCapturePhotoFor resolvedSettings: AVCaptureResolvedPhotoSettings) {
    queue.async { [self] in
      guard taking != nil else { return }
      eye(of: output)?.layer.connection?.isEnabled = false
    }
  }

  func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
    let data = error == nil ? photo.fileDataRepresentation() : nil
    queue.async { [self] in
      guard let taking, let rig = running, let eye = eye(of: output) else { return }
      guard let data else {
        finish(.failure(LensFault.notTaken))
        return
      }
      taking.photos[eye.side] = data
      if taking.photos.count == rig.eyes.count {
        finish(.success(taking.photos))
      }
    }
  }

  private func eye(of output: AVCapturePhotoOutput) -> LensEye? {
    running?.eyes.values.first { $0.output === output }
  }

  private func finish(_ result: Result<[LensSide: Data], Error>) {
    guard let ours = taking else { return }
    taking = nil
    DispatchQueue.main.async { self.dimAgain() }
    if case .failure = result, let rig = running {
      for eye in rig.eyes.values {
        eye.layer.connection?.isEnabled = true
      }
    }
    ours.done(result)
  }

  // MARK: Going wrong

  @objc private func failed(_ note: Notification) {
    guard let session = note.object as? AVCaptureSession else { return }
    let reset = (note.userInfo?[AVCaptureSessionErrorKey] as? AVError)?.code == .mediaServicesWereReset
    queue.async { [self] in
      guard session === running?.session else { return }
      // The phone restarted its media services: the same session starts again.
      if reset {
        session.startRunning()
        if session.isRunning { return }
      }
      giveUp()
    }
  }

  /// A call or another app takes the camera for a while and gives it back by itself; a phone too warm for two does not.
  @objc private func interrupted(_ note: Notification) {
    guard let session = note.object as? AVCaptureSession else { return }
    let raw = note.userInfo?[AVCaptureSessionInterruptionReasonKey] as? Int
    guard raw == AVCaptureSession.InterruptionReason.videoDeviceNotAvailableDueToSystemPressure.rawValue else { return }
    queue.async { [self] in
      if session === running?.session { giveUp() }
    }
  }

  /// What was made sharp by a tap has moved out of sight.
  @objc private func sceneChanged(_ note: Notification) {
    guard let device = note.object as? AVCaptureDevice else { return }
    queue.async { [self] in
      running?.eyes.values.first { $0.input?.device === device }?.lookAhead()
    }
  }

  /// These cameras will not do. A page that was still waiting hears it as its answer, one that had them as a loss.
  private func giveUp() {
    guard let rig = running else { return }
    let wasOpen = opening == nil
    running = nil
    drop()
    if rig.session.isRunning {
      rig.session.stopRunning()
    }
    DispatchQueue.main.async { [self] in
      rigs = rigs.filter { $0.value !== rig }
      if shown === rig { shown = nil }
    }
    if wasOpen { onLost?() }
  }
}
