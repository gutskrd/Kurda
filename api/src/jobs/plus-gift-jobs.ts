import type pg from 'pg';
import { z } from 'zod';
import { settleEveryone } from '../plus/gift-time.js';
import { defineJob, type JobDefinition } from './registry.js';

/**
 * Once a day, gifted Hevalo+ is laid out again for everyone who has some banked or waiting (plus/gift-time.ts). Every
 * change to what covers someone already does this as it happens; this catches whatever no store notice reported.
 */

export const PLUS_GIFT_SETTLE_JOB_NAME = 'plus-gift-settle';
export const PLUS_GIFT_SETTLE_INTERVAL_MS = 24 * 3_600_000;

export function makePlusGiftSettleJob(pool: pg.Pool): JobDefinition<Record<string, never>> {
  return defineJob({
    name: PLUS_GIFT_SETTLE_JOB_NAME,
    schema: z.object({}),
    handler: async (_payload, ctx) => {
      const { seen, failed } = await settleEveryone(pool);
      ctx.log.info({ people: seen, failed }, 'gifted Hevalo+ laid out again');
      // failing the run makes the people passed over visible and retried; settling again is harmless
      if (failed > 0) throw new Error(`gifted Hevalo+ could not be laid out for ${failed} people`);
    },
  });
}
