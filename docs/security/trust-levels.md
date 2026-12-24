# New-Account Trust Levels & Spam Auto-Moderation

New and suspicious accounts are throttled automatically so spam and bots are
contained without adding friction for established, genuine users. Limits **lift
on their own** as an account ages, verifies, and behaves.

## Trust levels (`trust/levels.ts`, pure)

`getTrustLevel(facts)` is computed **per request** (no cached authority) from
account facts:

| Level | Reached when |
| --- | --- |
| `new` | default — unverified, brand-new, or any confirmed violation on record |
| `basic` | email-verified **and** ≥ 1 hour old |
| `established` | email-verified **and** ≥ 7 days old (≥ 1 day if phone-verified) |

A confirmed violation (a mute/ban in `admin_actions`, including auto-actions)
holds the account at `new` until it is earned back.

## Per-level velocity caps (`VELOCITY_CAPS`, per hour)

| Action | new | basic | established |
| --- | --- | --- | --- |
| message | 20 | 100 | 500 |
| group_create | 1 | 5 | 20 |
| comment | 15 | 60 | 300 |
| upload | 12 | 30 | 100 |
| post | 2 | 10 | 50 |
| roj | 6 | 15 | 40 |

Enforced at the **write-path route** (`TrustService.checkAction` → 429 with a
clear reason, then `recordAction` on success). Route-level so the auth boundary
owns it, exactly like the #010 limiter — service methods are unaffected.

## Spam auto-moderation (`trust/spam.ts`, pure)

`evaluateSpam({ repeatCount, burstCount })` maps duplicate/burst signals to a
graduated response, applied by `TrustService.assessContent` **before the message
lands**:

| Response | Trigger (identical repeats / burst) | Effect |
| --- | --- | --- |
| `allow` | — | proceed |
| `throttle` | 3 repeats / 10 in burst | message rejected, no penalty |
| `mute` | 5 repeats | `users.muted_until` (1h) + queued for review |
| `suspend` | 8 repeats / 30 in burst | ban (1d) + **sessions revoked** (token_version) + queued |

Every automated mute/suspend is written to `admin_actions` with **`admin_id`
NULL** (a system action), so it is visible in the user's moderation history and
**reversible** by a moderator (#101) — and audited (#104).

## Where it applies

- **message**: private chat (`chat/routes.ts`), group chat (`groups/chat-routes.ts`) and what players write in online
  games (`mp/free-text.ts`), each with the duplicate and burst check.
- **comment**: comments on pictures and on written posts, with the same check.
- **post**: every new post, through `trust/post-gate.ts`, with the same check.
- **roj**: every new Roj, through `roj/gate.ts`. A Rûbirû takes two uploads, so `upload` allows at least two for each.
- **group_create**: `POST /groups`.
- `GET /me/trust` answers the caller's own level and caps.

Uploads are held by their own limits rather than by the `upload` cap: how many an account may send an hour
(`MEDIA_*_UPLOAD_RATE_MAX`, counted apart for posts, Roj and faces) and how many new pictures it may have checked a day
(`moderation/image-moderation-service.ts`).

An automatic mute or suspension is an ordinary sanction with an automatic origin, so the console lists it, the person is
told why and can appeal, and a moderator can lift it.
