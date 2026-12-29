import type pg from 'pg';
import {
  MAX_OPEN_DRAFTS,
  checkPostDecor,
  cleanPostBody,
  cleanPostTags,
  cleanPostText,
  derivePostType,
  inOneRun,
  isPlainDecor,
  limitDetails,
  holdsAnything,
  mixedPages,
  moveStickers,
  pageCount,
  pagesWith,
  postBodyLength,
  postProblems,
  checkPoll,
  DEFAULT_PAPER,
  type DecorProblem,
  type PollInput,
  type ReplyRule,
  type LetterDecor,
  type Mention,
  type PostContent,
  type PostLimits,
  type PostPictureState,
  type PostProblem,
  type PostTag,
  type WrittenPostType,
} from '@kurda/shared';
import type { PublicUrl } from '../cosmetics/access.js';
import { AppError, ShapedError } from '../plugins/errors.js';
import { lockPersonFor } from '../limits/limits.js';
import { assertPostsToday } from '../limits/posts.js';
import { postDrawingPng } from '../letters/widget-image.js';
import {
  claimPostPictures,
  claimedPictures,
  drawingWaitsSql,
  pictureStateSql,
  releasePostPictures,
  type PictureClaimFailure,
  postVoicesSql,
  voiceWaitsSql,
} from '../media/postMedia.js';
import { postLimits, type PostAsks } from './limits.js';
import { OPEN_CASE_PREDICATE } from '../moderation/reports-service.js';
import type { Executor } from '../moderation/tx.js';
import { REFUSAL_MESSAGES, attachPostContext, uploadRefusal, type PictureReviewService } from '../moderation/pictures-service.js';
import { loadAuthors, unknownAuthor, type Author } from '../social/authors.js';
import { writtenForSql } from '../users/age.js';
import { tagsFrom } from './meetups.js';
import { inPostSql, linkedPostOpenSql, postOpenSql } from './readable.js';
import { notBlockedSql } from '../friends/blocked.js';
import { countedOnHomeSql } from '../feed/homeSeen.js';
import { quoteProblem, writePoll, type QuoteProblem } from './answers.js';
import { readableCommentCounts } from '../social/comment-counts.js';
import { tellPosted } from '../social/friend-news.js';
import { saveMentions, tellMentioned, withMentions } from '../social/mentions.js';
import { assertOwnStickers, stickersOn } from '../stickers/access.js';

// Re-exported so callers importing from here get the one shared loader.
export { loadAuthors, unknownAuthor, type Author };

/**
 * What a written post is. A çîrok and a helbest are titled works, found by name; a gotin is a saying of a line or two
 * with no title. Any can carry pictures, a slideshow when there are several (`slideshowMaxPictures`).
 */
export type PostType = WrittenPostType;

export type AuthorRole = 'user' | 'admin';
/** `held`: one of its pictures waits for a person, and only its author sees it meanwhile */
export type PostStatus = 'draft' | 'published' | 'removed' | 'held';

/**
 * Unfinished server drafts one person may keep (@kurda/shared). Drafts reach nobody and are not gated like posts, so
 * this bounds them; only older apps save drafts on the server.
 */
export { MAX_OPEN_DRAFTS };

/** A picture as a request names it: an upload, and what it shows. */
export interface PostMediaInput {
  mediaKey: string;
  altText?: string | null;
}

/** A picture on a post, in its position. */
export interface PostMedia {
  mediaKey: string;
  altText: string | null;
  /** The stored size in pixels; null when unrecorded. */
  width: number | null;
  height: number | null;
  /** Shown to others, waiting for a person, or taken down; only clear ones reach anyone but the author. */
  state: PostPictureState;
}

export interface CreateInput {
  /** left out, the title decides (`derivePostType`): a title makes a çîrok */
  type?: PostType;
  /** required for a çîrok or a helbest; a gotin has none */
  title?: string | null;
  /** may be empty when the post has a picture */
  body?: string | null;
  media?: PostMediaInput[];
  meme?: boolean;
  sourceCredit?: string | null;
  audioMediaId?: string | null;
  language?: string;
  /** the paper, face, drawing and notes as sent, checked here (`checkPostDecor`); left out or null, plain */
  decor?: unknown;
  /** a poll as sent, checked here (`checkPoll`) */
  poll?: unknown;
  /** who may reply to and quote it; left out, anyone */
  replyRule?: ReplyRule;
  /** the published post it quotes */
  quoteOf?: string;
  /** what it is about, as sent (`cleanPostTags`) */
  tags?: readonly string[];
  publish?: boolean; // default true; false = draft
}

/** A post several people made (joint/service.ts): who besides its author, whose board claimed its pictures already. */
export interface JointMake {
  madeWith: readonly string[];
  /** What each of them says on it, which stays with the board; one still waiting for a person makes the post wait. */
  voices: ReadonlyArray<{ key: string; held: boolean }>;
  /** Runs in the post's transaction once it is written; what it throws leaves no post. */
  confirm(client: pg.PoolClient, postId: string): Promise<void>;
}

export interface UpdateInput {
  type?: PostType;
  /** null or empty clears it, which only a gotin may be without */
  title?: string | null;
  body?: string;
  /** the whole list, in order: kept keys stay, new ones are claimed, missing ones let go */
  media?: PostMediaInput[];
  meme?: boolean;
  sourceCredit?: string | null;
  audioMediaId?: string | null;
  language?: string;
  /** replaces the paper, face, drawing and notes as sent; null makes the post plain, and left out it keeps its own */
  decor?: unknown;
  /** who may reply to and quote it from now on */
  replyRule?: ReplyRule;
  /** replaces its tags, as sent; left out it keeps its own */
  tags?: readonly string[];
}

/** What the service needs from the app: the picture check a post's drawing goes through, as a letter's does. */
export interface LibraryDeps {
  pictures?: Pick<PictureReviewService, 'checkDrawing' | 'holdVoice'>;
}

export interface LibraryPost {
  id: string;
  authorId: string;
  authorRole: AuthorRole;
  type: PostType;
  /** null on a gotin, which has no name */
  title: string | null;
  /** '' on a post that is only its pictures; with a break between two pages (shared post-pages.ts) */
  body: string;
  audioMediaId: string | null;
  language: string;
  status: PostStatus;
  viewCount: number;
  commentCount: number;
  createdAt: Date;
  updatedAt: Date;
  publishedAt: Date | null;
  /** in order, each with where it stands; readers are given only the clear ones (`shownPictures`) */
  media: PostMedia[];
  /** marked for the Memes filter; only ever true with pictures */
  meme: boolean;
  /** "Source / credit", shown under the post */
  sourceCredit: string | null;
  /** the paper, face, drawing and notes it is written with; null on plain paper */
  decor: LetterDecor | null;
  /** who may reply to and quote it */
  replyRule: ReplyRule;
  /** the post it quotes, while that post exists */
  quoteOf: string | null;
  /** what it is about (shared post-tags.ts) */
  tags: PostTag[];
  /** its poll's choices, for checking an edit against; readers are sent the poll as `answersFor` shapes it */
  pollChoices: string[] | null;
  /** whom its words mention, as its reader may see them; absent when nobody (social/mentions.ts) */
  mentions?: Mention[];
  /** its makers' own copy of a post whose pictures or drawing a person is checking; nobody else is shown it */
  review?: 'held';
  /** who made it with its author; absent on a post one person wrote */
  madeWith?: string[];
}


/** A post with its author attached; a separate type because read paths always fill it and write paths never do. */
export interface LibraryPostWithAuthor extends LibraryPost {
  author: Author;
  /** everyone who made it with the author */
  makers?: Author[];
}

export interface ListFilters {
  type?: PostType;
  language?: string;
  authorId?: string;
  sort?: 'newest' | 'popular';
  limit?: number;
  offset?: number;
  /** who is reading: a minor's posts are listed only for them and their friends */
  viewerId?: string | null;
}

/** A paper, drawing or notes the post cannot carry, answered with the code a letter's would be (`decorErrorCode`). */
export interface DecorRejection {
  decor: DecorProblem;
}

/** Why a post was refused: its shape (the composer's check), its paper, or one of its pictures. */
export type PostRejection = PostProblem | DecorRejection | QuoteProblem | { code: PictureClaimFailure; mediaKey: string } | { code: 'JOINT_POST' };

type Invalid = { ok: false; reason: 'invalid'; problem: PostRejection };
export type CreateResult = { ok: true; post: LibraryPost } | Invalid;
export type MutateResult = { ok: true; post: LibraryPost } | { ok: false; reason: 'not-found' | 'forbidden' } | Invalid;

/** A post or an edit as the composer's rules read it: why it cannot be, or the decor it will keep (null when plain). */
export type PostCheck = { ok: true; decor: LetterDecor | null } | { ok: false; problem: PostDecorProblem };
type PostDecorProblem = PostProblem | DecorRejection;

interface Row {
  id: string; author_id: string; author_role: AuthorRole; type: PostType; title: string | null; body: string;
  audio_media_id: string | null; language: string; status: PostStatus; view_count: number;
  comment_count: number; created_at: Date; updated_at: Date; published_at: Date | null;
  is_meme: boolean; source_credit: string | null; decor: LetterDecor | null; drawing_key: string | null;
  reply_rule: ReplyRule; quote_of: string | null; tags: string[]; made_with: string[] | null;
}

/**
 * A decor as sent, checked against how many pictures its post will have: the decor to keep, null when it adds nothing to
 * plain paper, or why it cannot be. A post with pictures may carry paper, a face and stickers on its pictures, but
 * nothing drawn and no notes, unless its pictures and its poll stand on pages of their own.
 */
export function postDecor(raw: unknown, pictures: number, poll = false, joint = false): { ok: true; decor: LetterDecor | null } | { ok: false; problem: DecorProblem } {
  if (raw === undefined || raw === null) return { ok: true, decor: null };
  const checked = checkPostDecor(raw, { pictures, poll, joint });
  if (!checked.ok) return checked;
  return { ok: true, decor: isPlainDecor(checked.value) ? null : checked.value };
}

/** A decor's pages, for what is read of each: the first as it stands, then the others. */
const sheetsOf = <K extends 'strokes' | 'notes' | 'stickers'>(decor: Pick<LetterDecor, K | 'pages'> | null | undefined): Array<Pick<LetterDecor, K>> =>
  decor ? [decor, ...(decor.pages ?? [])] : [];

/** Something is drawn on a page of this decor, which makes a post of it even without words. */
function drawnOn(decor: LetterDecor | null | undefined): decor is LetterDecor {
  return sheetsOf(decor).some((page) => page.strokes.length > 0);
}

/** A sticker is on this decor's paper, which makes a post of it even without words, as a drawing does. */
const stuckOn = (decor: LetterDecor | null | undefined): boolean => sheetsOf(decor).some((page) => page.stickers?.some((s) => s.on === undefined));

/**
 * A post's decor as one reader is shown it. Stickers on pictures are stored counted along all the post's pictures, so
 * for someone sent only some of them (`shown`, media keys in order) they are counted along those, and one on a picture
 * they are not sent comes off. Without a picture there are no two sides either. Its author is sent every picture, and
 * the decor as it is.
 */
export function decorFor(decor: LetterDecor | null, all: readonly string[], shown: readonly string[]): LetterDecor | null {
  if (!decor) return null;
  const { sides, ...rest } = moveStickers(decor, all, shown);
  const moved: LetterDecor = sides && shown.length > 0 ? { ...rest, sides } : rest;
  return isPlainDecor(moved) ? null : moved;
}

/**
 * A post's words and decor as one reader is shown them (`decorFor`). Where its pictures stand on pages of their own, a
 * page whose picture they are not sent keeps only its words, and without any it goes.
 */
export function pagesFor(post: { body: string; decor: LetterDecor | null }, all: readonly string[], shown: readonly string[]): { body: string; decor: LetterDecor | null } {
  if (!post.decor || !mixedPages(post.body, post.decor)) return { body: post.body, decor: decorFor(post.decor, all, shown) };
  const { body, decor } = pagesWith({ body: post.body, decor: post.decor }, all, shown);
  return { body, decor: isPlainDecor(decor) ? null : decor };
}

/** A drawing's lines in one canonical form, so an edit that sends the same lines back is known not to change it. */
export function strokesKey(decor: Pick<LetterDecor, 'strokes' | 'pages'> | null | undefined): string {
  const drawn = sheetsOf(decor).filter((page) => page.strokes.length > 0);
  return JSON.stringify(drawn.map((page) => page.strokes.map((s) => [s.tool, s.color, s.width, s.points])));
}

/** The shape check for a new post, before anything else is looked at, with the author's own picture limit. One made together may be notes alone. */
export function checkCreate(input: CreateInput, limits: PostLimits = {}, joint?: Pick<JointMake, 'voices'>): PostCheck {
  const decor = postDecor(input.decor, input.media?.length ?? 0, input.poll !== undefined, joint !== undefined);
  if (!decor.ok) return { ok: false, problem: { decor: decor.problem } };
  const content = contentOf(input, decor.decor);
  const [problem] = postProblems(joint && (joint.voices.length > 0 || notesOn(decor.decor).length > 0) ? { ...content, stuck: true } : content, limits);
  return problem ? { ok: false, problem } : decor;
}

/** Why a new post cannot be posted, or null. */
export function createProblem(input: CreateInput, limits: PostLimits = {}): PostDecorProblem | null {
  const checked = checkCreate(input, limits);
  return checked.ok ? null : checked.problem;
}

/** The pictures of a post anyone but its author is shown: the clear ones, in order. */
export function shownPictures(media: readonly PostMedia[]): PostMedia[] {
  return media.filter((m) => m.state === 'clear');
}

/** A post's pictures that moderation has not taken down: what its author edits, and what counts toward the limit. */
function livePictures(media: readonly PostMedia[]): PostMedia[] {
  return media.filter((m) => m.state !== 'removed');
}

/** What a new post asks of its author's limits. */
export function createAsks(input: Pick<CreateInput, 'body' | 'media' | 'decor'>): PostAsks {
  return { pictures: input.media?.length ?? 0, body: postBodyLength(input.body), pages: pagesSent(input.body, input.decor) };
}

/** How many pages a request's words and its paper, not checked yet, ask for. */
function pagesSent(body: string | null | undefined, decor: unknown): number {
  const pages = (decor as { pages?: unknown } | null | undefined)?.pages;
  return pageCount(body, { pages: Array.isArray(pages) ? pages : [] });
}

/**
 * The limits an edit is checked within: its author's now, or what the post already has, so a post made with Hevalo+
 * keeps its slideshow and its length when membership ends. Only asking for more than it has needs the author's plan.
 */
export async function editLimits(executor: Pick<pg.Pool, 'query'>, current: LibraryPost, patch: UpdateInput): Promise<Required<PostLimits>> {
  const kept = { pictures: livePictures(current.media).length, body: postBodyLength(current.body), pages: pageCount(current.body, current.decor) };
  const pictures = patch.media?.length ?? kept.pictures;
  const body = patch.body === undefined ? kept.body : postBodyLength(patch.body);
  const pages = pagesSent(patch.body ?? current.body, patch.decor === undefined ? current.decor : patch.decor);
  const plan = await postLimits(executor, current.authorId, {
    pictures: pictures > kept.pictures ? pictures : 0, body: body > kept.body ? body : 0, pages: pages > kept.pages ? pages : 1,
  });
  return { maxPictures: Math.max(kept.pictures, plan.maxPictures), maxBody: Math.max(kept.body, plan.maxBody), maxPages: Math.max(kept.pages, plan.maxPages) };
}

/**
 * Every word a post shows as one block, for the spam check and screening: title, text, alt texts, credit, the notes
 * on its paper and its poll's choices, empty ones left out. `decor` is a checked one, never a request's as sent.
 */
export function postWords(post: {
  title?: string | null;
  body?: string | null;
  media?: ReadonlyArray<{ altText?: string | null }>;
  sourceCredit?: string | null;
  decor?: Pick<LetterDecor, 'notes' | 'pages'> | null;
  poll?: unknown;
}): string {
  const choices = checkPoll(post.poll);
  return [
    post.title, inOneRun(post.body ?? ''), ...(post.media ?? []).map((m) => m.altText), post.sourceCredit, ...notesOn(post.decor),
    ...(choices.ok ? choices.value.choices : []),
  ]
    .map(cleanPostText)
    .filter(Boolean)
    .join('\n');
}

/** A decor without its later pages, which a post gaining pictures has none of. */
function onOnePage(decor: LetterDecor): LetterDecor {
  const first = { ...decor };
  delete first.pages;
  return first;
}

/** The words of every note on a decor's pages. */
const notesOn = (decor: Pick<LetterDecor, 'notes' | 'pages'> | null | undefined): string[] => sheetsOf(decor).flatMap((page) => page.notes.map((n) => n.text));

/**
 * Only the words an edit adds or changes: a different title, text or credit, a new alt text, or a note not on the paper
 * before. Empty for reorders, removals and resends, since re-screening unchanged words would count them as spam repeats.
 */
export function changedWords(current: LibraryPost, patch: UpdateInput): string {
  const changed = (next: string | null | undefined, now: string | null): string | null =>
    next !== undefined && cleanPostBody(next) !== cleanPostBody(now) ? next : null;
  const altNow = new Map(current.media.map((m) => [m.mediaKey, m.altText]));
  const notesNow = new Set(notesOn(current.decor));
  const edit = mergeEdit(current, patch);
  const notes = patch.decor !== undefined && edit.decor.ok ? notesOn(edit.decor.decor).filter((text) => !notesNow.has(text)) : [];
  const words = postWords({
    title: changed(patch.title, current.title),
    body: changed(patch.body, current.body),
    media: (patch.media ?? []).map((m) => ({ altText: changed(m.altText ?? null, altNow.get(m.mediaKey) ?? null) })),
    sourceCredit: changed(patch.sourceCredit, current.sourceCredit),
  });
  return [words, ...notes].filter(Boolean).join('\n');
}

/**
 * Library writing and browsing. A post is words, a slideshow of its author's own pictures, or both, with optional
 * audio. Text is stripped of control characters on input (newlines kept for poems) and escaped by the apps. Removal
 * is soft and kept for moderation, pictures included. A minor's posts are read only by them and their friends
 * (users/age.ts `writtenForSql`), decided at read time so it ends at 18, and nothing is read across a block in either
 * direction (friends/blocked.ts).
 *
 * A post may be written on paper as a letter is (`decor`): its paper, ink and face, a drawing, notes and stickers, or over
 * pictures the paper and face with stickers on the pictures. Notes are words like the body's, and a drawing is checked
 * as a picture before anyone sees it.
 */
export class LibraryService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: LibraryDeps = {},
  ) {}

  /**
   * A post's drawing checked as a picture before it goes up, as a letter's is: the key of the picture a person must check
   * first, or null when it is clear or there is none. A refusal answers 422 IMAGE_REJECTED, with a reason its writer may
   * ask a person about, and a day's checks spent 429 RATE_LIMITED.
   */
  private async checkDrawing(authorId: string, decor: LetterDecor | null, words: string): Promise<string | null> {
    if (!drawnOn(decor)) return null;
    // Without the check nothing drawn may go up unseen, so the post waits for the writer to try again.
    const pictures = this.deps.pictures;
    if (!pictures) throw new AppError('MEDIA_UPLOAD_FAILED', 502, 'could not send the drawing; please try again');
    const checked = await pictures.checkDrawing(authorId, await postDrawingPng(decor), words || null, 'post');
    if (checked.state === 'refused') {
      throw new ShapedError('IMAGE_REJECTED', 422, REFUSAL_MESSAGES[checked.reason], { ...uploadRefusal(checked.reason, checked.reviewId) });
    }
    if (checked.state === 'limited') {
      throw new AppError('RATE_LIMITED', 429, 'you have posted as many drawings as can be checked today', { retryAfterSec: checked.retryAfterSec });
    }
    return checked.state === 'held' ? checked.key : null;
  }

  /** Whether the voice on a post waits for a person to listen to it first; staff's own does not. */
  private async voiceWaits(db: Executor, authorId: string, authorRole: AuthorRole, key: string | null | undefined, words: string | null): Promise<boolean> {
    if (!key || authorRole === 'admin' || !this.deps.pictures) return false;
    return this.deps.pictures.holdVoice(db, authorId, key, words || null);
  }

  async create(authorId: string, authorRole: AuthorRole, input: CreateInput, joint?: JointMake): Promise<CreateResult> {
    const checked = checkCreate(input, await postLimits(this.pool, authorId, createAsks(input)), joint);
    if (!checked.ok) return { ok: false, reason: 'invalid', problem: checked.problem };
    const { decor } = checked;
    // on a post made together everybody's own were asked about as they were stuck on (joint/service.ts)
    if (!joint) await assertOwnStickers(this.pool, authorId, stickersOn(decor));
    const type = derivePostType(contentOf(input, decor));
    const media = (input.media ?? []).map((m) => ({ mediaKey: m.mediaKey, altText: cleanPostText(m.altText) || null }));
    const publish = input.publish !== false;
    const words = postWords({ ...input, media, decor });

    // The drawing is checked before the post is written, since the check takes a while; a post that would be refused
    // for the day's count anyway is refused before it spends one.
    let drawing: string | null = null;
    if (drawnOn(decor)) {
      if (authorRole !== 'admin') await assertPostsToday(this.pool, authorId);
      drawing = await this.checkDrawing(authorId, decor, words);
    }

    const made = await this.inTransaction<CreateResult>(async (client) => {
      // A member's new posts and drafts are counted with their picture posts; staff writing for the library are not.
      if (authorRole !== 'admin') await assertPostsToday(client, authorId);
      // New drafts are counted under the author's lock, so a burst of saves cannot pass MAX_OPEN_DRAFTS together.
      if (!publish) {
        await lockPersonFor(client, 'drafts', authorId);
        const drafts = await client.query<{ n: number }>(
          `SELECT count(*)::int AS n FROM library_posts WHERE author_id = $1 AND status = 'draft'`,
          [authorId],
        );
        if (drafts.rows[0]!.n >= MAX_OPEN_DRAFTS) {
          throw new AppError('DRAFT_LIMIT', 429, `you have ${MAX_OPEN_DRAFTS} unfinished drafts; publish or delete one first`, limitDetails('library_drafts'));
        }
      }
      // A quote is checked with the post, so one its author closes meanwhile is not quoted after all.
      if (input.quoteOf) {
        const quote = await quoteProblem(client, input.quoteOf, authorId);
        if (quote) return { ok: false, reason: 'invalid', problem: quote };
      }
      // the pictures first: they are the part that can still be refused
      const claim = joint ? await claimedPictures(client, media.map((m) => m.mediaKey)) : await claimPostPictures(client, authorId, media.map((m) => m.mediaKey));
      if (!claim.ok) return { ok: false, reason: 'invalid', problem: { code: claim.code, mediaKey: claim.mediaKey } };
      // a picture or a drawing a person checks first makes the whole post wait, seen only by its author until then
      const held = [...claim.pictures.filter((p) => p.held).map((p) => p.key), ...(drawing ? [drawing] : [])];
      // so does a voice; one on a draft is listened to when the draft is posted
      if (publish && (await this.voiceWaits(client, authorId, authorRole, input.audioMediaId, words))) held.push(input.audioMediaId!);
      held.push(...(joint?.voices ?? []).filter((v) => v.held).map((v) => v.key));

      const res = await client.query<Row>(
        `INSERT INTO library_posts
           (author_id, author_role, type, title, body, audio_media_id, language, status, published_at, is_meme, source_credit,
            decor, drawing_key, reply_rule, quote_of, pages, tags, made_with)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8, CASE WHEN $8 = 'published' THEN now() ELSE NULL END, $9, $10, $11::jsonb, $12, $13, $14, $15, $16, $17::uuid[])
         RETURNING *`,
        [
          authorId, authorRole, type, cleanPostText(input.title) || null, cleanPostBody(input.body),
          input.audioMediaId ?? null, input.language ?? 'kmr', publish ? (held.length > 0 ? 'held' : 'published') : 'draft',
          input.meme === true, cleanPostText(input.sourceCredit) || null, decor ? JSON.stringify(decor) : null, drawing,
          input.replyRule ?? 'anyone', input.quoteOf ?? null, pageCount(input.body, decor), await tagsFrom(client, authorId, input.tags),
          joint?.madeWith.length ? joint.madeWith : null,
        ],
      );
      const row = res.rows[0]!;
      await writeMedia(client, row.id, media);
      const poll = checkPoll(input.poll);
      if (input.poll !== undefined && poll.ok) await writePoll(client, row.id, poll.value);
      if (held.length > 0) await attachPostContext(client, held, words || null, row.id);
      await saveMentions(client, 'post', row.id, authorId, row.title, row.body);
      await joint?.confirm(client, row.id);
      return { ok: true, post: toPost(row, await this.mediaFor(client, [row.id]), await pollChoicesFor(client, [row.id])) };
    });
    const told = await this.told(made, authorId);
    if (told.ok && told.post.status === 'published') await tellPosted('library', told.post.id);
    return told;
  }

  /** A post just written or changed as its writer reads it, once the people it mentions have been told. */
  private async told<R extends CreateResult | MutateResult>(res: R, writer: string): Promise<R> {
    if (!res.ok) return res;
    const { post } = res;
    if (post.status === 'published') await tellMentioned('post', post.id, postText(post));
    return { ...res, post: (await withMentions(this.pool, 'post', [post], postText, writer))[0]! };
  }

  /** Attaches authors in one extra query keyed by the ids in hand, rather than joining users into every post statement. */
  async withAuthors(posts: LibraryPost[], publicUrl: PublicUrl = () => null, viewerId: string | null = null): Promise<LibraryPostWithAuthor[]> {
    const authors = await loadAuthors(this.pool, posts.flatMap((p) => [p.authorId, ...(p.madeWith ?? [])]), publicUrl, viewerId);
    const named = (id: string): Author => authors.get(id) ?? unknownAuthor(id);
    return posts.map((p) => ({ ...p, author: named(p.authorId), ...(p.madeWith ? { makers: p.madeWith.map(named) } : {}) }));
  }

  /** Browse published posts (paginated, filterable). */

  async list(filters: ListFilters = {}): Promise<LibraryPost[]> {
    const params: unknown[] = [filters.viewerId ?? null];
    const conds = [
      // an author's own list shows them their posts still waiting for a person; nobody else ever sees those
      filters.authorId && filters.authorId === filters.viewerId ? `status IN ('published','held')` : `status = 'published'`,
      writtenForSql('library_posts.author_id', '$1::uuid'),
      postOpenSql('library_posts', '$1::uuid'),
      notBlockedSql('library_posts.author_id', '$1::uuid'),
    ];
    if (filters.type) { params.push(filters.type); conds.push(`type = $${params.length}`); }
    if (filters.language) { params.push(filters.language); conds.push(`language = $${params.length}`); }
    if (filters.authorId) { params.push(filters.authorId); conds.push(inPostSql('library_posts', `$${params.length}::uuid`)); }
    const order = filters.sort === 'popular' ? 'view_count DESC, created_at DESC' : 'created_at DESC';
    const limit = Math.min(100, Math.max(1, filters.limit ?? 20));
    const offset = Math.max(0, filters.offset ?? 0);
    params.push(limit, offset);
    const res = await this.pool.query<Row>(
      `SELECT * FROM library_posts WHERE ${conds.join(' AND ')}
       ORDER BY ${order} LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return this.hydrate(res.rows, { viewerId: filters.viewerId ?? null });
  }

  /** Your own unpublished server drafts, most recently touched first, so older apps' drafts can be finished. */
  async drafts(authorId: string, opts: { limit?: number; offset?: number } = {}): Promise<LibraryPost[]> {
    const limit = Math.min(100, Math.max(1, opts.limit ?? 20));
    const offset = Math.max(0, opts.offset ?? 0);
    const res = await this.pool.query<Row>(
      `SELECT * FROM library_posts WHERE author_id = $1 AND status = 'draft'
        ORDER BY updated_at DESC, id DESC LIMIT $2 OFFSET $3`,
      [authorId, limit, offset],
    );
    return this.hydrate(res.rows);
  }

  /** How many unfinished server drafts this person has. */
  async draftCount(authorId: string): Promise<number> {
    const res = await this.pool.query<{ n: number }>(
      `SELECT count(*)::int AS n FROM library_posts WHERE author_id = $1 AND status = 'draft'`,
      [authorId],
    );
    return res.rows[0]!.n;
  }

  /**
   * Reads a published post and counts the view, except the author's own, so authors cannot raise their own count, and
   * one Home has counted for this reader already (feed/homeSeen.ts).
   */
  async get(id: string, viewerId: string | null = null): Promise<LibraryPost | null> {
    const res = await this.pool.query<Row>(
      `UPDATE library_posts
          SET view_count = view_count + CASE WHEN author_id IS NOT DISTINCT FROM $2::uuid OR ${countedOnHomeSql('library_posts.id', '$2::uuid')} THEN 0 ELSE 1 END
       WHERE id = $1 AND (status = 'published' OR (status = 'held' AND ${inPostSql('library_posts', '$2::uuid')}))
         AND ${writtenForSql('library_posts.author_id', '$2::uuid')} AND ${linkedPostOpenSql('library_posts', '$2::uuid')}
         AND ${notBlockedSql('library_posts.author_id', '$2::uuid')}
       RETURNING *`,
      [id, viewerId],
    );
    return (await this.hydrate(res.rows, { viewerId }))[0] ?? null;
  }

  /** A post as it stands, draft or published, for deciding what an edit needs: no view counted and no reader rules. */
  async current(id: string): Promise<LibraryPost | null> {
    const res = await this.pool.query<Row>(`SELECT * FROM library_posts WHERE id = $1 AND status <> 'removed'`, [id]);
    return (await this.hydrate(res.rows))[0] ?? null;
  }

  /**
   * An author or admin edits a post. The result is checked as a new post would be, so an invalid edit is refused, not
   * half-applied. New pictures must be the author's unused uploads, even for an admin; pictures left out go to the
   * orphan sweep unless a moderator still needs them.
   */
  async update(id: string, actorId: string, actorIsAdmin: boolean, patch: UpdateInput): Promise<MutateResult> {
    // A drawing is checked once for each set of lines, and only when they change. It is checked before the post is
    // locked, since the check takes a while, and again under the lock only if the post's own lines changed meanwhile.
    const checkedLines = new Map<string, string | null>();
    const drawingKeyOf = async (authorId: string, decor: LetterDecor, words: string): Promise<string | null> => {
      const lines = strokesKey(decor);
      if (!checkedLines.has(lines)) checkedLines.set(lines, await this.checkDrawing(authorId, decor, words));
      return checkedLines.get(lines) ?? null;
    };
    if (patch.decor !== undefined && patch.decor !== null) {
      const before = await this.current(id);
      const edit = before ? mergeEdit(before, patch) : null;
      if (before && edit?.decor.ok && isNewDrawing(before, edit.decor.decor)) {
        await drawingKeyOf(before.authorId, edit.decor.decor, editWords(edit));
      }
    }

    const edited = await this.owned(id, actorId, actorIsAdmin, async (client, row) => {
      const current = toPost(row, await this.mediaFor(client, [id]), await pollChoicesFor(client, [id]));
      // Nothing asked for, so nothing changes, not even the edit time.
      if (Object.values(patch).every((v) => v === undefined)) return { ok: true as const, post: current };
      // What several people made is nobody's alone to write over: its author chooses who may answer it and what it is about.
      if (row.made_with && [patch.title, patch.body, patch.media, patch.decor, patch.audioMediaId, patch.meme].some((v) => v !== undefined)) {
        return { ok: false as const, reason: 'invalid' as const, problem: { code: 'JOINT_POST' as const } };
      }
      const edit = mergeEdit(current, patch);
      const { content: next, media: nextMedia } = edit;
      if (!edit.decor.ok) return { ok: false as const, reason: 'invalid' as const, problem: { decor: edit.decor.problem } };
      const [problem] = postProblems(next, await editLimits(client, current, patch));
      if (problem) return { ok: false as const, reason: 'invalid' as const, problem };
      const decor = edit.decor.decor;
      const words = editWords(edit);
      await assertOwnStickers(client, row.author_id, stickersOn(decor), stickersOn(current.decor));

      // New lines are a new drawing: its picture, if a person must check it first, is what the post waits for now.
      const redrawn = strokesKey(decor) !== strokesKey(current.decor);
      if (redrawn) {
        const key = drawnOn(decor) ? await drawingKeyOf(row.author_id, decor, words) : null;
        await client.query(`UPDATE library_posts SET drawing_key = $2 WHERE id = $1`, [id, key]);
        if (key) {
          await client.query(`UPDATE library_posts SET status = 'held' WHERE id = $1 AND status = 'published'`, [id]);
          await attachPostContext(client, [key], words || null, id);
        }
      }

      if (patch.media) {
        const nowKeys = livePictures(current.media).map((m) => m.mediaKey);
        const nextKeys = nextMedia.map((m) => m.mediaKey);
        const twice = nextKeys.find((k, i) => nextKeys.indexOf(k) !== i);
        if (twice) return { ok: false as const, reason: 'invalid' as const, problem: { code: 'MEDIA_IN_USE' as const, mediaKey: twice } };
        const claim = await claimPostPictures(client, row.author_id, addedPictures(current, patch));
        if (!claim.ok) {
          return { ok: false as const, reason: 'invalid' as const, problem: { code: claim.code, mediaKey: claim.mediaKey } };
        }
        const held = claim.pictures.filter((p) => p.held).map((p) => p.key);
        if (held.length > 0) {
          // a picture a person checks first takes a published post back to waiting, seen only by its author until then
          await client.query(`UPDATE library_posts SET status = 'held' WHERE id = $1 AND status = 'published'`, [id]);
          await attachPostContext(client, held, words || null, id);
        }
        // A reported post's removed pictures are kept for its moderator, as a removed post's are, so an author cannot clear
        // one away before the case is opened.
        const dropped = nowKeys.filter((k) => !nextKeys.includes(k));
        if (dropped.length > 0 && !(await underReport(client, id))) await releasePostPictures(client, dropped);
        // A picture moderation took down stays on the post, out of sight, for the appeal and the record; an edit cannot
        // let it go to the orphan sweep.
        const removed = current.media.filter((m) => m.state === 'removed' && !nextKeys.includes(m.mediaKey));
        await client.query(`DELETE FROM library_post_media WHERE post_id = $1`, [id]);
        await writeMedia(client, id, [...nextMedia, ...removed]);
      }
      const spoken = patch.audioMediaId !== undefined && patch.audioMediaId !== current.audioMediaId;
      if (spoken) {
        await client.query(`UPDATE library_posts SET audio_media_id = $2 WHERE id = $1`, [id, patch.audioMediaId]);
        if (row.status !== 'draft' && (await this.voiceWaits(client, row.author_id, row.author_role, patch.audioMediaId, words))) {
          await client.query(`UPDATE library_posts SET status = 'held' WHERE id = $1 AND status = 'published'`, [id]);
          await attachPostContext(client, [patch.audioMediaId!], words || null, id);
        }
      }
      if (row.status === 'held') {
        // Whoever checks what the post waits for reads the words as they are now, not as they were sent in.
        const waiting = await client.query<{ key: string }>(
          `SELECT pm.media_key AS key FROM library_post_media pm JOIN media_uploads m ON m.key = pm.media_key
            WHERE pm.post_id = $1 AND ${pictureStateSql('m')} = 'held'
           UNION SELECT p.drawing_key FROM library_posts p WHERE p.id = $1 AND ${drawingWaitsSql('p')}
           UNION SELECT s.key FROM library_posts p, LATERAL ${postVoicesSql('p')} s JOIN media_uploads v ON v.key = s.key WHERE p.id = $1 AND ${pictureStateSql('v')} = 'held'`,
          [id],
        );
        await attachPostContext(client, waiting.rows.map((w) => w.key), words || null, id);
      }
      if (patch.media || redrawn || spoken) {
        await letUp(client, id);
      }

      const res = await client.query<Row>(
        `UPDATE library_posts
            SET type = $2, title = $3, body = $4, is_meme = $5, source_credit = $6,
                audio_media_id = $7, language = $8, decor = $9::jsonb, reply_rule = $10, pages = $11, tags = $12, updated_at = now()
          WHERE id = $1 RETURNING *`,
        [
          id, derivePostType(next), cleanPostText(next.title) || null, cleanPostBody(next.body), next.meme === true,
          cleanPostText(next.sourceCredit) || null,
          patch.audioMediaId !== undefined ? patch.audioMediaId : current.audioMediaId,
          patch.language ?? current.language, decor ? JSON.stringify(decor) : null, patch.replyRule ?? current.replyRule,
          pageCount(next.body, decor), patch.tags === undefined ? current.tags : await tagsFrom(client, current.authorId, patch.tags),
        ],
      );
      await saveMentions(client, 'post', id, row.author_id, res.rows[0]!.title, res.rows[0]!.body);
      return { ok: true as const, post: toPost(res.rows[0]!, await this.mediaFor(client, [id]), await pollChoicesFor(client, [id])) };
    });
    return this.told(edited, actorId);
  }

  async setStatus(id: string, actorId: string, actorIsAdmin: boolean, status: 'published' | 'draft' | 'removed'): Promise<MutateResult> {
    const set = await this.owned(id, actorId, actorIsAdmin, async (client, before) => {
      // publishing waits for a person while any of its pictures, its drawing or its voice does
      if (status === 'published' && (await this.voiceWaits(client, before.author_id, before.author_role, before.audio_media_id, null))) {
        await attachPostContext(client, [before.audio_media_id!], [before.title, before.body].filter(Boolean).join('\n') || null, id);
      }
      const res = await client.query<Row>(
        `WITH waiting AS (
           SELECT EXISTS (SELECT 1 FROM library_post_media pm LEFT JOIN media_uploads m ON m.key = pm.media_key
                           WHERE pm.post_id = $1 AND ${pictureStateSql('m')} = 'held')
               OR EXISTS (SELECT 1 FROM library_posts p WHERE p.id = $1 AND (${drawingWaitsSql('p')} OR ${voiceWaitsSql('p')})) AS yes
         )
         UPDATE library_posts
            SET status = CASE WHEN $2 = 'published' AND (SELECT yes FROM waiting) THEN 'held' ELSE $2 END, updated_at = now(),
                published_at = CASE WHEN $2 = 'published' AND NOT (SELECT yes FROM waiting) AND published_at IS NULL THEN now()
                                    ELSE published_at END
          WHERE id = $1 RETURNING *`,
        [id, status],
      );
      // A poll saved in a draft runs its full time from when readers first see it, not from when it was written.
      if (before.published_at === null && res.rows[0]!.published_at !== null) {
        await client.query(`UPDATE post_polls SET ends_at = now() + (ends_at - created_at), created_at = now() WHERE post_id = $1`, [id]);
      }
      return { ok: true as const, post: toPost(res.rows[0]!, await this.mediaFor(client, [id]), await pollChoicesFor(client, [id])) };
    });
    return this.told(set, actorId);
  }

  /** Rows to posts, with their pictures in one extra query; for a `reader`, whom they mention, and only the comments they can open counted. */
  private async hydrate(rows: Row[], reader?: { viewerId: string | null }): Promise<LibraryPost[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [media, polls, comments] = await Promise.all([
      this.mediaFor(this.pool, ids),
      pollChoicesFor(this.pool, ids),
      reader ? readableCommentCounts(this.pool, 'library', rows.map((r) => ({ id: r.id, stored: r.comment_count })), reader.viewerId) : null,
    ]);
    const posts = rows.map((r) => toPost({ ...r, comment_count: comments?.get(r.id) ?? r.comment_count }, media, polls));
    return reader ? withMentions(this.pool, 'post', posts, postText, reader.viewerId) : posts;
  }

  /** The pictures of these posts, by post, in order, each with where it stands. */
  private async mediaFor(executor: Pick<pg.Pool, 'query'>, postIds: string[]): Promise<Map<string, PostMedia[]>> {
    const res = await executor.query<{
      post_id: string; media_key: string; alt_text: string | null; width: number | null; height: number | null; state: PostPictureState;
    }>(
      `SELECT pm.post_id, pm.media_key, pm.alt_text, pm.width, pm.height, ${pictureStateSql('m')} AS state
         FROM library_post_media pm LEFT JOIN media_uploads m ON m.key = pm.media_key
        WHERE pm.post_id = ANY($1::uuid[]) ORDER BY pm.post_id, pm.position`,
      [postIds],
    );
    const byPost = new Map<string, PostMedia[]>();
    for (const r of res.rows) {
      const list = byPost.get(r.post_id) ?? [];
      list.push({ mediaKey: r.media_key, altText: r.alt_text, width: r.width, height: r.height, state: r.state });
      byPost.set(r.post_id, list);
    }
    return byPost;
  }

  /** Run `fn` in a transaction; a refusal it returns rolls back whatever it had done. */
  private async inTransaction<T extends { ok: boolean }>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query(result.ok ? 'COMMIT' : 'ROLLBACK');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** Runs `fn` with the post's row locked if the actor owns it or is an admin; a refusal from `fn` rolls back its work. */
  private async owned(
    id: string,
    actorId: string,
    actorIsAdmin: boolean,
    fn: (client: pg.PoolClient, row: Row) => Promise<MutateResult>,
  ): Promise<MutateResult> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<Row>(
        `SELECT * FROM library_posts WHERE id = $1 AND status <> 'removed' FOR UPDATE`,
        [id],
      );
      const post = found.rows[0];
      if (!post) { await client.query('ROLLBACK'); return { ok: false, reason: 'not-found' }; }
      if (post.author_id !== actorId && !actorIsAdmin) { await client.query('ROLLBACK'); return { ok: false, reason: 'forbidden' }; }
      const result = await fn(client, post);
      await client.query(result.ok ? 'COMMIT' : 'ROLLBACK');
      return result;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}

/**
 * A post several people made as it is without what one of them had on it (joint/boards.ts), inside the caller's
 * transaction. Nothing new is on it, so nothing is checked again; with nothing left on it and nobody speaking it is taken down.
 */
export async function remakePost(client: Executor, id: string, next: { decor: LetterDecor; mediaKeys: readonly string[]; madeWith: readonly string[]; spoken: boolean }): Promise<void> {
  const there = await client.query(`SELECT 1 FROM library_posts WHERE id = $1 AND status <> 'removed' FOR UPDATE`, [id]);
  if (!there.rows[0]) return;
  const had = await client.query<{ media_key: string; alt_text: string | null }>(`DELETE FROM library_post_media WHERE post_id = $1 RETURNING media_key, alt_text`, [id]);
  await writeMedia(client, id, next.mediaKeys.flatMap((key) => had.rows.filter((m) => m.media_key === key).map((m) => ({ mediaKey: key, altText: m.alt_text }))));
  const plain = isPlainDecor(next.decor);
  // A paper of another kind with nothing on it is no post either.
  const gone = !next.spoken && isPlainDecor({ ...next.decor, paper: DEFAULT_PAPER });
  await client.query(
    `UPDATE library_posts SET decor = $2::jsonb, pages = $3, made_with = $4::uuid[], status = CASE WHEN $5 THEN 'removed' ELSE status END, updated_at = now() WHERE id = $1`,
    [id, plain ? null : JSON.stringify(next.decor), pageCount('', next.decor), next.madeWith.length > 0 ? next.madeWith : null, gone],
  );
  await letUp(client, id);
}

/** Puts a waiting post up once nothing on it waits for a person any more, as when what it waited for was taken off it. */
async function letUp(client: Executor, id: string): Promise<void> {
  await client.query(
    `UPDATE library_posts p SET status = 'published', published_at = COALESCE(p.published_at, now())
      WHERE p.id = $1 AND p.status = 'held'
        AND NOT EXISTS (SELECT 1 FROM library_post_media pm LEFT JOIN media_uploads m ON m.key = pm.media_key
                         WHERE pm.post_id = p.id AND ${pictureStateSql('m')} = 'held')
        AND NOT ${drawingWaitsSql('p')}
        AND NOT ${voiceWaitsSql('p')}`,
    [id],
  );
}

/** The words of a post that can call a name. */
const postText = (post: Pick<LibraryPost, 'title' | 'body'>): string => `${post.title ?? ''}\n${post.body}`;

/** An edit worked out: the post it would make as the shared check reads it, its pictures, and the decor it would keep. */
interface MergedEdit {
  content: PostContent;
  media: Array<{ mediaKey: string; altText: string | null }>;
  decor: { ok: true; decor: LetterDecor | null } | { ok: false; problem: DecorProblem };
}

/**
 * The post an edit would make, the patch over the current post. A decor left out is kept, except that a post gaining
 * pictures cannot keep a drawing, notes or stickers on its pages, which is refused as a post sent so would be.
 *
 * Stickers on pictures are kept counted along all the post's pictures as stored, a picture moderation took down among
 * them, so taking one down moves none. An edit's pictures go first in that order, so a decor sent with them counts
 * along them; one sent without them counts along the pictures its author edits (`livePictures`) and is moved onto the
 * stored order; and one left out follows its pictures to their new places, coming off with a picture let go.
 */
function mergeEdit(current: LibraryPost, patch: UpdateInput): MergedEdit {
  const live = livePictures(current.media);
  const media = patch.media ? patch.media.map((m) => ({ mediaKey: m.mediaKey, altText: cleanPostText(m.altText) || null })) : live;
  const keys = (list: ReadonlyArray<{ mediaKey: string }>): string[] => list.map((m) => m.mediaKey);
  const kept = current.decor;
  let decor: MergedEdit['decor'];
  if (patch.decor !== undefined) {
    decor = postDecor(patch.decor, media.length, current.pollChoices !== null);
    if (decor.ok && decor.decor && !patch.media) decor = { ok: true, decor: decorFor(decor.decor, keys(live), keys(current.media)) };
  } else if (holdsAnything(kept)) {
    // Its pictures stand on its pages, so another set of them needs those sent with it.
    const same = !patch.media || keys(media).join() === keys(live).join();
    decor = same ? { ok: true, decor: patch.media ? decorFor(kept, keys(current.media), keys(media)) : kept } : { ok: false, problem: 'shape' };
  } else if (media.length > 0 && kept && (drawnOn(kept) || notesOn(kept).length > 0 || stuckOn(kept))) {
    decor = { ok: false, problem: 'drawing-not-here' };
  } else {
    const sheet = kept && media.length > 0 ? onOnePage(kept) : kept;
    decor = { ok: true, decor: sheet && patch.media ? decorFor(sheet, keys(current.media), keys(media)) : sheet };
  }
  return {
    media,
    decor,
    content: {
      type: patch.type ?? current.type,
      title: patch.title !== undefined ? patch.title : current.title,
      body: patch.body !== undefined ? patch.body : current.body,
      pictures: media,
      // Removing the last picture from a meme makes it an ordinary post, unless the edit asks for a pictureless meme, which is refused.
      meme: patch.meme ?? (current.meme && media.length > 0),
      sourceCredit: patch.sourceCredit !== undefined ? patch.sourceCredit : current.sourceCredit,
      drawn: decor.ok && drawnOn(decor.decor),
      // Notes alone make no post, nor does paper nobody wrote on, but what was made together stays one when something else about it changes.
      stuck: decor.ok && (stuckOn(decor.decor) || (patch.decor === undefined && (notesOn(decor.decor).length > 0 || current.madeWith !== undefined))),
      voiced: Boolean(patch.audioMediaId !== undefined ? patch.audioMediaId : current.audioMediaId),
      // The poll stays as it was posted, so an edit is held to it: words to ask, and no pictures.
      poll: current.pollChoices ? { choices: current.pollChoices } : undefined,
      decor: decor.ok ? decor.decor : null,
      quoting: current.quoteOf !== null,
    },
  };
}

/** Every word the post an edit makes shows, for the context a person checking its pictures or drawing reads. */
function editWords(edit: MergedEdit): string {
  return postWords({ ...edit.content, media: edit.media, decor: edit.decor.ok ? edit.decor.decor : null });
}

/** The shape check for an edit: the post it would leave, checked as a new one is, within `editLimits`. */
export function checkEdit(current: LibraryPost, patch: UpdateInput, limits: PostLimits = {}): PostCheck {
  const edit = mergeEdit(current, patch);
  if (!edit.decor.ok) return { ok: false, problem: { decor: edit.decor.problem } };
  const [problem] = postProblems(edit.content, limits);
  return problem ? { ok: false, problem } : edit.decor;
}

/** Why an edit cannot be made, or null. */
export function editProblem(current: LibraryPost, patch: UpdateInput, limits: PostLimits = {}): PostDecorProblem | null {
  const checked = checkEdit(current, patch, limits);
  return checked.ok ? null : checked.problem;
}

/** Whether an edit leaving `decor` puts new lines on the post: a drawing to check, and something new for readers. */
export function isNewDrawing(current: Pick<LibraryPost, 'decor'>, decor: LetterDecor | null): decor is LetterDecor {
  return drawnOn(decor) && strokesKey(decor) !== strokesKey(current.decor);
}

/** The pictures an edit puts on a post that were not on it. */
export function addedPictures(current: LibraryPost, patch: UpdateInput): string[] {
  const now = new Set(current.media.map((m) => m.mediaKey));
  return (patch.media ?? []).map((m) => m.mediaKey).filter((k) => !now.has(k));
}

/**
 * Whether a post has an unresolved report: its moderation case (`library_post:<id>`) is open, or the old table has an
 * open row the queue has not taken in yet.
 */
export async function underReport(executor: Pick<pg.PoolClient, 'query'>, postId: string): Promise<boolean> {
  const res = await executor.query<{ reported: boolean }>(
    // "Open" is written as the partial unique index on (source, source_ref) writes it, so that index alone answers.
    `SELECT EXISTS (SELECT 1 FROM moderation_cases
                     WHERE source IN ('report', 'library_report') AND source_ref = 'library_post:' || $1::uuid::text
                       AND ${OPEN_CASE_PREDICATE})
         OR EXISTS (SELECT 1 FROM library_reports
                     WHERE target_type = 'library_post' AND target_id = $1::uuid AND status = 'open') AS reported`,
    [postId],
  );
  return res.rows[0]!.reported;
}

/** A create request as the shared check reads it, with its checked decor. */
function contentOf(input: CreateInput, decor: LetterDecor | null): PostContent {
  return {
    type: input.type,
    title: input.title,
    body: input.body,
    pictures: input.media ?? [],
    meme: input.meme,
    sourceCredit: input.sourceCredit,
    drawn: drawnOn(decor),
    stuck: stuckOn(decor),
    voiced: Boolean(input.audioMediaId),
    poll: input.poll === undefined ? undefined : (input.poll as PollInput),
    decor,
    quoting: input.quoteOf !== undefined,
  };
}

/** Writes a post's pictures in order with the size each was stored at. */
async function writeMedia(
  executor: Pick<pg.PoolClient, 'query'>,
  postId: string,
  media: ReadonlyArray<{ mediaKey: string; altText: string | null }>,
): Promise<void> {
  if (media.length === 0) return;
  await executor.query(
    `INSERT INTO library_post_media (post_id, position, media_key, alt_text, width, height)
     SELECT $1, t.pos - 1, t.key, t.alt, m.width, m.height
       FROM unnest($2::text[], $3::text[]) WITH ORDINALITY AS t(key, alt, pos)
       LEFT JOIN media_uploads m ON m.key = t.key`,
    [postId, media.map((m) => m.mediaKey), media.map((m) => m.altText)],
  );
}

/** The choices of these posts' polls, by post, so an edit is checked against the poll it keeps. */
async function pollChoicesFor(executor: Pick<pg.Pool, 'query'>, postIds: string[]): Promise<Map<string, string[]>> {
  const res = await executor.query<{ post_id: string; choices: string[] }>(
    `SELECT post_id, choices FROM post_polls WHERE post_id = ANY($1::uuid[])`,
    [postIds],
  );
  return new Map(res.rows.map((r) => [r.post_id, r.choices]));
}

function toPost(r: Row, media: Map<string, PostMedia[]>, polls: Map<string, string[]>): LibraryPost {
  return {
    id: r.id, authorId: r.author_id, authorRole: r.author_role, type: r.type, title: r.title, body: r.body,
    audioMediaId: r.audio_media_id, language: r.language, status: r.status, viewCount: r.view_count,
    commentCount: r.comment_count, createdAt: r.created_at, updatedAt: r.updated_at, publishedAt: r.published_at,
    media: media.get(r.id) ?? [], meme: r.is_meme, sourceCredit: r.source_credit, decor: r.decor ?? null,
    replyRule: r.reply_rule, quoteOf: r.quote_of, tags: cleanPostTags(r.tags), pollChoices: polls.get(r.id) ?? null,
    ...(r.status === 'held' ? { review: 'held' as const } : {}),
    ...(r.made_with ? { madeWith: r.made_with } : {}),
  };
}
