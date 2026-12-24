import type pg from 'pg';
import { deleteInBatches } from '../db/batches.js';
import { notBlockedSql } from '../friends/blocked.js';
import { notKnownAdultSql, writtenForSql } from '../users/age.js';
import type { TargetType } from '../social/engagement-service.js';

/**
 * What Home has shown each reader, so nothing is shown twice, and how many grown-ups have seen each post. One small row
 * per reader per day holds the posts first shown to them that day, and goes after SEEN_KEPT_DAYS. Only that a post was
 * shown is kept, never for how long or what was passed over. A minor's row does one thing, keep their own Home from
 * repeating: they are never in the count that orders a grown-up's (homeOrder.ts).
 */

/** How many days a reader's rows are kept. Home reaches back fewer (homeOrder.ts HOME_DAYS), so a post cannot come back once its row is gone. */
export const SEEN_KEPT_DAYS = 30;
/** The most posts one reader's day holds: far more than anyone reads, so a script cannot grow the row without end. */
export const SEEN_A_DAY = 1000;

const KEY = /^(library|image):([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/** A post as the wall names it, `library:<id>` or `image:<id>`; null for anything else. */
export function postKey(key: string): { type: TargetType; id: string } | null {
  const m = KEY.exec(key);
  return m ? { type: m[1]!.toLowerCase() as TargetType, id: m[2]!.toLowerCase() } : null;
}

/** The UTC day a moment is on, in SQL: whose row a post is noted in. */
const daySql = (at: string): string => `(${at} AT TIME ZONE 'UTC')::date`;

/** SQL: a row `hs` of `reader`'s that still counts at `at`. */
const keptSql = (reader: string, at: string): string => `hs.user_id = ${reader} AND hs.day >= ${daySql(at)} - ${SEEN_KEPT_DAYS}`;

/** SQL: the ids of the posts Home has shown `reader`, as a one-column list. */
export const seenIdsSql = (reader: string, at: string): string => `SELECT unnest(hs.posts) AS id FROM home_seen hs WHERE ${keptSql(reader, at)}`;

/** SQL: how many posts Home has first shown `reader` on the day of `at`. */
export const seenTodaySql = (reader: string, at: string): string =>
  `COALESCE((SELECT cardinality(hs.posts) FROM home_seen hs WHERE hs.user_id = ${reader} AND hs.day = ${daySql(at)}), 0)`;

/** SQL: Home has shown `reader` the post `id`, which counted their view of it, so opening it does not count another. */
export const countedOnHomeSql = (id: string, reader: string): string =>
  `EXISTS (SELECT 1 FROM home_seen hs WHERE ${keptSql(reader, 'now()')} AND ${id} = ANY(hs.posts))`;

/** The posts told that this reader may read, one half for each table. */
const readable = (table: string, ids: string): string => `SELECT p.id FROM ${table} p
     WHERE p.id = ANY(${ids}::uuid[]) AND p.status = 'published'
       AND ${writtenForSql('p.author_id', '$1::uuid')} AND ${notBlockedSql('p.author_id', '$1::uuid')}`;

/**
 * One more view for each post new to this reader but their own, and one more grown-up when they are one. The rows are
 * locked in id order first, so two readers told of the same posts at once cannot wait for each other.
 */
const counted = (table: string): string => `UPDATE ${table} p
     SET view_count = p.view_count + 1, seen_by_adults = p.seen_by_adults + (SELECT grown FROM reader)
    FROM (SELECT o.id FROM ${table} o WHERE o.id = ANY(ARRAY(SELECT unnest(ids) FROM noted)) AND o.author_id <> $1::uuid ORDER BY o.id FOR NO KEY UPDATE) fresh
   WHERE p.id = fresh.id`;

/**
 * Notes posts as shown and counts the views, in one statement. Two requests at once meet on the reader's row for the day:
 * the second waits, then adds only what the first did not, and what it added is all it counts.
 */
const MARK_SQL = `
  WITH reader AS (
    SELECT (CASE WHEN ${notKnownAdultSql('u')} THEN 0 ELSE 1 END) AS grown FROM users u WHERE u.id = $1::uuid
  ),
  told AS (
    SELECT ARRAY(
      SELECT id FROM (${readable('library_posts', '$2')} UNION ALL ${readable('image_posts', '$3')}) known
       WHERE NOT EXISTS (SELECT 1 FROM home_seen hs WHERE ${keptSql('$1::uuid', 'now()')} AND hs.day <> ${daySql('now()')} AND known.id = ANY(hs.posts))
    ) AS ids
  ),
  noted AS (
    INSERT INTO home_seen AS row (user_id, day, posts, added)
    SELECT $1::uuid, ${daySql('now()')}, ids, cardinality(ids) FROM told WHERE cardinality(ids) > 0
    ON CONFLICT (user_id, day) DO UPDATE SET (posts, added) = (
      SELECT row.posts || fresh.ids, cardinality(fresh.ids)
        FROM (SELECT ARRAY(SELECT t.id FROM unnest(excluded.posts) AS t(id) WHERE t.id <> ALL (row.posts)) AS ids) fresh
    ) WHERE cardinality(row.posts) < ${SEEN_A_DAY} AND NOT row.posts @> excluded.posts
    RETURNING row.posts[cardinality(row.posts) - row.added + 1:] AS ids
  ),
  written AS (${counted('library_posts')}),
  pictured AS (${counted('image_posts')})
  SELECT cardinality(ids) AS n FROM noted`;

export class HomeSeenService {
  constructor(private readonly pool: Pick<pg.Pool, 'query'>) {}

  /** Notes these posts as shown to the reader; how many were new to them. Names of nothing, and posts they may not read, are passed over. */
  async mark(readerId: string, keys: readonly string[]): Promise<number> {
    const posts = keys.flatMap((k) => postKey(k) ?? []);
    if (posts.length === 0) return 0;
    const ids = (type: TargetType): string[] => [...new Set(posts.filter((p) => p.type === type).map((p) => p.id))];
    const r = await this.pool.query<{ n: number }>(MARK_SQL, [readerId, ids('library'), ids('image')]);
    return r.rows[0]?.n ?? 0;
  }
}

/** Deletes the rows past keeping; run daily with the other records that have an end (gdpr/retention.ts). */
export function forgetOldHomeSeen(db: Pick<pg.Pool, 'query'>): Promise<number> {
  return deleteInBatches(db, 'home_seen', `day < ${daySql('now()')} - ${SEEN_KEPT_DAYS}`);
}
