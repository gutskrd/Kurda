import type pg from 'pg';
import { POST_BODY_MAX, POST_PAGES_MAX, SLIDESHOW_MAX_PICTURES, postBodyMax, postPagesMax, slideshowMaxPictures, type PostLimits } from '@kurda/shared';
import { premiumUntilSql } from '../cosmetics/access.js';

/** What a post asks of its author's limits: how many pictures it has, how many characters its text runs to and over how many pages. */
export interface PostAsks {
  pictures: number;
  body: number;
  pages: number;
}

/**
 * The limits `userId` posts within now: more pictures, longer text and more pages while they have Hevalo+, however they
 * have it. A post within everyone's limits needs no lookup.
 */
export async function postLimits(executor: Pick<pg.Pool, 'query'>, userId: string, asks: PostAsks): Promise<Required<PostLimits>> {
  if (asks.pictures <= SLIDESHOW_MAX_PICTURES && asks.body <= POST_BODY_MAX && asks.pages <= POST_PAGES_MAX) {
    return { maxPictures: SLIDESHOW_MAX_PICTURES, maxBody: POST_BODY_MAX, maxPages: POST_PAGES_MAX };
  }
  const r = await executor.query<{ member: boolean | null }>(`SELECT ${premiumUntilSql('u')} > now() AS member FROM users u WHERE u.id = $1`, [userId]);
  const member = r.rows[0]?.member === true;
  return { maxPictures: slideshowMaxPictures(member), maxBody: postBodyMax(member), maxPages: postPagesMax(member) };
}
