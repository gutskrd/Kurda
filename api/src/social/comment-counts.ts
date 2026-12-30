import type pg from 'pg';
import { askOften } from '../db/often.js';
import { commentedForSql } from '../users/age.js';
import { notBlockedSql } from '../friends/blocked.js';
import type { TargetType } from './engagement-service.js';

/**
 * How many comments on each post a reader can actually open. The stored `comment_count` counts every live comment and
 * still ranks the wall, but a minor's comments, the replies under them and a blocked person's are not shown to everyone
 * (comment-service.ts), so a card counting them would promise comments that never appear.
 */

const TABLE: Record<TargetType, string> = { library: 'library_comments', image: 'image_comments' };

/** Per post, the live comments `viewerId` can read; posts that store no comments are not looked up. */
export async function readableCommentCounts(
  executor: Pick<pg.Pool, 'query'>,
  type: TargetType,
  posts: { id: string; stored: number }[],
  viewerId: string | null,
): Promise<Map<string, number>> {
  const out = new Map(posts.map((p) => [p.id, 0]));
  const ids = posts.filter((p) => p.stored > 0).map((p) => p.id);
  if (ids.length === 0) return out;
  const table = TABLE[type];
  const shown = (alias: string) =>
    `${commentedForSql(`${alias}.author_id`, '$2::uuid')} AND ${notBlockedSql(`${alias}.author_id`, '$2::uuid')}`;
  // A thread is walked from the top, as it is read: a reply under a comment the reader cannot open is not theirs either.
  const res = await askOften<{ post_id: string; n: number }>(
    executor,
    `WITH RECURSIVE shown AS (
       SELECT c.id, c.post_id, c.status FROM ${table} c
        WHERE c.post_id = ANY($1::uuid[]) AND c.parent_comment_id IS NULL AND ${shown('c')}
       UNION ALL
       SELECT c.id, c.post_id, c.status FROM ${table} c JOIN shown s ON c.parent_comment_id = s.id
        WHERE ${shown('c')}
     )
     SELECT post_id, (count(*) FILTER (WHERE status = 'visible'))::int AS n FROM shown GROUP BY post_id`,
    [ids, viewerId],
  );
  for (const r of res.rows) out.set(r.post_id, r.n);
  return out;
}
