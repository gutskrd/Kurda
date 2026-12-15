# Rest days and planned breaks

A learner may keep one weekly rest day and plan breaks ahead, so a streak waits
through a planned day off instead of costing a freeze or breaking. The rules are
in `shared/src/streak-holds.ts`; the server keeps them in `streak_holds` and
serves them in GET /me/today as `holds` (`api/src/streaks/holds.ts`); the apps
show them in the day sheet (`web/src/daily/RestDays.tsx`,
`mobile/src/daily/RestDays.tsx`).

## The rules
| Rule | Value | Why |
|---|---|---|
| Rest day | one weekday, or none | A habit with a planned day off lasts longer than one that demands every day. |
| A changed rest day | starts tomorrow, or a week after the last rest day if later | No seven days ever hold two rest days. |
| Break length | 1 to 30 days | Long enough for Ramadan, travel or exams. |
| Break start | tomorrow at the earliest, at most 90 days ahead | Planned ahead, so it can never rescue a day already missed. |
| Breaks per year | 60 days within any 365 | A streak still means days learned. |
| Breaks at once | one going on past today | A break ending today does not stop the next being planned. |

No reason for a break is asked or kept. Every day is the learner's own calendar
day in their time zone, and rules are kept as history (`starts_on`, `ends_on`),
so a past day is read against the rule that held then.

## What a held day does
- The streak waits: the day is not missed and no freeze is spent.
- Learning on it still counts, and the streak grows as on any day.
- No streak reminder is sent on it, and the last-chance reminder does not count
  it as a day away (`api/src/notifications/streak-reminder.ts`).
- A run that breaks later counts held days after its last lesson as part of it,
  so a restore brings back the whole run.

## In the apps
The day sheet shows a row, "Rest day and breaks", with the next rest day or the
break planned, wherever a day count is shown (not where Home counts only this
week's learned days). It opens a step of the same sheet:

- A chooser of the seven weekdays and None. The answer says when the next rest
  day is and that the streak waits on it.
- A month calendar for a break: tap the first day, then the last; a band joins
  them, mirrored in right-to-left languages. Days that cannot be picked are
  dimmed. Plan sends it; a planned or running break can be ended from the same
  place.
- The week rows (day sheet, Home, the streak moment and the weekly recap) show a
  moon on a rest day or a day of a break, and read out how many were set aside.

Kurdish dates use the app's own month and weekday names where the device has no
Kurdish date names.

## API
| Route | Body | Answer |
|---|---|---|
| PUT /me/streak/rest-day | `{ weekday: 0–6 \| null }` | `{ holds }` |
| POST /me/streak/break | `{ from, until }` as 'YYYY-MM-DD' | `{ holds }`, or 409 BREAK_REFUSED with `details.reason` |
| DELETE /me/streak/break | — | `{ holds }`; a break under way ends today, a planned one is dropped |

The refusal reasons are `order`, `too_soon`, `too_far`, `too_long`, `overlap`
and `year`; each has its own line in the apps. The rules are part of the
learner's data export.
