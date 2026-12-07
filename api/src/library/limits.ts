import type pg from 'pg';
import { POST_BODY_MAX, SLIDESHOW_MAX_PICTURES, postBodyMax, slideshowMaxPictures, type PostLimits } from '@kurda/shared';
import { premiumUntilSql } from '../cosmetics/access.js';

/** What a post asks of its author's limits: how many pictures it has and how many characters its text runs to. */
export interface PostAsks {
  pictures: number;
  body: number;
}

/**
 * The limits `userId` posts within now: more pictures and longer text while they have Hevalo+, however they have it. A
 * post within everyone's limits needs no lookup.
 */
export async function postLimits(executor: Pick<pg.Pool, 'query'>, userId: string, asks: PostAsks): Promise<Required<PostLimits>> {
  if (asks.pictures <= SLIDESHOW_MAX_PICTURES && asks.body <= POST_BODY_MAX) return { maxPictures: SLIDESHOW_MAX_PICTURES, maxBody: POST_BODY_MAX };
  const r = await executor.query<{ member: boolean | null }>(`SELECT ${premiumUntilSql('u')} > now() AS member FROM users u WHERE u.id = $1`, [userId]);
  const member = r.rows[0]?.member === true;
  return { maxPictures: slideshowMaxPictures(member), maxBody: postBodyMax(member) };
}
