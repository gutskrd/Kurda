/**
 * A newcomer's first post, so somebody answers it: which posts are one, for the line readers see, and which have waited
 * hours with no answer, for the console. Only a member's own first writing counts, never staff's or a kept post of an
 * account that is gone.
 */
import type pg from 'pg';
import { FIRST_POST_DAYS, FIRST_POST_QUIET_HOURS, inOneRun, type QuietFirstPosts } from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { loadAuthors, unknownAuthor } from '../social/authors.js';
import { unavailableSql } from '../moderation/availability.js';
import { notBlockedSql } from '../friends/blocked.js';
import { writtenForSql } from '../users/age.js';
import { mayAnswerSql } from './answers.js';

/** SQL: `p` (library_posts) is recent and the first thing its author ever shared; a draft is nothing shared. */
const firstSql = (p: string): string => `(${p}.status = 'published' AND ${p}.author_role = 'user'
    AND COALESCE(${p}.published_at, ${p}.created_at) > now() - interval '${FIRST_POST_DAYS} days'
    AND NOT EXISTS (SELECT 1 FROM library_posts e
                     WHERE e.author_id = ${p}.author_id AND e.id <> ${p}.id AND e.status <> 'draft'
                       AND COALESCE(e.published_at, e.created_at) <= COALESCE(${p}.published_at, ${p}.created_at))
    AND NOT EXISTS (SELECT 1 FROM image_posts e WHERE e.author_id = ${p}.author_id)
    AND EXISTS (SELECT 1 FROM users u WHERE u.id = ${p}.author_id AND NOT ${unavailableSql('u')}))`;

/** SQL: `p` (library_posts) is somebody else's first post, as `viewer` reads it. */
export const othersFirstSql = (p: string, viewer: string): string => `(${p}.author_id IS DISTINCT FROM ${viewer} AND ${firstSql(p)})`;

/** Whether this post is somebody else's first, as `viewerId` reads it. */
export async function isOthersFirst(pool: pg.Pool, id: string, viewerId: string | null): Promise<boolean> {
  const r = await pool.query<{ first: boolean }>(`SELECT ${othersFirstSql('p', '$2::uuid')} AS first FROM library_posts p WHERE p.id = $1`, [id, viewerId]);
  return r.rows[0]?.first ?? false;
}

/** SQL: nobody but its author has answered `p`. */
const unansweredSql = (p: string): string => `NOT EXISTS (
  SELECT 1 FROM library_comments c WHERE c.post_id = ${p}.id AND c.status = 'visible' AND c.author_id <> ${p}.author_id)`;

const PAGE = 50;
const EXCERPT = 280;

/**
 * First posts waiting for an answer, the longest first, as far as `staffId` may read and answer them: a minor's writing
 * is for their friends only, so it is not listed here either.
 */
export async function quietFirstPosts(pool: pg.Pool, staffId: string, publicUrl: PublicUrl): Promise<QuietFirstPosts> {
  const r = await pool.query<{ id: string; author_id: string; type: string; title: string | null; body: string; pictures: number; at: Date; total: number }>(
    `SELECT p.id, p.author_id, p.type, p.title, left(p.body, ${EXCERPT}) AS body, COALESCE(p.published_at, p.created_at) AS at,
            (SELECT count(*)::int FROM library_post_media m WHERE m.post_id = p.id) AS pictures, count(*) OVER ()::int AS total
       FROM library_posts p
      WHERE ${firstSql('p')} AND COALESCE(p.published_at, p.created_at) < now() - interval '${FIRST_POST_QUIET_HOURS} hours'
        AND ${unansweredSql('p')} AND p.author_id <> $1
        AND ${writtenForSql('p.author_id', '$1::uuid')} AND ${notBlockedSql('p.author_id', '$1::uuid')} AND ${mayAnswerSql('p', '$1::uuid')}
      ORDER BY at LIMIT ${PAGE}`,
    [staffId],
  );
  const authors = await loadAuthors(pool, r.rows.map((p) => p.author_id), publicUrl);
  return {
    total: r.rows[0]?.total ?? 0,
    posts: r.rows.map((p) => {
      const { id, username, displayName, avatarUrl } = authors.get(p.author_id) ?? unknownAuthor(p.author_id);
      return { id: p.id, author: { id, username, displayName, avatarUrl }, kind: p.type, title: p.title, excerpt: inOneRun(p.body), pictures: p.pictures, postedAt: p.at.toISOString() };
    }),
  };
}
