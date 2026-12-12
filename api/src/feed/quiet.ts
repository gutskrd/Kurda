import type pg from 'pg';
import { MAX_MUTES } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { limitReached, lockPersonFor } from '../limits/limits.js';
import { resolveAvatarUrl, type PublicUrl } from '../cosmetics/access.js';
import { notBlockedSql } from '../friends/blocked.js';
import { writtenForSql } from '../users/age.js';
import type { TargetType } from '../social/engagement-service.js';

/**
 * Quieting the wall without a block: a muted person's posts stay off your wall while you stay friends and they are
 * never told, and a post marked "not interested" leaves your wall and tells For you you want fewer like it. Both stay
 * the reader's own; their profiles and the posts' own pages still open, since this is about the wall only.
 */

/** How many "not interested" marks one reader keeps: the newest, since old ones say little about today's taste. */
export const NOT_INTERESTED_KEPT = 2000;

/** How many muted people one page of the list in settings shows. */
export const MUTES_PAGE_MAX = 100;

/**
 * SQL for a wall half: the post is not by someone the reader muted and not one they marked. `post` is the half's alias,
 * `type` its target type and `reader` the reader's uuid expression, all literals from this codebase; a signed-out
 * reader has neither.
 */
export function notQuietedSql(post: string, type: TargetType, reader: string): string {
  return `(${reader} IS NULL OR (
         NOT EXISTS (SELECT 1 FROM muted_users mu WHERE mu.user_id = ${reader} AND mu.muted_id = ${post}.author_id)
     AND NOT EXISTS (SELECT 1 FROM posts_not_interested ni
                      WHERE ni.user_id = ${reader} AND ni.target_type = '${type}' AND ni.target_id = ${post}.id)))`;
}

export interface MutedUser {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  mutedAt: string;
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

  /** Who this reader has muted, newest first, so settings can unmute them; deleted accounts drop out. */
  async muted(user: string, publicUrl: PublicUrl, limit = 50, offset = 0): Promise<{ muted: MutedUser[]; total: number }> {
    const rows = await this.pool.query<{
      id: string;
      username: string;
      display_name: string | null;
      profile_photo_key: string | null;
      selected_avatar_key: string | null;
      muted_at: Date;
      total: number;
    }>(
      `SELECT u.id, u.username, u.display_name, u.profile_photo_key, u.selected_avatar_key,
              m.created_at AS muted_at, count(*) OVER ()::int AS total
         FROM muted_users m JOIN users u ON u.id = m.muted_id
        WHERE m.user_id = $1 AND u.deleted_at IS NULL
        ORDER BY m.created_at DESC, u.username
        LIMIT $2 OFFSET $3`,
      [user, Math.min(Math.max(limit, 1), MUTES_PAGE_MAX), Math.max(offset, 0)],
    );
    return {
      total: rows.rows[0]?.total ?? 0,
      muted: rows.rows.map((r) => ({
        userId: r.id,
        username: r.username,
        displayName: r.display_name,
        avatarUrl: resolveAvatarUrl(r.profile_photo_key, r.selected_avatar_key, publicUrl),
        mutedAt: r.muted_at.toISOString(),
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
