import ExpoModulesCore
import QuartzCore
import UIKit

/// What breathes, sways or bobs for as long as its page is open. Moved by the app, each such part is worked out and set
/// again at every frame; handed over whole, the phone draws it by itself and the app does nothing.
public final class HevaloEndlessModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HevaloEndless")

    View(EndlessView.self) {
      Prop("moving") { (view: EndlessView, moving: Bool) in
        view.moving = moving
      }
      Prop("quick") { (view: EndlessView, quick: Bool) in
        view.quick = quick
      }
      Prop("ms") { (view: EndlessView, ms: Double) in
        view.ms = ms
      }
      Prop("times") { (view: EndlessView, times: [Double]) in
        view.times = times
      }
      Prop("moves") { (view: EndlessView, moves: [Double]) in
        view.moves = moves
      }
      Prop("fades") { (view: EndlessView, fades: [Double]) in
        view.fades = fades
      }
      Prop("about") { (view: EndlessView, about: [Double]) in
        view.about = about
      }
      OnViewDidUpdateProps { (view: EndlessView) in
        view.follow()
      }
    }
  }
}

final class EndlessView: ExpoView {
  var moving = false { didSet { told = told || moving != oldValue } }
  var quick = false { didSet { told = told || quick != oldValue } }
  var ms = 0.0 { didSet { told = told || ms != oldValue } }
  var times: [Double] = [] { didSet { told = told || times != oldValue } }
  var moves: [Double] = [] { didSet { told = told || moves != oldValue } }
  var fades: [Double] = [] { didSet { told = told || fades != oldValue } }
  var about: [Double] = [] { didSet { told = told || about != oldValue } }

  /// Something about the movement changed since it was last handed over.
  private var told = false
  /// The size the movement was worked out for: what it turns about is a share of it.
  private var size = CGSize.zero

  private static let key = "endless"

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    // The phone forgets every movement of an app that is left.
    NotificationCenter.default.addObserver(self, selector: #selector(follow), name: UIApplication.willEnterForegroundNotification, object: nil)
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    follow()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    follow()
  }

  /// Hands the movement over where it is not under way as it should be, and takes it back where it should rest.
  @objc func follow() {
    guard moving, window != nil, ms > 0, times.count > 1, moves.count == 6 * times.count, about.count == 2, !bounds.isEmpty else {
      layer.removeAnimation(forKey: Self.key)
      return
    }
    if !told, size == bounds.size, layer.animation(forKey: Self.key) != nil { return }
    told = false
    size = bounds.size

    let round = CAAnimationGroup()
    round.duration = ms / 1000
    round.repeatCount = .infinity
    round.isRemovedOnCompletion = false
    // A breath moves less than a dot from one frame to the next: half of them show the same, and cost half the power.
    if !quick {
      round.preferredFrameRateRange = CAFrameRateRange(minimum: 20, maximum: 60, preferred: 30)
    }
    let move = CAKeyframeAnimation(keyPath: "transform")
    move.duration = round.duration
    move.keyTimes = times.map { NSNumber(value: $0) }
    move.values = stride(from: 0, to: moves.count, by: 6).map { NSValue(caTransform3D: placed($0)) }
    round.animations = [move]
    if fades.count == times.count {
      let fade = CAKeyframeAnimation(keyPath: "opacity")
      fade.duration = round.duration
      fade.keyTimes = move.keyTimes
      fade.values = fades
      round.animations?.append(fade)
    }
    layer.add(round, forKey: Self.key)
  }

  /// One moment's map, about the chosen point instead of the layer's own middle.
  private func placed(_ at: Int) -> CATransform3D {
    let x = (CGFloat(about[0]) - layer.anchorPoint.x) * size.width
    let y = (CGFloat(about[1]) - layer.anchorPoint.y) * size.height
    let map = CGAffineTransform(a: moves[at], b: moves[at + 1], c: moves[at + 2], d: moves[at + 3], tx: moves[at + 4], ty: moves[at + 5])
    return CATransform3DMakeAffineTransform(CGAffineTransform(translationX: -x, y: -y).concatenating(map).concatenating(CGAffineTransform(translationX: x, y: y)))
  }
}
