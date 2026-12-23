# Accessibility checklist

Run through this when adding or reviewing a mobile screen. The goal is that
every primary flow is fully operable with VoiceOver and TalkBack, scales with
Dynamic Type, respects Reduce Motion, Reduce Transparency and Increase Contrast,
and meets WCAG AA contrast in light **and** dark.

## What the law asks

Since 28 June 2025 the European Accessibility Act covers shops and services sold
online, apps included; in the Netherlands the consumer authority (ACM) checks it.
A business that only offers services is exempt while it has fewer than ten people
and a yearly turnover or balance sheet of at most €2 million, as a one-person
business like Zagrosian does. Hevalo is held to this checklist all the same, and
members can write about a barrier to the address on the About page.

Before the business passes either line: have both apps tested against WCAG 2.1 AA
by someone from outside, and publish a page saying how Hevalo meets it and where
to report a barrier.

## VoiceOver / labels
- [ ] Every tappable control is a `Pressable`/button with `accessibilityRole="button"`.
- [ ] **Icon-only** controls (no visible text) have an `accessibilityLabel`
      describing the action, e.g. `"Decline friend request from sara"`, not "✕".
- [ ] Labels include state where it matters (`"Notifications, 3 unread"`).
- [ ] Selection state uses `accessibilityState={{ selected }}` (tabs, segmented,
      pickers) so it isn't conveyed by colour alone.
- [ ] Decorative-only images/icons are not focusable (no label needed).
- [ ] Focus order reads top-to-bottom, left-to-right (matches layout order).

## Colour & contrast
- [ ] Text meets **AA 4.5:1** (secondary text included; large text and
      controls 3:1) on its surface, in both schemes. The palette itself is
      guarded by `palette.contrast.test.ts`; re-run it after any palette change.
- [ ] Colours come from `useTheme().colors`, never from `PALETTES` or a
      literal, so Increase Contrast reaches them: under that setting secondary
      text is held to 7:1 and hairlines, field edges and tracks are drawn in the
      page's ink (`theme/heightened.ts`).
- [ ] State is **never colour-only**: pair it with text/icon (e.g. Peyvok tiles
      announce `"s, correct"`; the tab bar shows the active label, not just a hue).

## Dynamic Type
- [ ] Text uses the type tokens (`typography.sizes.*`); avoid hard-coded heights
      on text containers so they can grow.
- [ ] Verify the largest accessibility size doesn't clip or overlap.
      (`a11y/dynamicType.ts` + `useFontScale` help components react to scale.)

## Reduce Motion and Reduce Transparency
- [ ] Every decorative animation is gated by `useReducedMotion()` and snaps to
      its end state when reduce-motion is on (breathing icons, the tab-bar
      highlight slide, board/shake animations all do this); a sheet or page
      fades in rather than sliding (`useModalSlide`).
- [ ] Glass is drawn solid under Reduce Transparency (`useReduceTransparency`).

## Touch targets
- [ ] Interactive targets are drawn ≥ 44×44 pt and answer over ≥ 48×48 pt. The app's
      `Pressable` extends a small control from the size its style states; see
      `a11y/a11y.ts` (`reachSlop`, `MIN_REACH`) and `theme/Pressable.tsx` (`ReachGroup`).

## Helpers in this repo
- `a11y/contrast.ts` — `contrastRatio`, `checkContrast`, `AA_NORMAL`/`AA_LARGE`.
- `a11y/ensureContrast.ts` — nudge a colour until it passes.
- `a11y/useReducedMotion.ts`, `a11y/useMotionAlive.ts` — motion gating.
- `a11y/useReduceTransparency.ts` — solid glass.
- `a11y/useIncreasedContrast.ts`, `theme/heightened.ts` — the stronger palette.
- `a11y/useScreenReader.ts` — whether VoiceOver or TalkBack is on.
- `a11y/dynamicType.ts`, `a11y/useFontScale.ts` — font-scale support.

## Manual pass
The full on-device VoiceOver, TalkBack and largest-Dynamic-Type sweep of every
screen is a manual QA pass.
