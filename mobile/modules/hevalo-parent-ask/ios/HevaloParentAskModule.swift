import ExpoModulesCore
import UIKit
#if compiler(>=6.2.3)
import PermissionKit
#endif

/// Asks a child's parent, through the system, to approve a significant change to the app, and passes each answer
/// back as an `onAnswer` event. It needs iOS 26.2 on the phone and the iOS 26.2 SDK or later in the build; elsewhere
/// it says it is not available and the app keeps the change closed.
public final class HevaloParentAskModule: Module, @unchecked Sendable {
  private var listener: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("HevaloParentAsk")

    Events("onAnswer")

    Function("isAvailable") { () -> Bool in
      #if compiler(>=6.2.3)
      if #available(iOS 26.2, *) {
        return true
      }
      #endif
      return false
    }

    // Puts the question to the child, who sends it to their parent; resolves with the question's id once it is sent.
    AsyncFunction("askAsync") { (description: String) async throws -> String in
      #if compiler(>=6.2.3)
      guard #available(iOS 26.2, *) else {
        throw ParentAskUnavailableException()
      }
      return try await self.ask(description)
      #else
      throw ParentAskUnavailableException()
      #endif
    }

    // The system keeps answers for the app until it listens, so listening starts as soon as the app subscribes.
    OnStartObserving {
      self.listen()
    }

    OnStopObserving {
      self.listener?.cancel()
      self.listener = nil
    }
  }

  #if compiler(>=6.2.3)
  // On the main thread, where the current screen can be read and the system's sheet shown.
  @available(iOS 26.2, *)
  @MainActor
  private func ask(_ description: String) async throws -> String {
    guard let viewController = appContext?.utilities?.currentViewController() else {
      throw ParentAskNoScreenException()
    }
    let question = PermissionQuestion(significantAppUpdateTopic: SignificantAppUpdateTopic(description: description))
    try await AskCenter.shared.ask(question, in: viewController)
    return question.id.uuidString
  }
  #endif

  private func listen() {
    #if compiler(>=6.2.3)
    guard #available(iOS 26.2, *) else {
      return
    }
    listener?.cancel()
    // On the main thread, like the question itself, so the system's answers are read where its screens live.
    listener = Task { @MainActor [weak self] in
      for await response in AskCenter.shared.responses(for: SignificantAppUpdateTopic.self) {
        self?.sendEvent("onAnswer", [
          "questionId": response.question.id.uuidString,
          "approved": response.choice.answer == .approval,
        ])
      }
    }
    #endif
  }
}

final class ParentAskUnavailableException: Exception, @unchecked Sendable {
  override var reason: String {
    "Asking a parent is not available on this device"
  }
  override var code: String {
    "ERR_PARENT_ASK_UNAVAILABLE"
  }
}

final class ParentAskNoScreenException: Exception, @unchecked Sendable {
  override var reason: String {
    "There is no screen to ask from"
  }
  override var code: String {
    "ERR_PARENT_ASK_NO_SCREEN"
  }
}
