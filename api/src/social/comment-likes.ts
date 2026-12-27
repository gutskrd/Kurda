import type pg from 'pg';
import { KEPT_LIKES } from '@kurda/shared';
import { notBlockedSql } from '../friends/blocked.js';
import type { CounterRedis } from '../limits/counters.js';
import { lockPersonFor, takeDailyOrRefuse } from '../limits/limits.js';
import { AppError } from '../plugins/errors.js';
import { commentedForSql, writtenForSql } from '../users/age.js';

/**
 * Hearts on comments, under stories and poems or under pictures. A heart is set rather than toggled, so an app that
 * shows it at once can repeat or reorder requests without undoing itself. New hearts count toward the same daily
 * ceiling as hearts on posts, and past KEPT_LIKES a person's oldest comment heart goes, as for posts.
 */

export const COMMENT_KINDS = ['library', 'image'] as const;
export type CommentKind = (typeof COMMENT_KINDS)[number];

export function isCommentKind(v: string): v is CommentKind {
  return (COMMENT_KINDS as readonly string[]).includes(v);
}

/** What a comment's heart needs to render: how many, and whether one is yours. */
export interface CommentLikes {
  likes: number;
  liked: boolean;
}

/** Each kind's tables and its column in `comment_likes`, all literals, so they are safe to put in SQL. */
const TABLES: Readonly<Record<CommentKind, { comments: string; posts: string; column: string }>> = {
  library: { comments: 'library_comments', posts: 'library_posts', column: 'library_comment_id' },
  image: { comments: 'image_comments', posts: 'image_posts', column: 'image_comment_id' },
};

export interface CommentLikeDeps {
  /** where the daily ceiling is counted; without it only the route's rate limit applies */
  redis?: CounterRedis | null;
  log?: { warn: (obj: unknown, msg?: string) => void };
}

export class CommentLikeService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: CommentLikeDeps = {},
  ) {}

  /** Puts your heart on a comment or takes it off. Only a comment you can read can be liked; taking one off always works. */
  async set(userId: string, kind: CommentKind, commentId: string, on: boolean): Promise<CommentLikes & { on: boolean }> {
    const { column } = TABLES[kind];
    if (!on) {
      await this.pool.query(`DELETE FROM comment_likes WHERE user_id = $1 AND ${column} = $2`, [userId, commentId]);
    } else {
      if (!(await this.readable(userId, kind, commentId))) throw new AppError('NOT_FOUND', 404, 'no such comment');
      await this.add(userId, kind, commentId);
    }
    const counts = (await this.forComments(userId, kind, [commentId])).get(commentId)!;
    return { on, ...counts };
  }

  /** Adds one heart under the person's lock, so a burst cannot pass the ceiling together; a repeat costs nothing. */
  private async add(userId: string, kind: CommentKind, commentId: string): Promise<void> {
    const { column } = TABLES[kind];
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await lockPersonFor(client, 'engagement:comment-like', userId);
      const had = await client.query(`SELECT 1 FROM comment_likes WHERE user_id = $1 AND ${column} = $2`, [userId, commentId]);
      if (!had.rowCount) {
        await takeDailyOrRefuse(this.deps.redis, 'likes_per_day', userId, 'too many likes today; try again tomorrow', { log: this.deps.log });
        await client.query(`INSERT INTO comment_likes (user_id, ${column}) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [userId, commentId]);
        // Past what is kept, the person's oldest heart goes: one from long ago, never anything they would miss today.
        await client.query(
          `DELETE FROM comment_likes WHERE ctid IN (
             SELECT ctid FROM comment_likes WHERE user_id = $1 ORDER BY created_at DESC OFFSET $2)`,
          [userId, KEPT_LIKES],
        );
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Whether `userId` can read this comment where it is shown: still there, under a published post, and neither the
   * comment's nor the post's writer is a minor out of reach or blocked either way, as the comment lists decide.
   */
  async readable(userId: string, kind: CommentKind, commentId: string): Promise<boolean> {
    const { comments, posts } = TABLES[kind];
    const res = await this.pool.query(
      `SELECT 1 FROM ${comments} c JOIN ${posts} p ON p.id = c.post_id
        WHERE c.id = $1 AND c.status = 'visible' AND p.status = 'published'
          AND ${commentedForSql('c.author_id', '$2::uuid')} AND ${notBlockedSql('c.author_id', '$2::uuid')}
          AND ${writtenForSql('p.author_id', '$2::uuid')} AND ${notBlockedSql('p.author_id', '$2::uuid')}`,
      [commentId, userId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  /** Hearts and the viewer's own for a page of comments, in one query. */
  async forComments(viewerId: string | null, kind: CommentKind, ids: readonly string[]): Promise<Map<string, CommentLikes>> {
    const unique = [...new Set(ids)];
    const out = new Map<string, CommentLikes>(unique.map((id) => [id, { likes: 0, liked: false }]));
    if (unique.length === 0) return out;
    const { column } = TABLES[kind];
    // COALESCE because a signed-out viewer makes every `user_id = $2` NULL, and bool_or over only NULLs is NULL.
    const rows = await this.pool.query<{ id: string; n: number; mine: boolean }>(
      `SELECT ${column} AS id, count(*)::int AS n, COALESCE(bool_or(user_id = $2), false) AS mine
         FROM comment_likes WHERE ${column} = ANY($1::uuid[]) GROUP BY ${column}`,
      [unique, viewerId],
    );
    for (const r of rows.rows) out.set(r.id, { likes: r.n, liked: r.mine });
    return out;
  }

  /** The comments with their hearts attached, as the lists send them. */
  async attach<T extends { id: string }>(viewerId: string | null, kind: CommentKind, comments: readonly T[]): Promise<Array<T & CommentLikes>> {
    const counts = await this.forComments(
      viewerId,
      kind,
      comments.map((c) => c.id),
    );
    return comments.map((c) => ({ ...c, ...(counts.get(c.id) ?? { likes: 0, liked: false }) }));
  }
}
