import ExpoModulesCore
import UIKit

/// The icon on the home screen, one of those in the app's asset catalogue (plugins/withLogoIcons.cjs). The phone tells the
/// person itself that it has changed.
public final class HevaloIconModule: Module, @unchecked Sendable {
  public func definition() -> ModuleDefinition {
    Name("HevaloIcon")

    AsyncFunction("currentAsync") { @MainActor () async throws -> String? in
      UIApplication.shared.alternateIconName
    }

    AsyncFunction("chooseAsync") { @MainActor (name: String?) async throws in
      guard UIApplication.shared.alternateIconName != name else { return }
      try await UIApplication.shared.setAlternateIconName(name)
    }
  }
}
