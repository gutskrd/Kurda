import SwiftUI
import WidgetKit

// "Hevalo's window", the streak's widget: the painted window at the phone's
// hour, whoever is up at that hour on its sill, the streak on a small sign,
// and one line on the shutter's boards. A picture or a line of the learner's own
// takes the place of Hevalo's.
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

/// What somebody has put on their own window (src/widget/ownPictures.ts).
struct WindowOwn: Decodable {
  let words: String?
  let pictures: [String]

  static let nothing = WindowOwn(words: nil, pictures: [])

  static func read() -> WindowOwn {
    guard let left = Shared.defaults?.string(forKey: "window.own"), let data = left.data(using: .utf8) else { return nothing }
    return (try? JSONDecoder().decode(WindowOwn.self, from: data)) ?? nothing
  }

  static func file(_ name: String) -> String? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Shared.appGroup)?
      .appendingPathComponent("window").appendingPathComponent(name).path
  }
}

// MARK: - What the window shows

struct WindowEntry: TimelineEntry {
  let date: Date
  let scene: String
  let done: Bool
  let count: Int?
  let line: String
  /// The line is the learner's own, not Hevalo's.
  let ownWords: Bool
  /// Today's picture of their own, shown instead of the scene.
  let picture: String?
  let locale: String

  static func at(_ now: Date, day: WindowDay?, own: WindowOwn, locale: String) -> WindowEntry {
    let sky = Sky.at(now)
    let today = dayOf(now)
    let yesterday = dayOf(calendar.date(byAdding: .day, value: -1, to: now) ?? now)
    let days = dayCount(now)
    let picture = own.pictures.isEmpty ? nil : own.pictures[days % own.pictures.count]
    // Over a picture of their own Hevalo says only what does not point at his window: the day's second line.
    let said = picture == nil ? "\(sky)" : "day"
    let turn = picture != nil || days % 2 != 0 ? 2 : 1
    // a phone behind the learner's own time zone may still be in yesterday, so a later day counts as today
    let done = (day?.learnedOn ?? "") >= today
    let running = (day?.activeOn ?? "") >= yesterday
    let key: String
    if done {
      key = "window.\(said).done.\(turn)"
    } else if let learned = day?.learnedOn {
      key = running || learned >= yesterday ? "window.\(said).open.\(turn)" : "window.away.\(turn)"
    } else {
      key = "window.hello"
    }
    var count: Int?
    if let day, day.counts, running, day.streak > 0 { count = day.streak }
    let words = Words.text(key, locale: locale)
    return WindowEntry(
      date: now,
      scene: (done ? doneScenes : openScenes)[sky] ?? "apple",
      done: done,
      count: count,
      // a line that opens with Hevalo's name still runs the way its language does
      line: own.words ?? (Words.isRightToLeft(locale) ? "\u{200F}\(words)" : words),
      ownWords: own.words != nil,
      picture: picture,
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

  /// The phone's day as a count of days, by which the lines and the pictures take turns.
  private static func dayCount(_ date: Date) -> Int {
    var utc = Calendar(identifier: .gregorian)
    utc.timeZone = TimeZone(identifier: "UTC") ?? .current
    let noon = utc.date(from: calendar.dateComponents([.year, .month, .day], from: date)) ?? date
    return Int((noon.timeIntervalSince1970 / 86_400).rounded())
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

  /// The app's own fire, logs and all, at the stage a streak has reached (shared/src/fire-stages.ts).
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
    completion(context.isPreview ? sample : WindowEntry.at(Date(), day: WindowDay.read(), own: WindowOwn.read(), locale: WindowDay.locale))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<WindowEntry>) -> Void) {
    let day = WindowDay.read()
    let own = WindowOwn.read()
    let locale = WindowDay.locale
    let entries = WindowEntry.ahead(from: Date()).map { WindowEntry.at($0, day: day, own: own, locale: locale) }
    completion(Timeline(entries: entries, policy: .atEnd))
  }

  /// In the phone's list of widgets: a streak of a week, at the hour it is.
  private var sample: WindowEntry {
    WindowEntry.at(Date(), day: WindowDay(streak: 7, counts: true, activeOn: "9999-12-31", learnedOn: "9999-12-31"), own: .nothing, locale: WindowDay.locale)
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

/// Hevalo's window at this hour, or today's picture of the learner's own.
private struct Outlook: View {
  let entry: WindowEntry

  var body: some View {
    if let name = entry.picture, let file = WindowOwn.file(name), let picture = UIImage(contentsOfFile: file) {
      Image(uiImage: picture).painted()
    } else {
      Image("window-\(entry.scene)").painted()
    }
  }
}

/// The window above, one line on the boards below, and the streak on a sign in the corner.
private struct SquareFace: View {
  let entry: WindowEntry

  var body: some View {
    GeometryReader { space in
      let side = space.size.width
      // a picture of their own without words of their own is left whole
      let strip = entry.picture != nil && !entry.ownWords ? 0 : max(46, space.size.height * 0.29)
      VStack(spacing: 0) {
        Outlook(entry: entry)
          .frame(width: side, height: side)
          // the sill's own front goes behind the boards; a picture keeps its top, where the faces are
          .offset(y: entry.picture == nil ? side * 0.065 : 0)
          .frame(width: side, height: space.size.height - strip, alignment: entry.picture == nil ? .bottom : .top)
          .clipped()
        if strip > 0 {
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
      }
      .overlay(alignment: .topLeading) {
        Sign(entry: entry).padding(8)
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
      HStack(spacing: 3) {
        Image(entry.fire).painted().frame(width: 27, height: 27)
        Text(number)
          .font(.system(size: 17, weight: .bold))
          .foregroundStyle(cream)
      }
      .padding(EdgeInsets(top: 0, leading: 4, bottom: 0, trailing: 8))
      .frame(height: 32)
      .background {
        if entry.done && mode == .fullColor { green } else { Boards().frame(width: 120, height: 120) }
      }
      .clipShape(RoundedRectangle(cornerRadius: 11, style: .continuous))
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
        Outlook(entry: entry)
          .frame(width: side, height: side)
        VStack(alignment: .leading, spacing: 6) {
          HStack(spacing: 6) {
            if let number = entry.number {
              Image(entry.fire).painted().frame(width: 62, height: 62)
              VStack(alignment: .leading, spacing: -2) {
                Text(number).font(.system(size: 32, weight: .bold))
                // the mark of a day done stands where the word "days" does until then
                if entry.done { DoneMark(size: 22) } else { Text(entry.unit).font(.system(size: 15, weight: .semibold)) }
              }
            } else if entry.done {
              DoneMark(size: 30)
            }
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
        .padding(EdgeInsets(top: 12, leading: 14, bottom: 13, trailing: 12))
        .frame(width: rest, height: side, alignment: .leading)
        .background { Boards().frame(width: max(rest, side), height: max(rest, side)) }
        .clipped()
        .overlay(alignment: .leading) { edge.frame(width: 1.5) }
      }
    }
  }
}

// MARK: - On the Lock Screen

/// The app's fire in the Lock Screen's one colour.
private struct FireMark: View {
  let height: CGFloat

  var body: some View {
    Image("fire-mark").resizable().renderingMode(.template).aspectRatio(contentMode: .fit).frame(height: height)
  }
}

/// A ring that closes once today is done, with the streak in it.
private struct RoundFace: View {
  let entry: WindowEntry

  var body: some View {
    Gauge(value: entry.done ? 1 : 0) {
      EmptyView()
    } currentValueLabel: {
      VStack(spacing: -1) {
        if entry.done && entry.count == nil {
          Image(systemName: "checkmark").font(.system(size: 20, weight: .semibold))
        } else {
          FireMark(height: entry.number == nil ? 26 : 17)
        }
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
          FireMark(height: 17)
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
      if entry.done {
        Label("\(number) \(entry.unit)", systemImage: "checkmark.circle.fill")
      } else {
        // the line above the clock takes a picture at its own size, so it is given a small one
        Label { Text("\(number) \(entry.unit)") } icon: { Image("fire-line").renderingMode(.template) }
      }
    } else {
      Text(entry.line)
    }
  }
}
