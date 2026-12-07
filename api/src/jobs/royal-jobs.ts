import type pg from 'pg';
import { z } from 'zod';
import { takeOffGoldenBird, takeOffRoyalSet } from '../cosmetics/royal-take-off.js';
import { defineJob, type JobDefinition } from './registry.js';

/**
 * Once an hour, the royal set and the golden bird come off everyone whose membership has ended
 * (cosmetics/royal-take-off.ts). Nobody sees them on them in between: every read hides them the moment membership ends.
 */

export const ROYAL_TAKE_OFF_JOB_NAME = 'royal-take-off';
export const ROYAL_TAKE_OFF_INTERVAL_MS = 3_600_000;

export function makeRoyalTakeOffJob(pool: pg.Pool): JobDefinition<Record<string, never>> {
  return defineJob({
    name: ROYAL_TAKE_OFF_JOB_NAME,
    schema: z.object({}),
    handler: async (_payload, ctx) => {
      const people = await takeOffRoyalSet(pool);
      if (people > 0) ctx.log.info({ people }, 'royal set taken off former members');
      const birds = await takeOffGoldenBird(pool);
      if (birds > 0) ctx.log.info({ people: birds }, 'golden bird taken off former members');
    },
  });
}
