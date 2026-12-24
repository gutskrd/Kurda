# Deploying Kurda

The mobile app can't sign in until the API is reachable at a public HTTPS URL.
This is the fastest path to one, using the committed [`render.yaml`](render.yaml)
Blueprint. (Any host that runs the `Dockerfile` with Postgres + Redis works —
Railway and Fly.io are fine alternatives; the env vars below are the same.)

## 1. Bring up the API on Render

1. Go to [render.com](https://render.com) and **sign in with GitHub** (grant it
   access to the `gutskrd/Kurda` repo).
2. **New → Blueprint**, select the `gutskrd/Kurda` repo. Render reads
   `render.yaml` and shows the plan: a Postgres DB, a Key Value (Redis) store,
   and the **kurda-api** web service.
3. Click **Apply**. Render will:
   - provision Postgres + Redis,
   - build the Docker image,
   - start the API — which runs the database migrations at container startup
     (before it listens; see `dockerCommand` in `render.yaml`).
4. When it finishes, open the **kurda-api** service — its URL looks like
   `https://kurda-api-XXXX.onrender.com`. Visit `…/health`; you should get
   `{"status":"ok",...}` with `db` and `redis` reporting healthy.

`APPLE_CLIENT_IDS=app.hevalo.mobile` and a generated `JWT_SECRET` are already set
by the Blueprint — nothing else is required for sign-in to work.

Deleting an account that signed in with Apple must also revoke what Apple issued
for it (App Store guideline 5.1.1(v)). That takes a Sign in with Apple key from
Apple's developer portal, set as `APPLE_TEAM_ID`, `APPLE_KEY_ID` and
`APPLE_PRIVATE_KEY`; sign-in works without them, but nothing is revoked until
they are set. See [docs/auth/apple-signin.md](docs/auth/apple-signin.md).

> **The blueprint is on `starter`** — always-on API, durable Postgres, no idle
> sleep and no time limit. Keep it in step with the dashboard: a blueprint that
> still said `free` would try to move a paid database back down the next time it
> is applied.
>
> **Email is what signup actually depends on.** The API enqueues the verification
> code and a worker sends it. There is a worker either way — `app.ts` runs one
> in-process unless `RUN_WORKER_IN_API=false` — so the queue has a consumer on a
> single-service deploy. What it does *not* have without configuration is a way
> to send: with no `RESEND_API_KEY` (or `SMTP_URL` / `SMTP_HOST`) the provider is
> a stub that delivers nothing, and **nobody can finish signing up**, because an
> unconfirmed account is refused every write.
>
> The API says so at boot, loudly, in production:
>
> ```
> EMAIL IS NOT CONFIGURED: set RESEND_API_KEY (or SMTP_URL / SMTP_HOST).
> ```
>
> That one log line is worth reading after any deploy. It also tells you what the
> API decided about `TRUST_PROXY`, which matters because rate limits are per-IP
> and behind Render's proxy everyone shares one address if it is wrong (see
> "Checking `TRUST_PROXY` after a deploy" below for the line to look for).
>
> The **dedicated worker service stays commented out**, on purpose — the
> in-process one already does the work. Split it out when job volume starts
> competing with request latency, and read the note above the block in
> `render.yaml` first: it has to be done together with `RUN_WORKER_IN_API=false`
> *and* the mail credentials, or mail silently stops.

## 2. Point the mobile app at that URL

The build reads `EXPO_PUBLIC_API_URL`; unset, it falls back to
`http://localhost:3000`, which a real device can't reach. Add your Render URL to
the `preview` and `production` build profiles in [`eas.json`](eas.json):

```jsonc
"preview": {
  "distribution": "internal",
  "env": { "EXPO_PUBLIC_API_URL": "https://kurda-api-XXXX.onrender.com" }
},
"production": {
  "autoIncrement": true,
  "env": { "EXPO_PUBLIC_API_URL": "https://kurda-api-XXXX.onrender.com" }
}
```

Then rebuild and reinstall:

```bash
eas build --platform ios --profile preview
```

Sign in with Apple (and email) will now reach the API.

## 3. Optional — Expo web client (CORS)

Native apps don't send an `Origin`, so they're unaffected by CORS. If you also
run the browser build, set `CORS_ORIGINS` on the **kurda-api** service to the
web origin (e.g. `http://localhost:8081`).

## Scraping metrics (`METRICS_TOKEN`)

`/metrics` is not served in production unless `METRICS_TOKEN` is set, and a
scraper must then present it as `Authorization: Bearer <token>`. The registry
names the Node version, the process's memory and uptime, and every route with
its traffic and error rates — worth having, not worth handing to strangers.

Set a long random value on the **kurda-api** service and give the same value to
whatever scrapes it. Without one nothing is exposed and nothing breaks; the
endpoint stays open in local development.

## Checking `TRUST_PROXY` after a deploy

`req.ip` is what the rate limiter counts against, what the login lockout and
the captcha are told the caller's address is, what signup and login risk
scoring reasons about, and which network a signed-in account is recorded on
for account linking. Behind a proxy it has to be worked out from
`X-Forwarded-For`, and `TRUST_PROXY` names the proxies allowed to write it.

> **This changed, and an old value will stop the API booting.** `TRUST_PROXY`
> used to be a hop count. Fastify 5.12.5 fixed GHSA-3m5p-2c4r-xxw2 by making a
> numeric `trustProxy` consume no hop at all — measured against 5.12.5, `1`, `2`
> and `3` all return the connection's own address. A hop count is now silently
> useless, so the config refuses one rather than let a deploy rate-limit the
> whole internet as a single caller. **If `TRUST_PROXY=1` is set on the
> kurda-api service, delete it** (the default is right for Render) or set it to
> a proxy list.

The default is `loopback,linklocal,uniquelocal` — loopback and every private
range. That is right for a managed platform like Render, where the load
balancer reaches the container over the private network and nothing on the
public internet can open a connection to it directly. Where the origin *is*
publicly reachable, name exact addresses or CIDRs instead.

Naming **too much** is the dangerous direction: include an address a stranger
can connect from and the header they write is believed. `TRUST_PROXY=true`
believes the client's own text and production refuses it outright.

### Cloudflare in front of Render

Render puts Cloudflare in front of every service, so the chain is
client → Cloudflare edge → Render's balancer → the container, and the walk over
`TRUST_PROXY` ends at the **Cloudflare edge**: one of a few dozen addresses that
everybody shares. The API reads past it by itself (`api/src/net/client-ip.ts`):
when the first untrusted hop is one of Cloudflare's published addresses, the
client is `CF-Connecting-IP` (which Cloudflare always overwrites), or failing
that the `X-Forwarded-For` entry Cloudflare wrote just left of the edge.
Neither header is believed from anything that is not a Cloudflare address, and
nothing further left is ever read, so a client cannot name itself.

Nothing needs setting for this on Render. Do **not** add Cloudflare's ranges to
`TRUST_PROXY`. On a deployment that is not behind Cloudflare nothing changes;
`CLOUDFLARE_CLIENT_IP=off` turns the step off entirely. Cloudflare's address
list is hard-coded in `api/src/net/cloudflare.ts`, with where to refresh it.

### The log line that proves it

After a restart the API writes one line, on the first request that came
through a proxy (not the platform's health check, which comes straight from
`127.0.0.1` with no header):

```
client address on the first proxied request — rule says where it was read
from; edge on a Cloudflare address means every caller through that edge is one caller
  trustProxy: "loopback,linklocal,uniquelocal"
  cloudflare: "auto"
  socket: "10.x.x.x"
  forwardedFor: "203.0.113.9, 172.71.x.x"
  cfConnectingIp: true
  edge: "172.71.x.x"
  rule: "cf-connecting-ip"
  resolvedIp: "203.0.113.9"
```

- `socket` is the address the list has to cover — `10.x.x.x` is a private
  range, so the default covers it.
- `edge` is the first hop nothing trusted vouches for; on Render it is a
  Cloudflare address.
- `rule` is `cf-connecting-ip` or `xff-left-of-edge` when the client was read
  past Cloudflare, and `edge` when it was not.
- `resolvedIp` is the caller everything keys on.

What would be wrong: `rule: "edge"` with a Cloudflare `edge` means the client
could not be read past Cloudflare and everybody behind that edge is one caller.
`resolvedIp` equal to `socket` while `forwardedFor` has addresses in it means
the list is **not** covering the proxy, and every caller on earth is sharing one
rate-limit bucket. If the API is reached directly with no proxy in front of it,
set `TRUST_PROXY=false`.

Request log lines still show the edge as `remoteAddress`: Fastify writes
"incoming request" before any hook runs. The proxy-chain line is the one to read.

## Store listing — category and developer name

**Neither lives in this repo.** Both stores read them from their own dashboard,
and a build will not change either one:

| what | where | note |
| --- | --- | --- |
| App Store category | App Store Connect → your app → **App Information** → Category | primary + optional secondary |
| Play Store category | Play Console → **Grow** → Store presence → Main store listing → Category | |
| Developer / seller name | Apple: Developer account **Membership** details. Google: Play Console → **Settings → Developer account → Developer name** | |

The developer name is the one that catches people out. An Apple **Individual**
account publishes under the account holder's legal name and cannot simply be
renamed to the app's name — showing a brand there means an **Organization**
account, which needs a D-U-N-S number and is a migration, not a setting. Google
lets a personal account set any developer name.

`app.json` does declare the intent, so the repo and the listing agree and the
binary carries it:

```jsonc
"ios": { "infoPlist": { "LSApplicationCategoryType": "public.app-category.entertainment" } }
```

That key is a hint used by system surfaces, **not** what the App Store lists the
app under — App Store Connect wins. Android has no equivalent worth setting:
`android:appCategory` has no "entertainment" value (its list is accessibility,
game, audio, video, image, social, news, maps, productivity) and it drives
system grouping like Digital Wellbeing rather than the Play listing.

> Entertainment is a choice, not a default. A language-learning app is a natural
> fit for **Education** too, and the categories are not interchangeable at
> review time — Education invites questions about younger users and the Kids
> category rules. Worth knowing which argument you would rather have.

## Media storage — profile photos (Cloudflare R2 or S3)

Profile-photo upload needs an S3-compatible bucket. Without it
the API returns `503 MEDIA_UNAVAILABLE` and the app shows an error. Cloudflare
**R2** is the cheapest fit (no egress fees) and is S3-compatible.

**One-time setup (your side — I can't create buckets or hold credentials):**
1. Create an R2 bucket, e.g. `hevalo-media`.
2. Create an R2 **API token** (Object Read & Write) → note the Access Key ID +
   Secret Access Key, and your account's S3 endpoint
   `https://<ACCOUNT_ID>.r2.cloudflarestorage.com`.
3. Make objects publicly readable: enable the bucket's **public r2.dev URL**, or
   connect a **custom domain** (e.g. `media.hevalo.app`). That public base is
   `CDN_BASE_URL`.
4. On the **kurda-api** Render service → Environment, set:

   | Variable | Value |
   |---|---|
   | `S3_ENDPOINT` | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
   | `S3_REGION` | `auto` |
   | `S3_BUCKET` | `hevalo-media` |
   | `S3_ACCESS_KEY_ID` | *(R2 token access key id)* |
   | `S3_SECRET_ACCESS_KEY` | *(R2 token secret — mark as secret)* |
   | `CDN_BASE_URL` | `https://<public-r2.dev-or-custom-domain>` |

   (These are declared, commented, on the `kurda-api` service in `render.yaml`.)
5. Redeploy the API. `/health` stays green; profile-photo upload now works.

Notes: the app uploads **through the API** (bytes are validated, resized to
≤512 px, and re-encoded as WebP ≤250 KB server-side — the client's declared type
is never trusted); only the **public GET** at `CDN_BASE_URL` must be reachable.
The media-orphan job cleans up replaced/unconfirmed objects automatically.

**Evidence moderation takes down (recommended).** The CSAM action, and closing a
child's account whose picture a report still holds, move the file off the public
bucket: copied to private storage, the public object deleted. Two optional
settings make that complete:

| Variable | Value |
|---|---|
| `S3_EVIDENCE_BUCKET` | a second R2 bucket with **no** public access, e.g. `hevalo-evidence` (same token and endpoint; give the token access to it). Without it, evidence goes to unguessable `quarantine/…` keys in the main bucket, written `private, no-store`, and data exports are refused (`EXPORT_NOT_AVAILABLE`): they are never written to the public bucket. |
| `CDN_PURGE_ZONE_ID` / `CDN_PURGE_API_TOKEN` | the Cloudflare zone serving `CDN_BASE_URL` (a custom domain) and an API token with only **Zone → Cache Purge**. Media is cached for a year at the edge; with these set the CDN is told to forget a taken-down URL at once. Without them, the CSAM filing task in the admin lists the URLs to purge by hand (Caching → Configuration → Custom Purge). |

### Cost-safety (stay inside R2's free tier)

All limits are env-driven (sensible defaults; raise them to scale). They're
application-level guards — **Cloudflare's dashboard is the source of truth** for
real billing, and **Class B reads (public image views) bypass the API entirely,
so only Cloudflare can see them.**

| Variable | Default | Purpose |
|---|---|---|
| `MEDIA_MAX_UPLOAD_MB` | 5 | reject raw uploads bigger than this |
| `MEDIA_MAX_STORED_KB` | 250 | hard cap on the stored (processed) object |
| `MEDIA_MAX_DIMENSION` | 512 | longest edge of the processed image |
| `MEDIA_STORAGE_LIMIT_GB` | 9 | **hard** app-level total-storage kill switch (below R2's free 10 GB) |
| `MEDIA_MONTHLY_CLASS_A_LIMIT` | 900000 | monthly write/list op ceiling (below Cloudflare's 1M) |
| `MEDIA_MONTHLY_CLASS_B_LIMIT` | 9000000 | monthly read op ceiling (below Cloudflare's 10M) |
| `MEDIA_UPLOAD_RATE_MAX` / `_WINDOW_MIN` | 10 / 60 | per-user profile-photo upload rate limit |
| `MEDIA_ALLOWED_TYPES` | jpeg,png,webp,heic,avif,tiff | accepted source types (sniffed, not declared); all are re-encoded to WebP. avif and tiff decode with the stock sharp build; **heic needs an HEVC decoder the prebuilt binaries do not ship** (patent-encumbered), so a HEIC is admitted, fails to decode, and returns `HEIC_UNSUPPORTED` with advice. A custom libvips with libde265 would make it work. |
| `MEDIA_IMAGE_MAX_DIMENSION` | 1280 | longest edge of a processed image/meme post |
| `MEDIA_IMAGE_MAX_STORED_KB` | 500 | hard cap on a stored image/meme (processed WebP) |
| `MEDIA_ROJ_MAX_DIMENSION` | 1920 | longest edge of a processed Roj picture |
| `MEDIA_ROJ_MAX_STORED_KB` | 900 | hard cap on a stored Roj picture (processed WebP) |
| `MEDIA_FACE_MAX_DIMENSION` | 480 | edge of a stored face to react with, a square |
| `MEDIA_FACE_MAX_STORED_KB` | 90 | hard cap on a stored face (processed WebP) |
| `MEDIA_IMAGE_UPLOAD_RATE_MAX` / `_WINDOW_MIN` | 20 / 60 | per-user image/meme upload rate limit; the window holds for the next two too |
| `MEDIA_ROJ_UPLOAD_RATE_MAX` | 60 | per-user Roj picture upload rate limit, counted apart (a Rûbirû is two) |
| `MEDIA_FACE_UPLOAD_RATE_MAX` | 30 | per-user face upload rate limit, counted apart |
| `MEDIA_AUDIO_MAX_UPLOAD_MB` | 3 | hard cap on a voice note (not transcoded: its container is checked and cleaned, see `api/src/media/audioCheck.ts`) |
| `MEDIA_AUDIO_MAX_SECONDS` | 120 | longest recording, read from the file’s own container; longer uploads are refused |
| `MEDIA_AUDIO_ALLOWED_TYPES` | mpeg,mp4,webm | accepted audio types (sniffed, not declared; webm is what a browser records) |
| `MEDIA_AUDIO_UPLOAD_RATE_MAX` / `_WINDOW_MIN` | 20 / 60 | per-user voice-note upload rate limit |

Pictures on posts upload the same way as avatars — `POST /images/upload`
takes raw bytes, the server sniffs/resizes/WebP-compresses/moderates them, then a
post (`POST /library/posts`, or `POST /images` from older apps) can only reference
a media key that cleared that pipeline and that its author uploaded. They share
the storage/op ceilings above (one R2 budget). A picture upload is confirmed by
the post that uses it, so one that is uploaded and never posted is deleted by the
orphan sweep after a day; uploads waiting for their post count against the storage
ceiling. The migration that introduced this (1751000163000) hands the picture
uploads no post uses to the sweep the same way. A picture's key has its uploader
in it, so moderation knows a picture by the hash of its bytes as well
(1751000166000): bytes it blocked or took off the bucket are refused under any
key, and a takedown reaches every copy.

At the storage limit the API returns `MEDIA_STORAGE_LIMIT_REACHED` and stores
nothing new; **existing photos keep working and are never auto-deleted**. If
storage usage can't be read, it **fails closed**. Monitor via
`GET /admin/media/usage` (admin) → stored bytes/objects + our own Class A/B op
counts vs. the limits.

## Picture checks — every picture is checked before others see it

Every picture people share (post pictures, profile photos, group photos and the
drawings on letters) is checked by a vision model **before anything is written
to the public bucket**. Only the picture goes, downscaled; never who sent it,
their name or any of their words.

- **Clear** → stored publicly and shown at once.
- **Uncertain** → stored **privately only** and held: its owner sees it through
  a short-lived private link, nobody else sees it, and it waits on the admin
  **Picture checks** page. Approve → it goes public and its post, profile or
  group photo, or letter is published. Remove → a removal notice with the rule
  and how to appeal.
- **Clearly bad** (sexual, gory, self-harm, hateful, shocking) → the upload is
  refused with a reason; the owner can ask a person to look. The bytes are kept
  privately for the 182-day appeal window, then deleted.
- **A possible child-safety hit** → refused, kept privately as evidence (365
  days), an urgent case for moderators, decided only from its full case.

Set on the **kurda-api** Render service → Environment:

| Variable | Default | Purpose |
|---|---|---|
| `ANTHROPIC_API_KEY` | *(none)* | the key for the vision service that checks pictures (mark as secret). **Without it in production every picture waits for a person** on the Picture checks page, and the boot log says so once. |
| `IMAGE_SCAN_MODEL` | `claude-haiku-5-5` | the model that checks pictures |
| `IMAGE_REVIEW_MODE` | `auto` | `people` holds every picture for a person, whatever the check would say |
| `IMAGE_SCAN_DAILY_LIMIT` | 30000 | **hard** ceiling on automatic checks a day for the whole service (UTC), counted atomically in Redis, in Postgres while Redis is down, and taken as reached if neither can count. Past it, pictures wait for a person until midnight UTC and moderators get one notification that day. |
| `IMAGE_SCAN_PER_USER_DAILY` | 100 | **hard** ceiling on automatic checks a day for one account. Past it that account's new pictures are refused with `429 RATE_LIMITED` (and `Retry-After`) until midnight UTC, so one account can neither run up the cost nor fill the review queue. |
| `IMAGE_SCAN_PER_MEMBER_DAILY` | 300 | the same ceiling for a Hevalo+ member (however they have it: their own, the store's or a family plan), who may post slideshows of up to 30 pictures; never lower than `IMAGE_SCAN_PER_USER_DAILY`. Pictures posted together set their checks aside first (`POST /images/checks`), all or none, so a slideshow asking for more checks than are left is refused whole with the same `429 RATE_LIMITED` and how many are `left`. |
| `PICTURE_REPORT_HIDE_THRESHOLD` | 3 | distinct reporters (accounts over a day old) within 24 hours that hide a picture from others until a person decides; one child-safety report hides it at once |

Cost is kept small by design: a request is one picture at most 768 px on its
longest side (JPEG, modest quality), a fixed instruction, low effort and a
1536-token ceiling for the answer; the same bytes are never checked twice (the
earlier findings are reused, on any kind, a letter's drawing included). Every
call is counted in `/metrics` as `picture_checks_total{outcome}` and
`picture_check_tokens_total{kind="input"|"output"}`, logged as `picture check`
with its token counts, and stored on `image_scans.input_tokens` /
`output_tokens`. A check the service could not make (the vision service down,
a refusal, an odd answer) holds the picture; it is checked again at most three
times, 10, 30 and 90 minutes apart, and released at once if clear, else left
for a person. On the people side, an owner may ask a person to look at no more
than five refused pictures a day, each once, with a note of at most 500
characters.

**A private bucket is strongly recommended.** Held and refused pictures are
written only to private storage: `S3_EVIDENCE_BUCKET` when it is set (see
above), otherwise unguessable `quarantine/…` keys in the public bucket, written
`private, no-store`. Anyone holding such a key could still fetch it from the
public bucket, so set the private bucket before turning the checks on.

**Optional, recommended: free CSAM scanning on the CDN zone.** In the Cloudflare
dashboard for the zone serving `CDN_BASE_URL`: **Caching → Configuration → CSAM
Scanning Tool**, enable it with a notification address you read. It matches
what is served from the zone against known CSAM hashes, a second layer beside
the vision check; it is configured on the zone, not in the app.

## Bans that hold — `IDENTITY_HASH_SECRET` and trusted networks

A suspension or ban puts the person's email, Apple or Google sign-in, phone,
recent install ids and push tokens on the **ban registry** as keyed hashes
(`api/src/moderation/ban-registry.ts`), so a new account from them is refused
or held for a moderator (the console's **Possible returns** page). Networks are
never on it.

**Set `IDENTITY_HASH_SECRET`** on the API service: a random value of at least
32 characters, different from `JWT_SECRET` (`openssl rand -base64 48`). Until
it is set, the registry is keyed from `JWT_SECRET` as before, so nothing breaks
— but rotating `JWT_SECRET` would then make every entry unrecognisable at once.
With it set:

- new entries and phone numbers are written under it (key version 2), and every
  lookup tries both versions, so setting it loses nothing;
- the daily retention sweep re-registers each ban still in force under the new
  key while the banned account can still be read (`rekeyRegistry`); entries of
  accounts erased since keep matching through the old key for as long as
  `JWT_SECRET` stays the same. So set `IDENTITY_HASH_SECRET` first, let one
  daily sweep run, and only then rotate `JWT_SECRET` if you need to;
- never change `IDENTITY_HASH_SECRET` itself: there is no version 3, and the
  registry would forget every ban.

Phone numbers stored before this change are plain SHA-256 hashes, which can be
reversed by trying every number. The number itself was never kept, so they
cannot be re-hashed in a migration: each is matched as it is and rewritten
keyed the next time the number is verified. Network sightings stay keyed from
`JWT_SECRET`; rotating it starts network evidence afresh (it is evidence only,
kept 90 days, and never bans anyone).

**Trusted networks** (console → Settings → Trusted networks, superadmins): a
school or other place where many people share one address. While an entry
stands, sign-ups from that network are not capped per network (the per-device
cap still applies), the scanner shield never shuts it out, and it never counts
as a "quiet" network when deciding whether two accounts are one person. Each
entry needs a reason and ends within a year; at most 100 stand at once; adding
and removing are in the audit log. Only a keyed hash of the network and a hint
with its last part hidden are stored.

Nothing else needs configuring. The ban email (templates `account-suspended`
and `account-closed`) goes through the same email provider as sign-up codes,
from an outbox the five-minute moderation sweep retries.

## Rollback

Every merge to `main` also publishes an image to GHCR. To redeploy a previous
build, use Render's **Manual Deploy → pick a previous commit**, or the existing
workflow: `gh workflow run deploy.yml -f image_tag=sha-<old-sha>`.
