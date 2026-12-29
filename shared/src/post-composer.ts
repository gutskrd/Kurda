/**
 * Writing a post: one box for words and pictures, shown as a slideshow when there are several. The API decides what a post may be and both apps build the
 * request and show the counter, so the limits, the rule for a post's kind, the character count and the device draft's
 * shape live here. Drafts stay on the device; the server's "draft" status remains for older app installs, and
 * `GET /me/library/drafts` finds what they saved.
 */
import { stripControlChars } from './sanitize.js';
import { checkLetterDecor, type DecorCheck, type LetterDecor, type PaperPage, type PaperSticker } from './letter-paper.js';
import { POST_PAGES_MAX, checkMixedPages, checkPages, cleanPostBody, holdsAnything, mixedPages, pageCount, paperPages, postBodyLength } from './post-pages.js';
import { checkPoll, parsePollDraft, pollRequest, type PollDraft, type PollInput, type PollProblem } from './post-poll.js';
import { JOINT_ALL, JOINT_SHEET } from './joint.js';
import { DEFAULT_REPLY_RULE, isReplyRule, type ReplyRule } from './post-replies.js';
import { cleanPostTags, type PostTag } from './post-tags.js';
import { readVoiceDraft, type VoiceDraft } from './post-voice.js';

/** A çîrok's or a helbest's name. */
export const POST_TITLE_MAX = 200;
/** The text of a post, with or without pictures. */
export const POST_BODY_MAX = 3_000;
/** The text of a post by someone with Hevalo+ when they write it; a post keeps its length if Hevalo+ later ends. */
export const POST_BODY_MAX_PLUS = 50_000;
/** What a picture shows, for someone who cannot see it. */
export const POST_ALT_MAX = 1_000;
/** "Source / credit", shown under the post: where a quote or a picture came from. */
export const POST_SOURCE_MAX = 200;
/** Pictures on one post, a slideshow when there are several. */
export const SLIDESHOW_MAX_PICTURES = 10;
/** Pictures on one post by someone with Hevalo+ when they post it; a post keeps them if Hevalo+ later ends. */
export const SLIDESHOW_MAX_PICTURES_PLUS = 30;

/** How many pictures this person may put on a post now. */
export function slideshowMaxPictures(plus: boolean): number {
  return plus ? SLIDESHOW_MAX_PICTURES_PLUS : SLIDESHOW_MAX_PICTURES;
}

/** How many characters this person may write in a post now. */
export function postBodyMax(plus: boolean): number {
  return plus ? POST_BODY_MAX_PLUS : POST_BODY_MAX;
}

export const WRITTEN_POST_TYPES = ['gotin', 'story', 'poem'] as const;
/** A gotin is a saying and needs no name; a çîrok (story) and a helbest (poem) do. */
export type WrittenPostType = (typeof WRITTEN_POST_TYPES)[number];

export function isWrittenPostType(value: unknown): value is WrittenPostType {
  return typeof value === 'string' && (WRITTEN_POST_TYPES as readonly string[]).includes(value);
}

/** Only a gotin may go without a name; the database enforces it too. */
export function titleRequiredFor(type: WrittenPostType): boolean {
  return type !== 'gotin';
}

/** Text as the server keeps it: control characters stripped (newlines and tabs stay, since a poem needs its lines) and trimmed. */
export function cleanPostText(text: string | null | undefined): string {
  return text ? stripControlChars(text).trim() : '';
}

/**
 * A text's length exactly as the server counts it, so the counter never promises room the server refuses: the cleaned
 * text's `.length` in UTF-16 units, so spaces at either end do not count and an emoji counts as two.
 */
export function postTextLength(text: string | null | undefined): number {
  return cleanPostText(text).length;
}

/**
 * What kind of written post this is. A chosen kind wins; otherwise no title makes a gotin and a title a çîrok (a helbest
 * is only ever chosen), so clearing an unchosen post's title returns it to a gotin.
 */
export function derivePostType(input: { title?: string | null; type?: WrittenPostType | null }): WrittenPostType {
  if (input.type && isWrittenPostType(input.type)) return input.type;
  return cleanPostText(input.title) ? 'story' : 'gotin';
}

/** What a post is made of: a draft, a request, or a post being edited. */
export interface PostContent {
  /** the kind somebody chose; empty means "decide from the title" */
  type?: WrittenPostType | null;
  title?: string | null;
  body?: string | null;
  pictures?: ReadonlyArray<{ altText?: string | null }>;
  /** marked as a meme for the Memes filter; only a post with pictures can be */
  meme?: boolean;
  sourceCredit?: string | null;
  /** something is drawn on its paper, which is a post even without words */
  drawn?: boolean;
  /** a sticker is stuck on its paper, which is a post without words as a drawing is */
  stuck?: boolean;
  /** a voice is on it, which is a post without words as a drawing is */
  voiced?: boolean;
  /** a poll under its words, which then ask its question */
  poll?: PollInput | null;
  /** the paper its words are on, for the pages something is on without words, and for what each page holds */
  decor?: LetterDecor | null;
  /** another post is quoted under its words */
  quoting?: boolean;
}

/** A field that has a length limit. */
export type PostTextField = 'title' | 'body' | 'altText' | 'sourceCredit';

/** Why a post cannot be posted yet; `code` is the API's 422 error code, so one message table serves both. */
export type PostProblem =
  /** no words, no pictures, no voice, and nothing drawn or stuck on its paper */
  | { code: 'EMPTY_POST' }
  /** a çîrok or a helbest without a name */
  | { code: 'TITLE_REQUIRED' }
  | { code: 'TOO_LONG'; field: PostTextField; max: number }
  | { code: 'TOO_MANY_PICTURES'; max: number }
  /** more pages than its writer may make, or more than one with a quote, or beside pictures or a poll that are not on pages of their own */
  | { code: 'TOO_MANY_PAGES'; max: number }
  /** "meme" was asked for on a post with no pictures */
  | { code: 'MEME_NEEDS_PICTURE' }
  /** a poll with no words to ask its question */
  | { code: 'POLL_NEEDS_QUESTION' }
  /** a poll on a post with pictures, neither on a page of its own */
  | { code: 'POLL_WITH_PICTURES' }
  | { code: 'POLL_INVALID'; problem: PollProblem };

const LIMITS: Readonly<Record<PostTextField, number>> = {
  title: POST_TITLE_MAX,
  body: POST_BODY_MAX,
  altText: POST_ALT_MAX,
  sourceCredit: POST_SOURCE_MAX,
};

/** What the checks need to know about the person posting. */
export interface PostLimits {
  /** pictures this person may put on the post (`slideshowMaxPictures`); everyone's limit when left out */
  maxPictures?: number;
  /** characters this person may write in it (`postBodyMax`); everyone's limit when left out */
  maxBody?: number;
  /** pages this person may write it over (`postPagesMax`); everyone's limit when left out */
  maxPages?: number;
}

/** Everything that stops this post from being posted, most fundamental first; empty when it can be. */
export function postProblems(post: PostContent, limits: PostLimits = {}): PostProblem[] {
  const problems: PostProblem[] = [];
  const pictures = post.pictures ?? [];
  const type = derivePostType(post);
  const maxPictures = limits.maxPictures ?? SLIDESHOW_MAX_PICTURES;
  const max = { ...LIMITS, body: limits.maxBody ?? POST_BODY_MAX };

  const mixed = mixedPages(post.body, post.decor);
  const words = postBodyLength(post.body) > 0;
  const asked = mixed ? mixed.some((page) => page.on.poll && postTextLength(page.words) > 0) : words;
  // A poll's question is the words on its page, so a poll alone is told to ask one rather than that the post is empty.
  if (post.poll && !asked) problems.push({ code: 'POLL_NEEDS_QUESTION' });
  else if (!words && pictures.length === 0 && !post.drawn && !post.stuck && !post.voiced) problems.push({ code: 'EMPTY_POST' });
  if (titleRequiredFor(type) && !postTextLength(post.title)) problems.push({ code: 'TITLE_REQUIRED' });
  if (pictures.length > maxPictures) problems.push({ code: 'TOO_MANY_PICTURES', max: maxPictures });
  const maxPages = ((pictures.length > 0 || post.poll) && !mixed) || post.quoting ? 1 : limits.maxPages ?? POST_PAGES_MAX;
  if (pageCount(post.body, post.decor) > maxPages) problems.push({ code: 'TOO_MANY_PAGES', max: maxPages });
  if (post.meme && pictures.length === 0) problems.push({ code: 'MEME_NEEDS_PICTURE' });
  if (post.poll) {
    if (pictures.length > 0 && !mixed) problems.push({ code: 'POLL_WITH_PICTURES' });
    const poll = checkPoll(post.poll);
    if (!poll.ok) problems.push({ code: 'POLL_INVALID', problem: poll.problem });
  }

  const tooLong = (field: PostTextField, text: string | null | undefined): void => {
    if ((field === 'body' ? postBodyLength(text) : postTextLength(text)) > max[field]) problems.push({ code: 'TOO_LONG', field, max: max[field] });
  };
  tooLong('title', post.title);
  tooLong('body', post.body);
  // One problem for the alt texts, however many are too long.
  if (pictures.some((p) => postTextLength(p.altText) > POST_ALT_MAX)) {
    problems.push({ code: 'TOO_LONG', field: 'altText', max: POST_ALT_MAX });
  }
  tooLong('sourceCredit', post.sourceCredit);
  return problems;
}

/**
 * Whether the Post button is on, and if not the first thing to fix. The API runs the same check, so an allowed post is
 * refused only for what the server alone knows (whose pictures they are, posting too fast).
 */
export function canPost(
  post: PostContent,
  limits: PostLimits = {},
): { ok: true; type: WrittenPostType } | { ok: false; problem: PostProblem } {
  const [problem] = postProblems(post, limits);
  return problem ? { ok: false, problem } : { ok: true, type: derivePostType(post) };
}

// ---- requests and answers ---------------------------------------------------

/** A picture on a post, as a request names it: an upload from `POST /images/upload`. */
export interface PostMediaInput {
  mediaKey: string;
  altText?: string | null;
}

/**
 * `POST /library/posts`. `type` may be left out (see `derivePostType`) and `body` may be empty when there are pictures.
 * Each `mediaKey` must be the author's own upload, not yet on any post.
 */
export interface CreatePostRequest {
  type?: WrittenPostType;
  title?: string | null;
  body?: string;
  media?: PostMediaInput[];
  meme?: boolean;
  sourceCredit?: string | null;
  language?: string;
  /** The paper, face and drawing it is written on (`checkPostDecor`); left out or null, plain. */
  decor?: LetterDecor | null;
  /** A poll under its words (`checkPoll`); beside pictures only on a page of its own. */
  poll?: PollInput;
  /** Who may reply to and quote it; left out, anyone. */
  replyRule?: ReplyRule;
  /** The id of a published post this one quotes, shown as a small card under its words. */
  quoteOf?: string;
  /** What it is about (`POST_TAGS`), three at most. */
  tags?: PostTag[];
  /** Its writer's voice, by the key of a recording they uploaded. */
  audioMediaId?: string | null;
  /** false saves a server draft, kept for apps from before device drafts */
  publish?: boolean;
}

/**
 * `PATCH /library/posts/:id`, every field optional. `media` replaces the list in the given order: keys already on the
 * post stay, new ones must be unused uploads of the author's, and missing ones are let go. `title: null` clears a gotin's
 * title.
 */
export interface UpdatePostRequest {
  type?: WrittenPostType;
  title?: string | null;
  body?: string;
  media?: PostMediaInput[];
  meme?: boolean;
  sourceCredit?: string | null;
  language?: string;
  /** Replaces the paper, face and drawing; null makes the post plain, and leaving it out keeps what it has. */
  decor?: LetterDecor | null;
  /** Who may reply to and quote it from now on; replies already there stay. A poll and a quote cannot be changed. */
  replyRule?: ReplyRule;
  /** Replaces its tags; an empty list takes them all away. */
  tags?: PostTag[];
  /** Replaces its voice; null takes it off. */
  audioMediaId?: string | null;
}

/** The side of a post that is large when somebody comes to it; anyone may trade the two for themselves. */
export const POST_FRONTS = ['picture', 'words'] as const;
export type PostFront = (typeof POST_FRONTS)[number];

/**
 * A post whose words stand on a sheet of paper of their own, the other side of its pictures: one side large and the other
 * small in a corner. Without it the words are a caption.
 */
export interface PostSides {
  front: PostFront;
}

/** Sides as received or kept: read as sides, or null for anything else. */
export function readPostSides(raw: unknown): PostSides | null {
  if (!raw || typeof raw !== 'object') return null;
  const { front } = raw as Record<string, unknown>;
  return POST_FRONTS.includes(front as PostFront) ? { front: front as PostFront } : null;
}

/** The two sides a post shows, or null for one with nothing on one of them: it is then shown as any other. */
export function postSides(post: { decor?: Pick<LetterDecor, 'sides'> | null; pictures: number; words: string | null | undefined }): PostSides | null {
  return post.pictures > 0 && post.words?.trim() ? readPostSides(post.decor?.sides) : null;
}

/**
 * A post's decor as received, checked as a letter's is and returned as it will be kept. A written post's paper is a
 * letter's: paper, ink and face, lines drawn, notes and stickers stuck on. A post with `pictures` has the caption's paper
 * and face, stickers on the pictures themselves and its two sides; lines, notes and stickers on its paper are refused
 * there ('drawing-not-here'). A text of several pages has what is on each of them, and one whose pages are of several
 * kinds has its pictures and its poll on them too (post-pages.ts). One several people made (`joint`) has their pictures
 * among what they drew, and room for all their hands (joint.ts).
 */
export function checkPostDecor(raw: unknown, opts: { pictures: number; poll?: boolean; joint?: boolean }): DecorCheck {
  if (opts.joint) return checkMixedPages(raw, { pictures: opts.pictures, poll: false, limits: JOINT_SHEET, all: JOINT_ALL });
  if (holdsAnything(raw)) return checkMixedPages(raw, { pictures: opts.pictures, poll: opts.poll ?? false });
  const checked = checkLetterDecor(raw, { strokes: opts.pictures === 0, pictures: opts.pictures, own: true });
  if (!checked.ok) return checked;
  if (opts.pictures === 0) return checkPages((raw as { pages?: unknown }).pages, checked.value);
  const onPaper = (checked.value.stickers ?? []).some((s) => s.on === undefined);
  if (checked.value.notes.length > 0 || onPaper) return { ok: false, problem: 'drawing-not-here' };
  const asked = (raw as { sides?: unknown }).sides;
  if (asked === undefined || asked === null) return checked;
  const sides = readPostSides(asked);
  return sides ? { ok: true, value: { ...checked.value, sides } } : { ok: false, problem: 'shape' };
}

/** The stickers stuck on a decor's paper rather than on a picture. */
export function paperStickers(decor: Pick<LetterDecor, 'stickers'> | null | undefined): PaperSticker[] {
  return (decor?.stickers ?? []).filter((s) => s.on === undefined);
}

/**
 * A decor with the stickers on a post's pictures moved to where those pictures now stand. `from` names each picture in
 * the order the stickers count from and `to` in the new order (media keys, or any names that stay with a picture); a
 * sticker whose picture is not in `to` comes off, and those on the paper stay put. The API answers each reader with the
 * stickers counted along the pictures it sends them, and an edit that moves or drops pictures moves their stickers too.
 */
export function moveStickers(decor: LetterDecor, from: readonly string[], to: readonly string[]): LetterDecor {
  if (holdsAnything(decor)) return movePages(decor, from, to);
  if (!decor.stickers?.some((s) => s.on !== undefined)) return decor;
  const at = new Map(to.map((key, i) => [key, i]));
  const stickers = decor.stickers.flatMap((s) => {
    if (s.on === undefined) return [s];
    const key = from[s.on];
    const on = key === undefined ? undefined : at.get(key);
    return on === undefined ? [] : [{ ...s, on }];
  });
  const rest: LetterDecor = { paper: decor.paper, strokes: decor.strokes, notes: decor.notes, ...(decor.sides ? { sides: decor.sides } : {}) };
  return stickers.length > 0 ? { ...rest, stickers } : rest;
}

/** The same for a post whose pictures stand on pages of their own: each page's picture goes with the stickers on it. */
function movePages(decor: LetterDecor, from: readonly string[], to: readonly string[]): LetterDecor {
  const moved = <P extends PaperPage>(page: P): P => {
    if (page.photos) {
      const { photos, ...rest } = page;
      const left = photos.flatMap((p) => (to.includes(from[p.picture] ?? '') ? [{ ...p, picture: to.indexOf(from[p.picture]!) }] : []));
      return { ...rest, ...(left.length > 0 ? { photos: left } : {}) } as P;
    }
    if (page.picture === undefined) return page;
    const { picture, stickers, ...rest } = page;
    const on = to.indexOf(from[picture!] ?? '');
    return { ...rest, ...(on < 0 ? {} : { picture: on, ...(stickers ? { stickers: stickers.map((s) => ({ ...s, on })) } : {}) }) } as P;
  };
  const { pages, ...first } = decor;
  return { ...moved(first), ...(pages ? { pages: pages.map(moved) } : {}) };
}

/**
 * Where one picture of a post stands, as only its author is told: shown to others, waiting for a person to check it,
 * or removed by moderation (it has dropped out of the slideshow, and the author was told how to appeal).
 */
export type PostPictureState = 'clear' | 'held' | 'removed';

/** A picture on a post as the API sends it back, in order. */
export interface PostMediaView {
  mediaKey: string;
  /** null only when the server has no storage configured */
  url: string | null;
  altText: string | null;
  width: number | null;
  height: number | null;
  /** Only on the author's own copy; anyone else is sent only the pictures others can see. */
  state?: PostPictureState;
}

/** A picture on a wall card (`GET /feed` → `items[].images`, every one others can see, in order); old picture posts have no alt text or size. */
export interface FeedImage {
  url: string;
  /** The same picture small, for a card or a tile; absent where there is only the one. */
  small?: string;
  alt: string | null;
  width: number | null;
  height: number | null;
}

/** What a picture is for, when it is not a post's: a day is kept larger, as it fills a phone, and a face small and square. */
export type PictureUse = 'roj' | 'face' | 'chat';

/** Where to upload a picture. */
export function pictureUploadPath(use?: PictureUse): string {
  return use ? `/images/upload?use=${use}` : '/images/upload';
}

/**
 * `POST /images/checks` with `{ count }`: sets aside that many of today's picture checks before the pictures are
 * uploaded, all or none. Refused with 429 RATE_LIMITED (and Retry-After) when fewer are left, saying how many in its
 * `details`.
 */
export const PICTURE_CHECKS_PATH = '/images/checks';

/** What `POST /images/checks` answers, or a refusal's `details`: checks still free today after this, and the day's limit. */
export interface PictureCheckAllowance {
  left: number;
  limit: number;
}

/** The checks left today in a refused `POST /images/checks`, or null for any other answer. */
export function checksLeftOf(details: unknown): number | null {
  const left = (details as { left?: unknown } | null | undefined)?.left;
  return typeof left === 'number' && Number.isInteger(left) && left >= 0 ? left : null;
}

// ---- drafts on the device ---------------------------------------------------

/** A picture in a draft: picked, maybe already uploaded. */
export interface PostPictureDraft {
  /** set once uploaded; an upload no post uses is cleared after a day */
  mediaKey: string | null;
  /** the phone's file path or the browser's object URL, to show it again */
  localUri: string | null;
  altText: string;
}

export const POST_DRAFT_VERSION = 1;

/** What the composer keeps on the device while somebody writes. */
export interface PostDraft {
  version: typeof POST_DRAFT_VERSION;
  /** the kind chosen with the kind row; null lets the title decide */
  type: WrittenPostType | null;
  title: string;
  body: string;
  pictures: PostPictureDraft[];
  meme: boolean;
  sourceCredit: string;
  /** The paper, face and drawing chosen so far; drafts from before decor have none. */
  decor?: LetterDecor | null;
  /** A poll being written; null or left out, none. */
  poll?: PollDraft | null;
  /** Who may reply and quote; left out, anyone. */
  replyRule?: ReplyRule;
  /** The post being quoted, by id. */
  quoteOf?: string | null;
  /** Its tags so far; left out, none. */
  tags?: PostTag[];
  /** The voice recorded for it; left out or null, none. */
  voice?: VoiceDraft | null;
  /** ms since the epoch */
  savedAt: number;
}

/** One draft per person on a device, under this key. */
export function postDraftStorageKey(userId: string): string {
  return `composer.draft.v${POST_DRAFT_VERSION}:${userId}`;
}

export function emptyPostDraft(now: number = Date.now()): PostDraft {
  return { version: POST_DRAFT_VERSION, type: null, title: '', body: '', pictures: [], meme: false, sourceCredit: '', savedAt: now };
}

/** Nothing worth keeping, so closing the composer need not ask. A quote alone is one tap, not something written. */
export function isEmptyDraft(draft: PostDraft): boolean {
  return (
    !postTextLength(draft.title) &&
    !postBodyLength(draft.body) &&
    !postTextLength(draft.sourceCredit) &&
    draft.pictures.length === 0 &&
    !draft.voice &&
    !draft.poll?.choices.some((c) => postTextLength(c) > 0) &&
    !paperPages(draft.decor).some((page) => page.strokes.length > 0 || page.notes.length > 0 || page.stickers?.length)
  );
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');
const strOrNull = (value: unknown): string | null => (typeof value === 'string' && value ? value : null);

/**
 * Reads a draft back from the device. Storage can hold anything (an older version, a half-written value, another tab's),
 * so this takes JSON text or the parsed value, keeps what it recognises, drops pictures past any limit, and answers null
 * rather than throwing for anything that is not a draft.
 */
export function parsePostDraft(raw: unknown): PostDraft | null {
  let value: unknown = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (v.version !== POST_DRAFT_VERSION) return null;

  const pictures = (Array.isArray(v.pictures) ? v.pictures : [])
    .filter((p): p is Record<string, unknown> => !!p && typeof p === 'object')
    .map((p) => ({
      mediaKey: strOrNull(p.mediaKey),
      localUri: strOrNull(p.localUri),
      altText: str(p.altText),
    }))
    .filter((p) => p.mediaKey !== null || p.localUri !== null)
    // the most anyone may post; the composer says so if this person's own limit is lower
    .slice(0, SLIDESHOW_MAX_PICTURES_PLUS);

  const draft: PostDraft = {
    version: POST_DRAFT_VERSION,
    type: isWrittenPostType(v.type) ? v.type : null,
    title: str(v.title),
    body: str(v.body),
    pictures,
    meme: v.meme === true && pictures.length > 0,
    sourceCredit: str(v.sourceCredit),
    savedAt: typeof v.savedAt === 'number' && Number.isFinite(v.savedAt) ? v.savedAt : 0,
  };
  // Kept only when the draft had them, so a draft from before polls reads back as it was written.
  const poll = pictures.length > 0 && !holdsAnything(v.decor) ? null : parsePollDraft(v.poll);
  if (poll) draft.poll = poll;
  if (isReplyRule(v.replyRule)) draft.replyRule = v.replyRule;
  if (strOrNull(v.quoteOf)) draft.quoteOf = strOrNull(v.quoteOf);
  const tags = cleanPostTags(v.tags);
  if (tags.length > 0) draft.tags = tags;
  const voice = readVoiceDraft(v.voice);
  if (voice) draft.voice = voice;
  return draft;
}

/**
 * The request for a finished draft, or null while a picture or its voice is still to be uploaded. Empty fields are left out, so the request
 * means to the server what the draft means to the counter.
 */
export function toCreatePostRequest(draft: PostDraft): CreatePostRequest | null {
  if (draft.pictures.some((p) => !p.mediaKey) || (draft.voice && !draft.voice.mediaKey)) return null;
  const title = cleanPostText(draft.title);
  const source = cleanPostText(draft.sourceCredit);
  const request: CreatePostRequest = { type: derivePostType(draft), body: cleanPostBody(draft.body) };
  if (title) request.title = title;
  if (draft.pictures.length > 0) {
    request.media = draft.pictures.map((p) => {
      const alt = cleanPostText(p.altText);
      return alt ? { mediaKey: p.mediaKey!, altText: alt } : { mediaKey: p.mediaKey! };
    });
    if (draft.meme) request.meme = true;
  }
  if (source) request.sourceCredit = source;
  const poll = draft.pictures.length > 0 && !mixedPages(draft.body, draft.decor) ? null : pollRequest(draft.poll);
  if (poll) request.poll = poll;
  if (draft.replyRule && draft.replyRule !== DEFAULT_REPLY_RULE) request.replyRule = draft.replyRule;
  if (draft.quoteOf) request.quoteOf = draft.quoteOf;
  if (draft.tags?.length) request.tags = draft.tags;
  if (draft.voice) request.audioMediaId = draft.voice.mediaKey;
  return request;
}
