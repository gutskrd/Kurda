/**
 * A learner's potions (@kurda/shared lesson-hearts.ts): the welcome ones, those earned by flawless lessons and quest
 * chests, and one taken to drink in a lesson. Every movement is a `potion_ledger` row whose unique reference makes it
 * happen once. Potions are only ever earned: nothing here sells one.
 */
import type pg from 'pg';
import { NO_POTIONS, POTION_CAPS, POTION_KINDS, WELCOME_POTIONS, type PotionKind, type Potions } from '@kurda/shared';

type Db = Pick<pg.Pool, 'query'>;

/** Gives the welcome potions to a learner who never had a shelf; anyone else is left as they are. */
async function welcome(db: Db, userId: string): Promise<void> {
  await db.query(
    `WITH given AS (
       INSERT INTO user_potions (user_id, kind, quantity)
       SELECT $1, k.kind, k.quantity FROM unnest($2::text[], $3::int[]) AS k(kind, quantity)
       ON CONFLICT DO NOTHING
       RETURNING kind, quantity
     )
     INSERT INTO potion_ledger (user_id, kind, delta, reason, ref)
     SELECT $1, kind, quantity, 'welcome', 'welcome:' || kind FROM given WHERE quantity > 0
     ON CONFLICT DO NOTHING`,
    [userId, POTION_KINDS, POTION_KINDS.map((k) => WELCOME_POTIONS[k])],
  );
}

async function read(db: Db, userId: string): Promise<Potions | null> {
  const r = await db.query<{ kind: PotionKind; quantity: number }>(`SELECT kind, quantity FROM user_potions WHERE user_id = $1`, [userId]);
  if (r.rows.length === 0) return null;
  const potions = { ...NO_POTIONS };
  for (const row of r.rows) potions[row.kind] = row.quantity;
  return potions;
}

/** A learner's potions, the welcome ones given first to a learner who never had any. */
export async function potionShelf(db: Db, userId: string): Promise<Potions> {
  const held = await read(db, userId);
  if (held) return held;
  await welcome(db, userId);
  return (await read(db, userId)) ?? { ...NO_POTIONS };
}

/**
 * Puts one potion on the shelf for `reason` under the first of `refs` not used yet, so each reference earns once and the
 * length of `refs` caps how many. Nothing once the shelf holds its most of that kind, so the allowance is kept for later.
 * Runs in the caller's transaction, which it holds the shelf row for.
 */
export async function earnPotion(db: Db, userId: string, kind: PotionKind, reason: 'flawless' | 'chest', refs: readonly string[]): Promise<boolean> {
  await welcome(db, userId);
  const held = await db.query<{ quantity: number }>(`SELECT quantity FROM user_potions WHERE user_id = $1 AND kind = $2 FOR UPDATE`, [userId, kind]);
  if ((held.rows[0]?.quantity ?? 0) >= POTION_CAPS[kind]) return false;
  for (const ref of refs) {
    const logged = await db.query(
      `INSERT INTO potion_ledger (user_id, kind, delta, reason, ref) VALUES ($1, $2, 1, $3, $4) ON CONFLICT DO NOTHING RETURNING id`,
      [userId, kind, reason, ref],
    );
    if ((logged.rowCount ?? 0) === 0) continue;
    await db.query(`UPDATE user_potions SET quantity = quantity + 1, updated_at = now() WHERE user_id = $1 AND kind = $2`, [userId, kind]);
    return true;
  }
  return false;
}

/** Takes one potion of `kind` off the shelf to drink, recorded under `ref`; false when there is none. In the caller's transaction. */
export async function takePotion(db: Db, userId: string, kind: PotionKind, ref: string): Promise<boolean> {
  await welcome(db, userId);
  const taken = await db.query(
    `UPDATE user_potions SET quantity = quantity - 1, updated_at = now() WHERE user_id = $1 AND kind = $2 AND quantity > 0 RETURNING quantity`,
    [userId, kind],
  );
  if ((taken.rowCount ?? 0) === 0) return false;
  await db.query(`INSERT INTO potion_ledger (user_id, kind, delta, reason, ref) VALUES ($1, $2, -1, 'drink', $3)`, [userId, kind, ref]);
  return true;
}
