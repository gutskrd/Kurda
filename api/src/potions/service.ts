/**
 * A learner's potions (@kurda/shared lesson-hearts.ts): one found in a quest chest, and one taken to drink in a lesson.
 * Every movement is a `potion_ledger` row whose unique reference makes it happen once. Potions are only ever found:
 * nothing here sells one.
 */
import type pg from 'pg';
import { POTION_CAP } from '@kurda/shared';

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
