import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { zodRoutes } from '../plugins/zod-provider.js';
import { z } from 'zod';
import { lowerUuid } from '../http/ids.js';
import { requireAccount } from '../plugins/auth.js';
import { requireBirthMonth } from '../users/age.js';
import { REPLY_RULES, decorErrorCode, isWrittenPostType } from '@kurda/shared';
import { checkPostPictures } from '../media/postMedia.js';
import { postLimits } from './limits.js';
import { assertUnrestricted, requireUnrestricted, voiceAttachable } from '../moderation/restrictions.js';
import { requireParental } from '../parental/supervision.js';
import {
  LibraryService,
  addedPictures,
  changedWords,
  checkCreate,
  checkEdit,
  pagesFor,
  createAsks,
  editLimits,
  isNewDrawing,
  postWords,
  shownPictures,
  type DecorRejection,
  type LibraryPost,
  type MutateResult,
  type PostRejection,
  type PostStatus,
} from './service.js';
import type { AiModerationService } from '../moderation/ai-service.js';
import type { CasesService } from '../moderation/cases-service.js';
import { AppError } from '../plugins/errors.js';
import type { TrustService } from '../trust/service.js';
import { PostGate, sendRefusal } from '../trust/post-gate.js';
import { pageQuery, queryUuid, queryWord } from '../http/query.js';
import { staffActsOn } from '../admin/admin-gate.js';
import { OPEN_ANSWERS, answersFor, castVote, quoteProblem, type PostAnswers } from './answers.js';
import { isOthersFirst } from './first-posts.js';

const ADMIN_ROLES = ['admin', 'superadmin', 'content_editor'];
/** A staff role: what a new post records as its author's role. */
const isAdmin = (req: FastifyRequest): boolean => !!req.user?.roles.some((r) => ADMIN_ROLES.includes(r));

/*
 * What a post may be is checked in the service by the composer's rules (`@kurda/shared` post-composer), answering 422
 * with a code the apps show. The caps here only bound the request; the real limits are measured trimmed, as the
 * composer's counter measures them, and a slideshow past its author's own limit is told that limit. A decor is checked
 * there as the apps check it (`checkPostDecor`), so here it only has to be present, null or left out.
 */
const mediaList = z
  .array(z.object({ mediaKey: z.string().min(1).max(512), altText: z.string().max(10_000).nullable().optional() }))
  .max(64);

/** Bounded here; one the list does not know, as from another version of the app, is left out rather than refused. */
const tags = z.array(z.string().max(24)).max(12).optional();

const createBody = z.object({
  type: z.enum(['gotin', 'story', 'poem']).optional(),
  title: z.string().max(2_000).nullable().optional(),
  body: z.string().max(100_000).optional(),
  media: mediaList.optional(),
  meme: z.boolean().optional(),
  sourceCredit: z.string().max(2_000).nullable().optional(),
  audioMediaId: z.string().max(512).optional(),
  language: z.string().max(16).optional(),
  decor: z.unknown().optional(),
  // Bounded here; what a poll may be is `checkPoll`'s, answered 422 POLL_INVALID with its reason.
  poll: z.object({ choices: z.array(z.string().max(1_000)).max(10), days: z.number().int().optional() }).optional(),
  replyRule: z.enum(REPLY_RULES).optional(),
  quoteOf: lowerUuid().optional(),
  tags,
  publish: z.boolean().optional(),
});

const updateBody = z.object({
  type: z.enum(['gotin', 'story', 'poem']).optional(),
  title: z.string().max(2_000).nullable().optional(),
  body: z.string().max(100_000).optional(),
  media: mediaList.optional(),
  meme: z.boolean().optional(),
  sourceCredit: z.string().max(2_000).nullable().optional(),
  audioMediaId: z.string().max(512).nullable().optional(),
  language: z.string().max(16).optional(),
  decor: z.unknown().optional(),
  replyRule: z.enum(REPLY_RULES).optional(),
  tags,
});

const page = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).max(10_000).optional(),
});

const idParam = z.object({ id: lowerUuid() });

/**
 * Library writing and browsing. Reads are public; writing needs an account and an ownership or staff check. A post is
 * words, a slideshow of pictures uploaded through `POST /images/upload`, a drawing on its paper, or words with either;
 * every way words reach readers (new post, edit, published draft) passes the same gate (trust/post-gate.ts), notes on
 * the paper included. A drawing is checked as a picture by the service, after the gate.
 */
export function registerLibraryRoutes(
  server: FastifyInstance,
  library = new LibraryService(server.db),
  aiMod?: AiModerationService,
  trust?: TrustService,
  cases?: CasesService,
): void {
  const app = zodRoutes(server);
  const gate = new PostGate(trust, aiMod, app.log);
  const publicUrl = (key: string): string | null => (app.storage ? app.storage.publicUrl(key) : null);
  /**
   * Whether this request edits, publishes or takes down someone else's post as staff: a staff role from a session the
   * console would admit (admin/admin-gate.ts `staffActsOn`, which also puts it in the audit log). A staff password alone
   * counts as a member.
   */
  const actsAsStaff = async (req: FastifyRequest, post: Pick<LibraryPost, 'id' | 'authorId'>): Promise<boolean> =>
    isAdmin(req) && (await staffActsOn(server, req, { targetType: 'library_post', targetId: post.id, ownerId: post.authorId }));

  /** The post this request acts on as staff, or null. Only staff are looked up, so a member's request costs nothing more. */
  const staffTarget = async (req: FastifyRequest, id: string): Promise<LibraryPost | null> => {
    if (!isAdmin(req)) return null;
    const post = await library.current(id);
    return post && (await actsAsStaff(req, post)) ? post : null;
  };

  /**
   * Resolve the audio rendition's and the pictures' media keys to public CDN URLs. Anyone but the author is given only
   * the pictures others may see, with the stickers on them counted along those (`pagesFor`). The author is given every
   * one with where it stands: one waiting for a person as a short-lived private link, one taken down with no address at
   * all.
   */
  const withAudioUrl = async <T extends LibraryPost>({ pollChoices: _choices, madeWith: _ids, ...post }: T, viewerId: string | null, known?: Map<string, PostAnswers>) => {
    const own = viewerId !== null && viewerId === post.authorId;
    // The poll as this reader may see it, who may answer, and the quoted post (answers.ts), read for a list at once.
    const answers = (known ?? (await answersFor(app.db, [post.id], viewerId, publicUrl))).get(post.id) ?? OPEN_ANSWERS;
    const ownerLink = async (key: string) => (app.hasDecorator('pictures') ? ((await app.pictures.ownerLink(key))?.url ?? null) : publicUrl(key));
    const keys = (media: ReadonlyArray<{ mediaKey: string }>): string[] => media.map((m) => m.mediaKey);
    return {
      ...post,
      ...answers,
      ...(own ? null : pagesFor(post, keys(post.media), keys(shownPictures(post.media)))),
      audioUrl: post.audioMediaId ? (answers.voice?.url ?? (own ? await ownerLink(post.audioMediaId) : null)) : null,
      media: own
        ? await Promise.all(
            post.media.map(async (m) => ({
              ...m,
              url: m.state === 'removed' ? null : m.state === 'held' || post.status === 'held' ? await ownerLink(m.mediaKey) : publicUrl(m.mediaKey),
            })),
          )
        : shownPictures(post.media).map(({ state: _state, ...m }) => ({ ...m, url: publicUrl(m.mediaKey) })),
    };
  };

  /**
   * A voice note must have cleared the upload pipeline (no arbitrary, unconfirmed, picture or removed key), and its
   * author must not be barred from media (403 MUTED).
   */
  const audioOk = async (req: FastifyRequest, key: string | null | undefined): Promise<boolean> => {
    if (!key) return true; // audio is optional
    return voiceAttachable(app.db, req.user!.id, key);
  };
  const audioRefused = { code: 'INVALID_AUDIO', message: 'attach audio uploaded via /media/voice first' };

  /** Whether this person may edit or publish this post, before any gate counts it. Someone else's comes back only to staff. */
  const editable = async (req: FastifyRequest, id: string, reply: FastifyReply): Promise<LibraryPost | null> => {
    const post = await library.current(id);
    if (!post) {
      reply.code(404).send({ code: 'NOT_FOUND', message: 'no such post' });
      return null;
    }
    if (post.authorId !== req.user!.id && !(await actsAsStaff(req, post))) {
      reply.code(403).send({ code: 'FORBIDDEN', message: 'not your post' });
      return null;
    }
    return post;
  };

  /** A write's answer: the post as a reader gets it, with audio and picture URLs resolved, or the refusal. */
  const respond = async (reply: FastifyReply, res: MutateResult, viewerId: string): Promise<unknown> => {
    if (res.ok) return withAudioUrl(res.post, viewerId);
    if (res.reason === 'not-found') return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such post' });
    // An edit that would leave an unpostable post is invalid, not someone else's post.
    if (res.reason === 'invalid') return refusePost(reply, res.problem);
    return reply.code(403).send({ code: 'FORBIDDEN', message: 'not your post' });
  };

  /** Create a post: words, pictures or both (audio optional). */
  app.post(
    '/library/posts',
    {
      schema: { body: createBody },
      config: { rateLimit: { max: 20, windowMs: 60_000 } },
      preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('post'), requireParental('posts')],
    },
    async (req, reply) => {
      const body = req.body;
      const keys = (body.media ?? []).map((m) => m.mediaKey);
      // Shape first, so a refused post neither counts toward velocity nor enters the spam check's memory.
      const checked = checkCreate(body, await postLimits(app.db, req.user!.id, createAsks(body)));
      if (!checked.ok) return refusePost(reply, checked.problem);
      // A media restriction also covers posting a picture uploaded before it (403 MUTED).
      if (keys.length > 0) await assertUnrestricted(app.db, req.user!.id, 'media');
      const pictures = await checkPostPictures(app.db, req.user!.id, keys);
      if (!pictures.ok) return refusePost(reply, { code: pictures.code, mediaKey: pictures.mediaKey });
      if (!(await audioOk(req, body.audioMediaId))) return reply.code(422).send(audioRefused);
      // A quote that cannot be posted is refused before it counts toward the day, as a refused shape is.
      const quote = body.quoteOf ? await quoteProblem(app.db, body.quoteOf, req.user!.id) : null;
      if (quote) return refusePost(reply, quote);
      // A draft reaches nobody, so it is gated when published; the service bounds how many a person keeps (429 DRAFT_LIMIT).
      const publish = body.publish !== false;
      if (publish) {
        const refused = await gate.check(req.user!.id, postWords({ ...body, decor: checked.decor }));
        if (refused) return sendRefusal(reply, refused);
      }
      const res = await library.create(req.user!.id, isAdmin(req) ? 'admin' : 'user', body);
      if (!res.ok) return refusePost(reply, res.problem);
      // Screen the words after the post exists; a flag goes to the moderation queue and never blocks literature.
      if (publish) await gate.passed(req.user!.id, screened(res.post));
      return reply.code(201).send(await withAudioUrl(res.post, req.user!.id));
    },
  );

  const postListQuery = z.object({
    type: queryWord,
    language: queryWord,
    authorId: queryUuid,
    sort: queryWord,
    ...pageQuery,
  });

  /** Browse published posts (public). */
  app.get('/library/posts', { schema: { querystring: postListQuery } }, async (req) => {
    const q = req.query;
    const posts = await library.list({
      type: isWrittenPostType(q.type) ? q.type : undefined,
      language: q.language,
      authorId: q.authorId,
      sort: q.sort === 'popular' ? 'popular' : 'newest',
      limit: q.limit,
      offset: q.offset,
      viewerId: req.user?.id ?? null,
    });
    const withAuthor = await library.withAuthors(posts, (k) => (app.storage ? app.storage.publicUrl(k) : null));
    const answers = await answersFor(app.db, posts.map((p) => p.id), req.user?.id ?? null, publicUrl);
    return { posts: await Promise.all(withAuthor.map((p) => withAudioUrl(p, req.user?.id ?? null, answers))) };
  });

  /** Read one post + increment views (public). */
  app.get('/library/posts/:id', { schema: { params: idParam } }, async (req, reply) => {
    const post = await library.get(req.params.id, req.user?.id ?? null);
    if (!post) return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such post' });
    const viewerId = req.user?.id ?? null;
    const [[withAuthor], first] = await Promise.all([
      library.withAuthors([post], (k) => (app.storage ? app.storage.publicUrl(k) : null), req.user?.id ?? null),
      isOthersFirst(app.db, post.id, viewerId),
    ]);
    return { ...(await withAudioUrl(withAuthor!, viewerId)), ...(first ? { firstPost: true } : {}) };
  });

  /**
   * Vote in a post's poll, once: answered with the poll as the voter now sees it, counts included. Refused 404 when the
   * poll is not there for them and 409 once it has closed or they have voted. Its author votes like anyone else.
   */
  app.post(
    '/library/posts/:id/poll/vote',
    {
      schema: { params: idParam, body: z.object({ choice: z.number().int().min(0).max(9) }) },
      config: { rateLimit: { max: 60, windowMs: 60_000 } },
      // A vote shows in the counts others read, like a heart, so a parent who switched posts off stops it too.
      preHandler: [requireAccount, requireParental('posts')],
    },
    async (req, reply) => {
      const res = await castVote(app.db, req.params.id, req.user!.id, req.body.choice);
      if (res.ok) return { poll: res.poll };
      switch (res.reason) {
        case 'not-found':
          return reply.code(404).send({ code: 'NOT_FOUND', message: 'no such poll' });
        case 'ended':
          return reply.code(409).send({ code: 'POLL_ENDED', message: 'this poll has closed' });
        case 'voted':
          return reply.code(409).send({ code: 'ALREADY_VOTED', message: 'you have already voted in this poll' });
        case 'choice':
          return reply.code(422).send({ code: 'INVALID_CHOICE', message: 'no such choice in this poll' });
      }
    },
  );

  /** Edit (author or admin). */
  app.patch(
    '/library/posts/:id',
    // An edit can put new words before readers, so it needs a birth month like a new post; unpublish and delete never do.
    { schema: { params: idParam, body: updateBody }, preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('post'), requireParental('posts')] },
    async (req, reply) => {
      const patch = req.body;
      const current = await editable(req, req.params.id, reply);
      if (!current) return reply;
      // Refused for its shape before it counts; the update checks again under the post's lock and decides.
      const edit = checkEdit(current, patch, await editLimits(app.db, current, patch));
      if (!edit.ok) return refusePost(reply, edit.problem);
      const added = addedPictures(current, patch);
      if (added.length > 0) await assertUnrestricted(app.db, req.user!.id, 'media');
      const pictures = await checkPostPictures(app.db, current.authorId, added);
      if (!pictures.ok) return refusePost(reply, { code: pictures.code, mediaKey: pictures.mediaKey });
      // A new voice rendition is checked like one on a new post; resending the existing one is not a new attachment.
      if (patch.audioMediaId !== current.audioMediaId && !(await audioOk(req, patch.audioMediaId))) {
        return reply.code(422).send(audioRefused);
      }
      // New words, pictures or lines on a post that is up, or waits for a person to check it, are gated like a post; a
      // draft's are gated whole when published.
      // Staff edits are not the staff member's posting, nor the author's words (trust/post-gate.ts).
      const words = changedWords(current, patch);
      const own = current.authorId === req.user!.id;
      const gated = own && (current.status === 'published' || current.status === 'held') && (words !== '' || added.length > 0 || isNewDrawing(current, edit.decor));
      if (gated) {
        const refused = await gate.check(req.user!.id, words);
        if (refused) return sendRefusal(reply, refused);
      }
      const res = await library.update(current.id, req.user!.id, !own, patch);
      if (res.ok && gated) await gate.passed(req.user!.id, words ? screened(res.post) : null);
      return respond(reply, res, req.user!.id);
    },
  );

  /** Unpublish → draft (author or admin). */
  app.post(
    '/library/posts/:id/unpublish',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAccount },
    async (req, reply) => {
      const { id } = req.params;
      return respond(reply, await library.setStatus(id, req.user!.id, (await staffTarget(req, id)) !== null, 'draft'), req.user!.id);
    },
  );

  /** Publish a draft (author or admin). */
  app.post(
    '/library/posts/:id/publish',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: [requireAccount, requireBirthMonth, requireUnrestricted('post'), requireParental('posts')] },
    async (req, reply) => {
      const current = await editable(req, req.params.id, reply);
      if (!current) return reply;
      // A draft going up reaches readers for the first time. Staff publishing someone's draft are not posting: nothing is
      // counted against them, and the words are screened as the author's.
      const goingUp = current.status === 'draft';
      const own = current.authorId === req.user!.id;
      // Its pictures and voice note go up with it, so a media restriction applies here too, or a draft would get round it.
      if (goingUp && (current.media.length > 0 || current.audioMediaId)) {
        await assertUnrestricted(app.db, req.user!.id, 'media');
      }
      if (goingUp && own) {
        // The quoted post's author may have closed it to them since the draft was written.
        const quote = current.quoteOf ? await quoteProblem(app.db, current.quoteOf, req.user!.id) : null;
        if (quote) return refusePost(reply, quote);
        const refused = await gate.check(req.user!.id, postWords({ ...current, poll: current.pollChoices ? { choices: current.pollChoices } : undefined }));
        if (refused) return sendRefusal(reply, refused);
      }
      const res = await library.setStatus(current.id, req.user!.id, !own, 'published');
      if (res.ok && goingUp) {
        if (own) await gate.passed(req.user!.id, screened(res.post));
        else await gate.screen(current.authorId, screened(res.post));
      }
      return respond(reply, res, req.user!.id);
    },
  );

  /**
   * Soft removal by author or admin; kept for moderation. Staff taking down someone else's post make a moderation
   * decision, as with a picture (images/routes.ts): its author gets a removal notice they can appeal
   * (moderation/cases-service.ts `staffRemoveLibraryPost`). The answer is the post either way.
   */
  app.delete(
    '/library/posts/:id',
    { schema: { params: idParam }, config: { skipValidation: true }, preHandler: requireAccount },
    async (req, reply) => {
      const { id } = req.params;
      const target = await staffTarget(req, id);
      if (!target) return respond(reply, await library.setStatus(id, req.user!.id, false, 'removed'), req.user!.id);
      // without moderation the author would be told nothing and could not appeal, so it is not done quietly
      if (!cases) throw new AppError('MODERATION_UNAVAILABLE', 503, 'moderation is not configured');
      if (!(await cases.staffRemoveLibraryPost(id, req.user!.id))) return respond(reply, { ok: false, reason: 'not-found' }, req.user!.id);
      const after = await app.db.query<{ status: PostStatus }>(`SELECT status FROM library_posts WHERE id = $1`, [id]);
      return withAudioUrl({ ...target, status: after.rows[0]?.status ?? 'removed' }, req.user!.id);
    },
  );

  /** Your server drafts, so one saved by an older app can be found, finished and published. */
  app.get('/me/library/drafts', { schema: { querystring: page }, preHandler: requireAccount }, async (req) => {
    const { limit, offset } = req.query;
    const drafts = await library.drafts(req.user!.id, { limit, offset });
    const withAuthor = await library.withAuthors(drafts, publicUrl);
    const answers = await answersFor(app.db, drafts.map((p) => p.id), req.user!.id, publicUrl);
    return { posts: await Promise.all(withAuthor.map((p) => withAudioUrl(p, req.user!.id, answers))) };
  });
}

/** What the screening reads of a post that went up: every word on it. */
function screened(post: LibraryPost): { surface: 'library'; contentType: 'post'; contentRef: string; text: string } {
  return { surface: 'library', contentType: 'post', contentRef: post.id, text: postWords(post) };
}

/**
 * A refused post: 422 with a composer error code and what it concerns, a field and its limit or a picture. A paper the
 * post cannot carry answers with the code a letter's would (`decorErrorCode`).
 */
export function refusePost(reply: FastifyReply, problem: PostRejection): FastifyReply {
  if ('decor' in problem) {
    return reply.code(422).send({ code: decorErrorCode(problem.decor), message: `the post's paper cannot be posted: ${problem.decor}` });
  }
  return reply.code(422).send({ ...problem, message: refusalMessage(problem) });
}

function refusalMessage(problem: Exclude<PostRejection, DecorRejection>): string {
  switch (problem.code) {
    case 'EMPTY_POST':
      return 'a post needs words or a picture';
    case 'TITLE_REQUIRED':
      return 'a story or a poem needs a title';
    case 'TOO_LONG':
      return `${problem.field} is longer than ${problem.max} characters`;
    case 'TOO_MANY_PICTURES':
      return `a post can have at most ${problem.max} pictures`;
    case 'TOO_MANY_PAGES':
      return problem.max === 1 ? 'a post with pictures, a poll or a quote has one page' : `a text can have at most ${problem.max} pages`;
    case 'MEME_NEEDS_PICTURE':
      return 'only a post with pictures can be a meme';
    case 'INVALID_MEDIA':
      return 'attach pictures you uploaded via /images/upload';
    case 'MEDIA_IN_USE':
      return 'this picture is already on a post';
    case 'POLL_NEEDS_QUESTION':
      return "a poll's question is the post's words, so write one";
    case 'POLL_WITH_PICTURES':
      return 'a post carries pictures or a poll, not both';
    case 'POLL_INVALID':
      return `the poll cannot be posted: ${problem.problem}`;
    case 'JOINT_POST':
      return 'a post made together is changed by nobody alone';
    case 'QUOTE_NOT_FOUND':
      return 'the post being quoted is not there';
    case 'QUOTE_NOT_ALLOWED':
      return "the post's author keeps quoting to fewer people";
  }
}
