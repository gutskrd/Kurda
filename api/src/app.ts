/**
 * Builds the Hevalo API: the request plumbing and the connections, then the hooks every route sits behind, then the
 * routes area by area (src/app/) and the periodic sweeps (jobs/sweeps.ts). Order matters here: every gate is installed
 * before the first route, and the areas are registered in the order their routes always have been.
 */
import Fastify, { type FastifyInstance, type RouteOptions } from 'fastify';
import { readFileSync } from 'node:fs';
import type pg from 'pg';
import type { Redis } from 'ioredis';
import type { FerhengSource } from '@kurda/shared';
import { installAdminGate } from './admin/admin-gate.js';
import { AdminAccess } from './admin/owner-access.js';
import { consoleRelyingParty } from './admin/passkeys.js';
import { AdminTotpService } from './admin/totp-service.js';
import { connectDatabase, connectRedis } from './app/connections.js';
import { registerPurchases, registerShopAndPlay } from './app/commerce.js';
import { registerAccounts, registerCommunity, registerLiveSocial, registerNotificationsAndFamilies } from './app/community.js';
import { registerCourseContent, registerLearning, registerProgression } from './app/learning.js';
import { registerOperations } from './app/operations.js';
import { ActivityService } from './activity/service.js';
import { AppVersionService } from './appversion/service.js';
import { installAppVersionGate } from './appversion/routes.js';
import { signupCeiling } from './auth/routes.js';
import { SessionCache } from './auth/session-cache.js';
import type { Cache } from './cache/cache.js';
import { trustProxyOption, type AppConfig } from './config/env.js';
import { setShuffleKey } from './content/exercises.js';
import { useLessonCatalogues } from './content/lesson-i18n.js';
import type { CopyrightWireOptions } from './copyright/wire.js';
import { createListener } from './db/pool.js';
import { EarnService } from './earn/service.js';
import { installChildGate } from './family/child-gate.js';
import { FriendService } from './friends/service.js';
import { HealthRegistry } from './health/registry.js';
import type { JobQueue } from './jobs/queue.js';
import { startSweeps } from './jobs/sweeps.js';
import { MaintenanceService } from './maintenance/service.js';
import { installMaintenanceGate } from './maintenance/routes.js';
import { createStorage, preparePrivateStorage, type MediaStorage } from './media/storage.js';
import { setIdentityKey } from './moderation/identity-hash.js';
import { setModerationKey } from './moderation/pseudonym.js';
import type { ModerationOptions } from './moderation/wire.js';
import { setupNetworkSightings } from './net/sightings.js';
import { InboxService } from './notifications/inbox-service.js';
import { NotificationPrefsService } from './notifications/prefs-service.js';
import { registerClientErrorRoutes } from './observability/client-errors.js';
import { setupMetrics } from './observability/metrics.js';
import { LOG_REDACT, LOG_SERIALIZERS } from './observability/redact.js';
import { OneLineLog } from './observability/request-log.js';
import { pushMutedByParent } from './parental/supervision.js';
import { installActivationGate } from './plugins/activation.js';
import { setupAuth } from './plugins/auth.js';
import { setupCachePolicy } from './plugins/cache-policy.js';
import { setupClientIp } from './plugins/client-ip.js';
import { setupCors } from './plugins/cors.js';
import { setupErrorHandling } from './plugins/errors.js';
import { dailyFreePlayCounted, setDailyPlayCounted } from './plus/daily-play.js';
import { installRawBodyGate } from './plugins/raw-body-gate.js';
import { requestIdGenerator } from './plugins/request-id.js';
import { setupSecurityHeaders } from './plugins/security-headers.js';
import { setupValidation } from './plugins/validation.js';
import { createPushProvider } from './push/provider.js';
import { PushService, redisNudgeCap } from './push/service.js';
import { DeviceTokenService } from './push/tokens-service.js';
import { setupRateLimit } from './ratelimit/plugin.js';
import { MemoryRateLimitStore, RedisRateLimitStore } from './ratelimit/store.js';
import type { GatewayOptions, RealtimeGateway } from './realtime/gateway.js';
import { installRequestContext } from './security/context.js';
import { installScannerShield } from './security/shield.js';
import { setupSecurityLog, type SecurityLogOptions } from './security/wire.js';
import { ShopService } from './shop/service.js';
import type { RecordingFileOptions } from './speakers/recording-file.js';
import { GardenService } from './garden/service.js';
import { WalletService } from './wallet/service.js';

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
) as { version: string };

export interface BuildAppOptions {
  /** Test seam: every route as it is registered, for the tests that walk the route table. */
  onRoute?: (route: RouteOptions) => void;
  /** Test seam: shrink heartbeat windows etc. */
  gateway?: GatewayOptions;
  /** Test seam: where a dictionary import reads its words from; the real source downloads 65 MB over about ninety minutes, which no test should start. */
  ferheng?: FerhengSource;
  /** Test seams for moderation: the moderator count, the urgent-report mailer and the picture checker. */
  moderation?: ModerationOptions;
  /** where the security log's alert emails go (security/wire.ts) */
  security?: SecurityLogOptions;
  /** Test seam for copyright notices: where their emails go. */
  copyright?: CopyrightWireOptions;
  /** Test seam for reading a recording's file from another site: the fetch, the name lookup, the time allowed. */
  recordingFiles?: RecordingFileOptions;
  /** Test seam: the clock offline mode reads. The setting is one row every test file shares, so a test runs it days ahead where only its own app sees it on. */
  maintenanceClock?: () => Date;
  /**
   * Test seam: keep the sign-in read (auth/session-cache.ts) under test too. It is off there by default, since tests
   * change accounts by hand and ask at once, before the notice of the change has had its moment to arrive.
   */
  sessionCache?: boolean;
}

export function buildApp(config: AppConfig, options: BuildAppOptions = {}): FastifyInstance {
  // the lesson shuffle is keyed with a server secret, never with what the client sees
  setShuffleKey(config.JWT_SECRET);
  // and moderation's pseudonyms with the same secret; the ban registry with its own, when one is set
  setModerationKey(config.JWT_SECRET);
  setIdentityKey(config.IDENTITY_HASH_SECRET);
  const app = Fastify({
    // Start-up seeding of stories, lessons and game decks runs in onReady hooks, which fastify cuts off at this limit;
    // the 10 s default is too short for a first seed on a small server, and a cut-off start fails the deploy.
    pluginTimeout: 120_000,
    logger: {
      level: config.LOG_LEVEL,
      // pretty logs are a dev nicety; structured JSON everywhere else
      transport: config.NODE_ENV === 'development' ? { target: 'pino-pretty' } : undefined,
      // Personal data never reaches log storage (observability/redact.ts).
      redact: LOG_REDACT,
      serializers: LOG_SERIALIZERS,
    },
    logController: new OneLineLog(),
    // An upstream request id when it looks like one, else a fresh one; read here, not by fastify, which takes any text.
    requestIdHeader: false,
    genReqId: requestIdGenerator(),
    // A whole request, body included, within two minutes: fastify otherwise turns off Node's own limit, so a client
    // dripping a body would hold its connection forever. Two minutes covers the largest upload on a slow phone.
    requestTimeout: 120_000,
    // who the client is, when there is a proxy in between — see TRUST_PROXY
    trustProxy: trustProxyOption(config.TRUST_PROXY),
  });
  if (options.onRoute) app.addHook('onRoute', options.onRoute);
  // a lesson text its translators have not reached is shown in English and said once, not on every request
  useLessonCatalogues({ log: (missing) => app.log.warn({ lessonLang: missing.lang, kind: missing.kind, text: missing.text }, 'lesson text not translated; shown in English') });

  // who the client is, read past the proxies once, before any hook asks
  setupClientIp(app, config);
  setDailyPlayCounted(app, dailyFreePlayCounted(config));
  // and which request is being served, for the security log, from then on
  installRequestContext(app);

  setupCors(app, config);
  setupValidation(app);
  setupErrorHandling(app, config);
  setupSecurityHeaders(app);
  setupCachePolicy(app);
  const metricsRegistry = setupMetrics(app, config);

  const health = new HealthRegistry();
  connectDatabase(app, config, health);
  connectRedis(app, config, health);
  app.decorate('health', health);
  // before the gate, the limiter and sign-in, which all record into it
  setupSecurityLog(app, config, options.security);

  // Hook order matters: authenticate, log the user id, then rate limit, since user-keyed limits need req.user. The admin
  // TOTP service is declared here because the 2FA gate must be installed before any route.
  let adminTotp: AdminTotpService | undefined;
  let adminAccess: AdminAccess | undefined;
  let sessions: SessionCache | null = null;
  if (config.DATABASE_URL) {
    // The sign-in read, kept a few seconds while a listener hears of every change to it.
    if (config.SESSION_CACHE_SECONDS > 0 && (config.NODE_ENV !== 'test' || options.sessionCache === true)) {
      const cache = new SessionCache(app.db, () => createListener(config), { ttlMs: config.SESSION_CACHE_SECONDS * 1000, log: app.log });
      app.addHook('onReady', () => cache.start());
      app.addHook('onClose', () => cache.stop());
      sessions = cache;
    }
    app.decorate('sessions', sessions);
    setupAuth(app, config, sessions?.read);
    // An unverified account cannot write anything. Installed before every route, since a preHandler hook applies only to
    // routes added after it.
    installActivationGate(app);
    // A child's profile reaches only what a child may use, and only from the phone (family/child-gate.ts); before every
    // route for the same reason.
    installChildGate(app, config);

    // Mandatory 2FA on every staff-only route, as one hook so new routes are covered. It reads the route table, so it must
    // be installed here, before any route: a fastify hook only applies to routes added after it.
    adminTotp = new AdminTotpService(app.db, config.JWT_SECRET, consoleRelyingParty(config));
    const secondFactor = adminTotp;
    // authenticator secrets stored before sealing are sealed once the database is reachable; a failure leaves them for the next start
    app.addHook('onReady', async () => {
      const sealed = await secondFactor.sealLegacySecrets().catch((err: unknown) => {
        app.log.warn({ err }, 'could not seal stored authenticator secrets');
        return 0;
      });
      if (sealed > 0) app.log.info({ sealed }, 'sealed stored authenticator secrets');
    });
    adminAccess = new AdminAccess(app.db, config);
    // whether the console is for every staff role, or only the addresses listed
    app.log.info({ listedAddressesOnly: adminAccess.listed }, 'admin console access');
    installAdminGate(app, adminTotp, adminAccess);

    // Which network each signed-in account is on, for account linking, and the daily prune of that and risk decisions;
    // also before any route.
    setupNetworkSightings(app, { pruneAtStart: config.NODE_ENV !== 'test' });
  }
  app.addHook('onRequest', async (req) => {
    if (req.user?.id) {
      req.log = req.log.child({ userId: req.user.id });
    }
  });

  // Scanner probes (PHP scripts, CMS admin pages, secrets files) are answered "not found" at once, and a network that
  // keeps probing is shut out while signed out: after the session is read, before any rate limit is spent.
  installScannerShield(app, { redis: app.hasDecorator('redis') ? app.redis : undefined });
  // Upload bodies only for the routes that store uploads, refused before they are read anywhere else.
  installRawBodyGate(app);

  // Hevalo taken offline from the admin: every request but the console's and staff's gets the offline notice, before
  // any route and any rate limit.
  let maintenance: MaintenanceService | undefined;
  // A phone app older than the oldest version allowed gets only the update screen, after the offline notice.
  let appVersions: AppVersionService | undefined;
  if (config.DATABASE_URL) {
    maintenance = new MaintenanceService(app.db, (key) => (app.storage ? app.storage.publicUrl(key) : null), app.securityLog, options.maintenanceClock);
    installMaintenanceGate(app, maintenance);
    appVersions = new AppVersionService(app.db, app.securityLog);
    installAppVersionGate(app, appVersions);
  }

  // Shares the app's Redis connection; commands fail fast when Redis is down, and the limiter then allows requests.
  // one store, so a typing ping over the live connection spends the same budget as its route (chat/typing.ts)
  const rateLimits = app.redis ? new RedisRateLimitStore(app.redis) : new MemoryRateLimitStore();
  setupRateLimit(app, rateLimits, {
    onLimited: (req, limit) => app.securityLog.record('request.rate_limited', { userId: req.user?.id ?? null, details: limit }),
  });

  const storage = createStorage(config);
  if (storage) {
    app.decorate('storage', storage);
    // A private bucket for evidence and data exports, checked and filled with older private files once the server is up
    // (media/storage.ts).
    if (storage.hasPrivateBucket && config.NODE_ENV !== 'test') {
      app.addHook('onReady', async () => {
        void preparePrivateStorage(storage, app.log);
      });
    }
  }
  // auth + user endpoints need the database
  if (config.DATABASE_URL) {
    // One wallet, shop and garden service for every area: each holds only the pool (and the shop the cache), no state.
    const wallet = new WalletService(app.db);
    const shop = new ShopService(app.db, wallet, app.cache);
    // Stored pictures' public addresses, read when asked, since a test may set the storage after the app is built.
    const publicUrl = (key: string) => (app.storage ? app.storage.publicUrl(key) : null);
    const gardens = new GardenService(app.db, wallet, publicUrl);
    // Earned Zêr under the daily cap, and the staff-tunable rules shared by leagues, achievements, lessons and tournaments.
    const earn = new EarnService(app.db, wallet);

    // Friends and friend milestones, needed by the services below.
    const friends = new FriendService(app.db);
    const activity = new ActivityService(app.db, friends);

    // Push: device tokens and queued delivery, gated by category preferences, quiet hours and the day's few nudges at delivery; set up here
    // because league and badge news below goes through it.
    const deviceTokens = new DeviceTokenService(app.db);
    const notificationPrefs = new NotificationPrefsService(app.db);
    const push = new PushService(
      deviceTokens,
      createPushProvider(config, app.log),
      notificationPrefs,
      (uid, n) => pushMutedByParent(app.db, uid, n),
      app.redis ? redisNudgeCap(app.redis) : undefined,
    );
    const inbox = new InboxService(app.db);

    const progression = registerProgression(app, config, { earn, activity, push, inbox });

    // said on every production boot until it is set: without it nothing but the caps stands between a script and sign-up
    if (config.NODE_ENV === 'production' && !config.TURNSTILE_SECRET) {
      app.log.error(
        { signupDailyCeiling: signupCeiling(config) },
        'TURNSTILE_SECRET is not set: sign-up and the copyright form ask for no CAPTCHA, and sign-ups are held to SIGNUP_DAILY_CEILING_WITHOUT_CAPTCHA a day',
      );
    }
    const consoleSignIn = adminAccess && adminTotp ? { access: adminAccess, totp: adminTotp } : undefined;
    const { achievements } = registerAccounts(app, config, { consoleSignIn, wallet, earn, activity });
    const community = registerCommunity(app, config, options, { metricsRegistry, friends, activity, gardens, push });
    const { economy, subscriptions, plusReminders } = registerPurchases(app, config, { wallet, inbox, push, publicUrl });
    const { playEvents } = registerLearning(app, config, options, { ...progression, wallet, earn, gardens, publicUrl, push, inbox, friends });
    // adminTotp, maintenance and appVersions are set whenever a database is configured, which this branch requires
    registerCourseContent(app, config, options, adminTotp!);
    const { children, streakReminders } = registerNotificationsAndFamilies(app, config, {
      metricsRegistry,
      deviceTokens,
      notificationPrefs,
      push,
      inbox,
      publicUrl,
    });
    const { bundles, dashboards } = registerOperations(app, config, {
      wallet,
      shop,
      earn,
      moderationKit: community.moderationKit,
      adminTotp: adminTotp!,
      adminAccess: adminAccess!,
      metricsRegistry,
      publicUrl,
      inbox,
      push,
    });
    const { xp, leagues, badges } = progression;
    const live = registerLiveSocial(app, config, options, {
      ...community,
      friends,
      gardens,
      push,
      inbox,
      wallet,
      xp,
      badges,
      playEvents,
      sessions,
      rateLimits,
      maintenance: maintenance!,
    });
    registerShopAndPlay(app, config, {
      ...live,
      push,
      wallet,
      shop,
      bundles,
      friends,
      groups: community.groups,
      inbox,
      xp,
      badges,
      earn,
      achievements,
      playEvents,
      maintenance: maintenance!,
      appVersions: appVersions!,
      adminTotp: adminTotp!,
      publicUrl,
    });

    startSweeps(app, config, { leagues, badges, groups: community.groups, subscriptions, plusReminders, economy, dashboards, children, streakReminders });
  }

  // crash reports from the apps, into the log; needs neither the database nor a signed-in caller
  registerClientErrorRoutes(app);

  // The platform's health check calls this every few seconds, so its request logs are kept at warn and above.
  app.get('/health', { logLevel: 'warn' }, async (_req, reply) => {
    const result = await health.run();
    // Degraded still answers 200 so load balancers keep routing while a non-critical dependency flaps.
    return reply.code(200).send(result);
  });

  app.get('/version', async () => ({
    version: pkg.version,
    sha: config.GIT_SHA,
    env: config.NODE_ENV,
  }));

  // This address serves the apps, not search: crawlers are told to stay out, and the platform's start-up check of "/" gets a plain answer.
  app.get('/robots.txt', { logLevel: 'warn' }, async (_req, reply) =>
    reply.type('text/plain; charset=utf-8').header('cache-control', 'public, max-age=86400').send('User-agent: *\nDisallow: /\n'),
  );
  app.get('/', { logLevel: 'warn' }, async (_req, reply) => reply.header('x-robots-tag', 'noindex').send({ service: 'hevalo-api' }));

  return app;
}

declare module 'fastify' {
  interface FastifyInstance {
    health: HealthRegistry;
    db: pg.Pool;
    redis: Redis;
    cache: Cache;
    /** Present when REDIS_URL is configured. */
    jobs?: JobQueue;
    /** Present when the S3_* env group is configured. */
    storage?: MediaStorage;
    /** Present when DATABASE_URL is configured. */
    realtime: RealtimeGateway;
    /** The sign-in read's cache, when it is on (auth/session-cache.ts). */
    sessions: SessionCache | null;
  }
  interface FastifyRequest {
    /** Set by the auth middleware for valid, active sessions. */
    user?: {
      id: string;
      roles: string[];
      familyId?: string;
      emailVerified: boolean;
      /** A birth month on record, as the auth middleware read it with the account (users/age.ts `requireBirthMonth`). */
      birthMonthKnown?: boolean;
      /** a guest account (auth/guest.ts): learning only, until claimed (`requireAccount`) */
      guest?: boolean;
      /** held while a person checks whether it belongs to someone banned (moderation/restrictions.ts `requireNotHeld`) */
      held?: boolean;
      /** a live parent link, as the session read found it; false lets the parental guards skip their read */
      supervised?: boolean;
      /** a child's profile (family/), held to what a child may use by the child gate */
      child?: boolean;
      /** the country the account is used from, as the edge stamped it (users.seen_country) */
      country?: string | null;
      /** the country rule for younger teens that holds for this account now (shared/src/country-rules.ts), or null */
      here?: import('@kurda/shared').SocialRuleState | null;
    };
    /** Why authentication failed, when a credential was presented. */
    authFailure?: import('./plugins/auth.js').AuthFailure;
  }
}
