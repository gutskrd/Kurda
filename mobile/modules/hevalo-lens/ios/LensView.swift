@preconcurrency import AVFoundation
import AVKit
import ExpoModulesCore
import UIKit

/// What one side of the camera sees. It only shows: opening and closing the camera is `LensRun`'s, for all of them.
final class LensView: ExpoView {
  var side: LensSide = .back {
    didSet {
      if window != nil { LensRun.shared.show(in: self) }
    }
  }

  private weak var shown: CALayer?

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    // A volume button takes the photo, as it does in the phone's own camera.
    if #available(iOS 17.2, *) {
      addInteraction(AVCaptureEventInteraction { event in
        if event.phase == .began { LensRun.shared.pressed() }
      })
    }
  }

  override func didMoveToWindow() {
    super.didMoveToWindow()
    if window == nil {
      LensRun.shared.leave(self)
    } else {
      LensRun.shared.show(in: self)
    }
  }

  /// Shows this layer and no other. A layer has one place, so the view that asked for it last has it.
  func show(_ picture: CALayer?) {
    if let shown, shown !== picture, shown.superlayer === layer {
      shown.removeFromSuperlayer()
    }
    shown = picture
    if let picture, picture.superlayer !== layer {
      layer.insertSublayer(picture, at: 0)
    }
    fill()
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    fill()
  }

  private func fill() {
    guard let shown, shown.superlayer === layer else { return }
    // The camera's layer moves with the page, never on its own.
    CATransaction.begin()
    CATransaction.setDisableActions(true)
    shown.frame = bounds
    CATransaction.commit()
  }
}
