/**
 * The app's connections, each registered with the health check and closed with the app: the Postgres pool (with the
 * admin allowlist reconciled once the server is up), and Redis with the cache and the job queue. Where the queue is
 * consumed in this process, the housekeeping jobs and the dashboards' rollups are scheduled here too.
 */
import type { FastifyInstance } from 'fastify';
import pino from 'pino';
import { grantBootstrapAdmins } from '../admin/bootstrap-admins.js';
import { DashboardService } from '../analytics/dashboard-service.js';
import { Cache } from '../cache/cache.js';
import { createRedis, redisHealthCheck } from '../cache/redis.js';
import type { AppConfig } from '../config/env.js';
import { answerOftenFrom } from '../db/often.js';
import { OFTEN_LIFETIME_SEC, OFTEN_POOL_MAX, createPool, dbHealthCheck, openWarmConnections } from '../db/pool.js';
import { EconomyService } from '../economy/service.js';
import { notConfigured, type HealthRegistry } from '../health/registry.js';
import { scheduleMaintenance } from '../jobs/maintenance.js';
import { JobQueue } from '../jobs/queue.js';
import { makeAnalyticsRollupJob, makeEconomyRollupJob } from '../jobs/rollup-jobs.js';
import { createWorker } from '../jobs/worker.js';
import { createStorage } from '../media/storage.js';
import { LOG_REDACT } from '../observability/redact.js';

/** The pool as `app.db`, when DATABASE_URL is set. */
export function connectDatabase(app: FastifyInstance, config: AppConfig, health: HealthRegistry): void {
  if (!config.DATABASE_URL) {
    health.register('db', notConfigured('DATABASE_URL not set'));
    return;
  }
  // Kept open: two for anything and two for the often-asked questions. Enough for a page's first requests to skip the
  // handshake, few enough for a small database.
  const onIdleError = (err: Error): void => app.log.warn({ err }, 'an idle database connection was dropped');
  const pool = createPool(config, { warm: 2, onIdleError });
  app.decorate('db', pool);
  // Not under test, where many apps share one database and would use up its connections.
  if (config.NODE_ENV !== 'test') {
    const often = createPool(config, { role: 'often', warm: OFTEN_POOL_MAX, lifetimeSec: OFTEN_LIFETIME_SEC, onIdleError });
    answerOftenFrom(pool, often);
    app.addHook('onReady', async () => {
      await Promise.all([openWarmConnections(pool), openWarmConnections(often)]).catch((err) =>
        app.log.warn({ err }, 'the warm database connections could not be opened at start'),
      );
    });
    app.addHook('onClose', async () => {
      await often.end();
    });
  }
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
}

/** Redis as `app.redis`, the cache over it, and the job queue as `app.jobs`, when REDIS_URL is set; a cache without it. */
export function connectRedis(app: FastifyInstance, config: AppConfig, health: HealthRegistry): void {
  if (!config.REDIS_URL) {
    app.decorate('cache', new Cache(null, app.log));
    health.register('redis', notConfigured('REDIS_URL not set'));
    return;
  }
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
    if (config.DATABASE_URL) scheduleHousekeeping(app, config, jobs);
    app.addHook('onClose', async () => {
      await worker.close();
    });
  }
  app.addHook('onClose', async () => {
    await jobs.close();
    redis.disconnect();
  });
}

/**
 * The housekeeping and the dashboards' rollups, scheduled here since there may be no dedicated worker, with a one-time
 * catch-up: sign-ups and the economy aggregate from existing rows, so history fills at once.
 */
function scheduleHousekeeping(app: FastifyInstance, config: AppConfig, jobs: JobQueue): void {
  const analyticsJob = makeAnalyticsRollupJob(new DashboardService(app.db));
  const economyJob = makeEconomyRollupJob(new EconomyService(app.db));
  void (async () => {
    try {
      await scheduleMaintenance(jobs, app.db, createStorage(config));
      // Backfill once, not on every boot, since an idle host restarts often; each dashboard is checked against its own table.
      const backfills: Array<[string, typeof analyticsJob | typeof economyJob]> = [
        ['analytics_daily_metrics', analyticsJob],
        ['analytics_learning', analyticsJob],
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
