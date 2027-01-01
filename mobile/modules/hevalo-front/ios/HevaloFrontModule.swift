import ExpoModulesCore
import UIKit

/// The system marks a page laid over the whole screen as the only thing to read, and leaves it marked when a sheet
/// rises over it, so the screen reader never finds the sheet. This puts the reach right after a sheet came or went.
public final class HevaloFrontModule: Module, @unchecked Sendable {
  public func definition() -> ModuleDefinition {
    Name("HevaloFront")

    AsyncFunction("settleAsync") { @MainActor () async throws in
      Front.settle()
    }

    AsyncFunction("chainAsync") { @MainActor () async throws -> String in
      return Front.chain()
    }
  }
}

/// What stands over the app's own page, from the first page laid over it to the front-most sheet.
@MainActor
private enum Front {
  /// The layers taken out of reach here that the system had marked, so each gets its mark back.
  private static let marked = NSHashTable<UIView>.weakObjects()

  static func chain() -> String {
    var out: [String] = []
    for scene in UIApplication.shared.connectedScenes {
      for window in (scene as? UIWindowScene)?.windows ?? [] {
        var page: UIViewController? = window.rootViewController?.presentedViewController
        while let here = page {
          var hands: [UIGestureRecognizer] = here.presentationController?.containerView?.gestureRecognizers ?? []
          hands += here.presentationController?.presentedView?.gestureRecognizers ?? []
          var said: String = String(describing: type(of: here))
          if here.isBeingPresented { said += " coming" }
          if here.isBeingDismissed { said += " going" }
          if here.transitionCoordinator != nil { said += " moving" }
          for hand in hands where hand.state == .began || hand.state == .changed { said += " held" }
          out.append(said)
          page = here.presentedViewController
        }
      }
    }
    return out.joined(separator: " > ")
  }

  static func settle() {
    for scene in UIApplication.shared.connectedScenes {
      for window in (scene as? UIWindowScene)?.windows ?? [] {
        settle(from: window.rootViewController?.presentedViewController)
      }
    }
  }

  /// Each layer is out of reach while something stands over it that is not on its way out.
  private static func settle(from first: UIViewController?) {
    var page = first
    var changed = false
    while let here = page {
      let over = here.presentedViewController
      let covered = over.map { !$0.isBeingDismissed } ?? false
      if let layer = here.presentationController?.containerView, layer.accessibilityElementsHidden != covered {
        layer.accessibilityElementsHidden = covered
        if covered, layer.accessibilityViewIsModal {
          marked.add(layer)
          layer.accessibilityViewIsModal = false
        } else if !covered, marked.contains(layer) {
          marked.remove(layer)
          layer.accessibilityViewIsModal = true
        }
        changed = true
      }
      if changed, over == nil {
        // The reader looked for the sheet as it came, and found nothing.
        UIAccessibility.post(notification: .screenChanged, argument: here.view)
      }
      page = over
    }
  }
}
