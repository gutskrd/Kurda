import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAccount } from '../plugins/auth.js';
import { requireBirthMonth } from '../users/age.js';
import { requireUnrestricted } from '../moderation/restrictions.js';
import { requireParental } from '../parental/supervision.js';
import type { AiModerationService } from '../moderation/ai-service.js';
import type { TrustService } from '../trust/service.js';
import { ImageReactionService, REACTIONS } from './reaction-service.js';
import { ImageCommentService, type AuthorRole } from './comment-service.js';
import { pageQuery, queryWord } from '../http/query.js';
import { staffActsOn } from '../admin/admin-gate.js';
import { takeDailyOrRefuse } from '../limits/limits.js';
import { CommentLikeService } from '../social/comment-likes.js';
import { tellCommented } from '../social/friend-news.js';
import { tellMentioned } from '../social/mentions.js';
import { anySticker } from '../stickers/access.js';

const ADMIN_ROLES = ['admin', 'superadmin', 'content_editor'];
function authorRole(req: FastifyRequest): AuthorRole {
  const roles = req.user?.roles ?? [];
  if (roles.includes('founder')) return 'founder';
  if (roles.some((r) => ADMIN_ROLES.includes(r))) return 'admin';
  return 'user';
}

const reactionBody = z.object({ reaction: z.enum(REACTIONS) });
const commentBody = z.union([
  z.object({ sticker: anySticker, parentId: lowerUuid().optional() }),
  z.object({ body: z.string().min(1).max(2_000), parentId: lowerUuid().optional() }),
]);
const editBody = z.object({ body: z.string().min(1).max(2_000) });
const idParam = z.object({ id: lowerUuid() });

/**
 * Reactions and threaded comments on image posts. Reads are public (a signed-in caller also sees their own
 * reaction); reacting and commenting need an account and pass the trust gate, comment text is screened, and editing
 * or deleting a comment checks ownership or staff.
 */
export function registerImageInteractionRoutes(
  server: FastifyInstance,
  reactions = new ImageReactionService(server.db),
  comments = new ImageCommentService(server.db),
  aiMod?: AiModerationService,
  trust?: TrustService,
): void {
  const app = zodRoutes(server);
  const publicUrl = (key: string): string | null => (app.storage ? app.storage.publicUrl(key) : null);
  const likes = new CommentLikeService(app.db);
  /** Whether this request edits or removes somebody else's comment as staff (see `actsAsStaff` in images/routes.ts). */
  const actsAsStaff = async (req: FastifyRequest, id: string): Promise<boolean> => {
    if (authorRole(req) === 'user') return false;
    const c = await app.db.query<{ author_id: string }>(`SELECT author_id FROM image_comments WHERE id = $1`, [id]);
    return staffActsOn(server, req, { targetType: 'image_comment', targetId: id, ownerId: c.rows[0]?.author_id ?? null });
  };

  // ---- reactions ----------------------------------------------------------

  /** Set (or change) the caller's reaction on a post. */
  app.put(
    '/images/:id/reaction',
    { schema: { params: idParam, body: reactionBody }, config: { rateLimit: { max: 60, windowMs: 60_000 } }, preHandler: [requireAccount, requireParental('posts')] },
    async (req, reply) => {
      const res = await reactions.set(req.params.id, req.user!.id, req.body.reaction);
      if (!res.ok) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such image' });
      return res.summary;
    },
  );

  /** Remove the caller's reaction. */
  app.delete(
    '/images/:id/reaction',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAccount },
    async (req) => reactions.clear(req.params.id, req.user!.id),
  );

  /** Public reaction breakdown (+ the caller's own reaction when signed in). */
  app.get('/images/:id/reactions', { schema: { params: idParam } }, async (req) =>
    reactions.summary(req.params.id, req.user?.id ?? null),
  );

  // ---- comments -----------------------------------------------------------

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
        .moderate({ surface: 'caption', text: words, authorId, contentType: 'comment', contentRef: id })
        .catch((err) => app.log.warn({ err }, 'image comment auto-moderation failed'));
    }
  };

  /** Post a comment or reply (rate-limited + trust-gated + auto-screened). */
  app.post(
    '/images/:id/comments',
    { schema: { params: idParam, body: commentBody }, config: { rateLimit: { max: 30, windowMs: 60_000 } }, preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('post'), requireParental('posts')] },
    async (req, reply) => {
      const postId = req.params.id;
      const input = req.body;
      if (trust) {
        const gate = await trust.checkAction(req.user!.id, 'comment');
        if (!gate.allowed) {
          return reply.code(429).header('retry-after', String(gate.retryAfterSec)).send({ code: 'TRUST_VELOCITY', message: 'you are commenting too fast. Slow down while your account is new' });
        }
        // the day's comments, written and picture posts together
        const redis = app.hasDecorator('redis') ? app.redis : undefined;
        await takeDailyOrRefuse(redis, 'comments_per_day', req.user!.id, 'too many comments today; try again tomorrow', { log: app.log });
        const spam = 'body' in input ? await trust.assessContent(req.user!.id, input.body) : null;
        if (spam?.enforced) {
          return reply.code(403).send({ code: 'AUTO_MODERATED', message: 'your account has been restricted for spam-like activity' });
        }
      }
      const res = await comments.create(postId, req.user!.id, authorRole(req), input);
      if (res.ok) {
        if (trust) await trust.recordAction(req.user!.id, 'comment');
        if (aiMod && res.comment.body) {
          await aiMod
            .moderate({ surface: 'caption', text: res.comment.body, authorId: req.user!.id, contentType: 'comment', contentRef: res.comment.id })
            .catch((err) => app.log.warn({ err }, 'image comment auto-moderation failed'));
        }
        await tellMentioned('image_comment', res.comment.id, res.comment.body);
        await tellCommented('image', res.comment.id);
        return reply.code(201).send((await comments.withAuthors([res.comment], publicUrl, req.user!.id))[0]!);
      }
      switch (res.reason) {
        case 'empty':
          return reply.code(422).send({ code: 'EMPTY_COMMENT', message: 'a comment needs text' });
        case 'post-not-found':
          return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such published post' });
        case 'parent-not-found':
          return reply.code(404).send({ code: 'PARENT_NOT_FOUND', message: 'no such parent comment' });
      }
    },
  );

  const commentPageQuery = z.object({ sort: queryWord, ...pageQuery });

  /** Top-level comments of a post (public, paginated). */
  app.get('/images/:id/comments', { schema: { params: idParam, querystring: commentPageQuery } }, async (req) => {
    const q = req.query;
    const rows = await comments.topLevel(
      req.params.id,
      {
        limit: q.limit,
        offset: q.offset,
        sort: q.sort === 'oldest' ? 'oldest' : 'newest',
      },
      req.user?.id ?? null,
    );
    return { comments: await likes.attach(req.user?.id ?? null, 'image', await comments.withAuthors(rows, publicUrl, req.user?.id ?? null)) };
  });

  /** Direct replies to a comment (public, load-more per branch). */
  app.get('/images/comments/:id/replies', { schema: { params: idParam, querystring: commentPageQuery } }, async (req) => {
    const q = req.query;
    const rows = await comments.replies(
      req.params.id,
      { limit: q.limit, offset: q.offset },
      req.user?.id ?? null,
    );
    return { comments: await likes.attach(req.user?.id ?? null, 'image', await comments.withAuthors(rows, publicUrl, req.user?.id ?? null)) };
  });

  /** Edit own comment (admins any). */
  app.patch(
    '/images/comments/:id',
    { schema: { params: idParam, body: editBody }, preHandler: [requireAccount, requireUnrestricted('post'), requireParental('posts')] },
    async (req, reply) => {
      const { id } = req.params;
      const { body } = req.body;
      const current = (await app.db.query<{ author_id: string; body: string | null }>(`SELECT author_id, body FROM image_comments WHERE id = $1`, [id])).rows[0];
      const words = current?.author_id === req.user!.id && body && body.trim() !== current.body ? body : null;
      if (words && (await refusedWords(req, reply, words))) return reply;
      const res = await comments.edit(id, req.user!.id, await actsAsStaff(req, id), req.body);
      if (!res.ok) return respond(reply, res);
      if (words) await passedWords(req.user!.id, id, res.comment.body ?? words);
      await tellMentioned('image_comment', id, res.comment.body);
      return (await comments.withMentions([res.comment], req.user!.id))[0];
    },
  );

  /** Soft-delete (author or admin); subtree preserved as a tombstone. */
  app.delete(
    '/images/comments/:id',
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
  if (res.reason === 'empty') return reply.code(422).send({ code: 'EMPTY_COMMENT', message: 'a comment needs text' });
  return reply.code(403).send({ code: 'FORBIDDEN', message: 'not your comment' });
}
