import type pg from 'pg';
import { z } from 'zod';
import type { GdprService } from '../gdpr/service.js';
import { endKeptRecords } from '../gdpr/retention.js';
import { defineJob, type JobDefinition } from './registry.js';

/**
 * Once a day, records with a set time to keep are deleted once it has passed: data exports after a week
 * (gdpr/service.ts `expireExports`), then support mail, store receipts, ended subscriptions, closed copyright
 * notices, deleted accounts' usernames whose hold ended, what Home has shown each reader after thirty days, and the staff
 * audit trail and Access log after two years (gdpr/retention.ts). Scheduled with the other housekeeping (jobs/maintenance.ts).
 */

export const RECORDS_RETENTION_JOB_NAME = 'records-retention';
export const RECORDS_RETENTION_INTERVAL_MS = 24 * 3_600_000;

export function makeRecordsRetentionJob(gdpr: GdprService, pool: pg.Pool): JobDefinition<Record<string, never>> {
  return defineJob({
    name: RECORDS_RETENTION_JOB_NAME,
    schema: z.object({}),
    handler: async (_payload, ctx) => {
      const exports = await gdpr.expireExports();
      const counts = await endKeptRecords(pool);
      ctx.log.info({ exports, ...counts }, 'records past their retention deleted');
    },
  });
}
