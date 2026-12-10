/**
 * A learner's potions (@kurda/shared lesson-hearts.ts): one found in a quest chest, one bought with gems, and one taken
 * to drink in a lesson. Every movement is a `potion_ledger` row whose unique reference makes it happen once. Gems are
 * the only thing a potion is sold for, never Zêr or money.
 */
import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { POTION_CAP, POTION_GEWHER } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { POTION_BUY_REASON, lockPurse } from '../earn/gewher.js';
import type { WalletService } from '../wallet/service.js';

type Db = Pick<pg.Pool, 'query'>;

/** How many potions a learner holds; none for a learner who never found one. */
export async function potionCount(db: Db, userId: string): Promise<number> {
  const r = await db.query<{ quantity: number }>(`SELECT quantity FROM user_potions WHERE user_id = $1`, [userId]);
  return r.rows[0]?.quantity ?? 0;
}

/**
 * Puts the potion a chest held on the shelf, once per chest (`ref`, the quest). Nothing once the shelf holds
 * `POTION_CAP`. Runs in the caller's transaction, which it holds the shelf row for.
 */
export async function findPotion(db: Db, userId: string, ref: string): Promise<boolean> {
  await db.query(`INSERT INTO user_potions (user_id, quantity) VALUES ($1, 0) ON CONFLICT DO NOTHING`, [userId]);
  const held = await db.query<{ quantity: number }>(`SELECT quantity FROM user_potions WHERE user_id = $1 FOR UPDATE`, [userId]);
  if ((held.rows[0]?.quantity ?? 0) >= POTION_CAP) return false;
  const logged = await db.query(
    `INSERT INTO potion_ledger (user_id, delta, reason, ref) VALUES ($1, 1, 'chest', $2) ON CONFLICT DO NOTHING RETURNING id`,
    [userId, ref],
  );
  if ((logged.rowCount ?? 0) === 0) return false;
  await db.query(`UPDATE user_potions SET quantity = quantity + 1, updated_at = now() WHERE user_id = $1`, [userId]);
  return true;
}

/** Takes one potion off the shelf to drink, recorded under `ref`; false when there is none. In the caller's transaction. */
export async function takePotion(db: Db, userId: string, ref: string): Promise<boolean> {
  const taken = await db.query(
    `UPDATE user_potions SET quantity = quantity - 1, updated_at = now() WHERE user_id = $1 AND quantity > 0 RETURNING quantity`,
    [userId],
  );
  if ((taken.rowCount ?? 0) === 0) return false;
  await db.query(`INSERT INTO potion_ledger (user_id, delta, reason, ref) VALUES ($1, -1, 'drink', $2)`, [userId, ref]);
  return true;
}

/** What a purchase leaves: the potions held and the gems left. */
export interface PotionBought {
  potions: number;
  gewher: number;
}

/**
 * Buys a potion for `POTION_GEWHER` gems onto a shelf with room, in a transaction of its own that takes the gems' lock
 * before the shelf's, as a chest does. `requestId` makes a retried purchase buy once. 409 POTIONS_FULL, 402
 * INSUFFICIENT_FUNDS.
 */
export async function buyPotion(pool: pg.Pool, wallet: WalletService, userId: string, requestId: string = randomUUID()): Promise<PotionBought> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockPurse(client, userId);
    await client.query(`INSERT INTO user_potions (user_id, quantity) VALUES ($1, 0) ON CONFLICT DO NOTHING`, [userId]);
    const held = await client.query<{ quantity: number }>(`SELECT quantity FROM user_potions WHERE user_id = $1 FOR UPDATE`, [userId]);
    const before = await client.query(`SELECT 1 FROM potion_ledger WHERE user_id = $1 AND reason = 'bought' AND ref = $2`, [userId, requestId]);
    if ((before.rowCount ?? 0) === 0) {
      if ((held.rows[0]?.quantity ?? 0) >= POTION_CAP) throw new AppError('POTIONS_FULL', 409, 'the shelf holds as many potions as it can');
      await wallet.debitWithin(client, {
        userId,
        currency: 'gewher',
        amount: POTION_GEWHER,
        reason: POTION_BUY_REASON,
        refId: requestId,
        idempotencyKey: `potion-buy:${userId}:${requestId}`,
      });
      await client.query(`INSERT INTO potion_ledger (user_id, delta, reason, ref) VALUES ($1, 1, 'bought', $2)`, [userId, requestId]);
      await client.query(`UPDATE user_potions SET quantity = quantity + 1, updated_at = now() WHERE user_id = $1`, [userId]);
    }
    const after = await client.query<{ potions: number; gewher: number }>(
      `SELECT (SELECT quantity FROM user_potions WHERE user_id = $1) AS potions,
              (SELECT balance FROM wallet_balances WHERE user_id = $1 AND currency = 'gewher') AS gewher`,
      [userId],
    );
    await client.query('COMMIT');
    return { potions: after.rows[0]?.potions ?? 0, gewher: after.rows[0]?.gewher ?? 0 };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
