import UserNotifications

/// Puts the picture a push names (`picture` in its data, api/src/push/pictures.ts) beside its words. The pictures travel with
/// the app, so nothing is downloaded, and a push naming one this version does not have arrives without.
final class NotificationService: UNNotificationServiceExtension {
  override func didReceive(_ request: UNNotificationRequest, withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void) {
    let data = request.content.userInfo["body"] as? [String: Any]
    guard let name = data?["picture"] as? String,
          let picture = Self.attachment(named: name),
          let content = request.content.mutableCopy() as? UNMutableNotificationContent
    else { return contentHandler(request.content) }
    content.attachments = [picture]
    contentHandler(content)
  }

  /// The system takes the file it is given away, so it gets a copy.
  private static func attachment(named name: String) -> UNNotificationAttachment? {
    guard let source = Bundle.main.url(forResource: name, withExtension: "jpg") else { return nil }
    let copy = FileManager.default.temporaryDirectory.appendingPathComponent("\(UUID().uuidString).jpg")
    do {
      try FileManager.default.copyItem(at: source, to: copy)
      return try UNNotificationAttachment(identifier: name, url: copy)
    } catch {
      return nil
    }
  }
}
