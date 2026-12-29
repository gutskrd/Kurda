import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import type { PostVoice } from '@kurda/shared';
import { lowerUuid } from '../http/ids.js';
import { requireAccount } from '../plugins/auth.js';
import { requireBirthMonth } from '../users/age.js';
import { requireUnrestricted, voiceAttachable } from '../moderation/restrictions.js';
import { requireParental } from '../parental/supervision.js';
import { LibraryCommentService } from './comment-service.js';
import type { AiModerationService } from '../moderation/ai-service.js';
import type { TrustService } from '../trust/service.js';
import { pageQuery, queryWord } from '../http/query.js';
import { staffActsOn } from '../admin/admin-gate.js';
import { takeDailyOrRefuse } from '../limits/limits.js';
import { CommentLikeService } from '../social/comment-likes.js';
import { tellCommented } from '../social/friend-news.js';
import { tellMentioned } from '../social/mentions.js';
import { anySticker } from '../stickers/access.js';

const ADMIN_ROLES = ['admin', 'superadmin', 'content_editor'];
/** A staff role: what a new comment records as its author's role. */
const isAdmin = (req: FastifyRequest): boolean => !!req.user?.roles.some((r) => ADMIN_ROLES.includes(r));

const createBody = z.union([
  z.object({ sticker: anySticker, parentId: lowerUuid().optional() }),
  z.object({
    body: z.string().min(1).max(10_000).optional(),
    audioMediaId: z.string().max(512).optional(),
    parentId: lowerUuid().optional(),
  }),
]);
const editBody = z.object({
  body: z.string().min(1).max(10_000).nullable().optional(),
  audioMediaId: z.string().max(512).nullable().optional(),
});
const postIdParam = z.object({ postId: lowerUuid() });
const idParam = z.object({ id: lowerUuid() });

/** Threaded comments on library posts. Reads are public; writing needs an account and an ownership or staff check, and creation is rate limited. */
export function registerLibraryCommentRoutes(
  server: FastifyInstance,
  comments = new LibraryCommentService(server.db),
  aiMod?: AiModerationService,
  trust?: TrustService,
): void {
  const app = zodRoutes(server);
  const likes = new CommentLikeService(app.db);
  /** Whether this request edits or removes somebody else's comment as staff (see `actsAsStaff` in library/routes.ts). */
  const actsAsStaff = async (req: FastifyRequest, id: string): Promise<boolean> => {
    if (!isAdmin(req)) return false;
    const c = await app.db.query<{ author_id: string }>(`SELECT author_id FROM library_comments WHERE id = $1`, [id]);
    return staffActsOn(server, req, { targetType: 'library_comment', targetId: id, ownerId: c.rows[0]?.author_id ?? null });
  };

  /**
   * Comments with their voices, and where to play them (`audioUrl`, for the apps from before voices were drawn). One that
   * waits for a person to listen to it says so (`voiceWaits`) and is played to its writer alone; a comment that was only
   * a voice since taken down reads as removed.
   */
  const withAudioUrls = async <T extends { authorId: string; body: string | null; audioMediaId: string | null; status: 'visible' | 'removed' }>(
    list: readonly T[],
    viewerId: string | null,
  ): Promise<Array<T & { audioUrl: string | null; voice: PostVoice | null; voiceWaits?: true }>> => {
    const voices = await comments.voicesOf(list);
    return Promise.all(
      list.map(async (c) => {
        if (!c.audioMediaId) return { ...c, audioUrl: null, voice: null };
        const { state, ms, bars } = voices.get(c.audioMediaId) ?? { state: 'clear', ms: 0, bars: '' };
        if (state === 'removed') return { ...c, audioMediaId: null, audioUrl: null, voice: null, status: c.body === null ? ('removed' as const) : c.status };
        const waits = state === 'held';
        const own = waits && c.authorId === viewerId && app.hasDecorator('pictures') ? await app.pictures.ownerLink(c.audioMediaId) : null;
        const url = waits ? (own?.url ?? null) : app.storage ? app.storage.publicUrl(c.audioMediaId) : null;
        return { ...c, audioUrl: url, voice: { url, ms, bars }, ...(waits ? { voiceWaits: true as const } : {}) };
      }),
    );
  };

  /**
   * New words on a comment that is up reach readers like a new comment's, so they count and are read the same way.
   * Answers with the refusal, or null. Staff editing somebody else's comment are not commenting.
   */
  const refusedWords = async (req: FastifyRequest, reply: FastifyReply, words: string): Promise<FastifyReply | null> => {
    if (!trust) return null;
    const pace = await trust.checkAction(req.user!.id, 'comment');
    if (!pace.allowed) {
      return reply.code(429).header('retry-after', String(pace.retryAfterSec)).send({ code: 'TRUST_VELOCITY', message: 'you are commenting too fast. Slow down while your account is new' });
    }
    const spam = await trust.assessContent(req.user!.id, words);
    return spam.enforced ? reply.code(403).send({ code: 'AUTO_MODERATED', message: 'your account has been restricted for spam-like activity' }) : null;
  };

  /** After the write: counts it and screens the words; a flag goes to the moderation queue. */
  const passedWords = async (authorId: string, id: string, words: string): Promise<void> => {
    if (trust) await trust.recordAction(authorId, 'comment');
    if (aiMod) {
      await aiMod
        .moderate({ surface: 'library', text: words, authorId, contentType: 'comment', contentRef: id })
        .catch((err) => app.log.warn({ err }, 'library comment auto-moderation failed'));
    }
  };

  /** Post a comment (text / audio / both, or a sticker) or a reply. */
  app.post(
    '/library/posts/:postId/comments',
    {
      schema: { params: postIdParam, body: createBody },
      config: { rateLimit: { max: 30, windowMs: 60_000 } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('post'), requireParental('posts')],
    },
    async (req, reply) => {
      const { postId } = req.params;
      const input = req.body;
      // A voice note must have cleared the upload pipeline, and its author must not be barred from media (403 MUTED).
      if ('audioMediaId' in input && input.audioMediaId && !(await voiceAttachable(app.db, req.user!.id, input.audioMediaId))) {
        return reply.code(422).send({ code: 'INVALID_AUDIO', message: 'attach audio uploaded via /media/voice first' });
      }
      if (trust) {
        // Per-trust-level velocity cap: new accounts comment less per hour.
        const gate = await trust.checkAction(req.user!.id, 'comment');
        if (!gate.allowed) {
          return reply.code(429).header('retry-after', String(gate.retryAfterSec)).send({ code: 'TRUST_VELOCITY', message: 'you are commenting too fast. Slow down while your account is new' });
        }
        // the day's comments, written and picture posts together
        const redis = app.hasDecorator('redis') ? app.redis : undefined;
        await takeDailyOrRefuse(redis, 'comments_per_day', req.user!.id, 'too many comments today; try again tomorrow', { log: app.log });
        // duplicate/burst spam on the text → auto-mute/suspend before it lands
        if ('body' in input && input.body) {
          const spam = await trust.assessContent(req.user!.id, input.body);
          if (spam.enforced) {
            return reply.code(403).send({ code: 'AUTO_MODERATED', message: 'your account has been restricted for spam-like activity' });
          }
        }
      }
      const res = await comments.create(postId, req.user!.id, isAdmin(req) ? 'admin' : 'user', input);
      if (res.ok) {
        if (trust) await trust.recordAction(req.user!.id, 'comment');
        // Screen the comment text; a flag goes to the moderation queue.
        if (aiMod && res.comment.body) {
          await aiMod
            .moderate({ surface: 'library', text: res.comment.body, authorId: req.user!.id, contentType: 'comment', contentRef: res.comment.id })
            .catch((err) => app.log.warn({ err }, 'library comment auto-moderation failed'));
        }
        await tellMentioned('comment', res.comment.id, res.comment.body);
        await tellCommented('library', res.comment.id);
        return reply.code(201).send((await withAudioUrls(await comments.withMentions([res.comment], req.user!.id), req.user!.id))[0]);
      }
      switch (res.reason) {
        case 'empty':
          return reply.code(422).send({ code: 'EMPTY_COMMENT', message: 'a comment needs text or audio' });
        case 'post-not-found':
          return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such published post' });
        case 'parent-not-found':
          return reply.code(404).send({ code: 'PARENT_NOT_FOUND', message: 'no such parent comment' });
        case 'replies-closed':
          return reply.code(403).send({ code: 'REPLIES_CLOSED', message: "the post's author keeps replies to fewer people" });
      }
    },
  );

  const commentPageQuery = z.object({ sort: queryWord, ...pageQuery });

  /** Top-level comments of a post (public, paginated). */
  app.get('/library/posts/:postId/comments', { schema: { params: postIdParam, querystring: commentPageQuery } }, async (req) => {
    const { postId } = req.params;
    const q = req.query;
    const rows = await comments.topLevel(
      postId,
      {
        limit: q.limit,
        offset: q.offset,
        sort: q.sort === 'oldest' ? 'oldest' : 'newest',
      },
      req.user?.id ?? null,
    );
    const authored = await comments.withAuthors(rows, (k) => (app.storage ? app.storage.publicUrl(k) : null), req.user?.id ?? null);
    return { comments: await withAudioUrls(await likes.attach(req.user?.id ?? null, 'library', authored), req.user?.id ?? null) };
  });

  /** Direct replies to a comment (public, load-more per branch). */
  app.get('/library/comments/:id/replies', { schema: { params: idParam, querystring: commentPageQuery } }, async (req) => {
    const { id } = req.params;
    const q = req.query;
    const rows = await comments.replies(
      id,
      { limit: q.limit, offset: q.offset },
      req.user?.id ?? null,
    );
    const authored = await comments.withAuthors(rows, (k) => (app.storage ? app.storage.publicUrl(k) : null), req.user?.id ?? null);
    return { comments: await withAudioUrls(await likes.attach(req.user?.id ?? null, 'library', authored), req.user?.id ?? null) };
  });

  /** Edit own comment (admins any). */
  app.patch(
    '/library/comments/:id',
    { schema: { params: idParam, body: editBody }, preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('post'), requireParental('posts')] },
    async (req, reply) => {
      const { id } = req.params;
      const input = req.body;
      // A voice note added in an edit is checked like a new one; resending the existing one is not a new attachment.
      const current = (
        await app.db.query<{ author_id: string; body: string | null; audio_media_id: string | null }>(`SELECT author_id, body, audio_media_id FROM library_comments WHERE id = $1`, [id])
      ).rows[0];
      if (input.audioMediaId && input.audioMediaId !== current?.audio_media_id && !(await voiceAttachable(app.db, req.user!.id, input.audioMediaId))) {
        return reply.code(422).send({ code: 'INVALID_AUDIO', message: 'attach audio uploaded via /media/voice first' });
      }
      const words = current?.author_id === req.user!.id && input.body && input.body.trim() !== current.body ? input.body : null;
      if (words && (await refusedWords(req, reply, words))) return reply;
      const res = await comments.edit(id, req.user!.id, await actsAsStaff(req, id), input);
      if (!res.ok) return respond(reply, res);
      if (words) await passedWords(req.user!.id, id, res.comment.body ?? words);
      await tellMentioned('comment', id, res.comment.body);
      return (await comments.withMentions([res.comment], req.user!.id))[0];
    },
  );

  /** Soft-delete (author or admin); subtree preserved as a tombstone. */
  app.delete(
    '/library/comments/:id',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAccount },
    async (req, reply) => {
      const { id } = req.params;
      return respond(reply, await comments.remove(id, req.user!.id, await actsAsStaff(req, id)));
    },
  );
}

function respond(reply: FastifyReply, res: { ok: true; comment: unknown } | { ok: false; reason: 'not-found' | 'forbidden' | 'empty' }): unknown {
  if (res.ok) return res.comment;
  if (res.reason === 'not-found') return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such comment' });
  if (res.reason === 'empty') return reply.code(422).send({ code: 'EMPTY_COMMENT', message: 'a comment needs text or audio' });
  return reply.code(403).send({ code: 'FORBIDDEN', message: 'not your comment' });
}
