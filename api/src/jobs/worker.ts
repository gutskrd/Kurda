import { DelayedError, Worker } from 'bullmq';
import type pino from 'pino';
import type { AppConfig } from '../config/env.js';
import { createPool } from '../db/pool.js';
import { GdprService } from '../gdpr/service.js';
import { appleTokens } from '../auth/apple-tokens.js';
import { createRedis } from '../cache/redis.js';
import { standaloneStoryGames } from '../story-games/standalone.js';
import { standaloneMultiplayer } from '../mp/standalone.js';
import { MediaService } from '../media/service.js';
import { createStorage } from '../media/storage.js';
import { makeCleanupOrphansJob } from './cleanup-orphans.js';
import { makeAnonymizeJob, makeExportJob } from './gdpr-jobs.js';
import { makePurgeGuestsJob } from './guest-jobs.js';
import { makeWalletReconcileJob } from './wallet-jobs.js';
import { makePlusGiftSettleJob } from './plus-gift-jobs.js';
import { makeRoyalTakeOffJob } from './royal-jobs.js';
import { makeRecordsRetentionJob } from './retention-jobs.js';
import { makeBotScoringJob } from './antibot-jobs.js';
import { makeAuditSealJob } from './audit-seal-jobs.js';
import { SecurityLog } from '../security/log.js';
import { BotDetectionService } from '../antibot/service.js';
import { WalletReconciler } from '../wallet/reconcile.js';
import { makePushSendJob, pushRecorded } from './push-jobs.js';
import { letterPushStillNews } from '../letters/notice.js';
import { PushService, redisNudgeCap } from '../push/service.js';
import { DeviceTokenService } from '../push/tokens-service.js';
import { createPushProvider } from '../push/provider.js';
import { NotificationPrefsService } from '../notifications/prefs-service.js';
import { pushMutedByParent } from '../parental/supervision.js';
import { setParentalMail, setParentalPush } from '../parental/notices.js';
import { setFriendNews } from '../social/friend-news.js';
import { setMentionNews } from '../social/mentions.js';
import { InboxService } from '../notifications/inbox-service.js';
import { sendEmailJob, makeSendEmailJob } from './email.js';
import { EmailService } from '../email/service.js';
import { createEmailProvider } from '../email/provider.js';
import { DashboardService } from '../analytics/dashboard-service.js';
import { EconomyService } from '../economy/service.js';
import { makeAnalyticsRollupJob, makeEconomyRollupJob } from './rollup-jobs.js';
import { JobQueue, QUEUE_NAME, createQueueConnection } from './queue.js';
import { makeLeagueMergeJob, makeLeagueSettleJob } from './league-jobs.js';
import { makeRojCleanupJob } from './roj-jobs.js';
import { createProgression } from '../badges/progression.js';
import { badgeNotices, makeBadgePushJob, makeBadgeRarityJob } from './badge-jobs.js';
import { RedisRoomPublisher } from '../realtime/bus.js';
import { EarnService } from '../earn/service.js';
import { WalletService } from '../wallet/service.js';
import { ActivityService } from '../activity/service.js';
import { FriendService } from '../friends/service.js';
import { progressNotices } from '../notifications/progress-notices.js';
import { JobRegistry } from './registry.js';

export function buildRegistry(config?: AppConfig, log?: pino.Logger): JobRegistry {
  const registry = new JobRegistry();
  if (config?.DATABASE_URL) {
    const pool = createPool(config, { role: 'worker' });
    // The real, suppression-aware email sender; the stub only without a database.
    registry.register(makeSendEmailJob(new EmailService(pool, createEmailProvider(config))));
    const storage = createStorage(config);
    if (storage) {
      registry.register(makeCleanupOrphansJob(new MediaService(pool, storage)));
    }
    // A closing account leaves its story games, which can finish one for the others: paid as the API pays, with the API
    // instances told over Redis so players' screens move on.
    const storyGames = standaloneStoryGames(pool, { redis: config.REDIS_URL ? createRedis(config) : null, log });
    // and the multiplayer learning games, the same way
    const multiplayer = standaloneMultiplayer(pool, { redis: config.REDIS_URL ? createRedis(config) : null, log });
    // the grace period's end revokes what Sign in with Apple issued, as Apple requires
    // and it reads back the addresses the security log still keeps, for an export
    const gdpr = new GdprService(pool, { storage, storyGames, multiplayer, log, apple: appleTokens(config, pool, { log }), addressSecret: config.JWT_SECRET });
    registry.register(makeAnonymizeJob(gdpr));
    // the same close for the guests nobody has touched in two months
    registry.register(makePurgeGuestsJob(gdpr));
    // the daily check that every balance still equals its ledger
    registry.register(makeWalletReconcileJob(new WalletReconciler(pool)));
    // gifted Hevalo+ laid out again once a day, for whatever no store notice reported
    registry.register(makePlusGiftSettleJob(pool));
    // and the royal set taken off whoever is no longer a member, each hour
    registry.register(makeRoyalTakeOffJob(pool));
    // and, once a day, the records whose time to keep has passed
    registry.register(makeRecordsRetentionJob(gdpr, pool));
    // and the Roj whose thirty days are over, with their pictures
    registry.register(makeRojCleanupJob(pool, storage));
    // and the day's bot scoring, whose flagged accounts wait for a person
    registry.register(makeBotScoringJob(new BotDetectionService(pool)));
    // and the nightly check of the staff audit trail; a break is a critical event, which the API's alert sweep emails
    registry.register(makeAuditSealJob(pool, { security: new SecurityLog(pool, { secret: config.JWT_SECRET, log }), storage }));
    if (storage) {
      registry.register(makeExportJob(gdpr));
    }
    const redis = config.REDIS_URL ? createRedis(config) : undefined;
    // Queued push delivery, gated by preferences, a parent's switches and the day's few nudges at delivery time.
    const push = new PushService(
      new DeviceTokenService(pool),
      createPushProvider(config, log),
      new NotificationPrefsService(pool),
      (userId, notification) => pushMutedByParent(pool, userId, notification),
      redis ? redisNudgeCap(redis) : undefined,
    );
    const queue = config.REDIS_URL ? JobQueue.create(config) : null;
    // That check can find a link whose time is up and end it here, so its notices and the parent's email go as on the API.
    setParentalPush(pushRecorded(push, queue));
    setParentalMail(queue);
    // a post that goes up here once its picture is cleared tells the people it mentions
    setMentionNews({ pool, push: progressNotices({ inbox: new InboxService(pool), push, jobs: queue }).push, log });
    // and the writer's friends
    setFriendNews({ pool, inbox: new InboxService(pool), push, jobs: queue, redis, log });
    // A letter's push held by quiet hours is queued again for when they end, and goes only if the letter still waits.
    registry.register(
      makePushSendJob(push, new InboxService(pool), {
        later: queue ? async (payload, delayMs, key) => void (await queue.enqueue(makePushSendJob(push), payload, { delayMs, idempotencyKey: key })) : undefined,
        stillNews: letterPushStillNews(pool),
      }),
    );
    // The league week (Monday's settle, Wednesday's merge) and the badges' nightly rarity and daily push. Promotion news
    // goes through the queue as ordinary pushes; a badge a settle unlocks is celebrated on the API instances via the bus.
    const inbox = new InboxService(pool);
    const bus = redis ? new RedisRoomPublisher(redis) : null;
    const { leagues, badges } = createProgression(pool, {
      earn: new EarnService(pool, new WalletService(pool)),
      activity: new ActivityService(pool, new FriendService(pool)),
      notices: progressNotices({ inbox, push, jobs: queue }),
      badgeNotices: (badgeService) =>
        badgeNotices({
          inbox,
          realtime: async (userId, event) => {
            await bus?.publish(`user:${userId}`, event);
          },
          badges: badgeService,
          push,
          jobs: queue,
        }),
      weeklyGoalXp: config.LEAGUE_WEEKLY_GOAL_XP,
      log,
    });
    registry.register(makeLeagueSettleJob(leagues));
    registry.register(makeLeagueMergeJob(leagues));
    registry.register(makeBadgeRarityJob(badges));
    registry.register(makeBadgePushJob(badges, push));
    // the dashboards read pre-aggregated tables; without these they stay empty
    registry.register(makeAnalyticsRollupJob(new DashboardService(pool)));
    registry.register(makeEconomyRollupJob(new EconomyService(pool)));
  } else {
    registry.register(sendEmailJob);
  }
  return registry;
}

/** How long a worker waits before an unknown job comes round again, or null once it is too old to still be a deploy. */
export const UNKNOWN_JOB_RETRY_MS = 60_000;
export const UNKNOWN_JOB_PATIENCE_MS = 30 * 60_000;

/**
 * During a deploy the new code can schedule a job the old worker has no handler for yet; it is put back for the new
 * worker to take rather than failed. A job still unknown after half an hour is a real mistake and fails as before.
 */
export function unknownJobWait(createdAt: number, now: number): number | null {
  return now - createdAt < UNKNOWN_JOB_PATIENCE_MS ? UNKNOWN_JOB_RETRY_MS : null;
}

export function createWorker(
  config: AppConfig,
  log: pino.Logger,
  registry: JobRegistry = buildRegistry(config, log),
): Worker {
  const worker = new Worker(
    QUEUE_NAME,
    async (job, token) => {
      const def = registry.get(job.name);
      if (!def) {
        const wait = unknownJobWait(job.timestamp, Date.now());
        if (wait !== null && token) {
          await job.moveToDelayed(Date.now() + wait, token);
          throw new DelayedError();
        }
        throw new Error(`no handler registered for job "${job.name}"`);
      }
      const parsed = def.schema.safeParse(job.data);
      if (!parsed.success) {
        throw new Error(`payload for "${job.name}" failed schema validation`);
      }
      await def.handler(parsed.data, {
        log: log.child({ jobId: job.id, jobName: job.name }),
        attempt: job.attemptsMade + 1,
        key: `${job.id}@${job.timestamp}`,
      });
    },
    {
      connection: createQueueConnection(config),
      concurrency: 5,
    },
  );

  worker.on('failed', (job, err) => {
    if (!job) return;
    const exhausted = job.attemptsMade >= (job.opts.attempts ?? 1);
    if (exhausted) {
      // Alert: the job is now in the dead-letter set and will not retry.
      log.error(
        { jobId: job.id, jobName: job.name, attempts: job.attemptsMade, err: err.message },
        'job exhausted retries — moved to DLQ',
      );
    } else {
      log.warn(
        { jobId: job.id, jobName: job.name, attempt: job.attemptsMade, err: err.message },
        'job failed; will retry with backoff',
      );
    }
  });

  return worker;
}
