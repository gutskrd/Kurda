import type pg from 'pg';
import { z } from 'zod';
import type { MediaStorage } from '../media/storage.js';
import { deleteClosedBackgrounds } from '../chat/backgrounds.js';
import { deleteQuietBoards } from '../joint/service.js';
import { deleteEndedRoj } from '../roj/cleanup.js';
import { defineJob, type JobDefinition } from './registry.js';

/** Every six hours, Roj whose thirty days are over go with their pictures, unless a memory or an open report keeps them (roj/cleanup.ts), the backgrounds of chats that are closed (chat/backgrounds.ts), and posts begun together that nobody has touched for a month (joint/service.ts). */

export const ROJ_CLEANUP_JOB_NAME = 'roj-cleanup';
export const ROJ_CLEANUP_INTERVAL_MS = 6 * 3_600_000;

export function makeRojCleanupJob(pool: pg.Pool, storage: MediaStorage | null): JobDefinition<Record<string, never>> {
  return defineJob({
    name: ROJ_CLEANUP_JOB_NAME,
    schema: z.object({}),
    handler: async (_payload, ctx) => {
      const deleted = await deleteEndedRoj(pool, storage, { log: ctx.log });
      const closed = await deleteClosedBackgrounds(pool, storage, ctx.log);
      const quiet = await deleteQuietBoards(pool, storage, ctx.log);
      ctx.log.info({ deleted, closed, quiet }, 'ended Roj, backgrounds of closed chats and quiet boards deleted');
    },
  });
}
