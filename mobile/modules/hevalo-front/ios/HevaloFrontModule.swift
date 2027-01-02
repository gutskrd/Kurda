import ExpoModulesCore
import UIKit

/// The system marks a page laid over the whole screen as the only thing to read, and leaves it marked when a sheet
/// rises over it, so the screen reader never finds the sheet. This puts the reach right after a sheet came or went. It
/// also says whether the phone is still moving something, which the app's own thread cannot see, and dresses the tab bar
/// and a list's edges for the page in front.
public final class HevaloFrontModule: Module, @unchecked Sendable {
  public func definition() -> ModuleDefinition {
    Name("HevaloFront")

    AsyncFunction("settleAsync") { @MainActor () async throws in
      Front.settle()
    }

    AsyncFunction("movingAsync") { @MainActor () async throws -> Bool in
      Front.isMoving()
    }

    AsyncFunction("dressBarAsync") { @MainActor (look: String?) async throws in
      Bar.dress(look)
    }

    AsyncFunction("clearEdgesAsync") { @MainActor (tag: Int) async throws in
      Edges.clear(of: self.appContext?.findView(withTag: tag, ofType: UIView.self))
    }
  }
}

/// What stands over the app's own page, from the first page laid over it to the front-most sheet.
@MainActor
private enum Front {
  /// The layers taken out of reach here that the system had marked, so each gets its mark back.
  private static let marked = NSHashTable<UIView>.weakObjects()

  static func settle() {
    for scene in UIApplication.shared.connectedScenes {
      for window in (scene as? UIWindowScene)?.windows ?? [] {
        settle(from: window.rootViewController?.presentedViewController)
      }
    }
  }

  /// Whether any of them is on its way in or out.
  static func isMoving() -> Bool {
    for scene in UIApplication.shared.connectedScenes {
      for window in (scene as? UIWindowScene)?.windows ?? [] {
        var page: UIViewController? = window.rootViewController?.presentedViewController
        while let here = page {
          if here.isBeingPresented || here.isBeingDismissed || here.transitionCoordinator != nil { return true }
          page = here.presentedViewController
        }
      }
    }
    return false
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

/// The glass of the tab bar over a page that is lighter or darker than the app.
@MainActor
private enum Bar {
  static func dress(_ look: String?) {
    // Up to iOS 26 the glass turns by itself with what lies under it.
    guard #available(iOS 27.0, *) else { return }
    let style: UIUserInterfaceStyle = look == "light" ? .light : look == "dark" ? .dark : .unspecified
    for scene in UIApplication.shared.connectedScenes {
      for window in (scene as? UIWindowScene)?.windows ?? [] {
        if let tabs = find(under: window.rootViewController) {
          holder(of: tabs).overrideUserInterfaceStyle = style
        }
      }
    }
  }

  private static func find(under page: UIViewController?) -> UITabBarController? {
    if let tabs = page as? UITabBarController { return tabs }
    for child in page?.children ?? [] {
      if let tabs = find(under: child) { return tabs }
    }
    return nil
  }

  /// The outermost view that holds the bar and no page: every part of a page answers a change of look by drawing itself
  /// anew, which would hold up the finger that is turning it.
  private static func holder(of tabs: UITabBarController) -> UIView {
    var outermost: UIView = tabs.tabBar
    while let above = outermost.superview, above !== tabs.view {
      if let page = tabs.selectedViewController?.viewIfLoaded, page.isDescendant(of: above) { break }
      outermost = above
    }
    return outermost
  }
}

/// The haze the system lays along the edges of what scrolls, in the app's own look: dark over a white page in a dark app.
@MainActor
private enum Edges {
  static func clear(of view: UIView?) {
    guard #available(iOS 26.0, *), let list = scroller(in: view) else { return }
    list.topEdgeEffect.isHidden = true
    list.bottomEdgeEffect.isHidden = true
  }

  /// The list's own scroller, which the framework keeps inside a view of its own.
  private static func scroller(in view: UIView?) -> UIScrollView? {
    (view as? UIScrollView) ?? (view?.subviews.first { $0 is UIScrollView } as? UIScrollView)
  }
}
