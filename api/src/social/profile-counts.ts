/** The three numbers of a profile (shared follow.ts), each counting what this reader finds behind it. */
import type pg from 'pg';
import type { ProfileCounts } from '@kurda/shared';
import { askOften } from '../db/often.js';
import { notBlockedSql } from '../friends/blocked.js';
import { followCountSql } from '../friends/follow-lists.js';
import { inPostSql } from '../library/readable.js';
import { commentedForSql } from '../users/age.js';

/** What a person posted, as their profile lists it (feed/service.ts `byAuthor`). */
const POSTS = `(SELECT count(*)::int FROM library_posts p WHERE p.status = 'published' AND ${inPostSql('p', '$1::uuid')})
                    + (SELECT count(*)::int FROM image_posts p WHERE p.status = 'published' AND p.author_id = $1::uuid)`;

export async function profileCounts(db: Pick<pg.Pool, 'query'>, owner: string, viewer: string | null): Promise<ProfileCounts> {
  const res = await askOften<ProfileCounts>(
    db,
    `SELECT CASE WHEN ${commentedForSql('$1::uuid', '$2::uuid')} AND ${notBlockedSql('$1::uuid', '$2::uuid')}
                 THEN ${POSTS} ELSE 0 END AS posts,
            ${followCountSql('followers', '$1::uuid', '$2::uuid')} AS followers,
            ${followCountSql('following', '$1::uuid', '$2::uuid')} AS following`,
    [owner, viewer],
  );
  return res.rows[0]!;
}
