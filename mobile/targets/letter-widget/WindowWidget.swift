import SwiftUI
import WidgetKit

// "Hevalo's window", the streak's widget: the painted window at the phone's
// hour, whoever is up at that hour on its sill, the streak on a small sign,
// and one line on the shutter's boards.
//
// It asks the server for nothing. The app leaves the learner's day in the App
// Group (mobile/src/widget/windowDay.ts) and asks for a reload when that
// changes; from it and the phone's clock the timeline knows two days ahead
// what the window shows at each turn of the sky and at midnight. The rules are
// mobile/src/widget/window.ts's, which Android's widget runs as they stand;
// window.test.ts holds this file to them.
//
// The pictures are in Window.xcassets (scripts/generate-window-pictures.mjs).

struct WindowWidget: Widget {
  /// The kind the app names when it asks for a reload (src/widget/window.ts `WINDOW_KIND`).
  let kind = "WindowWidget"

  var body: some WidgetConfiguration {
    StaticConfiguration(kind: kind, provider: WindowProvider()) { entry in
      WindowWidgetView(entry: entry)
    }
    .configurationDisplayName(Text("window.name"))
    .description(Text("window.description"))
    .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    // the picture runs to the widget's edges
    .contentMarginsDisabled()
  }
}

// MARK: - The learner's day, as the app left it

struct WindowDay: Decodable {
  let streak: Int
  let counts: Bool
  /// The last day the streak counts, and the last day with a finished lesson: "2026-12-27".
  let activeOn: String?
  let learnedOn: String?

  static func read() -> WindowDay? {
    guard let left = Shared.defaults?.string(forKey: "window.day"), let data = left.data(using: .utf8) else { return nil }
    return try? JSONDecoder().decode(WindowDay.self, from: data)
  }

  static var locale: String {
    Shared.defaults?.string(forKey: "window.locale") ?? Shared.locale
  }
}

// MARK: - What the window shows

struct WindowEntry: TimelineEntry {
  let date: Date
  let scene: String
  let done: Bool
  let count: Int?
  let line: String
  let locale: String

  static func at(_ now: Date, day: WindowDay?, locale: String) -> WindowEntry {
    let sky = Sky.at(now)
    let today = dayOf(now)
    let yesterday = dayOf(calendar.date(byAdding: .day, value: -1, to: now) ?? now)
    let turn = turnOf(now)
    // a phone behind the learner's own time zone may still be in yesterday, so a later day counts as today
    let done = (day?.learnedOn ?? "") >= today
    let running = (day?.activeOn ?? "") >= yesterday
    let key: String
    if done {
      key = "window.\(sky).done.\(turn)"
    } else if let learned = day?.learnedOn {
      key = running || learned >= yesterday ? "window.\(sky).open.\(turn)" : "window.away.\(turn)"
    } else {
      key = "window.hello"
    }
    var count: Int?
    if let day, day.counts, running, day.streak > 0 { count = day.streak }
    let said = Words.text(key, locale: locale)
    return WindowEntry(
      date: now,
      scene: (done ? doneScenes : openScenes)[sky] ?? "apple",
      done: done,
      count: count,
      // a line that opens with Hevalo's name still runs the way its language does
      line: Words.isRightToLeft(locale) ? "\u{200F}\(said)" : said,
      locale: locale
    )
  }

  /// Who is at the window at each sky, before today's learning and after it.
  static let openScenes = ["dawn": "rooster", "day": "apple", "dusk": "tea", "night": "awake"]
  static let doneScenes = ["dawn": "hen", "day": "pleased", "dusk": "pigeon", "night": "asleep"]

  /// The days the app leaves are the Gregorian calendar's, whatever the phone's own is.
  private static var calendar: Calendar {
    var calendar = Calendar(identifier: .gregorian)
    calendar.timeZone = .current
    return calendar
  }

  private static func dayOf(_ date: Date) -> String {
    let parts = calendar.dateComponents([.year, .month, .day], from: date)
    return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
  }

  /// Which of its two lines the window says today: they take turns, day by day.
  private static func turnOf(_ date: Date) -> Int {
    var utc = Calendar(identifier: .gregorian)
    utc.timeZone = TimeZone(identifier: "UTC") ?? .current
    let noon = utc.date(from: calendar.dateComponents([.year, .month, .day], from: date)) ?? date
    return Int((noon.timeIntervalSince1970 / 86_400).rounded()) % 2 == 0 ? 1 : 2
  }

  /// Now, and every turn of the sky and midnight of the next two days.
  static func ahead(from now: Date) -> [Date] {
    var dates = [now]
    var at = now
    while let last = dates.last, last < now.addingTimeInterval(2 * 86_400) {
      let sky = Sky.nextChange(after: at)
      let midnight = calendar.startOfDay(for: calendar.date(byAdding: .day, value: 1, to: at) ?? sky)
      at = min(sky, midnight)
      dates.append(at)
    }
    return dates
  }

  var number: String? { count.map { Words.number($0, locale: locale) } }
  var unit: String { Words.text(count == 1 ? "window.day" : "window.days", locale: locale) }

  /// The widget in words, for VoiceOver.
  var label: String {
    var parts: [String] = []
    if let number { parts.append("\(number) \(unit)") }
    if done { parts.append(Words.text("window.done", locale: locale)) }
    parts.append(line)
    return parts.joined(separator: ". ")
  }

  /// The next lesson, or the app once today is done.
  var link: URL? { URL(string: done ? "hevalo://" : "hevalo://app/learn/next") }

  /// The painted fire at the stage a streak has reached (shared/src/fire-stages.ts).
  var fire: String {
    switch count ?? 0 {
    case 365...: return "fire-newroz"
    case 100...: return "fire-blaze"
    case 30...: return "fire-bonfire"
    case 14...: return "fire-bigfire"
    case 7...: return "fire-campfire"
    case 3...: return "fire-kindling"
    default: return "fire-spark"
    }
  }
}

struct WindowProvider: TimelineProvider {
  func placeholder(in context: Context) -> WindowEntry {
    sample
  }

  func getSnapshot(in context: Context, completion: @escaping (WindowEntry) -> Void) {
    completion(context.isPreview ? sample : WindowEntry.at(Date(), day: WindowDay.read(), locale: WindowDay.locale))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<WindowEntry>) -> Void) {
    let day = WindowDay.read()
    let locale = WindowDay.locale
    let entries = WindowEntry.ahead(from: Date()).map { WindowEntry.at($0, day: day, locale: locale) }
    completion(Timeline(entries: entries, policy: .atEnd))
  }

  /// In the phone's list of widgets: a streak of a week, at the hour it is.
  private var sample: WindowEntry {
    WindowEntry.at(Date(), day: WindowDay(streak: 7, counts: true, activeOn: "9999-12-31", learnedOn: "9999-12-31"), locale: WindowDay.locale)
  }
}

// MARK: - The faces

private let cream = Color(hex: "#fff1dc")
private let green = Color(hex: "#006129")
/// The dark edge where the picture ends and the boards begin.
private let edge = Color(hex: "#3f2516")

private extension Image {
  /// A painting in full colour; on a tinted or clear Home Screen, in its greys rather than one flat shape.
  @ViewBuilder func painted() -> some View {
    if #available(iOS 18.0, *) {
      resizable().widgetAccentedRenderingMode(.desaturated)
    } else {
      resizable()
    }
  }
}

struct WindowWidgetView: View {
  @Environment(\.widgetFamily) private var family
  let entry: WindowEntry

  var body: some View {
    face
      .environment(\.layoutDirection, Words.isRightToLeft(entry.locale) ? .rightToLeft : .leftToRight)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(Text(entry.label))
      .widgetURL(entry.link)
      .containerBackground(for: .widget) {
        // the Lock Screen has a ground of its own
        if family == .systemSmall || family == .systemMedium { edge } else { Color.clear }
      }
  }

  @ViewBuilder private var face: some View {
    switch family {
    case .accessoryInline: InlineFace(entry: entry)
    case .accessoryCircular: RoundFace(entry: entry)
    case .accessoryRectangular: LineFace(entry: entry)
    case .systemMedium: WideFace(entry: entry)
    default: SquareFace(entry: entry)
    }
  }
}

/// The shutter's boards, as wide as they are asked to be.
private struct Boards: View {
  var body: some View {
    Image("window-boards").painted()
  }
}

/// The window above, one line on the boards below, and the streak on a sign in the corner.
private struct SquareFace: View {
  let entry: WindowEntry

  var body: some View {
    GeometryReader { space in
      let side = space.size.width
      let strip = max(46, space.size.height * 0.29)
      VStack(spacing: 0) {
        Image("window-\(entry.scene)").painted()
          .frame(width: side, height: side)
          // the sill's own front goes behind the boards
          .offset(y: side * 0.065)
          .frame(width: side, height: space.size.height - strip, alignment: .bottom)
          .clipped()
        Text(entry.line)
          .font(.system(size: 13, weight: .semibold))
          .lineLimit(2)
          .minimumScaleFactor(0.8)
          .foregroundStyle(cream)
          .padding(.horizontal, 12)
          .frame(width: side, height: strip, alignment: .leading)
          .background { Boards().frame(width: side, height: side) }
          .clipped()
          .overlay(alignment: .top) { edge.frame(height: 1) }
      }
      .overlay(alignment: .topLeading) {
        Sign(entry: entry).padding(9)
      }
    }
  }
}

/// The fire and the number on a small board; painted green once today is done.
private struct Sign: View {
  @Environment(\.widgetRenderingMode) private var mode
  let entry: WindowEntry

  var body: some View {
    if let number = entry.number {
      HStack(spacing: 4) {
        Image(entry.fire).painted().aspectRatio(contentMode: .fit).frame(height: 17)
        Text(number)
          .font(.system(size: 15, weight: .bold))
          .foregroundStyle(cream)
      }
      .padding(.horizontal, 7)
      .frame(height: 26)
      .background {
        if entry.done && mode == .fullColor { green } else { Boards().frame(width: 120, height: 120) }
      }
      .clipShape(RoundedRectangle(cornerRadius: 8, style: .continuous))
    } else if entry.done {
      DoneMark(size: 26)
    }
  }
}

private struct DoneMark: View {
  let size: CGFloat

  var body: some View {
    Image(systemName: "checkmark.circle.fill")
      .font(.system(size: size, weight: .semibold))
      .symbolRenderingMode(.palette)
      .foregroundStyle(cream, green)
  }
}

/// The window on one side, and on the boards beside it the streak and the line.
private struct WideFace: View {
  let entry: WindowEntry

  var body: some View {
    GeometryReader { space in
      let side = space.size.height
      let rest = max(0, space.size.width - side)
      HStack(spacing: 0) {
        Image("window-\(entry.scene)").painted()
          .frame(width: side, height: side)
        VStack(alignment: .leading, spacing: 6) {
          HStack(alignment: .firstTextBaseline, spacing: 6) {
            if let number = entry.number {
              Image(entry.fire).painted()
                .aspectRatio(contentMode: .fit)
                .frame(height: 30)
                .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 1 }
              Text(number).font(.system(size: 30, weight: .bold))
              // the mark of a day done stands where the word "days" does until then
              if !entry.done { Text(entry.unit).font(.system(size: 15, weight: .semibold)) }
            }
            if entry.done { DoneMark(size: 24) }
          }
          .lineLimit(1)
          .minimumScaleFactor(0.7)
          Spacer(minLength: 0)
          Text(entry.line)
            .font(.system(size: 15, weight: .semibold))
            .lineLimit(3)
            .minimumScaleFactor(0.8)
        }
        .foregroundStyle(cream)
        .padding(EdgeInsets(top: 14, leading: 16, bottom: 13, trailing: 14))
        .frame(width: rest, height: side, alignment: .leading)
        .background { Boards().frame(width: max(rest, side), height: max(rest, side)) }
        .clipped()
        .overlay(alignment: .leading) { edge.frame(width: 1.5) }
      }
    }
  }
}

// MARK: - On the Lock Screen

/// A ring that closes once today is done, with the streak in it.
private struct RoundFace: View {
  let entry: WindowEntry

  var body: some View {
    Gauge(value: entry.done ? 1 : 0) {
      EmptyView()
    } currentValueLabel: {
      VStack(spacing: -1) {
        Image(systemName: entry.done && entry.count == nil ? "checkmark" : "flame.fill")
          .font(.system(size: entry.number == nil ? 20 : 13, weight: .semibold))
        if let number = entry.number {
          Text(number)
            .font(.system(size: 18, weight: .bold))
            .minimumScaleFactor(0.6)
            .lineLimit(1)
        }
      }
    }
    .gaugeStyle(.accessoryCircularCapacity)
  }
}

private struct LineFace: View {
  let entry: WindowEntry

  var body: some View {
    VStack(alignment: .leading, spacing: 1) {
      if let number = entry.number {
        HStack(spacing: 4) {
          Image(systemName: "flame.fill").font(.system(size: 13, weight: .semibold))
          Text("\(number) \(entry.unit)").font(.system(size: 15, weight: .bold))
          if entry.done { Image(systemName: "checkmark").font(.system(size: 12, weight: .bold)) }
        }
        .widgetAccentable()
        .lineLimit(1)
      }
      Text(entry.line)
        .font(.system(size: 14))
        .lineLimit(entry.number == nil ? 3 : 2)
        .minimumScaleFactor(0.85)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
  }
}

private struct InlineFace: View {
  let entry: WindowEntry

  var body: some View {
    if let number = entry.number {
      Label("\(number) \(entry.unit)", systemImage: entry.done ? "checkmark.circle.fill" : "flame.fill")
    } else {
      Text(entry.line)
    }
  }
}
