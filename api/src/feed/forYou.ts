import { areFriendsSql } from '../users/age.js';
import { COLUMNS, IMAGE_AT, LIBRARY_AT, atKey, followedIdsSql, imageHalf, libraryHalf } from './wallSql.js';

/**
 * The For you order: the last days' posts ranked by how fresh they are, how warmly they were met (hearts, reposts and
 * comments) and whose they are (the reader's own and their friends' a little higher, and a new member's first weeks
 * too), then everything older, newest first. It uses only what people did openly, never what someone looked at or
 * for how long, and a paid gift never lifts a post. Everything is scored as of the moment the reader opened the wall,
 * so its pages fit together while hearts keep arriving. Scoring runs in Postgres over at most WINDOW_MAX posts.
 */

/** How far back the ranked part reaches, and at most how many posts it ranks. */
export const WINDOW_DAYS = 7;
export const WINDOW_MAX = 400;
/**
 * How warmly a post was met counts damped (each more heart lifts a little less) and is divided by its age in hours
 * plus 2, to the power GRAVITY: a post met by a dozen people half a day ago stands above one nobody has seen yet, and a
 * post loved by a hundred stays up for about three days.
 */
export const MET_POWER = 0.75;
export const GRAVITY = 1.2;
/** A comment says more than a heart. */
export const COMMENT_WEIGHT = 2;
/** The reader's own posts and their friends': a friend's post from the last few hours comes before a stranger's newest. */
export const CLOSE_LIFT = 2;
/** By somebody the reader follows who does not follow them. */
export const FOLLOWED_LIFT = 1.6;
/** A member who joined lately, so a first post finds someone. */
export const NEWCOMER_LIFT = 1.25;
export const NEWCOMER_DAYS = 14;

/**
 * The ranked part's posts, newest first: at most WINDOW_MAX from the last WINDOW_DAYS before `$4` (when the reader
 * opened the wall), with `$6` that window's start. Each half is cut first, so neither table is read further back.
 */
const RECENT = `recent AS (
    SELECT * FROM (
      (${libraryHalf(`
       AND ${LIBRARY_AT} <= $4::timestamptz AND ${LIBRARY_AT} > $6::timestamptz`)}
       ORDER BY ${LIBRARY_AT} DESC, l.id DESC LIMIT ${WINDOW_MAX})
      UNION ALL
      (${imageHalf(`
       AND ${IMAGE_AT} <= $4::timestamptz AND ${IMAGE_AT} > $6::timestamptz`)}
       ORDER BY ${IMAGE_AT} DESC, i.id DESC LIMIT ${WINDOW_MAX})
    ) AS wall
    ORDER BY at DESC, id DESC LIMIT ${WINDOW_MAX}
  )`;

/** Hearts and reposts given by `$4`, each person's counted once per kind. */
const MET = `(SELECT count(*) FROM post_engagements e
                  WHERE e.target_type = recent.source AND e.target_id = recent.id
                    AND e.kind IN ('like', 'repost') AND e.created_at <= $4::timestamptz)`;

/** A page of the ranked part, best first, after the cursor's score (`$7`, with `$8` the id for equal scores). */
export const RANKED_SQL = `
  WITH ${RECENT},
  scored AS (
    SELECT recent.*,
           power((1 + ${MET} + ${COMMENT_WEIGHT} * recent.comment_count)::float8, ${MET_POWER})
           * (CASE WHEN recent.author_id = $5::uuid OR ${areFriendsSql('recent.author_id', '$5::uuid')} THEN ${CLOSE_LIFT}
                   WHEN recent.author_id IN (${followedIdsSql('$5::uuid')}) THEN ${FOLLOWED_LIFT} ELSE 1 END)
           * (CASE WHEN au.created_at > $4::timestamptz - interval '${NEWCOMER_DAYS} days' THEN ${NEWCOMER_LIFT} ELSE 1 END)
           / power(GREATEST(0, EXTRACT(EPOCH FROM ($4::timestamptz - recent.at))::float8 / 3600) + 2, ${GRAVITY}) AS score
      FROM recent JOIN users au ON au.id = recent.author_id
  )
  SELECT ${COLUMNS}, ${atKey('at')} AS at_key, score FROM scored
   WHERE $7::float8 IS NULL OR (score, id) < ($7::float8, $8::uuid)
   ORDER BY score DESC, id DESC
   LIMIT $3`;

/**
 * The oldest post the ranked part holds, and whether it is full (`$3` is WINDOW_MAX): where the older posts take over
 * when it is, since then the window's start is not where it ends.
 */
export const EDGE_SQL = `
  WITH ${RECENT}
  SELECT ${atKey('at')} AS at_key, id, count(*) OVER () >= $3::int AS full FROM recent ORDER BY at ASC, id ASC LIMIT 1`;

/** Above every id, so a time cursor at the window's start takes in every post from that moment back. */
export const LAST_ID = 'ffffffff-ffff-ffff-ffff-ffffffffffff';

/**
 * A page in an order that does not show one person twice in a row when someone else's post can go between: each place
 * takes the best post left by anyone but the one before it (`before`, the last author on the page above).
 */
export function spreadAuthors<T extends { author_id: string }>(rows: readonly T[], before?: string): T[] {
  const left = [...rows];
  const out: T[] = [];
  let last = before;
  while (left.length > 0) {
    const at = left.findIndex((r) => r.author_id !== last);
    const next = left.splice(at === -1 ? 0 : at, 1)[0]!;
    out.push(next);
    last = next.author_id;
  }
  return out;
}
