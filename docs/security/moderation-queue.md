# Unified Moderation Queue

One severity-sorted queue for **every** moderation source, with claim-locking,
one-click resolutions, and an SLA metric. It is where the automated tiers
(#293 text, #294 image) and the human/system flags (#086 chat reports, #058
anti-cheat) converge for a moderator.

## Sources → cases

`ModerationQueueService.sync()` ingests open items from each source into
`moderation_cases` (idempotent via `UNIQUE (source, source_ref)`), normalizing
them to a common shape with a severity score:

| Source | Table | Severity |
| --- | --- | --- |
| `image_flag` | `image_scans` (pending) | CSAM `hard_block` 100 · `auto_block` 90 · `gate` 70 · else 50 |
| `anti_cheat` | `cheat_reviews` (unreviewed) | shadow-flagged 90 · else 60 |
| `text_flag` | `moderation_flags` (pending) | `auto_block` 85 · `auto_hide` 70 · else 50 |
| `chat_report` | `chat_reports` (open) | 50 (user-submitted) |

Each case carries the subject user (where applicable) and an `evidence` blob
(the reported message + context, the timing evidence, the classifier scores,
the media key).

## Workflow

```
GET  /admin/moderation/queue            → sync() then severity-sorted cases
POST /admin/moderation/cases/:id/claim  → claim-lock (first moderator wins)
POST /admin/moderation/cases/:id/resolve { resolution: dismiss|warn|mute|ban }
GET  /admin/moderation/sla              → median time-to-resolution
```

- **Claim-locking:** `claim` only succeeds on an `open` case; a second moderator
  gets `409 ALREADY_CLAIMED`.
- **One-click resolve:** applies the action to the subject (`warn` / `mute` 24h /
  `ban` — mirrors the #101 moderation writes, recorded in `admin_actions`),
  **closes the underlying source row** so it never re-enters the queue, and marks
  the case resolved. `dismiss` closes without actioning the user.
- **SLA:** `percentile_cont(0.5)` over `resolved_at − created_at` across resolved
  cases (median seconds + count).

All admin-guarded (`requireRoles('admin')`).

## What a decision is weighed with

Whatever is needed to decide stands on the page where it is decided:

- **What was reported**, as it was at that moment: the words, the paper, the pictures and the recording. Pictures and
  recordings are fetched only on a press, through the API with the moderator's session, and each look is on the audit log.
- **Who it is about**: their picture (`GET /admin/users/:id/photo`, on a press, audited), name, bio, age group and how old
  the account is.
- **Their record** (`moderation/record.ts`): how often they were reported and by how many people, how many of those
  reports led to action or broke no rule, and how often they were warned, had something taken down, were muted and were
  banned, with how long it really lasted. A mute lifted early counts until it was lifted. A ban still waiting for a
  second admin does not count. The case being decided is never part of "before".

The queue, the case, the picture checks, the appeals and the person's own page all carry the same record. It is one
statement for a whole page of people, on the indexes the reports and sanctions already have. It needs
`moderation.act`, as every other part of the case does.

## Notes / follow-ups

- The queue is the review surface the automated tiers promised: resolving a
  `text_flag` / `image_flag` here writes back the flag's `status` (actioned /
  reversed), and reversing an image flag re-clears it for serving.
- Assignment is single-claim today; round-robin / re-assignment and per-moderator
  workload are follow-ups.
- The admin web UI (React/Vite) renders this API — this issue delivers the
  server queue + actions.
