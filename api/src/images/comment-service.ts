import type pg from 'pg';
import { isAnySticker, stripControlChars, type AnySticker } from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { loadAuthors, unknownAuthor, type Author } from '../social/authors.js';
import { commentedForSql, writtenForSql } from '../users/age.js';
import { notBlockedSql } from '../friends/blocked.js';
import { saveMentions, withMentions, type WithMentions } from '../social/mentions.js';
import { assertOwnStickers } from '../stickers/access.js';

export type AuthorRole = 'user' | 'admin' | 'founder';
export const MAX_COMMENT_LEN = 2_000;

export interface CreateCommentInput {
  body?: string | null;
  /** a sticker instead of words */
  sticker?: AnySticker | null;
  parentId?: string | null;
}

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  authorRole: AuthorRole;
  parentCommentId: string | null;
  depth: number;
  body: string | null;
  sticker: AnySticker | null;
  status: 'visible' | 'removed';
  replyCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface CommentWithAuthor extends WithMentions<Comment> {
  author: Author;
}

export interface Page {
  limit?: number;
  offset?: number;
  sort?: 'newest' | 'oldest';
}

export type CreateResult =
  | { ok: true; comment: Comment }
  | { ok: false; reason: 'empty' | 'post-not-found' | 'parent-not-found' };
export type MutateResult = { ok: true; comment: Comment } | { ok: false; reason: 'not-found' | 'forbidden' | 'empty' };

interface Row {
  id: string; post_id: string; author_id: string; author_role: AuthorRole; parent_comment_id: string | null;
  depth: number; body: string | null; sticker: string | null; status: 'visible' | 'removed'; reply_count: number; created_at: Date; updated_at: Date;
}

/**
 * Threaded comments on image posts, mirroring the library's model: an unbounded reply tree via `parent_comment_id`,
 * top-level first with per-branch load-more, and soft deletes that leave a tombstone so a removed parent keeps its
 * subtree. Post `comment_count` and parent `reply_count` are kept in step in each mutation's transaction. A minor's
 * comments are read only by them and their friends (users/age.ts `writtenForSql`), nobody comments on what they
 * cannot see, and a block hides each person's pictures and comments from the other (friends/blocked.ts).
 */
export class ImageCommentService {
  constructor(private readonly pool: pg.Pool) {}

  async create(postId: string, authorId: string, authorRole: AuthorRole, input: CreateCommentInput): Promise<CreateResult> {
    const sticker = input.sticker ?? null;
    const body = input.body != null && !sticker ? clean(input.body) : null;
    if (!body && !sticker) return { ok: false, reason: 'empty' };
    await assertOwnStickers(this.pool, authorId, [sticker]);

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const post = await client.query(
        `SELECT id FROM image_posts
          WHERE id = $1 AND status = 'published' AND ${writtenForSql('image_posts.author_id', '$2::uuid')}
            AND ${notBlockedSql('image_posts.author_id', '$2::uuid')}
          FOR UPDATE`,
        [postId, authorId],
      );
      if (post.rowCount === 0) { await client.query('ROLLBACK'); return { ok: false, reason: 'post-not-found' }; }

      let depth = 0;
      if (input.parentId) {
        const parent = await client.query<{ depth: number }>(
          `SELECT depth FROM image_comments
            WHERE id = $1 AND post_id = $2 AND status = 'visible'
              AND ${commentedForSql('image_comments.author_id', '$3::uuid')}
              AND ${notBlockedSql('image_comments.author_id', '$3::uuid')}
            FOR UPDATE`,
          [input.parentId, postId, authorId],
        );
        if (parent.rowCount === 0) { await client.query('ROLLBACK'); return { ok: false, reason: 'parent-not-found' }; }
        depth = parent.rows[0]!.depth + 1;
        await client.query(`UPDATE image_comments SET reply_count = reply_count + 1 WHERE id = $1`, [input.parentId]);
      }

      const res = await client.query<Row>(
        `INSERT INTO image_comments (post_id, author_id, author_role, parent_comment_id, depth, body, sticker)
         VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *`,
        [postId, authorId, authorRole, input.parentId ?? null, depth, body, sticker],
      );
      await client.query(`UPDATE image_posts SET comment_count = comment_count + 1 WHERE id = $1`, [postId]);
      await saveMentions(client, 'image_comment', res.rows[0]!.id, authorId, body);
      await client.query('COMMIT');
      return { ok: true, comment: toComment(res.rows[0]!) };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Top-level comments of a post (paginated), as `viewerId` may read them. */
  async topLevel(postId: string, page: Page = {}, viewerId: string | null = null): Promise<Comment[]> {
    return this.fetchChildren(postId, null, page, viewerId);
  }

  /** Direct replies to a comment (paginated, oldest-first by default). */
  async replies(parentId: string, page: Page = {}, viewerId: string | null = null): Promise<Comment[]> {
    const parent = await this.pool.query<{ post_id: string }>(
      `SELECT post_id FROM image_comments
        WHERE id = $1 AND ${commentedForSql('image_comments.author_id', '$2::uuid')}
          AND ${notBlockedSql('image_comments.author_id', '$2::uuid')}`,
      [parentId, viewerId],
    );
    if (parent.rowCount === 0) return [];
    return this.fetchChildren(parent.rows[0]!.post_id, parentId, { sort: 'oldest', ...page }, viewerId);
  }

  /** Attach authors, using the loader posts use so the same face appears twice. */
  async withAuthors(comments: Comment[], publicUrl: PublicUrl = () => null, viewerId: string | null = null): Promise<CommentWithAuthor[]> {
    const [authors, named] = await Promise.all([loadAuthors(this.pool, comments.map((c) => c.authorId), publicUrl), this.withMentions(comments, viewerId)]);
    return named.map((c) => ({ ...c, author: authors.get(c.authorId) ?? unknownAuthor(c.authorId) }));
  }

  /** Comments with whom they mention, as `viewerId` may see them. */
  withMentions(comments: Comment[], viewerId: string | null): Promise<Array<WithMentions<Comment>>> {
    return withMentions(this.pool, 'image_comment', comments, (c) => c.body, viewerId);
  }

  private async fetchChildren(
    postId: string,
    parentId: string | null,
    page: Page,
    viewerId: string | null,
  ): Promise<Comment[]> {
    const limit = Math.min(100, Math.max(1, page.limit ?? 20));
    const offset = Math.max(0, page.offset ?? 0);
    const order = page.sort === 'oldest' ? 'created_at ASC' : 'created_at DESC';
    const res = await this.pool.query<Row>(
      `SELECT * FROM image_comments
       WHERE post_id = $1 AND parent_comment_id ${parentId === null ? 'IS NULL' : '= $5'}
         AND ${commentedForSql('image_comments.author_id', '$4::uuid')}
         AND ${notBlockedSql('image_comments.author_id', '$4::uuid')}
         AND EXISTS (
           SELECT 1 FROM image_posts ip
            WHERE ip.id = image_comments.post_id AND ip.status = 'published' AND ${writtenForSql('ip.author_id', '$4::uuid')}
              AND ${notBlockedSql('ip.author_id', '$4::uuid')})
       ORDER BY ${order} LIMIT $2 OFFSET $3`,
      parentId === null ? [postId, limit, offset, viewerId] : [postId, limit, offset, viewerId, parentId],
    );
    return res.rows.map(toComment);
  }

  /** Edit own comment. Admins may edit any. */
  async edit(commentId: string, actorId: string, actorIsAdmin: boolean, patch: Pick<CreateCommentInput, 'body'>): Promise<MutateResult> {
    return this.owned(commentId, actorId, actorIsAdmin, async (client, row) => {
      // A removed comment stays removed: new words on it would reach readers again.
      if (row.status === 'removed') return { ok: false as const, reason: 'not-found' as const };
      const nextBody = patch.body !== undefined ? (patch.body != null ? clean(patch.body) : null) : row.body;
      if (!nextBody) return { ok: false as const, reason: 'empty' as const };
      const res = await client.query<Row>(
        `UPDATE image_comments SET body = $2, sticker = NULL, updated_at = now() WHERE id = $1 RETURNING *`,
        [commentId, nextBody],
      );
      await saveMentions(client, 'image_comment', commentId, row.author_id, nextBody);
      return { ok: true as const, comment: toComment(res.rows[0]!) };
    });
  }

  /** Soft delete: tombstones the comment, keeping its subtree, and decrements the visible count. Author or admin only. */
  async remove(commentId: string, actorId: string, actorIsAdmin: boolean): Promise<MutateResult> {
    return this.owned(commentId, actorId, actorIsAdmin, async (client, row) => {
      if (row.status === 'removed') return { ok: true as const, comment: toComment(row) };
      const res = await client.query<Row>(
        `UPDATE image_comments SET status = 'removed', body = NULL, sticker = NULL, updated_at = now() WHERE id = $1 RETURNING *`,
        [commentId],
      );
      await client.query(`UPDATE image_posts SET comment_count = GREATEST(0, comment_count - 1) WHERE id = $1`, [row.post_id]);
      return { ok: true as const, comment: toComment(res.rows[0]!) };
    });
  }

  private async owned(
    commentId: string,
    actorId: string,
    actorIsAdmin: boolean,
    fn: (client: pg.PoolClient, row: Row) => Promise<MutateResult>,
  ): Promise<MutateResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const res = await client.query<Row>(`SELECT * FROM image_comments WHERE id = $1 FOR UPDATE`, [commentId]);
      const row = res.rows[0];
      if (!row) { await client.query('ROLLBACK'); return { ok: false, reason: 'not-found' }; }
      if (row.author_id !== actorId && !actorIsAdmin) { await client.query('ROLLBACK'); return { ok: false, reason: 'forbidden' }; }
      const result = await fn(client, row);
      if (result.ok) await client.query('COMMIT');
      else await client.query('ROLLBACK');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}

function clean(input: string): string {
  return stripControlChars(input).trim().slice(0, MAX_COMMENT_LEN);
}

function toComment(r: Row): Comment {
  return {
    id: r.id, postId: r.post_id, authorId: r.author_id, authorRole: r.author_role,
    parentCommentId: r.parent_comment_id, depth: r.depth, body: r.body,
    sticker: isAnySticker(r.sticker) ? r.sticker : null, status: r.status,
    replyCount: r.reply_count, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}
