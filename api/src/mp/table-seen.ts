/**
 * What the people at an online party table have met lately in that game (`game_seen`, one row a player and item, read
 * by its primary key), so a group is dealt what none of them has had for longest first, as a solo round is. Party items
 * pay nothing, so only when each was last met counts.
 */
import type pg from 'pg';

type Executor = Pick<pg.Pool, 'query'>;

/** For each item anyone at the table has met in `game`, the latest moment one of them met it, in ms. */
export async function tableSeen(db: Executor, userIds: readonly string[], game: string): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const res = await db.query<{ item_key: string; at: Date }>(
    `SELECT item_key, max(last_seen_at) AS at FROM game_seen WHERE user_id = ANY($1::uuid[]) AND game = $2 GROUP BY item_key`,
    [userIds, game],
  );
  return new Map(res.rows.map((r) => [r.item_key, new Date(r.at).getTime()]));
}

/** Notes that everyone at the table met these items now. */
export async function markTableSeen(db: Executor, userIds: readonly string[], game: string, keys: readonly string[]): Promise<void> {
  const items = [...new Set(keys)].filter((k) => k.length > 0 && k.length <= 200);
  if (userIds.length === 0 || items.length === 0) return;
  await db.query(
    `INSERT INTO game_seen (user_id, game, item_key, attempts, last_seen_at)
     SELECT u, $2, k, 1, now() FROM unnest($1::uuid[]) AS u CROSS JOIN unnest($3::text[]) AS k
     ON CONFLICT (user_id, game, item_key) DO UPDATE SET attempts = game_seen.attempts + 1, last_seen_at = now()`,
    [[...new Set(userIds)], game, items],
  );
}

/** Items in the order a table should meet them: those nobody met first, in the given order, then those met longest ago. */
export function freshestForTable<T>(items: readonly T[], keyOf: (item: T) => string, seen: ReadonlyMap<string, number>): T[] {
  return [...items].sort((a, b) => (seen.get(keyOf(a)) ?? -Infinity) - (seen.get(keyOf(b)) ?? -Infinity));
}
