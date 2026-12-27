/** The three numbers of a profile (shared follow.ts), each counting what this reader finds behind it. */
import type pg from 'pg';
import type { ProfileCounts } from '@kurda/shared';
import { notBlockedSql } from '../friends/blocked.js';
import { followCountSql } from '../friends/follow-lists.js';
import { commentedForSql } from '../users/age.js';

/** What a person posted, as their profile lists it (feed/service.ts `byAuthor`). */
const postsSql = (table: 'library_posts' | 'image_posts'): string => `(SELECT count(*)::int FROM ${table} p WHERE p.status = 'published' AND p.author_id = $1::uuid)`;

export async function profileCounts(db: Pick<pg.Pool, 'query'>, owner: string, viewer: string | null): Promise<ProfileCounts> {
  const res = await db.query<ProfileCounts>(
    `SELECT CASE WHEN ${commentedForSql('$1::uuid', '$2::uuid')} AND ${notBlockedSql('$1::uuid', '$2::uuid')}
                 THEN ${postsSql('library_posts')} + ${postsSql('image_posts')} ELSE 0 END AS posts,
            ${followCountSql('followers', '$1::uuid', '$2::uuid')} AS followers,
            ${followCountSql('following', '$1::uuid', '$2::uuid')} AS following`,
    [owner, viewer],
  );
  return res.rows[0]!;
}
