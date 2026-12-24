import { describe, expect, it } from 'vitest';
import type pg from 'pg';
import { AUDIT_SEAL_JOB_NAME } from './audit-seal-jobs.js';
import { scheduleMaintenance } from './maintenance.js';
import type { JobQueue } from './queue.js';
import { PLUS_GIFT_SETTLE_JOB_NAME } from './plus-gift-jobs.js';
import { ROYAL_TAKE_OFF_JOB_NAME } from './royal-jobs.js';
import { RECORDS_RETENTION_JOB_NAME } from './retention-jobs.js';
import { ROJ_CLEANUP_JOB_NAME } from './roj-jobs.js';
import { BOT_SCORING_JOB_NAME } from './antibot-jobs.js';
import { ANALYTICS_ROLLUP_JOB, ECONOMY_ROLLUP_JOB, ROLLUP_INTERVAL_MS, ROLLUP_WINDOW_DAYS } from './rollup-jobs.js';

/** A queue that records the schedules asked of it. */
function recordingQueue(): { queue: JobQueue; schedules: Array<{ name: string; everyMs: number; payload: unknown }> } {
  const schedules: Array<{ name: string; everyMs: number; payload: unknown }> = [];
  const queue = {
    scheduleEvery: async (def: { name: string }, everyMs: number, payload: unknown) => {
      schedules.push({ name: def.name, everyMs, payload });
    },
  } as unknown as JobQueue;
  return { queue, schedules };
}

describe('scheduleMaintenance', () => {
  it('schedules the dashboards’ rollups with the housekeeping, so a dedicated worker keeps them too', async () => {
    const { queue, schedules } = recordingQueue();
    const scheduled = await scheduleMaintenance(queue, {} as pg.Pool, null);
    for (const name of [ANALYTICS_ROLLUP_JOB, ECONOMY_ROLLUP_JOB]) {
      expect(scheduled).toContain(name);
      expect(schedules).toContainEqual({ name, everyMs: ROLLUP_INTERVAL_MS, payload: { days: ROLLUP_WINDOW_DAYS } });
    }
    // each schedule once
    expect(new Set(schedules.map((s) => s.name)).size).toBe(schedules.length);
  });

  it('lays gifted Hevalo+ out again once a day, as a safety net under the store’s notices', async () => {
    const { queue, schedules } = recordingQueue();
    expect(await scheduleMaintenance(queue, {} as pg.Pool, null)).toContain(PLUS_GIFT_SETTLE_JOB_NAME);
    expect(schedules).toContainEqual({ name: PLUS_GIFT_SETTLE_JOB_NAME, everyMs: 24 * 3_600_000, payload: {} });
  });

  it('deletes the records past their retention once a day', async () => {
    const { queue, schedules } = recordingQueue();
    expect(await scheduleMaintenance(queue, {} as pg.Pool, null)).toContain(RECORDS_RETENTION_JOB_NAME);
    expect(schedules).toContainEqual({ name: RECORDS_RETENTION_JOB_NAME, everyMs: 24 * 3_600_000, payload: {} });
  });

  it('deletes the Roj whose thirty days are over every six hours, without a bucket too', async () => {
    const { queue, schedules } = recordingQueue();
    expect(await scheduleMaintenance(queue, {} as pg.Pool, null)).toContain(ROJ_CLEANUP_JOB_NAME);
    expect(schedules).toContainEqual({ name: ROJ_CLEANUP_JOB_NAME, everyMs: 6 * 3_600_000, payload: {} });
  });

  it('scores accounts for bot-likeness once a day', async () => {
    const { queue, schedules } = recordingQueue();
    expect(await scheduleMaintenance(queue, {} as pg.Pool, null)).toContain(BOT_SCORING_JOB_NAME);
    expect(schedules).toContainEqual({ name: BOT_SCORING_JOB_NAME, everyMs: 24 * 3_600_000, payload: {} });
  });

  it('checks and seals the staff audit trail once a day', async () => {
    const { queue, schedules } = recordingQueue();
    expect(await scheduleMaintenance(queue, {} as pg.Pool, null)).toContain(AUDIT_SEAL_JOB_NAME);
    expect(schedules).toContainEqual({ name: AUDIT_SEAL_JOB_NAME, everyMs: 24 * 3_600_000, payload: {} });
  });

  it('takes the royal set off former members every hour', async () => {
    const { queue, schedules } = recordingQueue();
    expect(await scheduleMaintenance(queue, {} as pg.Pool, null)).toContain(ROYAL_TAKE_OFF_JOB_NAME);
    expect(schedules).toContainEqual({ name: ROYAL_TAKE_OFF_JOB_NAME, everyMs: 3_600_000, payload: {} });
  });
});
