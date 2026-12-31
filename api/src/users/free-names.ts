import { randomInt } from 'node:crypto';
import type pg from 'pg';
import { checkUsername, numberedUsername } from '@kurda/shared';

/**
 * Those of `names` that could be taken now, in their order and at most `most` of them: had by nobody, and not held for
 * the account that gave one up or for a deleted one (migrations username-history, deleted-username-hold). What is
 * `userId`'s own counts as free to them.
 */
export async function freeNames(pool: Pick<pg.Pool, 'query'>, names: readonly string[], most: number, userId: string | null = null): Promise<string[]> {
  const free = await pool.query<{ name: string }>(
    `SELECT c.name FROM unnest($1::text[]) WITH ORDINALITY AS c(name, n)
      WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = c.name::citext AND deleted_at IS NULL AND id IS DISTINCT FROM $2::uuid)
        AND NOT EXISTS (
          SELECT 1 FROM username_history h LEFT JOIN users u ON u.id = h.user_id
           WHERE h.username = c.name::citext AND h.held_until > now() AND (h.user_id IS NULL OR (h.user_id IS DISTINCT FROM $2::uuid AND u.deleted_at IS NULL)))
      ORDER BY c.n LIMIT $3`,
    [names, userId, most],
  );
  return free.rows.map((row) => row.name);
}

/** How many names are offered in place of a taken one, and how many are tried for them. */
const OFFERED = 3;
const TRIED = 12;
/** Numbers that say something of their own. */
const LOADED = new Set([69, 88, 420, 666, 911]);

/**
 * Free names like a taken one, to choose with a tap: its letters and a number, short ones first. The number is drawn,
 * so it tells nobody how many have the name, nor reads as the next in a row.
 */
export async function namesLike(pool: Pick<pg.Pool, 'query'>, taken: string): Promise<string[]> {
  const letters = taken.replace(/[._]?\d+$/, '') || taken;
  const numbers = new Set<number>();
  while (numbers.size < TRIED) {
    const n = numbers.size < TRIED / 2 ? randomInt(20, 100) : randomInt(100, 1000);
    if (!LOADED.has(n)) numbers.add(n);
  }
  return freeNames(pool, [...numbers].map((n) => numberedUsername(letters, n)).filter((name) => checkUsername(name).ok), OFFERED);
}
