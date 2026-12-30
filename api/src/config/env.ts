/* eslint-disable no-restricted-syntax -- the only module allowed to read process.env */
import { VOICE_MAX_SECONDS } from '@kurda/shared';
import { z } from 'zod';

/** The built-in development JWT secret — rejected in production (see loadConfig). */
export const DEV_JWT_SECRET = 'kurda-dev-secret-do-not-use-in-prod!!';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  HOST: z.string().default('0.0.0.0'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  /** Set by the deploy pipeline; "unknown" in local dev. */
  GIT_SHA: z.string().default('unknown'),
  /** Optional until every environment has Postgres; /health reports not_configured when absent. */
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, 'must be a postgres:// connection URL')
    .optional(),
  /**
   * Connections the API's pool may hold at once; the background pools hold fewer (db/pool.ts). Raise it with the database
   * plan: each connection takes up to 45 MB of the database's memory, and a deploy holds two servers' worth for a minute.
   */
  DATABASE_POOL_MAX: z.coerce.number().int().min(2).max(50).default(4),
  /** Optional; without it caching is a no-op and /health reports not_configured. */
  REDIS_URL: z
    .string()
    .regex(/^rediss?:\/\//, 'must be a redis:// or rediss:// connection URL')
    .optional(),
  /** Optional; error tracking is off without it. */
  SENTRY_DSN: z.string().url().optional(),
  /** S3-compatible media storage: all of the group below, or none. */
  S3_ENDPOINT: z.string().url().optional(),
  S3_REGION: z.string().default('auto'),
  S3_BUCKET: z.string().optional(),
  S3_ACCESS_KEY_ID: z.string().optional(),
  S3_SECRET_ACCESS_KEY: z.string().optional(),
  /**
   * A private bucket on the same endpoint and credentials, where moderation keeps evidence taken off the public CDN.
   * Optional: without it evidence goes to unguessable private keys in the main bucket.
   */
  S3_EVIDENCE_BUCKET: z.string().optional(),
  /**
   * Zone and API token (cache purge only) for the zone serving CDN_BASE_URL, so media taken down stops being served
   * from the edge at once. Optional: without them the CSAM filing task lists the URLs to purge by hand.
   */
  CDN_PURGE_ZONE_ID: z.string().optional(),
  CDN_PURGE_API_TOKEN: z.string().optional(),
  /** Public origin of the website; emailed links are built from it. */
  APP_BASE_URL: z.string().url().default('https://hevalo.app'),
  /** Public origin of the admin panel, for the link in the urgent-report email. Without it the email names the page. */
  ADMIN_BASE_URL: z.string().url().optional(),
  /**
   * Process background jobs inside the API instead of a separate worker. Without a consumer, queued emails sit in
   * Redis forever, so it defaults on wherever Redis is configured; set 'false' when a dedicated worker runs.
   */
  RUN_WORKER_IN_API: z.enum(['true', 'false']).optional(),

  /** How long the sign-in check may keep what it read about a session (auth/session-cache.ts); 0 reads on every request. */
  SESSION_CACHE_SECONDS: z.coerce.number().int().min(0).max(60).default(15),

  /** The league's weekly goal in XP: meeting it lets a promotion count and rules out demotion. */
  LEAGUE_WEEKLY_GOAL_XP: z.coerce.number().int().min(10).max(5000).default(150),

  /**
   * Comma-separated addresses granted admin on boot, kept out of the public repository. A grant needs the address
   * confirmed on its account (see grantBootstrapAdmins).
   */
  BOOTSTRAP_ADMIN_EMAILS: z.string().default(''),
  /**
   * Comma-separated addresses that alone may use the admin console, whatever roles anyone else holds. Unset, every
   * staff role may. Configuration only, like the bootstrap list.
   */
  ADMIN_ACCESS_EMAILS: z.string().default(''),
  /** Public CDN origin serving the bucket (falls back to endpoint/bucket). */
  CDN_BASE_URL: z.string().url().optional(),

  /* Media cost limits, enforced by the application; the storage provider's billing is the source of truth. */
  /** Reject a raw upload larger than this before processing. */
  MEDIA_MAX_UPLOAD_MB: z.coerce.number().positive().default(5),
  /** Target/hard cap for the final stored (processed) object. */
  MEDIA_MAX_STORED_KB: z.coerce.number().positive().default(250),
  /** Longest edge of the processed image, in px. */
  MEDIA_MAX_DIMENSION: z.coerce.number().int().positive().default(512),
  /** App-level total-storage kill switch (below R2's free 10 GB). */
  MEDIA_STORAGE_LIMIT_GB: z.coerce.number().positive().default(9),
  /** App-level monthly R2 op ceilings (below Cloudflare's free A/B allowances). */
  MEDIA_MONTHLY_CLASS_A_LIMIT: z.coerce.number().int().positive().default(900_000),
  MEDIA_MONTHLY_CLASS_B_LIMIT: z.coerce.number().int().positive().default(9_000_000),
  /** Per-user profile-photo change rate limit. */
  MEDIA_UPLOAD_RATE_MAX: z.coerce.number().int().positive().default(10),
  MEDIA_UPLOAD_RATE_WINDOW_MIN: z.coerce.number().positive().default(60),
  /**
   * Accepted source image types (comma-separated), sniffed rather than declared. HEIC is what an iPhone camera roll
   * holds; everything is re-encoded to WebP on the way in.
   */
  MEDIA_ALLOWED_TYPES: z
    .string()
    .default('image/jpeg,image/png,image/webp,image/heic,image/avif,image/tiff'),
  /** Community image posts: longest edge, and a hard cap on the stored WebP. */
  MEDIA_IMAGE_MAX_DIMENSION: z.coerce.number().int().positive().default(1280),
  MEDIA_IMAGE_MAX_STORED_KB: z.coerce.number().positive().default(500),
  /** A Roj's pictures fill a phone's whole screen, so they are kept larger than a post's: longest edge, and the WebP's cap. */
  MEDIA_ROJ_MAX_DIMENSION: z.coerce.number().int().positive().default(1920),
  MEDIA_ROJ_MAX_STORED_KB: z.coerce.number().positive().default(900),
  /** A face to react with is shown in a small circle, so it is kept as a small square: its edge, and the WebP's cap. */
  MEDIA_FACE_MAX_DIMENSION: z.coerce.number().int().positive().default(480),
  MEDIA_FACE_MAX_STORED_KB: z.coerce.number().positive().default(90),
  /** Per-user upload rate limits: a post's pictures, a Roj's (two for a Rûbirû) and faces each count apart, over the same window. */
  MEDIA_IMAGE_UPLOAD_RATE_MAX: z.coerce.number().int().positive().default(20),
  MEDIA_ROJ_UPLOAD_RATE_MAX: z.coerce.number().int().positive().default(60),
  MEDIA_FACE_UPLOAD_RATE_MAX: z.coerce.number().int().positive().default(30),
  MEDIA_IMAGE_UPLOAD_RATE_WINDOW_MIN: z.coerce.number().positive().default(60),
  /**
   * The key for the vision service that checks every picture before others see it (moderation/vision-scanner.ts).
   * Optional: without it in production every picture waits for a person on the admin Pictures page, and the boot log
   * says so; outside production a stub that finds nothing stands in.
   */
  ANTHROPIC_API_KEY: z.string().min(1).optional(),
  /** The model that checks pictures. */
  IMAGE_SCAN_MODEL: z.string().min(1).default('claude-haiku-5-5'),
  /**
   * `auto`: clear pictures are shown at once and only uncertain ones wait for a person. `people`: every picture waits
   * for a person, whatever the check would say.
   */
  IMAGE_REVIEW_MODE: z.enum(['auto', 'people']).default('auto'),
  /**
   * Automatic checks a day at most for the whole service, a cost ceiling, counted in Redis (in Postgres while Redis is
   * down). Past it pictures wait for a person until the next day (UTC), and moderators are told once that day.
   */
  IMAGE_SCAN_DAILY_LIMIT: z.coerce.number().int().min(0).default(30_000),
  /**
   * Automatic checks a day at most for one account. Past it that account's new pictures are refused with a 429 until the
   * next day (UTC), so one account can neither run up the cost nor fill the review queue.
   */
  IMAGE_SCAN_PER_USER_DAILY: z.coerce.number().int().min(0).default(100),
  /** The same for a Hevalo+ member, who may post bigger slideshows; never lower than everyone's. */
  IMAGE_SCAN_PER_MEMBER_DAILY: z.coerce.number().int().min(0).default(300),
  /** Distinct reporters (accounts over a day old) within a day that hide a picture from others until a person decides. */
  PICTURE_REPORT_HIDE_THRESHOLD: z.coerce.number().int().min(1).default(3),
  /**
   * Voice notes are stored as uploaded, so their cost is capped by upload size and a rate limit. The longest one is under
   * 2 MB at the rate the app asks for; phones do not keep to it exactly.
   */
  MEDIA_AUDIO_MAX_UPLOAD_MB: z.coerce.number().positive().default(5),
  /** Longest recording, seconds, read from the file's own container (media/audioCheck.ts). */
  MEDIA_AUDIO_MAX_SECONDS: z.coerce.number().int().positive().default(VOICE_MAX_SECONDS),
  MEDIA_AUDIO_ALLOWED_TYPES: z.string().default('audio/mpeg,audio/mp4,audio/webm'),
  MEDIA_AUDIO_UPLOAD_RATE_MAX: z.coerce.number().int().positive().default(20),
  MEDIA_AUDIO_UPLOAD_RATE_WINDOW_MIN: z.coerce.number().positive().default(60),
  /** HMAC secret for access tokens. MUST be overridden in production. */
  JWT_SECRET: z.string().min(32).default(DEV_JWT_SECRET),
  /**
   * The key the ban registry and phone numbers are hashed with (moderation/identity-hash.ts), apart from JWT_SECRET so
   * rotating that one no longer empties the registry. Unset, they stay keyed from JWT_SECRET as before. See DEPLOY.md.
   */
  IDENTITY_HASH_SECRET: z.string().min(32).optional(),
  /** Comma-separated OAuth audiences (iOS/Android/web client ids). */
  GOOGLE_CLIENT_IDS: z.string().optional(),
  APPLE_CLIENT_IDS: z.string().optional(),
  /**
   * The Sign in with Apple key (auth/apple-tokens.ts). With all three set, the app's sign-in code is exchanged for
   * a refresh token, kept encrypted and revoked when the account is deleted, as the App Store requires. Unset,
   * nothing is exchanged. APPLE_PRIVATE_KEY is the .p8 PEM, with a literal "\n" standing for a line break. See
   * docs/auth/apple-signin.md.
   */
  APPLE_TEAM_ID: z.string().optional(),
  APPLE_KEY_ID: z.string().optional(),
  APPLE_PRIVATE_KEY: z.string().optional(),
  /** The client those tokens belong to; defaults to the first APPLE_CLIENT_IDS entry, else the app's bundle id. */
  APPLE_CLIENT_ID: z.string().optional(),
  /** CAPTCHA secret; CAPTCHA is off when unset, and a production boot without it says so (app.ts). */
  TURNSTILE_SECRET: z.string().optional(),
  /** New email accounts a day (UTC) for the whole service, counted in Redis; past it sign-up answers 429 RATE_LIMITED. */
  SIGNUP_DAILY_CEILING: z.coerce.number().int().min(1).default(500),
  /** The same ceiling, lower, for a production server whose sign-up has no CAPTCHA (TURNSTILE_SECRET unset). */
  SIGNUP_DAILY_CEILING_WITHOUT_CAPTCHA: z.coerce.number().int().min(1).default(100),
  /** Shared secret guarding store refund webhooks; they are refused when unset. */
  IAP_WEBHOOK_SECRET: z.string().optional(),
  /**
   * The older name for IAP_PURCHASES_OFF, still read so a deploy that sets it keeps booting. Despite the name it
   * only switches store purchases off; the stub verifier is refused at boot whatever asks for it.
   */
  IAP_ALLOW_STUB: z.enum(['true', 'false']).default('false'),
  /**
   * Run without store purchases: every receipt is refused with 503 IAP_UNAVAILABLE. A production deploy without
   * store credentials sets this to boot; without it, and without real verifiers, production refuses to start.
   */
  IAP_PURCHASES_OFF: z.enum(['true', 'false']).default('false'),
  /**
   * The App Store Server API key (iap/apple.ts), which receipts and renewals are checked against: the issuer id and the
   * In-App Purchase key's id from App Store Connect → Users and Access → Integrations, and the .p8 key as PEM with a
   * literal "\n" standing for a line break. With all three set, App Store receipts are verified.
   */
  APPLE_IAP_ISSUER_ID: z.string().optional(),
  APPLE_IAP_KEY_ID: z.string().optional(),
  APPLE_IAP_PRIVATE_KEY: z.string().optional(),
  /** The app whose purchases are accepted; a transaction for any other bundle is refused. */
  APPLE_BUNDLE_ID: z.string().default('app.hevalo.mobile'),
  /**
   * The Google Play service account's JSON key (iap/google.ts), with the Play Console permission to view financial
   * data and manage orders. Set, Play receipts are verified; it may be the JSON itself or the same text base64-encoded.
   */
  GOOGLE_PLAY_SERVICE_ACCOUNT: z.string().optional(),
  /** The Android app whose purchases are accepted. */
  GOOGLE_PLAY_PACKAGE_NAME: z.string().default('app.hevalo.mobile'),
  /**
   * The token in the store notification addresses (/iap/notifications/apple?token=…), since neither store can send a
   * header of ours. Unset, those notifications are refused. Every notification is checked with the store again, so the
   * token only keeps strangers from making the server ask.
   */
  IAP_NOTIFICATION_TOKEN: z.string().min(24).optional(),
  /**
   * Usernames, comma-separated, whose test purchases a production server accepts: the store reviewers' demo accounts
   * and the team's own, since a reviewer buys with test money on the live app. Everyone else's are refused.
   */
  IAP_SANDBOX_ACCOUNTS: z.string().optional(),
  /** Shared secret guarding email bounce and complaint webhooks; they are refused when unset. */
  EMAIL_WEBHOOK_SECRET: z.string().optional(),
  /**
   * Transactional email. The provider follows from what is set: RESEND_API_KEY sends over HTTP, else SMTP_URL or
   * SMTP_HOST over SMTP, else a no-op stub. See docs/auth/email-delivery.md.
   */
  RESEND_API_KEY: z.string().optional(),
  SMTP_URL: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_SECURE: z.enum(['true', 'false']).optional(),
  /** From address for transactional email. */
  EMAIL_FROM: z.string().default('Hevalo <no-reply@hevalo.app>'),
  /**
   * Emails a day (UTC) the service queues at most (email/send-limits.ts): past 80% of it only confirmation codes and
   * password resets go, and at it nothing more until midnight. The default keeps a month of it under the sending plan's
   * 50,000.
   */
  EMAIL_DAILY_CEILING: z.coerce.number().int().min(1).default(1500),
  /** Reply-to for transactional email, which comes from a no-reply address, so answers reach the support inbox. */
  EMAIL_REPLY_TO: z.string().optional(),
  /** The address the support inbox answers from (admin → Email). */
  SUPPORT_EMAIL_FROM: z.string().default('Hevalo Support <support@hevalo.app>'),
  /**
   * The sender for answers to mail written to an address at zagrosian.com, in the business's own look. Unset, every
   * answer comes from SUPPORT_EMAIL_FROM. Set it only once the sending key may send for that domain, or such
   * answers are refused.
   */
  ZAGROSIAN_EMAIL_FROM: z.string().optional(),
  /** Signing secret (`whsec_…`) of the webhook reporting received support mail, bounces and complaints. */
  RESEND_WEBHOOK_SECRET: z.string().optional(),
  /**
   * A key that can read received mail, for support email bodies (the webhook carries only sender, recipient and
   * subject). The sending key is deliberately send-only, so reading needs its own. Unset, the inbox lists what
   * arrived and says the body can be read at the provider.
   */
  RESEND_INBOX_API_KEY: z.string().optional(),
  /**
   * Who delivers push notifications: `expo` sends them, `stub` records and delivers nothing. Unset, `expo` in
   * production and the stub elsewhere, so a laptop or test run never reaches a phone.
   */
  PUSH_PROVIDER: z.enum(['expo', 'stub']).optional(),
  /** Push access token, needed only once enhanced push security is switched on for the project. */
  EXPO_ACCESS_TOKEN: z.string().optional(),
  /** 'true' admits traffic when the CAPTCHA provider is down. */
  CAPTCHA_FAIL_OPEN: z.enum(['true', 'false']).default('false'),
  /**
   * Whether a new password is checked against the public corpus of breached passwords (only five characters of its
   * SHA-1 leave the server). Unset, on everywhere except under test, which must stay off the network.
   */
  PASSWORD_BREACH_CHECK: z.enum(['true', 'false']).optional(),
  /**
   * Whether someone without Hevalo+ gets one round of each game a day (plus/daily-play.ts), counted in Redis. Unset, on
   * everywhere except under test, where suites start many games from one account.
   */
  DAILY_FREE_PLAY: z.enum(['true', 'false']).optional(),
  /**
   * Comma-separated browser origins allowed to call the API. Native apps send no Origin and are unaffected; empty
   * means no cross-origin browser access.
   */
  CORS_ORIGINS: z.string().default(''),
  /**
   * The proxies trusted to say who is asking, by address or `proxy-addr` preset. Rate limits, the captcha and risk
   * scoring all read `req.ip`; behind an untrusted proxy that is the proxy's address, which makes the whole
   * internet one caller.
   *
   * Proxies are named, never counted: fastify ignores a numeric hop count, so the server would boot and quietly
   * treat everyone as the load balancer. With named proxies fastify walks X-Forwarded-For from the right and stops
   * at the first untrusted address, so whatever the client wrote (furthest left) is never reached.
   *
   * The default is every private range and loopback, right where only the platform's load balancer can reach the
   * container; name exact addresses wherever the origin is publicly reachable. Never list Cloudflare's ranges here:
   * CLOUDFLARE_CLIENT_IP reads past the edge, and a caller on Cloudflare's network could otherwise be walked past
   * into text it wrote. `true` trusts the client's own text and is refused in production.
   */
  TRUST_PROXY: z
    .string()
    .default('loopback,linklocal,uniquelocal')
    .refine(
      (v) => v === 'false' || v === 'true' || isProxyList(v),
      'must be false, or a comma-separated list of proxy IPs/CIDRs and the ' +
        'presets loopback/linklocal/uniquelocal — a bare hop count no longer ' +
        'works (fastify GHSA-3m5p-2c4r-xxw2)',
    ),
  /**
   * Whether to read the client's address past a Cloudflare edge. When the first untrusted hop is a published
   * Cloudflare address, the client is its `CF-Connecting-IP`, or else the X-Forwarded-For entry just left of the
   * edge (net/client-ip.ts). Neither is believed from any other address. `off` keeps the edge as the client.
   */
  CLOUDFLARE_CLIENT_IP: z.enum(['auto', 'off']).default('auto'),
  /**
   * Bearer token a metrics scraper must present at /metrics. Unset, the endpoint is not served in production, since
   * it reveals the runtime, memory and every route's traffic; it stays open in development.
   */
  METRICS_TOKEN: z.string().min(16, 'must be at least 16 characters').optional(),
});

/** The names `proxy-addr` understands for "every address in this range". */
const PROXY_PRESETS = new Set(['loopback', 'linklocal', 'uniquelocal']);

/** Whether every entry names a proxy. A bare number is refused because fastify ignores a numeric `trustProxy`. */
function isProxyList(value: string): boolean {
  const parts = value.split(',').map((p) => p.trim());
  return parts.length > 0 && parts.every((p) => PROXY_PRESETS.has(p) || p.includes('.') || p.includes(':'));
}

/** `TRUST_PROXY` in the shape Fastify wants. */
export function trustProxyOption(value: string): boolean | string {
  if (value === 'false') return false;
  if (value === 'true') return true;
  return value;
}

export type AppConfig = Readonly<z.infer<typeof envSchema>>;

/** Parses and validates the environment, throwing with every invalid or missing variable so a bad deploy fails at boot. */
export function loadConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const result = envSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  const config = result.data;

  // Production guards fail at boot. They do not trip the local docker-compose stack, which runs as production with
  // a distinct JWT placeholder and no CORS wildcard.
  if (config.NODE_ENV === 'production') {
    const problems: string[] = [];
    if (!env.JWT_SECRET) {
      problems.push('  JWT_SECRET: required in production');
    } else if (env.JWT_SECRET === DEV_JWT_SECRET) {
      problems.push('  JWT_SECRET: the built-in development secret must not be used in production');
    }
    // its own key, or rotating JWT_SECRET later would take the registry with it
    if (config.IDENTITY_HASH_SECRET && config.IDENTITY_HASH_SECRET === config.JWT_SECRET) {
      problems.push('  IDENTITY_HASH_SECRET: must differ from JWT_SECRET');
    }
    if (config.CORS_ORIGINS.split(',').some((o) => o.trim() === '*')) {
      problems.push("  CORS_ORIGINS: wildcard '*' is not allowed in production — use an explicit origin allowlist");
    }
    // `true` would believe the client-written part of X-Forwarded-For, letting anyone pick an address for a fresh
    // rate-limit bucket, a clean risk score and someone else's name in the logs.
    if (config.TRUST_PROXY === 'true') {
      problems.push(
        "  TRUST_PROXY: 'true' trusts a client-supplied X-Forwarded-For and is not allowed in production — name the proxies instead",
      );
    }
    // Every emailed link starts with APP_BASE_URL; a trailing slash or http:// would break or downgrade them.
    if (!config.APP_BASE_URL.startsWith('https://')) {
      problems.push('  APP_BASE_URL: must be an https:// URL in production');
    }
    if (config.APP_BASE_URL.endsWith('/')) {
      problems.push('  APP_BASE_URL: must not end with a trailing slash');
    }
    // Media URLs are CDN_BASE_URL + '/' + key, so it must be a clean public HTTPS origin: never the private S3
    // endpoint, and no path, trailing slash or credentials.
    if (config.CDN_BASE_URL) {
      const raw = config.CDN_BASE_URL;
      if (!raw.startsWith('https://')) {
        problems.push('  CDN_BASE_URL: must be an https:// URL in production');
      }
      if (raw.endsWith('/')) {
        problems.push('  CDN_BASE_URL: must not end with a trailing slash');
      }
      let parsed: URL | null = null;
      try {
        parsed = new URL(raw);
      } catch {
        problems.push('  CDN_BASE_URL: is not a valid URL');
      }
      if (parsed) {
        if (parsed.pathname !== '/' && parsed.pathname !== '') {
          problems.push('  CDN_BASE_URL: must not include a path (e.g. /profile-photo) — only the origin');
        }
        if (parsed.username || parsed.password) {
          problems.push('  CDN_BASE_URL: must not contain credentials');
        }
      }
      if (config.S3_ENDPOINT && raw.replace(/\/$/, '') === config.S3_ENDPOINT.replace(/\/$/, '')) {
        problems.push('  CDN_BASE_URL: must be the public CDN/custom-domain, not the private S3_ENDPOINT');
      }
    }
    if (problems.length > 0) {
      throw new Error(`Invalid environment configuration:\n${problems.join('\n')}`);
    }
  }

  return Object.freeze(config);
}
