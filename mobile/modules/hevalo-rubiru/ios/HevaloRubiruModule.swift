@preconcurrency import AVFoundation
import ExpoModulesCore

/// Both cameras of an iPhone in one view, and one photo from each at the same moment.
public final class HevaloRubiruModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HevaloRubiru")

    /// An iPhone XS, XR or newer runs two cameras at once.
    Constant("together") {
      AVCaptureMultiCamSession.isMultiCamSupported
    }

    View(RubiruView.self) {
      Events("onReady", "onBroken")

      Prop("small") { (view: RubiruView, small: SmallPlace) in
        view.small = small
      }

      Prop("flash") { (view: RubiruView, flash: RubiruFlash) in
        view.flash = flash
      }

      AsyncFunction("takeAsync") { (view: RubiruView, options: TakeOptions, promise: Promise) in
        view.take(bright: options.bright, promise: promise)
      }
    }
  }
}

/// Where the face stands over the view, in points.
struct SmallPlace: Record {
  @Field var x: Double = 0
  @Field var y: Double = 0
  @Field var width: Double = 0
  @Field var height: Double = 0
  @Field var radius: Double = 0
  @Field var edge: Double = 0
}

struct TakeOptions: Record {
  @Field var bright: Bool = false
}

enum RubiruFlash: String, Enumerable {
  case off, auto, on

  var mode: AVCaptureDevice.FlashMode {
    switch self {
    case .off: return .off
    case .auto: return .auto
    case .on: return .on
    }
  }
}

final class RubiruNotTakenException: Exception, @unchecked Sendable {
  override var reason: String {
    "The two photos could not be taken"
  }
}
