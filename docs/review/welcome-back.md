# Welcome back after time away

A learner coming back after a gap is met on Home by a card that fits how long
they were gone, with a short warm-up of things they know as the one main button
(`shared/src/welcome-back.ts`, served by `api/src/streaks/welcome-back.ts` as
GET /me/welcome-back, shown by `web/src/home/WelcomeBack.tsx` and
`mobile/src/home/WelcomeBack.tsx`).

## Days missed and tiers
Days missed are the whole calendar days between the last learning day and today,
in the learner's zone: someone who learned yesterday has missed none.

| Days missed | Tier | What Home shows |
|---|---|---|
| 1–2 | kept | No card. If a freeze kept the streak, a note says so once. |
| 3–7 | warm | Nothing was lost; a short warm-up of well-known items. |
| 8–30 | built | Also what they built: days learned, lessons done, best streak, garden. |
| 31–90 | memories | Also where they began: the day, the first lesson, the first story read. |
| 91+ | fresh | A gentler title, and a first step to check their road still fits. |

From a week away the card also offers to pick or change when they learn, which
opens the road sheet in Learn. The thresholds are starting points to test, not
measured ones.

## The warm-up
A review session (practice mode `warmup`) of 6, 8 or 10 items by tier. Half are
the learner's best-known items (longest interval, then easiest), so the first
answers are right; the rest are spread across every unit reached, most recent
units first, so a long absence shows where they stand without a placement test.
Speaking items are left out. It never holds the whole backlog.

## What it never does
No gift or bonus for coming back, no countdown, and nothing about what was
missed. The card can be put away for this absence with ✕, and it goes by itself
once the learner finishes something today. A streak that can still be won back
is pointed at the day sheet, where the offer already lives.

## Reach-out
Reminders while away stay as they are (`api/src/notifications/streak-reminder.ts`):
an adult hears a gentle line a day for a week, one note that the reminders stop,
then that their place is saved at two weeks and at a month, then nothing. Anyone
not known to be an adult hears nothing after a lapse and gets only the card.

## Last week, on the week's first days
A learner who learned at least once last week sees a small look back on Home
during the first three days of their week (`shared/src/week-recap.ts`, served
by `api/src/streaks/week-recap.ts` as GET /me/week-recap, shown by
`web/src/home/WeekRecap.tsx` and `mobile/src/home/WeekRecap.tsx`). It holds the
seven days as learned, kept by a freeze or empty; a headline by days learned
(every day, five or more, three or more, fewer, or a first week); and up to
four honest counts above zero: lessons, XP, stories read, practice sessions,
words saved and new things in the garden. A lesson milestone crossed that week
and last week's league result add one line each; the place in a group shows
only for someone known to be an adult.

It waits while the welcome-back card is due, for someone new, and when the day
is not on Home. It is asked for once a week, offers no button that repeats the
day's lesson, and can be put away until next week with ✕ (kept on the device,
with Undo).
