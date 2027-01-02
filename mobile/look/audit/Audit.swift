import XCTest

/// Asks Apple's accessibility audit about each page that iphone-audit.sh opens. The two talk through a folder: the script
/// writes a page's name into `ask`, and what the audit says of it is written into `said`, a line to each finding, before its
/// name stands in `done`.
@MainActor
final class Audit: XCTestCase {
  private let desk = URL(fileURLWithPath: ProcessInfo.processInfo.environment["LOOK_DESK"] ?? "/tmp")
  private let hevalo = XCUIApplication(bundleIdentifier: "app.hevalo.mobile")

  /// Whether letters grow with the phone's setting is not asked: Hevalo sizes them itself, which the audit cannot see.
  private let kinds: [(XCUIAccessibilityAuditType, String)] = [
    (.contrast, "contrast"),
    (.elementDetection, "not reached"),
    (.hitRegion, "too small to tap"),
    (.sufficientElementDescription, "without words"),
    (.textClipped, "cut"),
    (.trait, "trait"),
  ]

  func testThePagesThatAreOpened() {
    continueAfterFailure = true
    write("", to: "ready")
    var last = ""
    while true {
      let asked = ((try? String(contentsOf: desk.appendingPathComponent("ask"), encoding: .utf8)) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
      if asked == "end" { return }
      if asked.isEmpty || asked == last {
        Thread.sleep(forTimeInterval: 0.3)
        continue
      }
      last = asked
      add(findings(on: asked))
      write(asked, to: "done")
    }
  }

  private func findings(on page: String) -> [String] {
    var found: [String] = []
    let wanted = kinds.reduce(into: XCUIAccessibilityAuditType()) { $0.formUnion($1.0) }
    // The first question after Hevalo was started anew still goes to the one that was closed.
    for last in [false, true] {
      found = []
      do {
        try hevalo.performAccessibilityAudit(for: wanted) { issue in
          let kind = self.kinds.first { $0.0 == issue.auditType }?.1 ?? "other"
          var what = ["", "", ""]
          if let element = issue.element, element.exists {
            let frame = element.frame
            what = [
              element.identifier,
              element.label,
              [frame.minX, frame.minY, frame.width, frame.height].map { String(Int($0.rounded())) }.joined(separator: " "),
            ]
          }
          found.append(([page, kind, issue.compactDescription] + what).map(self.onOneLine).joined(separator: "\t"))
          // Answered with true, a finding does not end the audit.
          return true
        }
        return found
      } catch {
        if last {
          found.append([page, "not audited", onOneLine(error.localizedDescription)].joined(separator: "\t"))
        } else {
          Thread.sleep(forTimeInterval: 2)
        }
      }
    }
    return found
  }

  private func onOneLine(_ words: String) -> String {
    words.components(separatedBy: .whitespacesAndNewlines).joined(separator: " ")
  }

  private func write(_ words: String, to name: String) {
    try? words.write(to: desk.appendingPathComponent(name), atomically: true, encoding: .utf8)
  }

  private func add(_ lines: [String]) {
    let said = desk.appendingPathComponent("said")
    let before = (try? String(contentsOf: said, encoding: .utf8)) ?? ""
    write(before + lines.map { $0 + "\n" }.joined(), to: "said")
  }
}
