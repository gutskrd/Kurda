# Core dashboards

Daily dashboards. A scheduled job runs `DashboardService.refreshDay(day)` for
the last few days (UTC) and materializes **counts only** into rollup tables
(`analytics_daily_metrics`, `analytics_retention`, `analytics_learning`) — no
user ids, no PII. Because the numbers are stored,
they stay correct after a user is deleted or anonymized (raw events cascade
away; history remains). All endpoints are admin-only and accept `?from=&to=`
(YYYY-MM-DD; default: last 30 days).

## Hevalo's number

The one number every change is judged by is **week one**: the share of people who started on a day and learned on at
least 3 of their first 7 days (`three_days_week1` over the cohort, under *Learning* below). It counts real learning
rather than opens or downloads, games do not lift it, and it settles a week after someone starts, so a change can be
read within a fortnight. Everything else on these dashboards explains why it moved.

To test a change against it, make an experiment in the console (`/admin/experiments`, two variants at 50/50) and have
the app read the learner's variant from `GET /experiments/:key`. The flag's **Results** button
(`GET /admin/experiments/:key/results`) shows week one per variant, counted from the day each person first saw their
variant and only once that week is over, and says whether the difference to control is clear (a two-sided test at 95%).
It calls nothing until both sides have 200 people a week in. Keep the winner, switch the experiment off, and test the
next idea. Assignment is fixed per account, exposure is logged only for accounts that agreed to analytics, and children
are never counted. Exposures are kept 90 days like every analytics event, so read a test within three months of starting
it.

## Definitions

### Activity — `GET /admin/analytics/activity`
- **DAU** — distinct users the app's heartbeat saw that day (`user_activity_days`).
- **WAU** — distinct active users over the **7-day window ending on that day** (inclusive).
- **MAU** — distinct active users over the **30-day window ending on that day**.

### Retention — `GET /admin/analytics/retention`
For the **cohort** of accounts made on `cohort_day`:
- **D1 / D7 / D30** — the fraction of that cohort the heartbeat saw **exactly N days later**.
- `rate = retained / cohort_size` (0 for an empty cohort).

Cohorts are computed when they mature (on day `cohort_day + N`).

### Learning — `GET /admin/analytics/learning`
Whether new learners come back **to learn**, rather than only to open the app,
worked out from what the server already keeps to run lessons. A **learning day**
is a UTC day with a finished lesson, practice or story (`xp_ledger`, learning
sources only; games do not count). Children's profiles are never counted.

For everyone who started on a day (accounts and phone guests), `cohorts` holds
how many reached each early mark (`analytics_learning`), worked out once the
mark's last day has come:

| Measure | Reached by |
|---|---|
| `first_lesson` | learning on the day they started (day 0) |
| `learned_d1` | learning on day 1 |
| `back_d1_2` | learning on day 1 or 2 |
| `three_days_week1` | learning on at least 3 of days 0–6 |
| `learned_d7` | learning on day 7 |
| `second_week` | learning on any of days 7–13 |
| `learned_d30` | learning on day 30 |

`days` holds each day's totals in `analytics_daily_metrics`:
- `learners` — distinct people with a learning day.
- `repairs` — streaks repaired.
- `reminders_sent`, `reminders_followed` — reminders sent, and how many were
  followed by learning within two hours.
- `freezes_used` — learners who used a streak freeze that day.

The reminder log is kept only about a week, and a streak keeps only the last day
a freeze was used, so these last three are counted only while the day is recent
and then left alone: they start from the day they began to be kept, and a
backfill never writes them for older days.

### Funnels — `GET /admin/analytics/funnel?name=onboarding|lesson`
Ordered event-type sequences; a user **reaches a step** by firing its event that day.
- **onboarding**: `screen_view → lesson_start → lesson_complete`
- **lesson**: `lesson_start → lesson_complete`

Each step reports `users`, `rateFromFirst` (share of the top-of-funnel still
present) and `rateFromPrev` (step-to-step conversion). Step counts are summed
over the selected range. This is a *reach* funnel (did the user do each step in
the window), not a strict per-session ordered funnel — sufficient for the
product-health view; session-scoped funnels are a later refinement.

### Hevalo+ — `GET /admin/analytics/plus`
Which moments lead to the plan page and which lead to a plan, one row per place the page was opened from (`PLUS_FROM`
in @kurda/shared plus.ts, then `page` for anywhere else or an app too old to say), summed over the range from
`analytics_daily_metrics`:
- `views.ios`, `views.android`, `views.web` — `plus.view.<platform>.<from>`: adults who could join and are not members
  opening the page, each at most once a day per place (remembered in Redis for two days under the day, the place and
  the account; nothing about the person reaches the table).
- `starts` — `plus.start.<from>`: store subscriptions redeemed for the first time with access. Renewals, restores,
  repeated receipts and a store's change of plan are not counted.
- `trials` — `plus.trial.<from>`: those starts that began with the free week.

The counts are added as they happen rather than worked out by the rollup, so `refreshDay` leaves them alone. Children,
teens, guests, members and anyone a parent has stopped from buying are never counted.

The admin console shows these as *Week one*, *Learners per day*, *Came back to
learn*, *Reminders and streak help* and *Hevalo+ funnel* on the Analytics page.

## Refresh
- Scheduled: every 3 hours the rollup job recomputes the last 3 days, so today stays current and a missed run heals.
- First start with an empty table: a one-time backfill of 60 days.
- Manual/ops/backfill: `POST /admin/analytics/refresh?day=YYYY-MM-DD` recomputes a specific day (idempotent upsert).

## GDPR
The rollup tables hold only aggregate counts, so **deleted/anonymized users
remain in historical aggregates** while no PII is retained (the edge case in the
issue). Raw `analytics_events` cascade-delete with the user; the already-computed
rollups are unaffected.
