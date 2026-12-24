@preconcurrency import AVFoundation
import ExpoModulesCore
import ImageIO
import UniformTypeIdentifiers

/// Hevalo's own camera, as the app asks for it (index.ts says what each call does).
public final class HevaloLensModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HevaloLens")

    Events("onDark", "onButton", "onLost")

    /// An iPhone XS, XR or newer runs two cameras at once.
    Constant("together") {
      AVCaptureMultiCamSession.isMultiCamSupported
    }

    OnCreate {
      LensRun.shared.onDark = { [weak self] dark in self?.sendEvent("onDark", ["dark": dark]) }
      LensRun.shared.onButton = { [weak self] in self?.sendEvent("onButton") }
      LensRun.shared.onLost = { [weak self] in self?.sendEvent("onLost") }
    }

    OnDestroy {
      LensRun.shared.close {}
    }

    AsyncFunction("openAsync") { (sides: [LensSide], promise: Promise) in
      LensRun.shared.open(sides) { result in
        guard case let .success(zooms) = result else {
          promise.reject(LensNotOpenException())
          return
        }
        promise.resolve(named(zooms) { ["steps": $0.steps, "least": $0.least, "most": $0.most] })
      }
    }

    AsyncFunction("closeAsync") { (promise: Promise) in
      LensRun.shared.close { promise.resolve(nil) }
    }

    AsyncFunction("takeAsync") { (options: TakeOptions, promise: Promise) in
      LensRun.shared.take(light: options.light) { [weak self] result in
        guard case let .success(photos) = result else {
          promise.reject(LensNotTakenException())
          return
        }
        // Written elsewhere, so the camera is free for the next side meanwhile.
        DispatchQueue.global(qos: .userInitiated).async {
          let shots = photos.compactMapValues { savedPhoto($0, at: FileSystemUtilities.generatePathInCache(self?.appContext, in: "Camera", extension: ".jpg")) }
          if shots.count == photos.count {
            promise.resolve(named(shots) { $0 })
          } else {
            promise.reject(LensNotTakenException())
          }
        }
      }
    }

    Function("zoom") { (side: LensSide, factor: Double) in
      LensRun.shared.zoom(side, to: factor)
    }

    Function("focus") { (side: LensSide, x: Double, y: Double) in
      LensRun.shared.focus(side, at: CGPoint(x: x, y: y))
    }

    View(LensView.self) {
      Prop("side") { (view: LensView, side: LensSide) in
        view.side = side
      }
    }
  }
}

struct TakeOptions: Record {
  @Field var light: Bool = false
}

final class LensNotOpenException: Exception, @unchecked Sendable {
  override var reason: String {
    "The camera did not start"
  }
}

final class LensNotTakenException: Exception, @unchecked Sendable {
  override var reason: String {
    "The photo could not be taken"
  }
}

/// What is known of each side, under the side's name.
private func named<Value>(_ sides: [LensSide: Value], _ told: (Value) -> [String: Any]) -> [String: Any] {
  Dictionary(uniqueKeysWithValues: sides.map { ($0.key.rawValue, told($0.value)) })
}

/// The longest side a photo is kept at, which is more than any page shows.
private let longest = 2048

/**
 * The photo in a file, as the app is told of it; nil when it could not be written. It is made again upright and no
 * larger than needed, which leaves behind everything the camera wrote about when and how it was taken.
 */
private func savedPhoto(_ data: Data, at path: String) -> [String: Any]? {
  let url = URL(fileURLWithPath: path)
  let options: [CFString: Any] = [
    kCGImageSourceCreateThumbnailFromImageAlways: true,
    kCGImageSourceCreateThumbnailWithTransform: true,
    kCGImageSourceShouldCacheImmediately: true,
    kCGImageSourceThumbnailMaxPixelSize: longest
  ]
  guard !path.isEmpty,
    let source = CGImageSourceCreateWithData(data as CFData, nil),
    let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary),
    let file = CGImageDestinationCreateWithURL(url as CFURL, UTType.jpeg.identifier as CFString, 1, nil)
  else {
    return nil
  }
  CGImageDestinationAddImage(file, image, [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
  guard CGImageDestinationFinalize(file) else { return nil }
  return ["uri": url.absoluteString, "width": image.width, "height": image.height]
}
