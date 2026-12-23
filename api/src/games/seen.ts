/**
 * What a learner has met in a game (`game_seen`) and the order rounds take items in because of it: unseen first, then
 * those met longest ago and not answered right lately, and last those answered right within the repeat window (which
 * pay nothing again). Read once per round for one learner and game.
 */
import type pg from 'pg';
import { GAME_REPEAT_XP_DAYS } from '@kurda/shared';
import { drawFor } from './draw.js';

export interface SeenItem {
  lastSeenAt: Date;
  /** answered right within the repeat window */
  recent: boolean;
  /** rounds it was answered in, right or not (Hear It, Find It turns to another voice by it) */
  attempts?: number;
}

export async function seenFor(db: Pick<pg.Pool, 'query'>, userId: string, game: string): Promise<Map<string, SeenItem>> {
  const res = await db.query<{ item_key: string; last_seen_at: Date; recent: boolean; attempts: number }>(
    `SELECT item_key, last_seen_at, COALESCE(last_correct_at > now() - make_interval(days => $3), false) AS recent, attempts
       FROM game_seen WHERE user_id = $1 AND game = $2`,
    [userId, game, GAME_REPEAT_XP_DAYS],
  );
  return new Map(res.rows.map((r) => [r.item_key, { lastSeenAt: r.last_seen_at, recent: r.recent, attempts: r.attempts }]));
}

/**
 * Items in the order a round should take them: unseen (in the given, already shuffled order), then seen and due, oldest
 * first, then answered right lately, oldest first.
 */
export function freshestFirst<T extends { key: string }>(items: readonly T[], seen: ReadonlyMap<string, SeenItem>): T[] {
  const rank = (item: T): [number, number] => {
    const s = seen.get(item.key);
    if (!s) return [0, 0];
    return [s.recent ? 2 : 1, s.lastSeenAt.getTime()];
  };
  return items
    .map((item, i) => ({ item, i, r: rank(item) }))
    .sort((a, b) => a.r[0] - b.r[0] || a.r[1] - b.r[1] || a.i - b.i)
    .map((x) => x.item);
}

/**
 * A pool in the order the shared round of a day takes it: one fixed shuffle, read on from where the day before stopped,
 * `per` items a day, so nothing comes back until everything has been played. The day's own items come first.
 */
export function ofDay<T extends { key: string }>(items: readonly T[], day: number, per: number, name: string): T[] {
  const byKey = [...items].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const order = drawFor(`${name}:days`).shuffle(byKey);
  const from = (day * per) % Math.max(1, order.length);
  return [...order.slice(from), ...order.slice(0, from)];
}
