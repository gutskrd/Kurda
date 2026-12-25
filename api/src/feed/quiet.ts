import type pg from 'pg';
import { MAX_MUTES } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { limitReached, lockPersonFor } from '../limits/limits.js';
import { resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { notBlockedSql } from '../friends/blocked.js';
import { writtenForSql } from '../users/age.js';
import type { TargetType } from '../social/engagement-service.js';

/**
 * Quieting the wall without a block. A muted person's posts stay off your wall while you stay friends; somebody you want
 * less from stays off it for two weeks, and after that you are shown about one post in seven of theirs. A post marked
 * "not interested" leaves your wall, and a grown-up's Home then shows fewer like it (homeOrder.ts). All of it stays the
 * reader's own and nobody is told; the profiles and the posts' own pages still open, since this is about the wall only.
 *
 * Fewer means that some are left out rather than moved down: where little is posted a reader comes to the end anyway.
 */

/** How many "not interested" marks one reader keeps: the newest, since old ones say little about today's taste. */
export const NOT_INTERESTED_KEPT = 2000;

/** How many people one page of the list in settings shows. */
export const QUIETED_PAGE_MAX = 100;

/** How long somebody the reader wants less from stays away, and how many of them one reader keeps, the newest. */
export const LESS_REST_DAYS = 14;
export const LESS_FROM_KEPT = 1000;
/** The smallest share of somebody's posts, or of a kind's, that is still shown: only a mute takes all of them away. */
export const LEAST_KEPT = 0.15;

/** SQL for a number from 0 to 1 that stays the same for one reader and one post: the post is shown while it is under the share. */
export const rollSql = (reader: string, post: string): string => `(('x' || left(md5(${reader}::text || ${post}::text), 8))::bit(32)::bigint / 4294967296.0)`;

/**
 * SQL for a wall half: the post is not by someone the reader muted, not one they marked, and not one left out because
 * they want less from its author. `post` is the half's alias, `type` its target type and `reader` the reader's uuid
 * expression, all literals from this codebase; a signed-out reader has none of these.
 */
export function notQuietedSql(post: string, type: TargetType, reader: string): string {
  return `(${reader} IS NULL OR (
         NOT EXISTS (SELECT 1 FROM muted_users mu WHERE mu.user_id = ${reader} AND mu.muted_id = ${post}.author_id)
     AND NOT EXISTS (SELECT 1 FROM posts_not_interested ni
                      WHERE ni.user_id = ${reader} AND ni.target_type = '${type}' AND ni.target_id = ${post}.id)
     AND NOT EXISTS (SELECT 1 FROM less_from lf WHERE lf.user_id = ${reader} AND lf.author_id = ${post}.author_id
                        AND (lf.created_at > now() - interval '${LESS_REST_DAYS} days' OR ${rollSql(reader, `${post}.id`)} >= ${LEAST_KEPT}))))`;
}

/** Somebody the reader keeps off their wall, and how: muted, or shown less. */
export interface QuietedUser {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  how: 'mute' | 'less';
}

export class QuietService {
  constructor(private readonly pool: pg.Pool) {}

  /** Mutes or unmutes a person; a set, so a repeated or late request changes nothing. Never told to them. */
  async setMuted(user: string, other: string, on: boolean): Promise<{ muted: boolean }> {
    if (!on) {
      await this.pool.query(`DELETE FROM muted_users WHERE user_id = $1 AND muted_id = $2`, [user, other]);
      return { muted: false };
    }
    if (user === other) throw new AppError('SELF_MUTE', 400, 'you cannot mute yourself');
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await lockPersonFor(client, 'mutes', user);
      const r = await client.query<{ exists: boolean; already: boolean; n: number }>(
        `SELECT EXISTS (SELECT 1 FROM users WHERE id = $2 AND deleted_at IS NULL) AS exists,
                EXISTS (SELECT 1 FROM muted_users WHERE user_id = $1 AND muted_id = $2) AS already,
                (SELECT count(*)::int FROM muted_users WHERE user_id = $1) AS n`,
        [user, other],
      );
      const row = r.rows[0]!;
      if (!row.exists) throw new AppError('USER_NOT_FOUND', 404, 'no such user');
      if (!row.already && row.n >= MAX_MUTES) throw limitReached('mutes', `you can mute at most ${MAX_MUTES} accounts`);
      await client.query(`INSERT INTO muted_users (user_id, muted_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [user, other]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    return { muted: true };
  }

  /** Asks for less from a person, or takes that back; a set, so a repeated or late request changes nothing. Never told to them. */
  async setLess(user: string, other: string, on: boolean): Promise<{ less: boolean }> {
    if (!on) {
      await this.pool.query(`DELETE FROM less_from WHERE user_id = $1 AND author_id = $2`, [user, other]);
      return { less: false };
    }
    if (user === other) throw new AppError('SELF_LESS', 400, 'your own posts are always on your wall');
    const found = await this.pool.query(
      `WITH who AS (SELECT id FROM users WHERE id = $2 AND deleted_at IS NULL),
       added AS (INSERT INTO less_from (user_id, author_id) SELECT $1, id FROM who ON CONFLICT DO NOTHING RETURNING 1),
       old AS (DELETE FROM less_from WHERE user_id = $1 AND EXISTS (SELECT 1 FROM added)
                  AND author_id IN (SELECT author_id FROM less_from WHERE user_id = $1 ORDER BY created_at DESC, author_id OFFSET $3))
       SELECT 1 FROM who`,
      [user, other, LESS_FROM_KEPT - 1],
    );
    if (found.rowCount === 0) throw new AppError('USER_NOT_FOUND', 404, 'no such user');
    return { less: true };
  }

  /** Everybody the reader keeps off their wall, newest first, so settings can undo it. */
  async quieted(user: string, publicUrl: PublicUrl, limit = 50, offset = 0): Promise<{ people: QuietedUser[]; total: number }> {
    const rows = await this.pool.query<{
      id: string;
      username: string;
      display_name: string | null;
      profile_photo_key: string | null;
      selected_avatar_key: string | null;
      how: QuietedUser['how'];
      total: number;
    }>(
      `SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key, m.how, count(*) OVER ()::int AS total
         FROM (SELECT muted_id AS who, 'mute' AS how, created_at FROM muted_users WHERE user_id = $1
               UNION ALL
               SELECT author_id, 'less', created_at FROM less_from WHERE user_id = $1) m
         JOIN users u ON u.id = m.who
        WHERE u.deleted_at IS NULL
        ORDER BY m.created_at DESC, u.username, m.how
        LIMIT $2 OFFSET $3`,
      [user, Math.min(Math.max(limit, 1), QUIETED_PAGE_MAX), Math.max(offset, 0)],
    );
    return {
      total: rows.rows[0]?.total ?? 0,
      people: rows.rows.map((r) => ({
        userId: r.id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
        how: r.how,
      })),
    };
  }

  /**
   * Marks a post "not interested", or takes the mark back. Only a post the reader can read and did not write can be
   * marked; the oldest marks past NOT_INTERESTED_KEPT go, so the list stays small without a refusal nobody expects.
   */
  async setNotInterested(user: string, type: TargetType, id: string, on: boolean): Promise<{ on: boolean }> {
    if (!on) {
      await this.pool.query(`DELETE FROM posts_not_interested WHERE user_id = $1 AND target_type = $2 AND target_id = $3`, [user, type, id]);
      return { on: false };
    }
    // the table is one of two literals, chosen by the type checked by the route
    const table = type === 'library' ? 'library_posts' : 'image_posts';
    const post = await this.pool.query<{ author_id: string }>(
      `SELECT p.author_id FROM ${table} p
        WHERE p.id = $1 AND p.status = 'published'
          AND ${writtenForSql('p.author_id', '$2::uuid')} AND ${notBlockedSql('p.author_id', '$2::uuid')}`,
      [id, user],
    );
    const author = post.rows[0]?.author_id;
    if (!author) throw new AppError('NOT_FOUND', 404, 'no such post');
    if (author === user) throw new AppError('OWN_POST', 400, 'your own post is always on your wall');
    await this.pool.query(
      `WITH added AS (
         INSERT INTO posts_not_interested (user_id, target_type, target_id, author_id) VALUES ($1, $2, $3, $4)
         ON CONFLICT DO NOTHING RETURNING 1)
       DELETE FROM posts_not_interested
        WHERE user_id = $1 AND EXISTS (SELECT 1 FROM added)
          AND (target_type, target_id) IN (
            SELECT target_type, target_id FROM posts_not_interested WHERE user_id = $1
             ORDER BY created_at DESC, target_id OFFSET $5)`,
      [user, type, id, author, NOT_INTERESTED_KEPT - 1],
    );
    return { on: true };
  }
}
