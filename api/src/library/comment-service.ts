import type pg from 'pg';
import { isAnySticker, stripControlChars, type AnySticker } from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { loadAuthors, unknownAuthor, type Author } from './service.js';
import { commentedForSql, writtenForSql } from '../users/age.js';
import { linkedPostOpenSql } from './readable.js';
import { notBlockedSql } from '../friends/blocked.js';
import { saveMentions, withMentions, type WithMentions } from '../social/mentions.js';
import { mayAnswerSql } from './answers.js';
import { pictureStateSql } from '../media/postMedia.js';
import type { PictureReviewService } from '../moderation/pictures-service.js';
import { assertOwnStickers } from '../stickers/access.js';

export type AuthorRole = 'user' | 'admin';
export const MAX_COMMENT_LEN = 10_000;

export interface CreateCommentInput {
  body?: string | null;
  audioMediaId?: string | null;
  /** a sticker instead of words and voice */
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
  audioMediaId: string | null;
  sticker: AnySticker | null;
  status: 'visible' | 'removed';
  replyCount: number;
  createdAt: Date;
  updatedAt: Date;
}

/** A comment with its author attached, for the read paths. */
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
  | { ok: false; reason: 'empty' | 'post-not-found' | 'parent-not-found' | 'replies-closed' };
export type MutateResult = { ok: true; comment: Comment } | { ok: false; reason: 'not-found' | 'forbidden' | 'empty' };

interface Row {
  id: string; post_id: string; author_id: string; author_role: AuthorRole; parent_comment_id: string | null;
  depth: number; body: string | null; audio_media_id: string | null; sticker: string | null; status: 'visible' | 'removed';
  reply_count: number; created_at: Date; updated_at: Date;
}

/**
 * Threaded comments on library posts: text, audio or both, or a sticker. Replies nest without limit via `parent_comment_id`, the
 * thread loads top-level first with per-branch load-more, and soft deletes leave a tombstone that keeps the subtree.
 * Post `comment_count` and parent `reply_count` change in each mutation's transaction. A minor's comments, and the
 * replies under them, are read only by them and their friends (users/age.ts `writtenForSql`), and nobody comments on
 * a post they cannot see. Blocks work the same way in both directions (friends/blocked.ts).
 */
export interface CommentVoice {
  state: 'clear' | 'held' | 'removed';
  ms: number;
  bars: string;
}

export class LibraryCommentService {
  constructor(
    private readonly pool: pg.Pool,
    /** what holds somebody's first voices for a person to listen to (moderation/pictures-service.ts) */
    private readonly voices: Pick<PictureReviewService, 'holdVoice'> | null = null,
  ) {}

  /** These comments' voices by key: how each is drawn, and whether it waits for a person (`held`) or was taken down (`removed`). */
  async voicesOf(comments: ReadonlyArray<{ audioMediaId: string | null }>): Promise<Map<string, CommentVoice>> {
    const keys = comments.map((c) => c.audioMediaId).filter((k): k is string => k !== null);
    if (keys.length === 0) return new Map();
    const r = await this.pool.query<CommentVoice & { key: string }>(
      `SELECT m.key, ${pictureStateSql('m')} AS state, COALESCE(m.sound_ms, 0) AS ms, COALESCE(m.sound_bars, '') AS bars FROM media_uploads m WHERE m.key = ANY($1::text[])`,
      [keys],
    );
    return new Map(r.rows.map((m) => [m.key, m]));
  }

  async create(postId: string, authorId: string, authorRole: AuthorRole, input: CreateCommentInput): Promise<CreateResult> {
    const sticker = input.sticker ?? null;
    const body = input.body != null && !sticker ? clean(input.body) : null;
    const audio = sticker ? null : input.audioMediaId ?? null;
    if (!body && !audio && !sticker) return { ok: false, reason: 'empty' };
    await assertOwnStickers(this.pool, authorId, [sticker]);

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // a post the commenter may not read answers as missing, as on reading
      const post = await client.query<{ id: string; open: boolean }>(
        `SELECT id, ${mayAnswerSql('library_posts', '$2::uuid')} AS open FROM library_posts
          WHERE id = $1 AND status = 'published' AND ${writtenForSql('library_posts.author_id', '$2::uuid')} AND ${linkedPostOpenSql('library_posts', '$2::uuid')}
            AND ${notBlockedSql('library_posts.author_id', '$2::uuid')}
          FOR UPDATE`,
        [postId, authorId],
      );
      if (post.rowCount === 0) { await client.query('ROLLBACK'); return { ok: false, reason: 'post-not-found' }; }
      // Its author decides who may answer it (answers.ts), replies under other replies included.
      if (!post.rows[0]!.open) { await client.query('ROLLBACK'); return { ok: false, reason: 'replies-closed' }; }

      let depth = 0;
      if (input.parentId) {
        const parent = await client.query<{ depth: number }>(
          `SELECT depth FROM library_comments
            WHERE id = $1 AND post_id = $2 AND ${commentedForSql('library_comments.author_id', '$3::uuid')}
              AND ${notBlockedSql('library_comments.author_id', '$3::uuid')}
            FOR UPDATE`,
          [input.parentId, postId, authorId],
        );
        if (parent.rowCount === 0) { await client.query('ROLLBACK'); return { ok: false, reason: 'parent-not-found' }; }
        depth = parent.rows[0]!.depth + 1;
        await client.query(`UPDATE library_comments SET reply_count = reply_count + 1 WHERE id = $1`, [input.parentId]);
      }

      const res = await client.query<Row>(
        `INSERT INTO library_comments (post_id, author_id, author_role, parent_comment_id, depth, body, audio_media_id, sticker)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
        [postId, authorId, authorRole, input.parentId ?? null, depth, body, audio, sticker],
      );
      await client.query(`UPDATE library_posts SET comment_count = comment_count + 1 WHERE id = $1`, [postId]);
      if (audio && authorRole !== 'admin') await this.voices?.holdVoice(client, authorId, audio, body);
      await saveMentions(client, 'comment', res.rows[0]!.id, authorId, body);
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

  /** Attaches authors with the posts' loader, so faces match. */
  async withAuthors(comments: Comment[], publicUrl: PublicUrl = () => null, viewerId: string | null = null): Promise<CommentWithAuthor[]> {
    const [authors, named] = await Promise.all([loadAuthors(this.pool, comments.map((c) => c.authorId), publicUrl), this.withMentions(comments, viewerId)]);
    return named.map((c) => ({ ...c, author: authors.get(c.authorId) ?? unknownAuthor(c.authorId) }));
  }

  /** Comments with whom they mention, as `viewerId` may see them. */
  withMentions(comments: Comment[], viewerId: string | null): Promise<Array<WithMentions<Comment>>> {
    return withMentions(this.pool, 'comment', comments, (c) => c.body, viewerId);
  }

  async replies(parentId: string, page: Page = {}, viewerId: string | null = null): Promise<Comment[]> {
    // the replies under a comment the viewer may not read are not theirs either
    const parent = await this.pool.query<{ post_id: string }>(
      `SELECT post_id FROM library_comments
        WHERE id = $1 AND ${commentedForSql('library_comments.author_id', '$2::uuid')}
          AND ${notBlockedSql('library_comments.author_id', '$2::uuid')}`,
      [parentId, viewerId],
    );
    if (parent.rowCount === 0) return [];
    return this.fetchChildren(parent.rows[0]!.post_id, parentId, { sort: 'oldest', ...page }, viewerId);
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
      `SELECT * FROM library_comments
       WHERE post_id = $1 AND parent_comment_id ${parentId === null ? 'IS NULL' : '= $5'}
         AND ${commentedForSql('library_comments.author_id', '$4::uuid')}
         AND ${notBlockedSql('library_comments.author_id', '$4::uuid')}
         AND EXISTS (
           SELECT 1 FROM library_posts lp
            WHERE lp.id = library_comments.post_id AND lp.status = 'published' AND ${writtenForSql('lp.author_id', '$4::uuid')} AND ${linkedPostOpenSql('lp', '$4::uuid')}
              AND ${notBlockedSql('lp.author_id', '$4::uuid')})
       ORDER BY ${order} LIMIT $2 OFFSET $3`,
      parentId === null ? [postId, limit, offset, viewerId] : [postId, limit, offset, viewerId, parentId],
    );
    return res.rows.map(toComment);
  }

  /** Edit own comment (text/audio). Admins may edit any. */
  async edit(commentId: string, actorId: string, actorIsAdmin: boolean, patch: Omit<CreateCommentInput, 'sticker' | 'parentId'>): Promise<MutateResult> {
    return this.owned(commentId, actorId, actorIsAdmin, async (client, row) => {
      // A removed comment stays removed: new words on it would reach readers again.
      if (row.status === 'removed') return { ok: false as const, reason: 'not-found' as const };
      const nextBody = patch.body !== undefined ? (patch.body != null ? clean(patch.body) : null) : row.body;
      const nextAudio = patch.audioMediaId !== undefined ? patch.audioMediaId : row.audio_media_id;
      if (!nextBody && !nextAudio) return { ok: false as const, reason: 'empty' as const };
      const res = await client.query<Row>(
        `UPDATE library_comments SET body = $2, audio_media_id = $3, sticker = NULL, updated_at = now() WHERE id = $1 RETURNING *`,
        [commentId, nextBody, nextAudio],
      );
      if (nextAudio && nextAudio !== row.audio_media_id && row.author_role !== 'admin') await this.voices?.holdVoice(client, row.author_id, nextAudio, nextBody);
      await saveMentions(client, 'comment', commentId, row.author_id, nextBody);
      return { ok: true as const, comment: toComment(res.rows[0]!) };
    });
  }

  /** Soft delete: tombstones the comment, keeping its subtree, and decrements the visible count. Author or admin only. */
  async remove(commentId: string, actorId: string, actorIsAdmin: boolean): Promise<MutateResult> {
    return this.owned(commentId, actorId, actorIsAdmin, async (client, row) => {
      if (row.status === 'removed') return { ok: true as const, comment: toComment(row) };
      const res = await client.query<Row>(
        `UPDATE library_comments SET status = 'removed', body = NULL, audio_media_id = NULL, sticker = NULL, updated_at = now()
         WHERE id = $1 RETURNING *`,
        [commentId],
      );
      await client.query(
        `UPDATE library_posts SET comment_count = GREATEST(0, comment_count - 1) WHERE id = $1`,
        [row.post_id],
      );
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
      const res = await client.query<Row>(`SELECT * FROM library_comments WHERE id = $1 FOR UPDATE`, [commentId]);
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
    parentCommentId: r.parent_comment_id, depth: r.depth, body: r.body, audioMediaId: r.audio_media_id,
    sticker: isAnySticker(r.sticker) ? r.sticker : null, status: r.status, replyCount: r.reply_count, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}
