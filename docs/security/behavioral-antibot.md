# Behavioral Bot Detection

XP farms and scripted play distort leaderboards and the economy. This scores
each account's *behavior* for bot-likeness once a day and responds in two
graduated steps: a challenge verdict, and — at high confidence — a flag for a
person, who may reverse the ill-gotten XP through the ledger. Nothing happens to
an account without that person.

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
challenge tier  → GET /antibot/challenge answers required: true
flagged  tier   → GET /admin/antibot/flagged  (the console's Bot flags page)
                 POST /admin/antibot/:id/reverse → confirm + reverse XP
                 POST /admin/antibot/:id/clear   → false positive
```

- **Scoring job:** `bot-scoring` (`jobs/antibot-jobs.ts`) runs `scoreActive()`
  once a day, scoring every account with at least 20 answers in the last week;
  staff can also run it from the console (`POST /admin/antibot/score`). Two
  indexes on when sessions began keep the read to the last week.
- **Challenge:** `requiresChallenge(userId)` reads the latest active verdict.
  No client asks for it yet, so a challenge verdict changes nothing a learner
  sees until the apps present the human check.
- **Reversal (reversible):** confirming a flagged account writes a **compensating
  negative `xp_ledger` entry** (`source = 'bot_reversal'`) and zeroes the balance
  — `users.xp` stays exactly the ledger sum (the append-only invariant holds; the
  `amount > 0` check was relaxed to `amount <> 0` for admin corrections). A
  cleared false positive drops the challenge/flag.
- A **confirmed** bot stays confirmed across re-scores; a **cleared** account
  re-activates only if it scores suspicious again.

## Follow-ups

- Present the human check in the apps when `/antibot/challenge` says so.
- Richer signals from the analytics event stream (#105): per-answer timing
  distributions, session-length patterns.
- Wire `requiresChallenge` into the lesson/practice session-start response so the
  client always knows without a separate call.
- Currency (Zêr) reversal alongside XP for confirmed bots (wallet ledger).
