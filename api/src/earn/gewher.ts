import type pg from 'pg';
import { DAILY_EARNED_GEWHER_CAP } from '@kurda/shared';
import type { WalletService } from '../wallet/service.js';
import { isGewherBlocked } from '../economy/standing.js';
import { localDate } from '../streaks/streak-logic.js';

/**
 * Earned gems (shared gewher.ts): every way of earning Gewher goes through `earnGewherWithin`, which pays everyone the
 * economy pays, a child's profile too, and holds each person to `DAILY_EARNED_GEWHER_CAP` a UTC day. What the garden
 * spends is not earned and is not counted.
 */

/** Where earned gems come from; each lands in the ledger as `gewher:<source>`. */
export type GewherSource = 'chest' | 'first_chest' | 'daily' | 'league' | 'harvest' | 'crop' | 'honey' | 'help' | 'together';

export const gewherReason = (source: GewherSource): string => `gewher:${source}`;

/** SQL for "these gems were earned", over a statement's `reason` column. */
export const EARNED_GEWHER_SQL = `(reason LIKE 'gewher:%')`;

/** The ledger reasons of gems spent: something for the garden, a thing raised, tiles laid, more land opened, the well fetched early, a look, and a potion. */
export const GARDEN_BUY_REASON = 'garden_buy';
export const GARDEN_RAISE_REASON = 'garden_raise';
export const GARDEN_TILES_REASON = 'garden_tiles';
export const GARDEN_LAND_REASON = 'garden_land';
export const GARDEN_HURRY_REASON = 'garden_hurry';
export const GARDEN_THEME_REASON = 'garden_theme';
export const POTION_BUY_REASON = 'potion_buy';

/** The key of the first-chest gems, which a learner is given once, whichever way first reaches them. */
export const firstGewherKey = (userId: string): string => `gewher-first:${userId}`;

/** The UTC day's start, in SQL, as the earned cap counts days. */
const UTC_DAY = `(date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC')`;

export interface GewherInput {
  userId: string;
  amount: number;
  source: GewherSource;
  refId?: string;
  /** ledger keys are unique across everyone, so a key names the person as well as the event */
  idempotencyKey: string;
  /** at most `most` payments from `source` in one of the learner's own days, as `zone` counts them, such as the tree crops that pay */
  perDay?: { most: number; zone: string };
}

export interface GewherGrant {
  granted: number;
  cappedBy: 'none' | 'duplicate' | 'daily_cap' | 'daily_count' | 'restricted';
}

/** How many payments from `source` the learner has had on their own day, as `zone` counts it; the caller holds the purse lock when it matters. */
export async function gewherPaidToday(client: Pick<pg.PoolClient, 'query'>, userId: string, source: GewherSource, zone: string): Promise<number> {
  const res = await client.query<{ at: Date }>(
    `SELECT created_at AS at FROM wallet_ledger
      WHERE user_id = $1 AND currency = 'gewher' AND reason = $2 AND amount > 0 AND created_at > now() - interval '25 hours'`,
    [userId, gewherReason(source)],
  );
  const today = localDate(new Date(), zone);
  return res.rows.filter((r) => localDate(r.at, zone) === today).length;
}

/**
 * Locks the learner's purse in the one order every transaction takes it, Zêr before gems, creating the rows when
 * missing; garden work takes this before the garden's own row, so a lesson and a harvest never wait on each other in turn.
 */
export async function lockPurse(client: Pick<pg.PoolClient, 'query'>, userId: string, withZer = false): Promise<void> {
  const currencies = withZer ? ['zer', 'gewher'] : ['gewher'];
  for (const currency of currencies) {
    await client.query(`INSERT INTO wallet_balances (user_id, currency) VALUES ($1, $2) ON CONFLICT (user_id, currency) DO NOTHING`, [userId, currency]);
    await client.query(`SELECT 1 FROM wallet_balances WHERE user_id = $1 AND currency = $2 FOR UPDATE`, [userId, currency]);
  }
}

/**
 * Pays earned gems inside the caller's open transaction, under the person's gem row lock so the day's total read here
 * holds until the credit. Pays less than asked, or nothing, at the daily cap; nothing to an account the economy does not pay.
 */
export async function earnGewherWithin(
  client: pg.PoolClient,
  wallet: WalletService,
  input: GewherInput,
  dailyCap = DAILY_EARNED_GEWHER_CAP,
): Promise<GewherGrant> {
  const { userId } = input;
  if (!(input.amount > 0)) return { granted: 0, cappedBy: 'none' };
  await lockPurse(client, userId);
  if (await isGewherBlocked(client, userId)) return { granted: 0, cappedBy: 'restricted' };
  if (input.perDay != null && (await gewherPaidToday(client, userId, input.source, input.perDay.zone)) >= input.perDay.most) return { granted: 0, cappedBy: 'daily_count' };
  const today = await client.query<{ earned: string }>(
    `SELECT COALESCE(SUM(amount), 0) AS earned FROM wallet_ledger
      WHERE user_id = $1 AND currency = 'gewher' AND amount > 0 AND ${EARNED_GEWHER_SQL} AND created_at >= ${UTC_DAY}`,
    [userId],
  );
  const amount = Math.min(input.amount, Math.max(0, dailyCap - Number(today.rows[0]!.earned)));
  if (amount <= 0) return { granted: 0, cappedBy: 'daily_cap' };
  const credit = await wallet.creditWithin(client, {
    userId,
    currency: 'gewher',
    amount,
    reason: gewherReason(input.source),
    refId: input.refId,
    idempotencyKey: input.idempotencyKey,
  });
  if (credit.duplicate) return { granted: 0, cappedBy: 'duplicate' };
  return { granted: amount, cappedBy: amount < input.amount ? 'daily_cap' : 'none' };
}
