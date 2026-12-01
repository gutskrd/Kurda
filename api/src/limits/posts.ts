/**
 * One count of what a member starts in a day, written posts and drafts and picture posts together, so neither kind is a
 * way around the other's ceiling.
 */
import type pg from 'pg';
import { LIMIT_REACHED, POSTS_PER_DAY, limitDetails } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { lockPersonFor } from './limits.js';

type Executor = Pick<pg.PoolClient, 'query'>;

/**
 * Refuses a new post past POSTS_PER_DAY in a rolling 24 hours, saying when the oldest that counts drops out. Takes the
 * person's lock, so call it inside the transaction that inserts the post.
 */
export async function assertPostsToday(client: Executor, authorId: string): Promise<void> {
  await lockPersonFor(client, 'posts', authorId);
  const today = await client.query<{ n: number; wait: number | null }>(
    `WITH recent AS (
       SELECT created_at FROM library_posts WHERE author_id = $1 AND created_at > now() - interval '24 hours'
       UNION ALL
       SELECT created_at FROM image_posts WHERE author_id = $1 AND created_at > now() - interval '24 hours'
     )
     SELECT (SELECT count(*)::int FROM recent) AS n,
            (SELECT ceil(extract(epoch FROM created_at + interval '24 hours' - now()))::int
               FROM recent ORDER BY created_at DESC OFFSET $2::int - 1 LIMIT 1) AS wait`,
    [authorId, POSTS_PER_DAY],
  );
  const { n, wait } = today.rows[0]!;
  if (n >= POSTS_PER_DAY) {
    throw new AppError(LIMIT_REACHED, 429, 'too many posts today; try again later', {
      ...limitDetails('posts_per_day'),
      retryAfterSec: Math.max(1, wait ?? 3_600),
    });
  }
}
