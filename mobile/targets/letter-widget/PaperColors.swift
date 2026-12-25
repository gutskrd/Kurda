import SwiftUI

// The colours of a letter's paper, for the words the widget sets over it.
//
// The picture under the words is drawn by the server from the shared paper
// art, and the words are the writer's own ink on it, as in the app. Those
// colours come from shared/src/letter-paper.ts (`paperColors`), which this
// program cannot run, so they are written out here: the sheet of each tone,
// and each ink as it reads on that sheet, with the quieter colour the date is
// set in. mobile/src/widget/widget.test.ts works them out again from the
// shared code and fails if a single one has drifted.

struct Ink {
  let ink: String
  let muted: String
}

struct Sheet {
  let sheet: String
  let inks: [String: Ink]
}

enum PaperColors {
  static let byTone: [String: Sheet] = [
    "cream": Sheet(
      sheet: "#fbf3e1",
      inks: [
        "navy": Ink(ink: "#1f3a6e", muted: "#77849c"),
        "charcoal": Ink(ink: "#34373d", muted: "#84827f"),
        "sepia": Ink(ink: "#6a4322", muted: "#9a8167"),
        "forest": Ink(ink: "#2a5938", muted: "#768e75"),
        "crimson": Ink(ink: "#9e2230", muted: "#c37677"),
        "plum": Ink(ink: "#5c2a63", muted: "#9c7a95"),
        "teal": Ink(ink: "#125d63", muted: "#68908c"),
        "gold": Ink(ink: "#7d5810", muted: "#9a8458"),
      ]
    ),
    "white": Sheet(
      sheet: "#fcfcf9",
      inks: [
        "navy": Ink(ink: "#1f3a6e", muted: "#7788a6"),
        "charcoal": Ink(ink: "#34373d", muted: "#848688"),
        "sepia": Ink(ink: "#6a4322", muted: "#a48d78"),
        "forest": Ink(ink: "#2a5938", muted: "#76917d"),
        "crimson": Ink(ink: "#9e2230", muted: "#c47980"),
        "plum": Ink(ink: "#5c2a63", muted: "#9c7e9f"),
        "teal": Ink(ink: "#125d63", muted: "#699495"),
        "gold": Ink(ink: "#7d5810", muted: "#9b8860"),
      ]
    ),
    "rose": Sheet(
      sheet: "#fbeae6",
      inks: [
        "navy": Ink(ink: "#1f3a6e", muted: "#77809e"),
        "charcoal": Ink(ink: "#34373d", muted: "#847f81"),
        "sepia": Ink(ink: "#6a4322", muted: "#9a7e69"),
        "forest": Ink(ink: "#2a5938", muted: "#768a76"),
        "crimson": Ink(ink: "#9e2230", muted: "#c37279"),
        "plum": Ink(ink: "#5c2a63", muted: "#9c7797"),
        "teal": Ink(ink: "#125d63", muted: "#688c8e"),
        "gold": Ink(ink: "#7d5810", muted: "#9a805a"),
      ]
    ),
    "sky": Sheet(
      sheet: "#e9f1f9",
      inks: [
        "navy": Ink(ink: "#1f3a6e", muted: "#7083a6"),
        "charcoal": Ink(ink: "#34373d", muted: "#7c8188"),
        "sepia": Ink(ink: "#6a4322", muted: "#948171"),
        "forest": Ink(ink: "#2a5938", muted: "#6f8d7d"),
        "crimson": Ink(ink: "#9e2230", muted: "#bc7580"),
        "plum": Ink(ink: "#5c2a63", muted: "#947a9f"),
        "teal": Ink(ink: "#125d63", muted: "#628f95"),
        "gold": Ink(ink: "#7d5810", muted: "#948360"),
      ]
    ),
    "sage": Sheet(
      sheet: "#eaf0e1",
      inks: [
        "navy": Ink(ink: "#1f3a6e", muted: "#70839c"),
        "charcoal": Ink(ink: "#34373d", muted: "#7d817f"),
        "sepia": Ink(ink: "#6a4322", muted: "#948067"),
        "forest": Ink(ink: "#2a5938", muted: "#708c75"),
        "crimson": Ink(ink: "#9e2230", muted: "#bc7477"),
        "plum": Ink(ink: "#5c2a63", muted: "#957995"),
        "teal": Ink(ink: "#125d63", muted: "#628f8c"),
        "gold": Ink(ink: "#7d5810", muted: "#958358"),
      ]
    ),
    "lavender": Sheet(
      sheet: "#f0ebf7",
      inks: [
        "navy": Ink(ink: "#1f3a6e", muted: "#7381a5"),
        "charcoal": Ink(ink: "#34373d", muted: "#7f7f87"),
        "sepia": Ink(ink: "#6a4322", muted: "#967e70"),
        "forest": Ink(ink: "#2a5938", muted: "#728a7c"),
        "crimson": Ink(ink: "#9e2230", muted: "#bf7280"),
        "plum": Ink(ink: "#5c2a63", muted: "#97779e"),
        "teal": Ink(ink: "#125d63", muted: "#658d95"),
        "gold": Ink(ink: "#7d5810", muted: "#96815f"),
      ]
    ),
    "kraft": Sheet(
      sheet: "#dcc29b",
      inks: [
        "navy": Ink(ink: "#1f3a6e", muted: "#656978"),
        "charcoal": Ink(ink: "#34373d", muted: "#70685d"),
        "sepia": Ink(ink: "#6a4322", muted: "#7d6143"),
        "forest": Ink(ink: "#2a5938", muted: "#5d6b4f"),
        "crimson": Ink(ink: "#95202d", muted: "#9c554e"),
        "plum": Ink(ink: "#5c2a63", muted: "#866172"),
        "teal": Ink(ink: "#11575d", muted: "#567268"),
        "gold": Ink(ink: "#67480d", muted: "#7b6339"),
      ]
    ),
    "clay": Sheet(
      sheet: "#a34a30",
      inks: [
        "navy": Ink(ink: "#d2e5f7", muted: "#cbb7b7"),
        "charcoal": Ink(ink: "#e4e7ee", muted: "#d4b8b3"),
        "sepia": Ink(ink: "#f4e0c9", muted: "#dcb4a1"),
        "forest": Ink(ink: "#cbebd4", muted: "#c7baa6"),
        "crimson": Ink(ink: "#ffdadd", muted: "#e1b1ab"),
        "plum": Ink(ink: "#f2ddf6", muted: "#dab3b7"),
        "teal": Ink(ink: "#beece9", muted: "#c1bab0"),
        "gold": Ink(ink: "#f7e0a3", muted: "#ddb48e"),
      ]
    ),
    "pomegranate": Sheet(
      sheet: "#7b2531",
      inks: [
        "navy": Ink(ink: "#b8d6f2", muted: "#a08fa5"),
        "charcoal": Ink(ink: "#e4e7ee", muted: "#ba99a2"),
        "sepia": Ink(ink: "#ecc9a2", muted: "#bf8775"),
        "forest": Ink(ink: "#a6dcb4", muted: "#959380"),
        "crimson": Ink(ink: "#ffa3ab", muted: "#cd7a82"),
        "plum": Ink(ink: "#e2b6ec", muted: "#b97ca1"),
        "teal": Ink(ink: "#8fded9", muted: "#879496"),
        "gold": Ink(ink: "#f3d37c", muted: "#c38d5e"),
      ]
    ),
    "forest": Sheet(
      sheet: "#1f4a3a",
      inks: [
        "navy": Ink(ink: "#b8d6f2", muted: "#7b9ea8"),
        "charcoal": Ink(ink: "#e4e7ee", muted: "#95a8a6"),
        "sepia": Ink(ink: "#ecc9a2", muted: "#9a9678"),
        "forest": Ink(ink: "#a6dcb4", muted: "#70a283"),
        "crimson": Ink(ink: "#ffa3ab", muted: "#aa8786"),
        "plum": Ink(ink: "#e2b6ec", muted: "#948ba5"),
        "teal": Ink(ink: "#8fded9", muted: "#62a399"),
        "gold": Ink(ink: "#f3d37c", muted: "#9e9c62"),
      ]
    ),
    "sea": Sheet(
      sheet: "#1d5360",
      inks: [
        "navy": Ink(ink: "#b8d6f2", muted: "#7aa2b8"),
        "charcoal": Ink(ink: "#e4e7ee", muted: "#94acb5"),
        "sepia": Ink(ink: "#ecc9a2", muted: "#9fa08f"),
        "forest": Ink(ink: "#a6dcb4", muted: "#6fa592"),
        "crimson": Ink(ink: "#ffa3ab", muted: "#b0929b"),
        "plum": Ink(ink: "#e2b6ec", muted: "#a09cbd"),
        "teal": Ink(ink: "#8fded9", muted: "#61a6a9"),
        "gold": Ink(ink: "#f3d37c", muted: "#9da071"),
      ]
    ),
    "night": Sheet(
      sheet: "#161d33",
      inks: [
        "navy": Ink(ink: "#b8d6f2", muted: "#778ca6"),
        "charcoal": Ink(ink: "#e4e7ee", muted: "#9296a3"),
        "sepia": Ink(ink: "#ecc9a2", muted: "#968476"),
        "forest": Ink(ink: "#a6dcb4", muted: "#6c9080"),
        "crimson": Ink(ink: "#ffa3ab", muted: "#a26d7b"),
        "plum": Ink(ink: "#e2b6ec", muted: "#9079a2"),
        "teal": Ink(ink: "#8fded9", muted: "#5f9197"),
        "gold": Ink(ink: "#f3d37c", muted: "#9b8a5f"),
      ]
    ),
    "azure": Sheet(
      sheet: "#a4c6dd",
      inks: [
        "navy": Ink(ink: "#1f3a6e", muted: "#4f6b91"),
        "charcoal": Ink(ink: "#34373d", muted: "#5b6976"),
        "sepia": Ink(ink: "#6a4322", muted: "#6a6259"),
        "forest": Ink(ink: "#2a5938", muted: "#4b6d64"),
        "crimson": Ink(ink: "#95202d", muted: "#885665"),
        "plum": Ink(ink: "#5c2a63", muted: "#72628b"),
        "teal": Ink(ink: "#11575d", muted: "#3e6b76"),
        "gold": Ink(ink: "#67480d", muted: "#68644f"),
      ]
    ),
  ]

  /// The paper a letter is on when it names none the widget knows: cream, written in navy, as in the app.
  static let fallback = byTone["cream"]!

  static func sheet(tone: String?) -> Sheet {
    byTone[tone ?? ""] ?? fallback
  }

  static func ink(tone: String?, ink: String?) -> Ink {
    let sheet = sheet(tone: tone)
    return sheet.inks[ink ?? ""] ?? sheet.inks["navy"] ?? Ink(ink: "#1f3a6e", muted: "#77849c")
  }
}

extension Color {
  /// A colour written as `#rrggbb`, as the shared paper colours are.
  init(hex: String) {
    let digits = hex.hasPrefix("#") ? String(hex.dropFirst()) : hex
    let value = UInt32(digits, radix: 16) ?? 0
    self.init(
      .sRGB,
      red: Double((value >> 16) & 0xFF) / 255,
      green: Double((value >> 8) & 0xFF) / 255,
      blue: Double(value & 0xFF) / 255,
      opacity: 1
    )
  }
}
