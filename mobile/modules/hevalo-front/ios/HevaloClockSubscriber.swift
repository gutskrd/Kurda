import ExpoModulesCore
import UIKit

/// The system asks the page in front how the clock at the top of the screen should look. The pages of the navigation
/// library answer with the phone's own light or dark look, which left a dark clock on Hevalo's dark pages. From the
/// app's start on they answer with what the app itself asked for, as the app's first page already does.
public class HevaloClockSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    Clock.followTheApp()
    return true
  }
}

@MainActor
private enum Clock {
  /// Never shown: it only knows what the app asked for.
  static let asked = ExpoRootViewController()

  /// The library may come ready built, so its pages are taught here and not in its files.
  static func followTheApp() {
    guard let page = NSClassFromString("RNSScreen") else { return }
    answer(page, #selector(getter: UIViewController.preferredStatusBarStyle), with: #selector(UIViewController.hevaloClockStyle))
    answer(page, #selector(getter: UIViewController.prefersStatusBarHidden), with: #selector(UIViewController.hevaloClockHidden))
  }

  private static func answer(_ page: AnyClass, _ question: Selector, with reply: Selector) {
    guard let own = class_getInstanceMethod(UIViewController.self, reply) else { return }
    class_replaceMethod(page, question, method_getImplementation(own), method_getTypeEncoding(own))
  }
}

extension UIViewController {
  @objc fileprivate func hevaloClockStyle() -> UIStatusBarStyle {
    return Clock.asked.preferredStatusBarStyle
  }

  @objc fileprivate func hevaloClockHidden() -> Bool {
    return Clock.asked.prefersStatusBarHidden
  }
}
