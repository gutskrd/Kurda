/**
 * The periodic sweeps the API process runs on its own timers: the daily upkeep of tables that only grow, ownerless
 * groups and stale friend requests, subscriptions at their end and Hevalo+ billing reminders, families' daily upkeep,
 * the hourly streak reminders and an hourly look at how full picture storage is; and, without a job queue, the league
 * week, badge rarity and the economy and dashboard rollups the queue otherwise runs. Every run is idempotent, so several replicas are harmless; a failed run is logged
 * and the next one tries again.
 * All of them stop when the app closes.
 */
import type { FastifyInstance } from 'fastify';
import { pruneAnalyticsEvents } from '../analytics/service.js';
import type { DashboardService } from '../analytics/dashboard-service.js';
import { pruneSpentTokens } from '../auth/retention.js';
import type { BadgeService } from '../badges/service.js';
import type { AppConfig } from '../config/env.js';
import { upkeepPartitions } from '../db/partition-upkeep.js';
import type { EconomyService } from '../economy/service.js';
import type { ChildService } from '../family/children.js';
import type { FriendService } from '../friends/service.js';
import type { GroupService } from '../groups/service.js';
import type { PlusReminders } from '../iap/reminders.js';
import type { IapService } from '../iap/service.js';
import type { LeagueService } from '../leagues/service.js';
import { mediaLimits } from '../media/mediaLimits.js';
import { MediaUsageService, warnIfStorageNearlyFull } from '../media/mediaUsage.js';
import { pruneReminderLog, type StreakReminderService } from '../notifications/streak-reminder-service.js';
import { pruneParental } from '../parental/gdpr.js';
import { scheduleBadgeJobs } from './badge-jobs.js';
import { scheduleLeagueJobs } from './league-jobs.js';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export interface SweepServices {
  leagues: LeagueService;
  badges: BadgeService;
  groups: GroupService;
  friends: FriendService;
  /** the purchases service, when the stores can be asked about a subscription again; null when they cannot */
  subscriptions: IapService | null;
  /** reminders before a free week ends or a yearly plan renews, from our own table alone */
  plusReminders: PlusReminders;
  economy: EconomyService;
  dashboards: DashboardService;
  children: ChildService;
  streakReminders: StreakReminderService;
}

/** Start every sweep, and clear their timers when the app closes. Needs the database (`app.db`). */
export function startSweeps(app: FastifyInstance, config: AppConfig, s: SweepServices): void {
  const timers: NodeJS.Timeout[] = [];
  const every = (ms: number, run: () => void): void => {
    timers.push(setInterval(run, ms));
  };
  const warn = (msg: string) => (err: unknown) => app.log.warn({ err }, msg);

  // The league week (settled on Monday, small groups merged on Wednesday) and badge rarity run from the job queue
  // (jobs/league-jobs.ts, jobs/badge-jobs.ts). With no queue (one process, no Redis), the same idempotent runs are
  // checked hourly and at startup.
  if (config.NODE_ENV !== 'test') {
    if (app.jobs) {
      void scheduleLeagueJobs(app.jobs, s.leagues).catch(warn('failed to schedule the league week'));
      void scheduleBadgeJobs(app.jobs, s.badges).catch(warn('failed to schedule badge rarity'));
    } else {
      const runLeagueWeek = () =>
        void s.leagues
          .settleDue()
          .then(() => s.leagues.mergeSmallGroups())
          .catch(warn('league settle failed'));
      runLeagueWeek();
      every(HOUR_MS, runLeagueWeek);
      every(DAY_MS, () => void s.badges.computeRarity().catch(warn('badge rarity failed')));
    }
  }

  // The daily upkeep of tables that only grow: monthly partitions made ahead and old notification months dropped
  // (db/partition-upkeep.ts), and stored analytics events past their retention; at startup too.
  const upkeep = async (): Promise<void> => {
    await upkeepPartitions(app.db, app.log);
    await pruneAnalyticsEvents(app.db).catch(warn('analytics event retention failed'));
    // and parental controls' minutes past keeping, and codes that can no longer be used
    await pruneParental(app.db).catch(warn('parental controls retention failed'));
    // and sign-in tokens and email links a week past their expiry
    await pruneSpentTokens(app.db).catch(warn('spent token retention failed'));
    // and streak-reminder send-log rows once their day can no longer gate a send
    await pruneReminderLog(app.db).catch(warn('streak reminder log retention failed'));
  };
  void upkeep();
  every(DAY_MS, () => void upkeep());

  // Groups left without an owner by account deletions are healed, and friend requests nobody answered expire.
  every(6 * HOUR_MS, () => void s.groups.reconcileOwnerless().catch(warn('group reconcile failed')));
  every(6 * HOUR_MS, () => void s.friends.expireOldRequests().catch(warn('friend request expiry failed')));

  // Subscriptions at their end are asked about again, so a renewal or lapse whose store notice was lost still counts.
  const subscriptions = s.subscriptions;
  if (subscriptions) every(HOUR_MS, () => void subscriptions.refreshDue().catch(warn('subscription refresh failed')));
  // And members are reminded before a free week ends or a yearly plan renews, whether or not the stores can be asked.
  every(HOUR_MS, () => void s.plusReminders.runDue().catch(warn('Hevalo+ reminders failed')));

  // With a queue the rollup job does this (jobs/maintenance.ts); the timer is for a process without one.
  if (!app.jobs) {
    every(6 * HOUR_MS, () => {
      const now = new Date();
      const yesterday = new Date(now.getTime() - DAY_MS);
      void s.economy.aggregateDay(yesterday).catch(warn('economy rollup failed'));
      void s.economy.aggregateDay(now).catch(warn('economy rollup failed'));
    });
  }

  // A parent is told of a 13th birthday, and an unused child profile goes; at startup too.
  if (config.NODE_ENV !== 'test') {
    const familyUpkeep = () => void s.children.upkeep().catch(warn('family upkeep failed'));
    familyUpkeep();
    every(DAY_MS, familyUpkeep);
  }

  // Admins hear when picture storage is nearly full, before uploads would pause for everyone.
  const storage = new MediaUsageService(app.db, null);
  every(HOUR_MS, () => void warnIfStorageNearlyFull(app.db, storage, mediaLimits(config).storageLimitBytes).catch(warn('storage check failed')));

  // Personalized streak reminders, hourly, by local time.
  every(HOUR_MS, () => void s.streakReminders.runHourly().catch(warn('streak reminder run failed')));

  // as the economy's above: the queue's rollup job, or this timer without a queue
  if (!app.jobs) every(DAY_MS, () => void s.dashboards.refreshDay().catch(warn('dashboard refresh failed')));

  app.addHook('onClose', async () => {
    for (const timer of timers) clearInterval(timer);
  });
}
