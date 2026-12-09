import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

/** What the table games' routes share: their rate limits, the long-poll's query and the housekeeping clock. */

/** Requests per minute: making a game, joining one, playing it (moves, answers and controls), and the long-poll. */
export const TABLE_RATE_LIMITS = { create: 20, join: 10, play: 60, poll: 120 } as const;

/** A route's rate limit, as its `config`. */
export function perMinute(max: number): { rateLimit: { max: number; windowMs: number } } {
  return { rateLimit: { max, windowMs: 60_000 } };
}

/** `?v=`: the version the caller has, for the long-poll. */
export const pollQuery = z.object({ v: z.coerce.number().int().min(0).max(2_147_483_647).optional() });

const HOUSEKEEPING_EVERY_MS = 6 * 60 * 60 * 1000;
const FIRST_HOUSEKEEPING_MS = 5 * 60 * 1000;

/** Runs a game's housekeeping every six hours and once five minutes after boot, logging what it did, until the app closes. */
export function scheduleHousekeeping(app: FastifyInstance, label: string, housekeeping: () => Promise<object>): void {
  const run = () =>
    void housekeeping()
      .then((stats) => app.log.info({ ...stats }, label))
      .catch((err) => app.log.warn({ err }, `${label} failed`));
  const first = setTimeout(run, FIRST_HOUSEKEEPING_MS);
  const every = setInterval(run, HOUSEKEEPING_EVERY_MS);
  first.unref?.();
  every.unref?.();
  app.addHook('onClose', async () => {
    clearTimeout(first);
    clearInterval(every);
  });
}
