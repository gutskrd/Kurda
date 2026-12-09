import Fastify, { type FastifyInstance, type RouteOptions } from 'fastify';
import { readFileSync } from 'node:fs';
import type pg from 'pg';
import type { Redis } from 'ioredis';
import { registerAuthRoutes, signupCeiling } from './auth/routes.js';
import { setShuffleKey } from './content/exercises.js';
import { useLessonCatalogues } from './content/lesson-i18n.js';
import { Cache } from './cache/cache.js';
import { JobQueue } from './jobs/queue.js';
import { createStorage, preparePrivateStorage, type MediaStorage } from './media/storage.js';
import { registerImageUploadParser } from './media/uploadParser.js';
import { mediaLimits } from './media/mediaLimits.js';
import { createRedis, redisHealthCheck } from './cache/redis.js';
import { trustProxyOption, type AppConfig } from './config/env.js';
import { createListener, createPool, dbHealthCheck } from './db/pool.js';
import { HealthRegistry, notConfigured } from './health/registry.js';
import { setupMetrics } from './observability/metrics.js';
import { setupAuth } from './plugins/auth.js';
import { installActivationGate } from './plugins/activation.js';
import { setupErrorHandling } from './plugins/errors.js';
import { setupSecurityHeaders } from './plugins/security-headers.js';
import { setupClientIp } from './plugins/client-ip.js';
import { setupNetworkSightings } from './net/sightings.js';
import { setupCachePolicy } from './plugins/cache-policy.js';
import { setupValidation } from './plugins/validation.js';
import { setupRateLimit } from './ratelimit/plugin.js';
import { MemoryRateLimitStore, RedisRateLimitStore } from './ratelimit/store.js';
import { registerAchievementRoutes } from './achievements/routes.js';
import { AchievementsService } from './achievements/service.js';
import fastifyWebsocket from '@fastify/websocket';
import { TournamentService } from './tournament/service.js';
import { registerTournamentRoutes } from './tournament/routes.js';
import { ShopService } from './shop/service.js';
import { registerShopRoutes } from './shop/routes.js';
import { registerShopAdminRoutes } from './shop/admin-routes.js';
import { BundleService } from './shop/bundles.js';
import { registerBundleRoutes } from './shop/bundle-routes.js';
import { ArtOverrideService } from './art/overrides.js';
import { registerArtRoutes } from './art/routes.js';
import { RefreshedNotices } from './shop/refreshed.js';
import { GiftService } from './gifts/service.js';
import { registerGiftRoutes } from './gifts/routes.js';
import { registerVaultRoutes } from './vault/routes.js';
import { confirmSecretFrom } from './gifts/safety.js';
import { CosmeticsService } from './cosmetics/service.js';
import { registerCosmeticsRoutes } from './cosmetics/routes.js';
import { IapService } from './iap/service.js';
import { registerIapRoutes } from './iap/routes.js';
import { assertProductionVerifier, createReceiptVerifier, purchasesOff } from './iap/verifier.js';
import { FraudService } from './fraud/service.js';
import { registerFraudRoutes } from './fraud/routes.js';
import { EconomyService } from './economy/service.js';
import { registerEconomyRoutes } from './economy/routes.js';
import { WalletService } from './wallet/service.js';
import { createQueueConnection } from './jobs/queue.js';
import { LocalRoomBus, RedisRoomBus } from './realtime/bus.js';
import { MAX_CLIENT_MESSAGE_BYTES, RealtimeGateway, type GatewayOptions } from './realtime/gateway.js';
import { MemoryKV, RedisKV } from './realtime/kv.js';
import { endedSessions } from './realtime/sessions.js';
import { requestIdGenerator } from './plugins/request-id.js';
import { setupCors } from './plugins/cors.js';
import { registerUserRoutes } from './users/routes.js';
import { registerLessonRoutes } from './content/routes.js';
import { registerWalletRoutes } from './wallet/routes.js';
import { registerDailyGoalRoutes } from './goals/routes.js';
import { registerRoadRoutes } from './road/routes.js';
import { DailyRewardService } from './rewards/service.js';
import { registerDailyRewardRoutes } from './rewards/routes.js';
import { StreakService } from './streaks/service.js';
import { registerStreakRoutes } from './streaks/routes.js';
import { DailyQuestService } from './quests/service.js';
import { registerTreeRoutes } from './trees/routes.js';
import { TreeService } from './trees/service.js';
import { registerDailyQuestRoutes } from './quests/routes.js';
import { EarnService } from './earn/service.js';
import { registerEarnRoutes } from './earn/routes.js';
import { registerMembersBoxRoutes } from './plus/routes.js';
import { dailyFreePlayCounted, setDailyPlayCounted } from './plus/daily-play.js';
import { createProgression } from './badges/progression.js';
import { registerBadgeRoutes } from './badges/routes.js';
import { badgeNotices, scheduleBadgeJobs } from './jobs/badge-jobs.js';
import { registerLeagueRoutes } from './leagues/routes.js';
import { scheduleLeagueJobs } from './jobs/league-jobs.js';
import { progressNotices } from './notifications/progress-notices.js';
import { LeaderboardService } from './leaderboards/service.js';
import { registerLeaderboardRoutes } from './leaderboards/routes.js';
import { registerRankRoutes } from './ranks/routes.js';
import { FriendService } from './friends/service.js';
import { registerFriendRoutes } from './friends/routes.js';
import { SocialService } from './social/service.js';
import { registerSocialRoutes } from './social/routes.js';
import { registerSocialRailRoutes } from './social/rail-routes.js';
import { registerCollectionRoutes } from './social/collection-routes.js';
import { registerFeedRoutes } from './feed/routes.js';
import { ActivityService } from './activity/service.js';
import { registerActivityRoutes } from './activity/routes.js';
import { ChatService } from './chat/service.js';
import { registerChatRoutes, registerChatUnreadRoute } from './chat/routes.js';
import { registerTypingSocket } from './chat/typing.js';
import { SessionCache } from './auth/session-cache.js';
import { registerLetterRoutes } from './letters/routes.js';
import { LetterService } from './letters/service.js';
import { GroupService } from './groups/service.js';
import { registerGroupRoutes } from './groups/routes.js';
import { GroupChatService } from './groups/chat-service.js';
import { registerGroupChatRoutes } from './groups/chat-routes.js';
import { ModerationService } from './moderation/service.js';
import { registerModerationRoutes } from './moderation/routes.js';
import { registerReviewRoutes } from './review/routes.js';
import { registerPracticeRoutes } from './practice/routes.js';
import { registerLearnGameRoutes } from './games/routes.js';
import { registerWordleRoutes } from './game/wordle-routes.js';
import { registerWordleBattleRoutes } from './game/wordle-battle-routes.js';
import { registerRhymeRoutes } from './game/rhyme-routes.js';
import { registerRaceRoutes } from './game/race-routes.js';
import { registerRhymeMatchRoutes } from './game/rhyme-match-routes.js';
import { registerStoryGameRoutes } from './story-games/routes.js';
import { PlayEvents } from './play/events.js';
import { registerPlayRoutes } from './play/routes.js';
import { registerMultiplayerRoutes } from './mp/routes.js';
import { TrustService } from './trust/service.js';
import { AiModerationService } from './moderation/ai-service.js';
import { registerAiModerationRoutes, registerImageModerationRoutes } from './moderation/ai-routes.js';
import { registerModeration, type ModerationOptions } from './moderation/wire.js';
import { registerCopyright, type CopyrightWireOptions } from './copyright/wire.js';
import { setModerationKey } from './moderation/pseudonym.js';
import { setIdentityKey } from './moderation/identity-hash.js';
import { BotDetectionService } from './antibot/service.js';
import { registerAntibotRoutes } from './antibot/routes.js';
import { registerLibraryRoutes } from './library/routes.js';
import { LibraryService } from './library/service.js';
import { registerLibraryCommentRoutes } from './library/comment-routes.js';
import { registerLibraryReportRoutes } from './library/report-routes.js';
import { registerImagePostRoutes } from './images/routes.js';
import { registerImageInteractionRoutes } from './images/interaction-routes.js';
import { registerImageReportRoutes } from './images/report-routes.js';
import { registerTagRoutes } from './tags/routes.js';
import { ConfigService } from './admin/config-service.js';
import { registerConfigRoutes } from './admin/config-routes.js';
import { registerPhoneVerificationRoutes } from './auth/phone-routes.js';
import { PhoneVerificationService } from './auth/phone-verification-service.js';
import { StubSmsSender } from './auth/sms.js';
import { registerMediaRoutes } from './media/routes.js';
import { registerVoiceRoutes } from './media/voice-routes.js';
import { registerPlacementRoutes } from './placement/routes.js';
import { registerCourseMapRoutes } from './coursemap/routes.js';
import { registerPathJumpRoutes } from './jump/routes.js';
import { registerDictionaryRoutes } from './dictionary/routes.js';
import { AdminTotpService } from './admin/totp-service.js';
import { registerAdminRoutes } from './admin/routes.js';
import { AdminAccess } from './admin/owner-access.js';
import { installAdminGate } from './admin/admin-gate.js';
import { registerGameContentRoutes } from './admin/game-content-routes.js';
import { registerDictionaryImportRoutes } from './admin/dictionary-import-routes.js';
import { registerAlphabetAudioRoutes } from './alphabet/routes.js';
import { registerLessonAudioRoutes } from './lessonaudio/routes.js';
import { registerReactionRoutes } from './lessonaudio/reactions.js';
import { registerRecordingRoutes } from './recording/routes.js';
import { registerRecordingVoiceRoutes } from './speakers/routes.js';
import type { RecordingFileOptions } from './speakers/recording-file.js';
import { StoriesService } from './stories/service.js';
import { StoryAdminService } from './stories/admin-service.js';
import { registerStoryRoutes } from './stories/routes.js';
import { registerBookRoutes } from './books/routes.js';
import { registerCertificateRoutes } from './certificates/routes.js';
import { registerStoryAdminRoutes } from './stories/admin-routes.js';
import { seedStarterStories } from './stories/import.js';
import type { FerhengSource } from '@kurda/shared';
import { DeviceTokenService } from './push/tokens-service.js';
import { PushService } from './push/service.js';
import { createPushProvider } from './push/provider.js';
import { registerPushRoutes } from './push/routes.js';
import { EventService } from './events/service.js';
import { registerEventRoutes } from './events/routes.js';
import { QuestService, DbQuestMetrics } from './events/quest-service.js';
import { registerQuestRoutes } from './events/quest-routes.js';
import { NotificationPrefsService } from './notifications/prefs-service.js';
import { registerNotificationRoutes } from './notifications/routes.js';
import { InboxService } from './notifications/inbox-service.js';
import { registerInboxRoutes } from './notifications/inbox-routes.js';
import { StreakReminderService, pruneReminderLog } from './notifications/streak-reminder-service.js';
import { makePushSendJob, pushRecorded } from './jobs/push-jobs.js';
import { MessagePushes } from './chat/message-push.js';
import { ContentAdminService } from './content/admin-service.js';
import { seedStarterLessons } from './content/starter-lessons.js';
import { seedRoadLessons } from './content/road-seed.js';
import { RoadChapterWatch } from './content/road-chapters.js';
import { seedStarterGameContent } from './games/starters.js';
import { seedStarterLibrary } from './games/starter-library.js';
import { supersedeImpostorStarters } from './games/impostor-deck.js';
import { seedStarterLore } from './lore/starters.js';
import { seedDetectiveCases } from './games/detective-cases.js';
import { seedMemoryThiefDeck } from './games/memory-thief-deck.js';
import { seedRaceTexts } from './game/race-texts-seed.js';
import { registerContentAdminRoutes } from './content/admin-routes.js';
import { UserAdminService } from './admin/user-admin-service.js';
import { registerUserAdminRoutes } from './admin/user-admin-routes.js';
import { AuditService } from './admin/audit-service.js';
import { registerAuditLog } from './admin/audit-routes.js';
import { installRequestContext } from './security/context.js';
import { setupSecurityLog, type SecurityLogOptions } from './security/wire.js';
import { registerSecurityLogRoutes } from './security/routes.js';
import { SecurityLogReader } from './security/search.js';
import { registerMessageAccessRoutes } from './message-access/routes.js';
import { installScannerShield } from './security/shield.js';
import { installRawBodyGate } from './plugins/raw-body-gate.js';
import { MaintenanceService } from './maintenance/service.js';
import { installMaintenanceGate, registerMaintenanceRoutes } from './maintenance/routes.js';
import { AppVersionService } from './appversion/service.js';
import { appUpdateOfRequest, installAppVersionGate, registerAppVersionRoutes } from './appversion/routes.js';
import { Counter } from 'prom-client';
import { AnalyticsService, pruneAnalyticsEvents } from './analytics/service.js';
import { pruneSpentTokens } from './auth/retention.js';
import { upkeepPartitions } from './db/partition-upkeep.js';
import { FeedbackService } from './feedback/service.js';
import { registerFeedbackRoutes } from './feedback/routes.js';
import { EmailService } from './email/service.js';
import { createEmailProvider } from './email/provider.js';
import pino from 'pino';
import { LOG_REDACT, LOG_SERIALIZERS } from './observability/redact.js';
import { registerClientErrorRoutes } from './observability/client-errors.js';
import { createWorker } from './jobs/worker.js';
import { makeAnalyticsRollupJob, makeEconomyRollupJob } from './jobs/rollup-jobs.js';
import { DashboardService as RollupDashboards } from './analytics/dashboard-service.js';
import { EconomyService as RollupEconomy } from './economy/service.js';
import { grantBootstrapAdmins } from './admin/bootstrap-admins.js';
import { scheduleMaintenance } from './jobs/maintenance.js';
import { registerEmailWebhookRoutes } from './email/webhook-routes.js';
import { registerResendWebhookRoutes } from './email/resend-webhook.js';
import { registerEmailAdminRoutes } from './email/admin-routes.js';
import { ResendMailReader, SupportInbox } from './email/support-inbox.js';
import { DashboardService } from './analytics/dashboard-service.js';
import { registerDashboardRoutes } from './analytics/dashboard-routes.js';
import { ExperimentService } from './experiments/service.js';
import { registerExperimentRoutes } from './experiments/routes.js';
import { ParentalService } from './parental/service.js';
import { pruneParental } from './parental/gdpr.js';
import { setParentalMail, setParentalPush } from './parental/notices.js';
import { pushMutedByParent } from './parental/supervision.js';
import { registerParentalRoutes } from './parental/routes.js';
import { installChildGate } from './family/child-gate.js';
import { FamilyService } from './family/service.js';
import { ChildService } from './family/children.js';
import { ChildSessions } from './family/sessions.js';
import { registerFamilyRoutes } from './family/routes.js';
import { PairingWatch } from './family/pairing-watch.js';
import { GdprService } from './gdpr/service.js';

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
  setDailyPlayCounted(app, dailyFreePlayCounted(config));
  // a lesson text its translators have not reached is shown in English and said once, not on every request
  useLessonCatalogues({ log: (missing) => app.log.warn({ lessonLang: missing.lang, kind: missing.kind, text: missing.text }, 'lesson text not translated; shown in English') });

  // who the client is, read past the proxies once, before any hook asks
  setupClientIp(app, config);
  // and which request is being served, for the security log, from then on
  installRequestContext(app);

  setupCors(app, config);
  setupValidation(app);
  setupErrorHandling(app, config);
  setupSecurityHeaders(app);
  setupCachePolicy(app);
  const metricsRegistry = setupMetrics(app, config);


  const health = new HealthRegistry();
  if (config.DATABASE_URL) {
    // Four kept open: enough for a page's first requests to skip the handshake, few enough for a small database.
    const pool = createPool(config, { warm: 4, onIdleError: (err) => app.log.warn({ err }, 'an idle database connection was dropped') });
    app.decorate('db', pool);
    // Reconcile the configured admin allowlist once the server is up (idempotent; grants only to confirmed addresses).
    app.addHook('onReady', async () => {
      await grantBootstrapAdmins(pool, config.BOOTSTRAP_ADMIN_EMAILS, app.log, app.securityLog).catch((err) => {
        app.log.warn({ err }, 'bootstrap admin reconciliation failed');
      });
    });
    health.register('db', dbHealthCheck(pool));
    app.addHook('onClose', async () => {
      await pool.end();
    });
  } else {
    health.register('db', notConfigured('DATABASE_URL not set'));
  }
  if (config.REDIS_URL) {
    const redis = createRedis(config);
    app.decorate('redis', redis);
    app.decorate('cache', new Cache(redis, app.log));
    health.register('redis', redisHealthCheck(redis));
    const jobs = JobQueue.create(config, { log: app.log });
    app.decorate('jobs', jobs);
    // The API only enqueues, so something must consume the queue or verification and reset mail is never sent. The
    // worker runs in-process by default, which is safe alongside a dedicated worker; skipped under test.
    if (config.NODE_ENV !== 'test' && config.RUN_WORKER_IN_API !== 'false') {
      // Its own pino instance, since fastify's logger type is not pino's, and a distinct name keeps job logs separate.
      const worker = createWorker(config, pino({ level: config.LOG_LEVEL, name: 'hevalo-api-worker', redact: LOG_REDACT }));
      app.log.info('processing background jobs in-process (set RUN_WORKER_IN_API=false if a dedicated worker runs)');
      // The housekeeping and the dashboards' rollups are scheduled here (there may be no dedicated worker), with a one-time
      // catch-up: sign-ups and the economy aggregate from existing rows, so history fills at once.
      if (config.DATABASE_URL) {
        const analyticsJob = makeAnalyticsRollupJob(new RollupDashboards(app.db));
        const economyJob = makeEconomyRollupJob(new RollupEconomy(app.db));
        void (async () => {
          try {
            await scheduleMaintenance(jobs, app.db, createStorage(config));
            // Backfill once, not on every boot, since an idle host restarts often; each dashboard is checked against its own table.
            const backfills: Array<[string, typeof analyticsJob | typeof economyJob]> = [
              ['analytics_daily_metrics', analyticsJob],
              ['economy_daily', economyJob],
            ];
            for (const [table, job] of backfills) {
              // table names here are literals in this array, never user input
              const seeded = await app.db.query(`SELECT 1 FROM ${table} LIMIT 1`);
              if (seeded.rowCount) continue;
              await jobs.enqueue(job, { days: 60 });
              app.log.info({ table, job: job.name }, 'enqueued a one-time dashboard backfill');
            }
          } catch (err) {
            app.log.warn({ err }, 'failed to schedule dashboard rollups');
          }
        })();
      }
      app.addHook('onClose', async () => {
        await worker.close();
      });
    }
    app.addHook('onClose', async () => {
      await jobs.close();
      redis.disconnect();
    });
  } else {
    app.decorate('cache', new Cache(null, app.log));
    health.register('redis', notConfigured('REDIS_URL not set'));
  }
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
    adminTotp = new AdminTotpService(app.db);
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
    // Earned Zêr under the daily cap, and the staff-tunable rules shared by leagues, achievements, lessons and tournaments.
    const earnService = new EarnService(app.db, new WalletService(app.db));

    // Friends and friend milestones, needed by the services below.
    const friends = new FriendService(app.db);
    const activity = new ActivityService(app.db, friends);

    // Push: device tokens and queued delivery, gated by category preferences and quiet hours at delivery; set up here
    // because league and badge news below goes through it.
    const deviceTokens = new DeviceTokenService(app.db);
    const notificationPrefs = new NotificationPrefsService(app.db);
    const pushService = new PushService(deviceTokens, createPushProvider(config, app.log), notificationPrefs, (uid, n) => pushMutedByParent(app.db, uid, n));
    const inbox = new InboxService(app.db);
    const notices = progressNotices({ inbox, push: pushService, jobs: app.jobs });

    // Learning Leagues and badges. Learning XP joins the week's group; the week is settled on Monday and small groups
    // merged on Wednesday from the job queue (jobs/league-jobs.ts). Badges are counted from what happened and told
    // through the list, a realtime `badge_unlocked` (the gateway is looked up later, since it is set up further down) and
    // one push a day.
    const { xp: xpService, leagues, badges } = createProgression(app.db, {
      earn: earnService,
      activity,
      notices,
      badgeNotices: (badgeService) =>
        badgeNotices({
          inbox,
          realtime: (uid, ev) => app.realtime.notifyUser(uid, ev),
          badges: badgeService,
          push: pushService,
          jobs: app.jobs,
        }),
      weeklyGoalXp: config.LEAGUE_WEEKLY_GOAL_XP,
      log: app.log,
    });
    registerLeagueRoutes(app, leagues);
    registerBadgeRoutes(app, badges);
    if (config.NODE_ENV !== 'test') {
      if (app.jobs) {
        void scheduleLeagueJobs(app.jobs, leagues).catch((err) => app.log.warn({ err }, 'failed to schedule the league week'));
        void scheduleBadgeJobs(app.jobs, badges).catch((err) => app.log.warn({ err }, 'failed to schedule badge rarity'));
      } else {
        // no queue (one process, no Redis): the same idempotent runs, checked hourly and at startup
        const runLeagueWeek = () =>
          void leagues
            .settleDue()
            .then(() => leagues.mergeSmallGroups())
            .catch((err) => app.log.warn({ err }, 'league settle failed'));
        runLeagueWeek();
        const leagueWeek = setInterval(runLeagueWeek, 60 * 60 * 1000);
        const rarity = setInterval(
          () => void badges.computeRarity().catch((err) => app.log.warn({ err }, 'badge rarity failed')),
          24 * 60 * 60 * 1000,
        );
        app.addHook('onClose', async () => {
          clearInterval(leagueWeek);
          clearInterval(rarity);
        });
      }
    }

    // Game ranks and seasons have ended; their routes answer older phone builds with empty shapes.
    registerRankRoutes(app);

    // The daily upkeep of tables that only grow: monthly partitions made ahead and old notification months dropped
    // (db/partition-upkeep.ts), and stored analytics events past their retention. Runs in the API process and is
    // idempotent, so several replicas are harmless.
    const ensurePartitions = async (): Promise<void> => {
      await upkeepPartitions(app.db, app.log);
      await pruneAnalyticsEvents(app.db).catch((err) => app.log.warn({ err }, 'analytics event retention failed'));
      // and parental controls' minutes past keeping, and codes that can no longer be used
      await pruneParental(app.db).catch((err) => app.log.warn({ err }, 'parental controls retention failed'));
      // and sign-in tokens and email links a week past their expiry
      await pruneSpentTokens(app.db).catch((err) => app.log.warn({ err }, 'spent token retention failed'));
      // and streak-reminder send-log rows once their day can no longer gate a send
      await pruneReminderLog(app.db).catch((err) => app.log.warn({ err }, 'streak reminder log retention failed'));
    };
    void ensurePartitions();
    const partitionSweep = setInterval(() => void ensurePartitions(), 24 * 60 * 60 * 1000);
    app.addHook('onClose', async () => clearInterval(partitionSweep));

    // said on every production boot until it is set: without it nothing but the caps stands between a script and sign-up
    if (config.NODE_ENV === 'production' && !config.TURNSTILE_SECRET) {
      app.log.error(
        { signupDailyCeiling: signupCeiling(config) },
        'TURNSTILE_SECRET is not set: sign-up and the copyright form ask for no CAPTCHA, and sign-ups are held to SIGNUP_DAILY_CEILING_WITHOUT_CAPTCHA a day',
      );
    }
    registerAuthRoutes(app, config, adminAccess);
    // Optional phone verification with a stub sender until a provider is configured; it raises trust and is exported and
    // deleted with the account.
    registerPhoneVerificationRoutes(app, new PhoneVerificationService(app.db, { sms: new StubSmsSender() }));
    // The shared raw-image body parser for every through-server upload.
    registerImageUploadParser(app, mediaLimits(config).maxUploadBytes);
    registerUserRoutes(app, config);
    registerAchievementRoutes(app, earnService, activity);
    // The old achievements: only the tournament win still awards one; lessons, practice, Peyvok and Stories report to the
    // badges above.
    const achievements = new AchievementsService(app.db, earnService, activity);
    registerWalletRoutes(app);

    // friend + social + activity-feed routes
    registerFriendRoutes(app, friends);
    // Reports, cases, sanctions and appeals: one report service behind every report button.
    const moderationKit = registerModeration(app, config, { ...options.moderation, registry: metricsRegistry });
    // Copyright notices from the public /copyright page land in the same queue.
    registerCopyright(app, config, options.copyright);
    const social = new SocialService(app.db, friends);
    registerSocialRoutes(app, social, { reports: moderationKit.reports, trees: new TreeService(app.db, new WalletService(app.db)) });
    // A profile's icons and gifts, behind the same gate as the profile.
    registerCollectionRoutes(app, social);
    registerActivityRoutes(app, activity);
    // one wall for stories, poems and pictures — public, like the pages it replaces
    registerFeedRoutes(app);

    // Groups: ownerless groups are healed after account deletions, and removals, bans and requests to come back are
    // notifications pushed after the change commits.
    const groups = new GroupService(app.db, { push: pushRecorded(pushService, app.jobs), log: app.log });
    // Trust levels, velocity caps and spam auto-moderation.
    const trust = new TrustService(app.db, { redis: app.redis });
    // Automated content moderation: a spam and scam heuristic by default, provider-pluggable, feeding the review queue.
    const aiMod = new AiModerationService(app.db);
    registerAiModerationRoutes(app, aiMod);
    // The older "Automated flags" image routes, decided through the same picture checks as the Picture checks page.
    registerImageModerationRoutes(app, moderationKit.pictures.checks, moderationKit.pictures);
    // Behavioural bot detection: scoring, CAPTCHA gating and ledger reversal.
    registerAntibotRoutes(app, new BotDetectionService(app.db));
    // The community library: stories and poems, with text screened by automated moderation, and staff takedowns decided as
    // cases. A drawing on a post's paper is checked as any picture is before readers see it.
    registerLibraryRoutes(app, new LibraryService(app.db, { pictures: moderationKit.pictures }), aiMod, trust, moderationKit.cases);
    // Threaded comments on library posts.
    registerLibraryCommentRoutes(app, undefined, aiMod, trust);
    // Library reports into the shared moderation queue.
    registerLibraryReportRoutes(app, moderationKit.reports);
    // Community image posts, with the cost-safe through-server upload.
    registerImagePostRoutes(app, config, undefined, aiMod, trust);
    // Reactions and threaded comments on image posts, trust-gated and screened like library comments.
    registerImageInteractionRoutes(app, undefined, undefined, aiMod, trust);
    // Image post reports into the shared moderation queue.
    registerImageReportRoutes(app, moderationKit.reports);
    // User tags: main-tag precedence and claimable tags.
    registerTagRoutes(app);
    registerGroupRoutes(app, groups, trust, config, aiMod);
    const groupReconcile = setInterval(
      () => void groups.reconcileOwnerless().catch((err) => app.log.warn({ err }, 'group reconcile failed')),
      6 * 60 * 60 * 1000,
    );
    app.addHook('onClose', async () => clearInterval(groupReconcile));
    const requestExpiry = setInterval(
      () => void friends.expireOldRequests().catch((err) => app.log.warn({ err }, 'friend request expiry failed')),
      6 * 60 * 60 * 1000,
    );
    app.addHook('onClose', async () => clearInterval(requestExpiry));
    // The shop is registered with gifts, below the chats a gift is posted in. Profile cosmetics: equipping (access checked
    // on the server) and favourites.
    registerCosmeticsRoutes(app, new CosmeticsService(app.db));
    // Payment fraud: suspicious purchases are held for admin review.
    const fraudService = new FraudService(app.db, new WalletService(app.db));
    registerFraudRoutes(app, fraudService);
    // a stub verifier in production stops the boot here (iap/verifier.ts)
    const receiptVerifier = assertProductionVerifier(config, createReceiptVerifier(config));
    if (config.NODE_ENV === 'production' && purchasesOff(config)) {
      app.log.warn(
        'IAP is switched off (IAP_PURCHASES_OFF=true): purchases are REFUSED with 503 IAP_UNAVAILABLE ' +
          'and the apps hide buying. Set the store credentials, then turn the flag off.',
      );
      if (config.IAP_ALLOW_STUB === 'true') {
        app.log.warn('IAP_ALLOW_STUB is the old name for IAP_PURCHASES_OFF and is read as it: rename it in the dashboard.');
      }
    } else if (config.NODE_ENV === 'production') {
      // Which stores sell, for the deploy log: each opens once its own credentials are set.
      app.log.info({ apple: receiptVerifier.sells?.('apple') !== false, google: receiptVerifier.sells?.('google') !== false }, 'IAP store purchases open');
    }
    const iap = new IapService(
      app.db,
      new WalletService(app.db),
      receiptVerifier,
      config,
      fraudService,
      (k) => (app.storage ? app.storage.publicUrl(k) : null),
      app.log,
    );
    registerIapRoutes(app, iap, config, receiptVerifier);
    // subscriptions at their end are asked about again, so a renewal or lapse whose store notice was lost still counts
    if (receiptVerifier.refreshSubscription) {
      const sweep = setInterval(
        () => void iap.refreshDue().catch((err) => app.log.warn({ err }, 'subscription refresh failed')),
        60 * 60 * 1000,
      );
      app.addHook('onClose', async () => clearInterval(sweep));
    }

    // Economy monitoring: the ledger rolled into daily faucet and sink stats.
    const economy = new EconomyService(app.db);
    registerEconomyRoutes(app, economy);
    const rollupDay = () => {
      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      void economy.aggregateDay(yesterday).catch((err) => app.log.warn({ err }, 'economy rollup failed'));
      void economy.aggregateDay(now).catch((err) => app.log.warn({ err }, 'economy rollup failed'));
    };
    // With a queue the rollup job does this (jobs/maintenance.ts); the timer is for a process without one.
    if (!app.jobs) {
      const economyRollup = setInterval(rollupDay, 6 * 60 * 60 * 1000);
      app.addHook('onClose', async () => clearInterval(economyRollup));
    }
    registerLessonRoutes(app, earnService, xpService, badges);
    registerDailyGoalRoutes(app);
    // the road the learner built and named on their first screens
    registerRoadRoutes(app);
    registerDailyRewardRoutes(app, new DailyRewardService(app.db, new WalletService(app.db), (k) => (app.storage ? app.storage.publicUrl(k) : null)));
    // a Hevalo+ member's monthly box: Zêr, free gifts and that month's members-only item
    registerMembersBoxRoutes(app);
    // a streak that ended, won back by a day's learning (or a Hevalo+ member's free restore of the month)
    registerStreakRoutes(app, new StreakService(app.db, new WalletService(app.db)));
    // today's three quests, moved by finished lessons and practice, each paying a chest of Zêr
    registerDailyQuestRoutes(app, new DailyQuestService(app.db, new WalletService(app.db)));
    // the learner's tree: planted once, watered with what lessons earn, another kind bought with Zêr
    registerTreeRoutes(app, new TreeService(app.db, new WalletService(app.db)));
    registerReviewRoutes(app);
    registerPracticeRoutes(app, xpService, badges);
    // The learning games (Build a Sentence and after): approved content only, rounds made and checked here, paid by
    // performance, and their content's review in the admin panel.
    registerLearnGameRoutes(app, { xp: xpService, milestones: badges, config, recordingFiles: options.recordingFiles });
    registerWordleRoutes(app, { milestones: badges });
    // `play_changed` after every lobby change (play/events.ts), so clients need not poll; the gateway is looked up when
    // needed, since it is set up further down.
    const playEvents = new PlayEvents(
      app.db,
      {
        notifyUser: (uid, ev) => app.realtime.notifyUser(uid, ev as never),
        publish: (room, ev) => app.realtime.publish(room, ev as never),
      },
      { log: app.log },
    );
    // a finished Peyvok Battle, Rhyme Match or story game moves its players' badges
    playEvents.onFinished(
      (game, lobbyId) => void badges.onGameFinished(game, lobbyId).catch((err) => app.log.warn({ err }, 'game badges failed')),
    );
    // Peyvok Battle: server-authoritative and safe to poll.
    registerWordleBattleRoutes(app, { xp: xpService, onChange: (id, o) => playEvents.changed('wordle-battle', id, o) });
    registerRhymeRoutes(app, { milestones: badges });
    // typing race (solo time trial) over admin-curated texts
    registerRaceRoutes(app, { milestones: badges });
    // Rhyme 1v1 and free-for-all: server-authoritative and safe to poll.
    registerRhymeMatchRoutes(app, { xp: xpService, onChange: (id, o) => playEvents.changed('rhyme-match', id, o) });

    // Leaderboards: Redis sorted sets rebuilt from Postgres when read and a few minutes old, not on a timer.
    const leaderboards = new LeaderboardService(app.db, app.redis, {
      publicUrl: (key) => (app.storage ? app.storage.publicUrl(key) : null),
    });
    registerLeaderboardRoutes(app, leaderboards);

    registerMediaRoutes(app, config);
    // Cost-safe through-server voice-note upload.
    registerVoiceRoutes(app, config);
    registerPlacementRoutes(app);
    registerCourseMapRoutes(app);
    // jumping ahead on the path: a short test that opens a later unit
    registerPathJumpRoutes(app);
    // a word saved to the list moves the Gencîne badge
    registerDictionaryRoutes(app, badges);

    // Admin roles and mandatory TOTP 2FA; adminTotp is set whenever a database is configured, which this branch requires.
    registerAdminRoutes(app, adminTotp!);
    registerGameContentRoutes(app);
    // starting a dictionary import from the panel, so it needs no shell on the host
    registerDictionaryImportRoutes(app, options.ferheng);
    // recordings for the alphabet page, made in the admin panel
    registerAlphabetAudioRoutes(app, config);
    // And the Kurdish lessons use, delivered with their exercises; a take may complete a Kurmanji Road chapter, which then
    // goes online by itself (content/road-chapters.ts), except under test, where no road is seeded.
    const roadChapters = new RoadChapterWatch(app.db, app.log);
    registerLessonAudioRoutes(app, config, config.NODE_ENV === 'test' ? undefined : () => void roadChapters.nudge());
    // Hevalo's and Xezo's recorded reactions, which the apps play at moments anywhere.
    registerReactionRoutes(app);
    // And who says each of those recordings, set or changed after recording.
    registerRecordingVoiceRoutes(app, config, options.recordingFiles);
    // And everything each voice says, for the "Record by person" page; Road lessons only in files are listed too, except
    // under test, where nothing is seeded.
    registerRecordingRoutes(app, { withRoadFiles: config.NODE_ENV !== 'test' });
    // Stories: reading for everyone, writing in the admin panel, and the starter stories seeded once each, published and
    // kept as their files say until changed in the panel. Not under test, where seeding has its own tests.
    registerStoryRoutes(app, new StoriesService(app.db, app.cache));
    // and the Hevalo book: the road's chapters that are online, as a PDF to keep
    registerBookRoutes(app);
    // and the road certificate: earned from the learner's own records, checked by its number on Hevalo's site
    registerCertificateRoutes(app, { origin: config.APP_BASE_URL });
    registerStoryAdminRoutes(app, new StoryAdminService(app.db, app.cache));
    if (config.NODE_ENV !== 'test') {
      app.addHook('onReady', async () => {
        await seedStarterStories(app.db, app.log, undefined, app.cache);
      });
    }
    // Admin content management: draft, review, publish, with optimistic locking.
    registerContentAdminRoutes(app, new ContentAdminService(app.db), adminTotp!);
    // And the starter lessons, seeded once each as drafts to record and publish, then the Kurmanji Road's, each once as a
    // draft in its own course (content/road-seed.ts).
    if (config.NODE_ENV !== 'test') {
      app.addHook('onReady', async () => {
        await seedStarterLessons(app.db, app.log);
        await seedRoadLessons(app.db, app.log);
        // A chapter whose lines were all recorded before its lessons arrived goes online now.
        await roadChapters.nudge();
        // And the learning games' starters: the first case, from the Road's lines once present (games/starters.ts), then each
        // game's first rows, made once from the course and published (games/starter-library.ts).
        await seedStarterGameContent(app.db, app.log);
        await seedStarterLibrary(app.db, app.log, app.cache);
        // The library's Impostor starters give way to the curated deck on this start, not only the next.
        await supersedeImpostorStarters(app.db, app.log, app.cache);
        // And the Stories' starter riddles and proverbs, published and kept as their files say until changed (lore/starters.ts).
        await seedStarterLore(app.db, app.log);
        // And Detective's cases and the Memory Thief's deck, kept as their files say until a row is changed
        // (games/detective-cases.ts, games/memory-thief-deck.ts); both read the course and stories seeded above.
        await seedDetectiveCases(app.db, app.log, app.cache);
        await seedMemoryThiefDeck(app.db, app.log, app.cache);
        // And the typing race's built-in texts, cut from the same stories, lessons, proverbs and riddles (game/race-texts-seed.ts).
        await seedRaceTexts(app.db, app.log);
      });
    }
    // the push and notification services set up with the leagues, above
    registerNotificationRoutes(app, notificationPrefs);
    registerInboxRoutes(app, inbox);
    registerPushRoutes(app, deviceTokens, pushService, inbox);
    // Parental controls: a parent's link to a teen, the teen's limits, and the minutes beat; notices through the inbox
    // and push like any other, and the emails a parent gets when a teen asks to leave and when the link ends.
    setParentalPush(pushRecorded(pushService, app.jobs));
    setParentalMail(app.jobs ?? null);
    registerParentalRoutes(
      app,
      new ParentalService(app.db, {
        push: pushRecorded(pushService, app.jobs),
        jobs: app.jobs,
        publicUrl: (k) => (app.storage ? app.storage.publicUrl(k) : null),
        log: app.log,
      }),
    );

    // Families and child profiles: a family's members and board, the profiles parents make for children, and the ways a
    // child is signed in; the daily upkeep tells a parent of a 13th birthday and lets an unused profile go.
    const families = new FamilyService(app.db, { publicUrl: (k) => (app.storage ? app.storage.publicUrl(k) : null) });
    const familyGdpr = new GdprService(app.db, { storage: app.storage, jobs: app.jobs, log: app.log });
    const childProfiles = new ChildService(app.db, {
      jobs: app.jobs ?? null,
      gdpr: familyGdpr,
      config,
      publicUrl: (k) => (app.storage ? app.storage.publicUrl(k) : null),
      log: app.log,
    });
    families.useChildren(childProfiles);
    const pairingWatch = new PairingWatch({ redis: app.hasDecorator('redis') ? app.redis : null, log: app.log, registry: metricsRegistry });
    registerFamilyRoutes(app, config, { families, children: childProfiles, sessions: new ChildSessions(app.db, config), gdpr: familyGdpr, pairingWatch });
    if (config.NODE_ENV !== 'test') {
      const familyUpkeep = () => void childProfiles.upkeep().catch((err) => app.log.warn({ err }, 'family upkeep failed'));
      familyUpkeep();
      const familySweep = setInterval(familyUpkeep, 24 * 60 * 60 * 1000);
      app.addHook('onClose', async () => clearInterval(familySweep));
    }

    // Personalized streak reminders, hourly, by local time.
    const streakReminders = new StreakReminderService(app.db, {
      enqueue: async (reminders) => {
        // job path records to the inbox in the worker; inline path records here
        if (app.jobs) await app.jobs.enqueueMany(makePushSendJob(pushService), reminders);
        else {
          for (const { userId, notification } of reminders) {
            await inbox.record(userId, notification);
            await pushService.deliver(userId, notification);
          }
        }
      },
    });
    const reminderSweep = setInterval(
      () => void streakReminders.runHourly().catch((err) => app.log.warn({ err }, 'streak reminder run failed')),
      60 * 60 * 1000,
    );
    // Config-driven events: data-defined windows with a boundary-cached list.
    const events = new EventService(app.db, app.cache);
    registerEventRoutes(app, events);
    // Shop and event config with dual-admin approval.
    // and the earn rules and an admin's own Hevalo+, which pay Zêr, and a bundle's price of 500 or more, through the
    // same Approvals
    const userAdmin = new UserAdminService(app.db, new WalletService(app.db), moderationKit);
    const bundleService = new BundleService(app.db, new WalletService(app.db), (k) => (app.storage ? app.storage.publicUrl(k) : null));
    const bundleAudit = new AuditService(app.db);
    const approvals = new ConfigService(app.db, {
      shop: new ShopService(app.db, new WalletService(app.db), app.cache),
      events,
      earn: earnService,
      plus: async (adminId, change, approvedBy) =>
        (await userAdmin.grantPlus(adminId, change.userId, change.days, change.reason, undefined, new Date(), approvedBy)).ok,
      bundles: {
        priceProblem: (id, price) => bundleService.priceProblem(id, price),
        setPrice: async (id, price, adminId) => void (await bundleService.editBundle(bundleAudit, adminId, 'approvals', id, { price }, { approved: true })),
      },
    });
    registerConfigRoutes(app, approvals);
    registerEarnRoutes(app, earnService, approvals);
    // Event quests and reward claims: progress from the ledgers over the event window, claims paying Zêr with a 72-hour
    // grace period.
    registerQuestRoutes(
      app,
      new QuestService(app.db, events, new WalletService(app.db), new DbQuestMetrics(app.db)),
    );
    app.addHook('onClose', async () => clearInterval(reminderSweep));
    // Admin user management: search, detail, moderation and ledger adjustments, sharing the moderation services so the
    // second-approval count matches.
    registerUserAdminRoutes(app, userAdmin, adminTotp!, approvals);
    // Immutable audit trail logging every admin change and search.
    registerAuditLog(app, new AuditService(app.db), adminTotp!);
    // the security log: sign-ins, lockouts, attacks and staff access, for superadmins
    registerSecurityLogRoutes(app, new SecurityLogReader(app.db, config.JWT_SECRET, app.securityLog), adminTotp!);
    // safety reviews of one account's letters and chats, and the Access log every admin can read
    registerMessageAccessRoutes(app, moderationKit.access, adminTotp!);
    // Behavioural event tracking: schema-validated, deduplicated, day-partitioned.
    const droppedEvents = new Counter({
      name: 'analytics_events_dropped_total',
      help: 'Analytics events rejected on ingest, by reason',
      labelNames: ['reason'],
      registers: [metricsRegistry],
    });
    // Only experiment exposures are stored now; no app sends events of its own.
    const analytics = new AnalyticsService(app.db, { onDropped: (reason) => droppedEvents.inc({ reason }) });
    // The one-time rating box, Send feedback, the store prompt's limits, and the admin's feedback inbox.
    registerFeedbackRoutes(app, new FeedbackService(app.db, { secret: config.JWT_SECRET }));
    // Transactional email: the bounce and complaint webhook feeds suppression; sends run in the worker's job.
    const emailProvider = createEmailProvider(config, app.log);
    const emailService = new EmailService(app.db, emailProvider);
    registerEmailWebhookRoutes(app, emailService, config.EMAIL_WEBHOOK_SECRET);
    // The support inbox: mail to the support address arrives by the provider's webhook and is read and answered in the
    // admin panel.
    const supportInbox = new SupportInbox(app.db, {
      reader: config.RESEND_INBOX_API_KEY ? new ResendMailReader(config.RESEND_INBOX_API_KEY) : null,
      provider: emailProvider,
      from: config.SUPPORT_EMAIL_FROM,
      ...(config.ZAGROSIAN_EMAIL_FROM ? { zagrosianFrom: config.ZAGROSIAN_EMAIL_FROM } : {}),
    });
    registerResendWebhookRoutes(app, { secret: config.RESEND_WEBHOOK_SECRET, email: emailService, inbox: supportInbox });
    registerEmailAdminRoutes(app, { config, provider: emailProvider, inbox: supportInbox });

    // Core dashboards: daily-refreshed DAU, retention and funnel rollups.
    const dashboards = new DashboardService(app.db);
    registerDashboardRoutes(app, dashboards);
    // as the economy's above: the queue's rollup job, or this timer without a queue
    if (!app.jobs) {
      const dashboardRefresh = setInterval(
        () => void dashboards.refreshDay().catch((err) => app.log.warn({ err }, 'dashboard refresh failed')),
        24 * 60 * 60 * 1000,
      );
      app.addHook('onClose', async () => clearInterval(dashboardRefresh));
    }

    // A/B experiments: deterministic bucketing and exposure logging.
    registerExperimentRoutes(app, new ExperimentService(app.db, analytics));

    // Realtime gateway: several nodes with Redis, one without.
    const kv = app.redis ? new RedisKV(app.redis) : new MemoryKV();
    const bus = app.redis
      ? new RedisRoomBus(app.redis, createQueueConnection(config))
      : new LocalRoomBus();
    // a socket stops when its session does: signed out, a new password, a ban (realtime/sessions.ts)
    const realtime = new RealtimeGateway(kv, bus, { sessionsEnded: endedSessions(app.db), ...options.gateway });
    app.decorate('realtime', realtime);
    // a client message is a few dozen bytes; the library's default limit is 100 MiB
    app.register(fastifyWebsocket, { options: { maxPayload: MAX_CLIENT_MESSAGE_BYTES } });
    app.register(async (scoped) => {
      realtime.registerRoutes(scoped);
    });

    // Chat moderation: profanity filter, reports and escalation mutes.
    const moderation = new ModerationService(app.db, { reports: moderationKit.reports });
    registerModerationRoutes(app, moderation);

    // Direct messages: sent over HTTP, pushed and acknowledged over the WebSocket; a message to a friend moves the Name badge.
    // Messages, direct and in groups, reach phones once they are live, a busy chat at most once a minute; they stay out of
    // the notification list, which the chats' own unread counts make needless (chat/message-push.ts).
    const messagePushes = new MessagePushes(app.db, {
      send: async (pushes) => {
        if (app.jobs) return app.jobs.enqueueMany(makePushSendJob(pushService), pushes.map((p) => ({ ...p, recorded: true })));
        await Promise.all(pushes.map((p) => pushService.deliver(p.userId, p.notification)));
      },
      ...(app.redis ? { firstIn: async (key: string, ms: number) => (await app.redis.set(key, '1', 'PX', ms, 'NX')) === 'OK' } : {}),
      log: app.log,
    });
    const chat = new ChatService(
      app.db,
      friends,
      { notifyUser: (uid, ev) => realtime.notifyUser(uid, ev as never) },
      moderation,
      badges,
      messagePushes,
      app.log,
    );
    registerChatRoutes(app, chat, trust, aiMod);

    // Letters by bird: pen pals in Kurdish, met by sending a bird out, within an age band (letters/service.ts).
    const letterService = new LetterService(app.db, {
      moderation,
      inbox,
      push: pushRecorded(pushService, app.jobs),
      // an open window or correspondence hears of every change as it happens, and reads the page again
      realtime: { notifyUser: (uid, ev) => realtime.notifyUser(uid, ev as never) },
      log: app.log,
      wallet: new WalletService(app.db),
      // a drawing is checked as any picture is before the letter is delivered
      pictures: moderationKit.pictures,
    });
    registerLetterRoutes(app, letterService);
    // and once a person approves it, its reader hears of it the way any letter's reader does
    moderationKit.pictures.useLetters(letterService);

    // Group chat: per-group room fan-out over the bus, with moderation.
    const groupChat = new GroupChatService(
      app.db,
      groups,
      { publish: (r, ev) => realtime.publish(r, ev as never), invite: (r, uid, ttl) => realtime.invite(r, uid, ttl) },
      moderation,
      messagePushes,
    );
    registerGroupChatRoutes(app, groupChat, trust);
    // Typing pings over the live connection, under the routes' checks; the routes stay for when it is down.
    registerTypingSocket(realtime, {
      db: app.db,
      ...(sessions ? { readSession: sessions.read } : {}),
      chat,
      groupChat,
      limits: rateLimits,
      offline: async () => (await maintenance!.notice()) !== null,
      security: app.securityLog,
      log: app.log,
    });
    // The badges' unread counts, direct and group, without the conversation list.
    registerChatUnreadRoute(app, chat, groupChat);

    // Story games: Postgres holds the game, and long-polls are woken across instances over the room bus.
    const storyGames = registerStoryGameRoutes(app, { bus, xp: xpService, milestones: badges, friends });
    // The multiplayer learning games: one engine and set of tables, long-polls woken over the bus, free text through the
    // chat pipeline, and `play_changed` on every change.
    const multiplayer = registerMultiplayerRoutes(app, {
      bus,
      xp: xpService,
      freeText: { moderation, trust, aiMod },
      onChange: (game, id, o) => playEvents.changed(game, id, o),
      friends,
    });

    // Shop and gifts: a gift bought in the shop or from a chat arrives as a chat message either way, so it needs both chats.
    const shopWallet = new WalletService(app.db);
    const shop = new ShopService(app.db, shopWallet, app.cache);
    const gifts = new GiftService(
      app.db,
      {
        wallet: shopWallet,
        shop,
        friends,
        groupChat,
        realtime: {
          notifyUser: (uid, ev) => realtime.notifyUser(uid, ev),
          publish: (r, ev) => realtime.publish(r, ev),
        },
        inbox,
        moderation,
        badges,
        log: app.log,
        messagePushes,
        // big gifts' confirmations, signed apart from the access tokens the same secret signs
        confirmSecret: confirmSecretFrom(config.JWT_SECRET),
      },
      (k) => (app.storage ? app.storage.publicUrl(k) : null),
    );
    registerShopRoutes(app, shop, {
      gifts,
      // Owners of items whose art was replaced get the one-time notice and keep the item.
      refreshed: new RefreshedNotices(app.db),
    });
    // the admin's art uploads, partial edits, and delete-or-retire
    registerShopAdminRoutes(app, shop, config);
    // themed sets sold for less than their parts, gifts for the bag included
    registerBundleRoutes(app, bundleService);
    // Pictures put in place of the built-in art: badges, emblems, frames, default avatars, event banners.
    registerArtRoutes(app, new ArtOverrideService(app.db, (key) => (app.storage ? app.storage.publicUrl(key) : null)));
    // taking Hevalo offline for a while, and the status the apps ask while it is
    registerMaintenanceRoutes(app, maintenance!, (header) => appUpdateOfRequest(appVersions!, header));
    // the oldest phone app version allowed and the newest in the stores
    registerAppVersionRoutes(app, appVersions!);
    registerGiftRoutes(app, gifts);
    // the gift vault: a Hevalo+ member who is a known adult sells gifts given to them back to Hevalo for Zêr
    registerVaultRoutes(app);

    // Inviting friends to any online game, game cards in chats, and playing again: one join rule and invite flow for all.
    registerPlayRoutes(app, {
      events: playEvents,
      xp: xpService,
      friends,
      groups,
      inbox,
      // An invite's card is not pushed as a message: the invite pushes itself, and not when it is held from the friend.
      chat: new ChatService(app.db, friends, { notifyUser: (uid, ev) => realtime.notifyUser(uid, ev as never) }, moderation),
      groupChat,
      stories: storyGames,
      multiplayer,
      pushes: messagePushes,
    });

    // The social rail's single read, so a poll cannot leave the badge and list disagreeing.
    registerSocialRailRoutes(app, { friends, groups, groupChat, inbox });

    // Tournaments: admin brackets with admin-entered results, shown by no client until there is a game to play.
    const tournaments = new TournamentService(app.db, new WalletService(app.db), earnService, achievements, app.log);
    registerTournamentRoutes(app, tournaments);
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
    };
    /** Why authentication failed, when a credential was presented. */
    authFailure?: import('./plugins/auth.js').AuthFailure;
  }
}
