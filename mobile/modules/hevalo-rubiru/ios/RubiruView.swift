@preconcurrency import AVFoundation
import ExpoModulesCore
import UIKit

/**
 * What the back camera sees, with the face from the front one over it where the finished picture will have it. Two
 * fingers bring the view nearer, a tap makes it sharp there. The buttons over it are the app's own.
 */
final class RubiruView: ExpoView {
  let onReady = EventDispatcher()
  let onBroken = EventDispatcher()

  var flash: RubiruFlash = .off
  var small = SmallPlace() {
    didSet { setNeedsLayout() }
  }

  private let session = RubiruSession()
  /// The white edge, and the face inside it.
  private let frameView = UIView()
  private let faceView = UIView()
  private let ring = UIView(frame: CGRect(x: 0, y: 0, width: 72, height: 72))
  private var zoomFrom: CGFloat = 1

  /// How long the screen lights the face before the photo, so the camera has settled on it.
  private static let lightSettles: TimeInterval = 0.35

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    backgroundColor = .black
    layer.addSublayer(session.viewLayer)

    frameView.backgroundColor = .white
    frameView.clipsToBounds = true
    frameView.isUserInteractionEnabled = false
    faceView.backgroundColor = .black
    faceView.clipsToBounds = true
    faceView.layer.addSublayer(session.faceLayer)
    frameView.addSubview(faceView)
    addSubview(frameView)

    ring.layer.borderColor = UIColor.white.cgColor
    ring.layer.borderWidth = 2
    ring.layer.cornerRadius = 36
    ring.alpha = 0
    ring.isUserInteractionEnabled = false
    addSubview(ring)

    session.onReady = { [weak self] in self?.onReady() }
    session.onBroken = { [weak self] in self?.onBroken() }

    addGestureRecognizer(UIPinchGestureRecognizer(target: self, action: #selector(pinched)))
    addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(tapped)))
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil {
      session.stop()
    } else {
      session.start()
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    // Layers of a camera move with the page, never on their own.
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    session.viewLayer.frame = bounds
    frameView.frame = CGRect(x: small.x, y: small.y, width: small.width, height: small.height)
    frameView.layer.cornerRadius = small.radius
    faceView.frame = frameView.bounds.insetBy(dx: small.edge, dy: small.edge)
    faceView.layer.cornerRadius = max(0, small.radius - small.edge)
    session.faceLayer.frame = faceView.bounds
    CATransaction.commit()
  }

  func take(bright: Bool, promise: Promise) {
    guard bright, let screen = window?.windowScene?.screen else {
      shoot(promise: promise) {}
      return
    }
    let was = screen.brightness
    screen.brightness = 1
    DispatchQueue.main.asyncAfter(deadline: .now() + Self.lightSettles) { [weak self] in
      guard let self else {
        screen.brightness = was
        promise.reject(RubiruNotTakenException())
        return
      }
      shoot(promise: promise) { screen.brightness = was }
    }
  }

  /// Both photos, written to the app's own cache. `after` puts back what was changed for them.
  private func shoot(promise: Promise, after: @escaping @MainActor @Sendable () -> Void) {
    let viewPath = FileSystemUtilities.generatePathInCache(appContext, in: "Camera", extension: ".jpg")
    let facePath = FileSystemUtilities.generatePathInCache(appContext, in: "Camera", extension: ".jpg")
    session.take(flash: flash.mode) { result in
      DispatchQueue.main.async { after() }
      guard case let .success(photos) = result,
        let view = savedPhoto(photos.view, at: viewPath), let face = savedPhoto(photos.face, at: facePath)
      else {
        promise.reject(RubiruNotTakenException())
        return
      }
      promise.resolve(["view": view, "face": face])
    }
  }

  @objc private func pinched(_ pinch: UIPinchGestureRecognizer) {
    if pinch.state == .began {
      zoomFrom = session.zoom
    }
    session.setZoom(zoomFrom * pinch.scale)
  }

  @objc private func tapped(_ tap: UITapGestureRecognizer) {
    let place = tap.location(in: self)
    guard !frameView.frame.contains(place) else { return }
    session.focus(at: session.viewLayer.captureDevicePointConverted(fromLayerPoint: place))
    ring.center = place
    ring.alpha = 1
    ring.transform = UIAccessibility.isReduceMotionEnabled ? .identity : CGAffineTransform(scaleX: 1.3, y: 1.3)
    UIView.animate(withDuration: 0.22, delay: 0, options: .curveEaseOut) { self.ring.transform = .identity }
    UIView.animate(withDuration: 0.3, delay: 0.7) { self.ring.alpha = 0 }
  }
}

/// The photo in a file, as the app is told of it; nil when there was no room for it.
private func savedPhoto(_ data: Data, at path: String) -> [String: Any]? {
  let url = URL(fileURLWithPath: path)
  guard !path.isEmpty, let image = UIImage(data: data), (try? data.write(to: url, options: .atomic)) != nil else { return nil }
  // An image answers in the way up it is shown, whatever way the camera lay.
  return ["uri": url.absoluteString, "width": image.size.width, "height": image.size.height]
}
