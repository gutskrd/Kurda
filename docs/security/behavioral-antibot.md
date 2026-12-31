# Behavioral Bot Detection

XP farms and scripted play distort leaderboards and the economy. This scores
each account's *behavior* for bot-likeness once a day and responds in two
graduated steps: a short human check before the account's next lesson, and — at
high confidence — a flag for a person, who may reverse the ill-gotten XP through
the ledger. Beyond that check, nothing happens to an account without that person.

## Signals → score

`antibot/signals.ts` derives 0..1 anomaly levels from concrete aggregates
(deterministic, unit-tested); `antibot/scoring.ts` (the pure core) weights them.

| Signal | Weight | Source |
| --- | --- | --- |
| pacing (impossibly fast answers) | 0.30 | answers under 300 ms after the one before |
| timing (machine speed) | 0.30 | answers under 800 ms after the one before, the impossible ones included |
| uptime (24/7 activity) | 0.25 | distinct active hours from `xp_ledger` |
| device (accounts per fingerprint) | 0.15 | `risk_decisions.device_hash` (#296) |

The answer signals come from the times the server received each lesson and
review answer (`session_answers`, `practice_answers`) over the last 7 days: each
answer is timed against the one before it in the same session, so a long pause
between sessions never counts. Lessons done offline are left out, because their
answers arrive together when the phone reconnects. 800 ms is below the time a
person needs to read a prompt and press an answer; 300 ms is below a person’s
reaction time. The network round-trip signal is not measured yet and counts
zero. The old `cheat_stats` table (#058) was never written and is not read.

`score ≥ 0.4` → **challenge**; `score ≥ 0.6` → **flagged**. Behavioral signals
need a minimum sample (20 answered questions) before they count. The device
weight (0.15) is **below the challenge threshold by design**, so a shared
classroom device — many legitimate accounts on one fingerprint — can never flag
anyone on its own; it only tips borderline cases.

## Lifecycle

```
bot-scoring job → scoreActive() → bot_scores (per user: score, tier, signals, status='active')
challenge tier  → lesson, practice, restart and offline-download starts answer 403 HUMAN_CHECK_REQUIRED
                 GET  /antibot/challenge answers required: true
                 POST /antibot/challenge {captchaToken} → passed: the check is lifted
flagged  tier   → GET /admin/antibot/flagged  (the console's Bot flags page)
                 POST /admin/antibot/:id/reverse → confirm + reverse XP
                 POST /admin/antibot/:id/clear   → false positive
```

- **Scoring job:** `bot-scoring` (`jobs/antibot-jobs.ts`) runs `scoreActive()`
  once a day, scoring every account with at least 20 answers in the last week;
  staff can also run it from the console (`POST /admin/antibot/score`). Two
  indexes on when sessions began keep the read to the last week.
- **Challenge:** `requiresChallenge(userId)` reads the latest active verdict.
  `humanCheckGate` (`antibot/human-check.ts`) refuses new lesson, practice,
  restart and offline-download starts with `HUMAN_CHECK_REQUIRED` while it holds;
  answers already given, and offline answers being sent in, are never held up.
  Child profiles are exempt. The web and phone clients meet the refusal with a
  sheet that runs the same human check as sign-up (action `lesson`), posts the
  token to `POST /antibot/challenge` and sends the refused request again; closing
  the sheet leaves the refusal in place with its own message. A passed check
  clears `challenge` until the next daily scoring decides again, so an account
  sees it at most once a day. Without a check secret (development and tests) the
  pass route accepts an empty body.
- **Reversal (reversible):** confirming a flagged account writes a **compensating
  negative `xp_ledger` entry** (`source = 'bot_reversal'`) and zeroes the balance
  — `users.xp` stays exactly the ledger sum (the append-only invariant holds; the
  `amount > 0` check was relaxed to `amount <> 0` for admin corrections). A
  cleared false positive drops the challenge/flag.
- A **confirmed** bot stays confirmed across re-scores; a **cleared** account
  re-activates only if it scores suspicious again.

## Follow-ups

- Richer signals from the analytics event stream (#105): per-answer timing
  distributions, session-length patterns.
- Currency (Zêr) reversal alongside XP for confirmed bots (wallet ledger).
