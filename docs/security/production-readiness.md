# Hevalo — Production Security & Readiness

This document is the single reference for Hevalo's security architecture and its
mapping to the production requirements checklist. It is kept in sync with the
implementation; when a control changes, update the relevant section here.

**Scope note.** `Demo-Hevalo/` is a static HTML/CSS/JS marketing prototype with
no backend, auth, or database. It is a product/design/content reference only and
must **never** be used as a security reference or have code copied from it.

**Guiding principle.** Never trust the client. Validate input. Authenticate
identity. Authorize every protected operation. Minimize data exposure. Protect
secrets. Limit resources. Log important security events. Fail safely.

---

## 1. Authentication (`api/src/auth/`)

- Passwords hashed with **argon2id** (OWASP params); login is timing-equalized so
  latency never reveals whether an account exists.
- **Refresh-token rotation** with reuse/theft detection: presenting a rotated
  token revokes the whole family. One exception keeps people signed in on weak
  connections: when the answer was lost on its way, the session's own device
  (and key, where it has one) may present the last token again while the one
  made for it is unused. That one is then retired, and presenting it later
  revokes the family. Console sessions have no such exception.
- **Sessions bound to their device**: a session keeps the keyed hash of the
  `X-Device-Id` it was opened with. Its refresh token presented from any other
  device ends the session, logs `session.moved` and emails the owner
  (`session-ended`, once a day at most); presented with no device id it is
  refused and the session is kept. A copied refresh token is useless without
  the install it was issued to.
- **Progressive lockout** (per account + per IP) before any password work.
- **Risk scoring** on signup/login (per-device/IP caps, graceful degradation).
- **Captcha** (Turnstile) + disposable-email blocking on signup. A pass counts
  only when Turnstile says it was solved on Hevalo's own site (`APP_BASE_URL`
  and its subdomains, or a `CORS_ORIGINS` host), so a look-alike site relaying
  sign-ins cannot pass it.
- **Email ownership** proven by a 6-digit code (hashed, user-bound, TTL + attempt
  cap); a hard gate blocks the app until verified. Legacy link flow retained.
- **OAuth** (Google + Apple) verified against provider JWKS with an audience
  allowlist (`GOOGLE_CLIENT_IDS` / `APPLE_CLIENT_IDS`).
- Access tokens are short-lived JWTs signed with `JWT_SECRET` (**required in
  production**, min 32 chars); `token_version` bump = forced logout everywhere.

There is one authentication system. Do not add a second.

## 2. Authorization (`api/src/plugins/auth.ts`, `api/src/admin/`)

Enforced **server-side** and centrally. The `onRequest` hook resolves the caller
to `req.user = { id, roles, familyId }` from a verified bearer token; guards are
applied per route:

- `requireAuth` — logged-in, active (non-deleted/banned) user.
- `requireRoles(...roles)` — function-level authorization.
- `requireAdmin(totp, ...roles)` — admin role **plus a confirmed TOTP (MFA)**.
  A session's code holds for 12 hours and only in the neighbourhood it was
  entered in (the IPv4 /24 or IPv6 /56): a console session key used from
  anywhere else must pass the code again.

Object-level authorization (BOLA/IDOR) is enforced in each handler by scoping
queries to `req.user.id` (e.g. PATCH/DELETE `/me` act only on the caller; resource
reads verify ownership). Knowing an ID never implies access.

**Never** rely on the client to hide a control — the backend independently
rejects unauthorized calls (guest → ranked, normal user → admin, user A → user B).

## 3. Guest state

Authentication state is derived only from the verified session/token, never from
a client-supplied `isGuest` flag or request body. A guest cannot escalate by
editing local storage, cookies, headers, or payloads — the server decides.

## 4. Input validation & mass-assignment (`zod` + startup guard)

- Every route declares a `zod` schema; a startup guard refuses to
  boot if a route lacks `schema.body` (or an explicit `config.skipValidation` for
  genuinely bodyless/raw endpoints). Type/format/length/range/enum enforced.
- **No mass assignment**: mutation endpoints use explicit field allowlists.
  Sensitive properties (roles, XP, Zêr, verification/premium status, ownership)
  are changed only through dedicated server-side logic, never client-set.

## 5. Economy integrity — XP, Zêr, game results (`append-only ledgers`)

- The client never declares rewards. XP/Zêr are written through **append-only
  ledgers** keyed by `(source, ref_id)` for **idempotency** — replays, duplicate
  claims, and concurrent double-awards collapse to a single credit.
- Ranked/game results are validated against trusted server state; scores and
  winners are not taken on the client's word.
- Concurrency is handled with DB transactions, atomic updates, and unique
  constraints — two simultaneous requests cannot duplicate a reward.

## 6. SQL injection

All database access uses **parameterized `pg` queries** (`$1` placeholders) — no
string concatenation of user input. Dynamic identifiers (sort/filter columns) use
allowlists. Applies to users, search, chat, games, rankings, admin tools, and
pagination alike.

## 7. Rate limiting (`api/src/ratelimit/`)

**Per-route** limits keyed by IP and/or account (not one global limit), sized to
endpoint risk/cost: login, register, password reset, email/code verification,
username changes, OAuth, and other sensitive endpoints each have their own budget.
Progressive lockout backs the auth flow.

Those IP-keyed budgets are only as good as `req.ip`, which behind a proxy has to
be derived from X-Forwarded-For — see `TRUST_PROXY` in DEPLOY.md. Set wrong, every
per-IP limit collapses onto the proxy's address and becomes one shared budget for
the whole internet. Behind Render the proxy in front is Cloudflare, and the client
is read past its edge from Cloudflare's own headers
([network-identity.md](network-identity.md)); an IPv6 caller is limited by its /64.

## 8. Data exposure & error handling

- Responses are explicit DTOs — password hashes, tokens, private email, and
  internal/moderation fields are never serialized to clients. Public profiles omit
  private data.
- Errors return a safe envelope with a `requestId`; stack traces, SQL, paths, and
  internal details never reach clients (they go to server logs only).
- No account enumeration: signup/username/reset use uniform "unavailable"/"sent"
  responses.

## 9. Output / XSS

The API returns JSON only. User-generated content (usernames, posts, comments,
chat) is stored raw and escaped at render time by the clients; any server-side
HTML handling uses a sanitizer allowlist. Usernames additionally reject control
characters and Unicode confusables (`shared/src/username.ts`, the rule and its
reserved names), and the format is DB-enforced (see §11).

## 10. Transport, CORS & security headers

- **Security headers** on every response (`plugins/security-headers.ts`): HSTS
  (2y, includeSubDomains), `Content-Security-Policy: default-src 'none';
  frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options:
  nosniff`, `Referrer-Policy: no-referrer`, `Cross-Origin-Resource-Policy:
  cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- **CORS** (`plugins/cors.ts`): an explicit `CORS_ORIGINS` allowlist — never a
  wildcard for credentialed requests. Native apps send no Origin and are
  unaffected. Set production origins (e.g. the web app's domain) via config.
- Production is HTTPS-only; do not ship config pointing clients at HTTP APIs.

## 11. Database integrity (`api/migrations/`)

- `citext` columns for **case-insensitive** email/username uniqueness; **partial
  unique indexes** (`WHERE deleted_at IS NULL`) make uniqueness race-safe across
  concurrent claims. Usernames are stored lowercase and also carry a `CHECK`
  format constraint (lowercase letters incl. Kurdish ones, digits, `_` and `.`)
  and a 30-day change cooldown.
- Foreign keys, unique constraints, and idempotency keys enforce invariants at the
  database — not only in the app.

## 12. File uploads (`api/src/media/`)

Uploads go **through the server**; no client is ever given a way to write to the
bucket. Bytes are read, the real type is taken from the magic bytes (never the
declared content type or the filename), and only then stored, under a key that is
a hash of the stored bytes with a prefix the route chooses rather than the caller.
Size caps, a storage ceiling, an operation ceiling and per-user rate limits all
apply on the way in.

- **Pictures** are decoded (first frame only, within a pixel and a time limit, and
  only when the decoder agrees with the sniffed format) and re-encoded to WebP or
  PNG with no metadata, which is what makes a polyglot harmless: nothing of the
  original file survives. An image must clear moderation before its row is
  confirmed and the object becomes servable.
- **Recordings** are stored as sent, so their container is read end to end
  (`audioCheck.ts`): every byte must belong to it, every track must be sound, the
  length must be within `MEDIA_AUDIO_MAX_SECONDS`, and text that marks a page or a
  script is refused. Tags, cover art, attachments, padding and media bytes no
  sample uses are blanked in place; MP3 tags are dropped and a WAV is rewritten as
  its format and samples alone.
- Objects are written with the content type the server decided. The media host
  should also send `X-Content-Type-Options: nosniff`, which object storage cannot
  set per object; that header belongs in the CDN's response rules.

## 13. Privacy & GDPR (`api/src/gdpr/`)

Data-export and anonymize/delete flows with a deletion grace period; versioned
consent; iOS privacy manifests. Public and private data are separated so one user
cannot retrieve another's private fields.

## 14. Async, scalability & observability

- Expensive work (email, push, GDPR export, media cleanup) runs on the **BullMQ**
  worker, never synchronously in the request path.
- Postgres connection pooling; Redis for rate limits/caching/queues; **partitioned
  hot tables** (`notifications`, `rhyme_games`) via an in-repo `ensure_partitions()`
  lifecycle; pagination on list endpoints.
- Observability: structured `pino` logs with request IDs, `prom-client` metrics,
  an optional error-tracking hook that is not switched on in production, and
  audit routes for admin actions. Secrets are never logged.

## 15. Secrets

`api/src/config/env.ts` is the **only** module permitted to read `process.env`
(enforced by lint). Secrets come from the environment, never from source, never
from frontend bundles (`EXPO_PUBLIC_*` values are public by definition and hold no
secrets). No `.env` has ever been committed (verified in git history). `.env.example`
and the compose `${VAR:-…}` placeholders hold non-secret defaults only.

---

## 16. Database least privilege — IMPLEMENTED

The runtime application connects as **`kurda_app`**, a role with **DML only**
(`SELECT/INSERT/UPDATE/DELETE`), plus `USAGE,SELECT` on sequences and `EXECUTE`
on functions. It has **no** `CREATE/DROP/ALTER`, no role management, and no
superuser. Administrative ownership stays with the `postgres` role, which the
**migrate** service uses (DDL/owner). The two are separate.

- Role + grants: `docker/postgres-init/10-app-role.sql` (runs once, as superuser,
  before migrations). `ALTER DEFAULT PRIVILEGES FOR ROLE postgres` makes every
  object migrations create afterwards — and every runtime partition — auto-grant
  DML to `kurda_app`, so no re-grant step is needed.
- Partition maintenance keeps working because `ensure_partitions()` is
  `SECURITY DEFINER` with a pinned `search_path` (migration `1751000087000`): it
  runs the `CREATE TABLE` as its owner while `kurda_app` only needs `EXECUTE`.
- Compose wiring: `api`/`worker` use `${APP_DATABASE_URL:-…kurda_app…}`; `migrate`
  uses the superuser. Override `APP_DATABASE_URL` in production with a real
  app-role URL whose password comes from secrets management.

**Verified** (`docker compose down -v && up`, then `psql` as `kurda_app`):

| Operation | Result |
|---|---|
| read users / partitioned tables, transactions, register+`/me` (real writes) | **allowed** |
| `SELECT ensure_partitions(...)` | **allowed** (runs as owner) |
| `CREATE TABLE` / `DROP TABLE` / `ALTER TABLE` | denied (`permission denied` / `must be owner`) |
| `CREATE ROLE` / `ALTER ROLE … SUPERUSER` / alter another role | denied |
| `TRUNCATE`, `CREATE EXTENSION`, `COPY … TO file` | denied |
| `SELECT rolpassword FROM pg_authid` | denied |

---

## 17. Admin SPA security headers — IMPLEMENTED

The admin panel (`admin.hevalo.app`, Cloudflare Pages) ships a locked-down CSP
and companion headers as an **HTTP response header** via `admin/public/_headers`
(Vite copies it to the build root; Pages serves it) — not a `<meta>` tag, so
`frame-ancestors` works and dev HMR is unaffected.

Policy (validated by loading the production build under it — renders clean, zero
CSP violations): `default-src 'none'`; `script-src/style-src/connect-src/font-src
'self'`; `img-src 'self' data:`; `base-uri/form-action 'self'`; `frame-ancestors
'none'`; `object-src 'none'`; `upgrade-insecure-requests`. Plus `X-Frame-Options:
DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, HSTS
(2y, preload), a locked `Permissions-Policy`, and `COOP/CORP: same-origin`.

It is maximally strict because the admin is self-contained: it loads only its own
hashed `/assets/*.js` + `/assets/*.css`, uses React inline styles (CSSOM, so no
`'unsafe-inline'` needed), renders no external images/fonts, and calls the API
over same-origin relative paths. If the admin is ever pointed at a cross-origin
API add that origin to `connect-src`; if it renders R2 media add that host to
`img-src`.

---

## Residual gaps & remediation

_None blocking._ Remaining is a product decision, not a vulnerability:

- `state()` on wordle/rhyme returns opponent **progress** (not their letters) to a
  non-participant with the match id — decide whether spectating is intended; scope
  it to participants if not.

### Least-privilege role — the applied SQL (see `docker/postgres-init/10-app-role.sql`)

```sql
-- 1) Make partition creation run as the function owner, not the caller.
--    (Applied via migration; SET search_path pins it against hijacking.)
CREATE OR REPLACE FUNCTION ensure_partitions(tbl regclass, months_ahead int DEFAULT 3, retain_months int DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$ /* … existing body … */ $$;

-- 2) A least-privilege application role (DML only; no DDL/superuser).
CREATE ROLE kurda_app LOGIN PASSWORD '<from env/secrets>';
GRANT CONNECT ON DATABASE kurda TO kurda_app;
GRANT USAGE ON SCHEMA public TO kurda_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO kurda_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO kurda_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO kurda_app;
-- future migrator-created objects auto-grant to the app role:
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO kurda_app;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO kurda_app;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  GRANT EXECUTE ON FUNCTIONS TO kurda_app;
```

The **migrate** service keeps a DDL-capable role; **api** and **worker** connect
as `kurda_app`.

---

## Scalability findings

Reviewed the hot read paths (leaderboards, rankings, chat, notifications, game
results). The architecture scales without rework: pooling, Redis caching of
boards, BullMQ for expensive/async work, `notifications`/`rhyme_games`
partitioned, list endpoints paginated, `player_ratings(rating)` indexed for the
rating board, and per-user `xp_ledger(user_id, created_at)` for profile totals.
No client-declared rewards; XP/Zêr via idempotent append-only ledgers.

**Acted on — weekly XP-leaderboard index** (migration `1751000088000`). The
weekly board rebuild aggregates `xp_ledger` filtered by `created_at >= weekStart`,
but the only index led with `user_id`, forcing a `Seq Scan` over the entire
append-only ledger each rebuild. Added a partial index
`xp_ledger (created_at) WHERE amount > 0`. Validated with `EXPLAIN (ANALYZE,
BUFFERS)` on a 50k-row bench: `Seq Scan` (cost 1568, 9.2 ms, 568 buffers) →
`Bitmap Index Scan` (cost 907, 3.1 ms); the margin grows with total ledger size
(seq scan tracks all rows; index scan tracks only the week's). Write cost: one
partial single-column index on a high-write table; the `amount > 0` predicate
limits it to credits. Board results are Redis-cached, so this runs on periodic
rebuilds, not per request.

**Watch (no action needed yet).** High-write tables — `xp_ledger`, game results,
chat, notifications — are append-only/partitioned and currently well within
limits. Scaling path if volume grows: a maintained per-user XP rollup for
all-time boards, and partitioning `xp_ledger` by month (the `ensure_partitions()`
lifecycle already exists). Do not pre-partition an empty table.

---

## Adversarial audit results (live, against the running API)

A black-box pass driving real requests at the running backend with two attacker
accounts. Every attempt below was **rejected server-side**; findings are
classified by realistic impact.

| Attack | Result |
|---|---|
| No / malformed / signature-tampered / `alg=none` token → `/me` | **401** (JWT forgery blocked) |
| Normal user → `POST /admin/users/:id/wallet` (grant Zêr), valid body | **403 FORBIDDEN** — authz runs after validation; no credit written |
| Normal user → `GET /admin/users/:id` | **403** |
| `PATCH /me` with `{xp, roles, isAdmin, emailVerified, zer}` | **200, extras stripped** — DB verified `xp=0, roles=[], email_verified_at=null` (no mass assignment) |
| `GET /users/:id` (another user) | public DTO only — **no email/hash**; blocked users → 404 |
| Guest (no token) → ranked/matchmaking | **401** — no server-side `isGuest` flag to flip |
| Ranked 1v1 result forgery | not possible — client sends only a choice index; server computes `correct` vs the server-held answer, scores with server-recorded timing, blocks double/late answers, awards rating/XP server-side (`engine.ts`); anti-cheat shadow-flagging + idempotent `(source,ref_id)` XP ledger |
| BOLA on `/wordle|rhyme/*/results` | **fixed** (participant-scoped, PR #502) — regression tests assert an outsider gets null |
| Malformed UUID in `:id` | **400** (not 500) |
| Stored XSS via `bio` | **sanitized server-side** (`<script>`/`<img onerror>` stripped) |
| Unbounded pagination (`limit=999999` / negative) | **clamped** (`Math.min(limit, 50)`; list schemas `.max(100/200)`) |
| SQL injection via id/search | parameterized `pg` + UUID validation — no injection |

**Severity summary:** Critical 0 · High 0 (the one BOLA was fixed) · Medium 0 ·
Low/Informational: `state()` shows opponent *progress* (not letters) to
non-participants (product decision on spectating). The admin SPA CSP is now
implemented (§17).

Regression tests added/confirmed: BOLA game-results (PR #502), mass-assignment
(`profile.integration.test.ts`), admin-bypass 403 (`admin.integration.test.ts`),
XP idempotency (`rhyme-match.integration.test.ts`).

---

## Production deployment hardening checklist

Two lists: what the **repository already enforces automatically**, and what **you
must configure by hand in the production provider** (the repo cannot see live
managed infrastructure, so those are never auto-verified).

### A. Enforced automatically at boot (`config/env.ts`, verified by tests)

When `NODE_ENV=production`, `loadConfig()` **fails closed** (the process refuses to
start) if:

- `JWT_SECRET` is missing, shorter than 32 chars, or the **built-in dev secret**
  (`DEV_JWT_SECRET`).
- `CORS_ORIGINS` contains a `*` wildcard.

Also always-on, regardless of environment: parameterized SQL, per-route rate
limits, strict security headers, DTO responses, log redaction of
`authorization`/`cookie`/`password`/`token`/`email`, and pretty logs only in
development. The API and worker both handle `SIGTERM`/`SIGINT` for graceful
shutdown (drain in-flight work, close pool/Redis, run `onClose`).

### B. Must be set by hand in the production provider (NOT auto-verifiable)

- **`JWT_SECRET`** — a strong, unique ≥32-char secret from secrets management (not
  the compose placeholder). Rotating it invalidates all access tokens.
- **`CORS_ORIGINS`** — the explicit production origin allowlist. The known admin
  origin is `https://admin.hevalo.app`; add the production web-app origin **only
  if a browser web client is actually deployed** (native apps send no Origin and
  need no entry). Do not use `*`. _Note: the admin SPA calls the API over
  same-origin relative paths via a Cloudflare Pages proxy — in that setup it needs
  no CORS entry; add `https://admin.hevalo.app` only if the admin is pointed at a
  cross-origin API._
- **Database role** — the runtime `DATABASE_URL` for api+worker must use a
  least-privilege, **non-superuser** role (the `kurda_app` model in §16); the
  migrator uses a separate DDL-capable role. On a managed DB (e.g. Render), create
  the role out-of-band and verify the app connection is not the superuser. **The
  repo cannot verify the live managed database — confirm this manually.**
- **Network exposure** — production Postgres and Redis must **not** be publicly
  reachable: private network / VPC, no public bind, firewall/security-group locked
  to the API+worker only. Managed Redis must require **auth** (credentials in
  `REDIS_URL`). The compose stack binds both to `127.0.0.1` locally, but a managed
  provider's network config is yours to lock down.
- **`IAP_PURCHASES_OFF`** — `true` boots a deploy that has no App Store / Play
  credentials with every receipt refused (503 `IAP_UNAVAILABLE`) and the phone
  checkout shut; the API logs a loud warning while it is on. Set it to `false`
  once `APPLE_IAP_*` and/or `GOOGLE_PLAY_SERVICE_ACCOUNT` are set: production
  then verifies with the stores it has credentials for and refuses the
  other's receipts, keeping that store's checkout shut in the phone app, and
  without either it refuses to boot. Store notifications
  need `IAP_NOTIFICATION_TOKEN`; test purchases on the live server count only
  for the usernames in `IAP_SANDBOX_ACCOUNTS`.
  **`IAP_ALLOW_STUB`** (its old name) is read the same way, with a warning to
  rename it: it switches purchases off and nothing more. The test receipt
  verifier, which believes whatever a receipt says, stops a production boot
  whatever selects it.
- **External-service credentials** (only where the feature is enabled) —
  `RESEND_API_KEY`/`SMTP_*` (see [email-delivery](email-delivery.md)),
  `GOOGLE_CLIENT_IDS`/`APPLE_CLIENT_IDS` (see [google-signin](google-signin.md)),
  the Sign in with Apple key `APPLE_TEAM_ID`/`APPLE_KEY_ID`/`APPLE_PRIVATE_KEY`
  (see [apple-signin](../auth/apple-signin.md)),
  R2/S3 keys — all from env/secrets, never committed.
- **No dev artifacts** — no seeded test accounts, debug/test routes, or dev
  credentials in the production environment.

## SSRF posture

The backend performs **no** fetch of user-supplied URLs. Outbound requests go only
to fixed provider hosts (Google/Apple JWKS, Apple's token and revoke endpoints,
Resend) and to **server-generated** presigned storage URLs. If a user-URL fetch
is ever added, it must use a strict allowlist and block localhost, private
ranges, and cloud metadata endpoints.

## Incident-response basics

- Every response carries a `requestId`; correlate client reports to server logs.
- `token_version` bump force-logs-out a compromised account everywhere; refresh
  families can be revoked.
- Admin actions are audit-logged. Rotate `JWT_SECRET` and provider keys on
  suspected compromise; a `JWT_SECRET` rotation invalidates all access tokens.
