import {
  DEFAULT_PAPER,
  DEFAULT_WRITING_FONT,
  INKS,
  NOTE_SIZES,
  PAINTS,
  PAPER_EDGES,
  PAPER_FEELS,
  PAPER_STYLES,
  PAPER_TONES,
  POST_ALT_MAX,
  POST_BODY_MAX,
  POST_PAGES_MAX_PLUS,
  POST_SOURCE_MAX,
  POST_TITLE_MAX,
  DEFAULT_REPLY_RULE,
  STICKERS,
  STROKE_TOOLS,
  PAGE_BREAK,
  bindPages,
  cleanPostBody,
  cleanPostText,
  emptyPostDraft,
  filledPages,
  holdsAnything,
  isBarePage,
  isEmptyDraft,
  isPlainDecor,
  pagesWith,
  paperPages,
  paperOfPost,
  postSides,
  readPostSides,
  isPaperText,
  isPress,
  isWritingFont,
  pollRequest,
  postBodyLength,
  stickersOnPictures,
  toCreatePostRequest,
  writtenPages,
  type CreatePostRequest,
  type LetterDecor,
  type LetterPaper,
  type PaperNote,
  type PaperPage,
  type PaperSticker,
  type PaperStroke,
  type PostContent,
  type PostDraft,
  type PictureRejection,
  type PictureReviewState,
  type PostPictureDraft,
  type PostTextField,
  type UpdatePostRequest,
  type WrittenPostType,
} from '@kurda/shared';
import type { ComposerPost } from './api';
import { decorWithStickers, numberedStickers, paperStickers, stickersOn } from '../letters/stickerKit';

/**
 * The composer's state, kept apart from the screen so it can be tested. What is written is a `PostDraft`
 * (`@kurda/shared` post-composer), so the limits, counting and request are the API's own. Each picture also carries its
 * live upload state (uploading, progress, failure), which is never saved. The paper, face, drawing, notes and stickers
 * are the draft's `decor`; a post with pictures keeps only their paper and face, and the stickers on the pictures
 * themselves (shared `checkPostDecor`). A text of several pages has its words in one body with a break between two
 * (shared post-pages.ts), and as many breaks while writing as there are pages, written on or not. While writing, each picture holds its own stickers, so they go wherever it goes.
 */

export type PictureStatus = 'uploading' | 'done' | 'failed';

export interface ComposerPicture extends PostPictureDraft {
  /** It came with the post as it opened, described like this; nothing the writer did here. */
  brought?: string;
  /** Stable while the picture is on screen, so a finished upload finds its tile. */
  id: string;
  status: PictureStatus;
  /** 0 to 1 while uploading. */
  progress: number;
  /** What went wrong, already in the reader's language. */
  error: string | null;
  /** Already on the post being edited, so there is no file of its own on this phone to clear away. */
  existing: boolean;
  /** Uploaded and waiting for a person before others see it; never saved with the draft. */
  review?: PictureReviewState;
  /** Refused by the check: why, and whether a person can be asked to look. */
  rejection?: PictureRejection | null;
  /** The stickers stuck on it, in its own units (`on` is its place, given as the post is saved or sent). */
  stickers?: PaperSticker[];
  /** Its width over its height, once known. */
  aspect?: number;
}

export interface ComposerState {
  draft: PostDraft;
  pictures: ComposerPicture[];
}

let seq = 0;
/** An id for a picture on screen. Not stored, not sent. */
export function pictureId(): string {
  seq += 1;
  return `p${Date.now().toString(36)}${seq}`;
}

/** The limit each counted field has (`@kurda/shared`). */
export const FIELD_MAX: Readonly<Record<PostTextField, number>> = {
  title: POST_TITLE_MAX,
  body: POST_BODY_MAX,
  altText: POST_ALT_MAX,
  sourceCredit: POST_SOURCE_MAX,
};

/**
 * What a counter under a field shows: nothing while there is plenty of room, the characters left once a tenth of the
 * limit or less remains, and how far over (negative) past it. Counted as the server counts.
 */
export function counterFor(text: string, max: number): { show: boolean; left: number; over: boolean } {
  const left = max - postBodyLength(text);
  return { show: left <= Math.ceil(max / 10), left, over: left < 0 };
}

/** A draft as the device keeps it: the pictures as they are now. */
export function toStoredDraft(state: ComposerState, now: number = Date.now()): PostDraft {
  return {
    ...state.draft,
    pictures: state.pictures.map(({ mediaKey, localUri, altText, status }) => ({
      // A key only once the upload has finished: a half-sent picture is sent again.
      mediaKey: status === 'done' ? mediaKey : null,
      localUri,
      altText,
    })),
    meme: state.draft.meme && state.pictures.length > 0,
    savedAt: now,
  };
}

/**
 * The server clears an unused upload after a day; a draft older than this keeps its pictures' files but forgets their
 * keys and uploads them again, since a stale key would only fail at Post.
 */
export const UPLOAD_KEEP_MS = 20 * 60 * 60 * 1000;

/**
 * A draft back from the device as the composer's state. Each picture says whether it still needs uploading
 * (`needsUpload`); one with neither a usable key nor a file is dropped (by `parsePostDraft`, or here when its key is
 * too old and it has no file).
 */
export function fromStoredDraft(draft: PostDraft, now: number = Date.now()): ComposerState {
  const stale = now - draft.savedAt > UPLOAD_KEEP_MS;
  const stuck = stickersOnPictures(draft.decor);
  const pictures = draft.pictures
    .map((p, i): ComposerPicture | null => {
      const mediaKey = stale ? null : p.mediaKey;
      if (!mediaKey && !p.localUri) return null;
      const stickers = stickersOn(stuck, i);
      return {
        ...p,
        mediaKey,
        id: pictureId(),
        status: mediaKey ? 'done' : 'uploading',
        progress: mediaKey ? 1 : 0,
        error: null,
        existing: false,
        ...(stickers.length > 0 ? { stickers } : {}),
      };
    })
    .filter((p): p is ComposerPicture => p !== null);
  // A recording that went up too long ago goes up again from its file, as a picture does.
  const voice = draft.voice && stale ? (draft.voice.localUri ? { ...draft.voice, mediaKey: null } : null) : draft.voice;
  const names = draft.pictures.map((_, i) => String(i));
  const { body, decor } = unstuck(draft.body, draft.decor, names, names.filter((_, i) => (stale ? null : draft.pictures[i]!.mediaKey) || draft.pictures[i]!.localUri));
  return {
    draft: { ...draft, body, decor, pictures: [], meme: draft.meme && pictures.length > 0, ...(voice ? { voice } : { voice: undefined }) },
    pictures,
  };
}

/** A body with a place for the words of every page, also of those that hold only a drawing. */
const pagedBody = (body: string, decor: LetterDecor | null | undefined): string => writtenPages(body, decor).map((page) => page.words).join(PAGE_BREAK);

/**
 * A text and its paper as the desk takes them: without the stickers on the pictures, which each picture took, and of
 * the pictures that stand on pages of their own (`names`) those there still are (`kept`).
 */
function unstuck<D extends LetterDecor | null | undefined>(body: string, decor: D, names: readonly string[], kept: readonly string[]): { body: string; decor: D | LetterDecor } {
  if (!decor) return { body, decor };
  const now = holdsAnything(decor) ? pagesWith({ body, decor }, names, kept) : { body, decor };
  const bare = decorWithStickers(now.decor, paperStickers(now.decor.stickers));
  const pages = bare.pages?.map(({ stickers, ...page }) => ({ ...page, ...(page.picture === undefined && stickers ? { stickers } : {}) }));
  return { body: pagedBody(now.body, bare), decor: { ...bare, ...(pages ? { pages } : {}) } };
}

export function emptyComposer(now: number = Date.now()): ComposerState {
  return { draft: emptyPostDraft(now), pictures: [] };
}

/** The draft with its pictures, for the shared checks and the request. */
export function withPictures(state: ComposerState): PostDraft {
  return { ...state.draft, pictures: state.pictures.map(({ mediaKey, localUri, altText }) => ({ mediaKey, localUri, altText })) };
}

/**
 * The draft without its empty pages, as it is checked and posted. Pictures alone, with words on the first at most, are
 * an album again, and a page left by itself holds nothing: what it had is the whole post's.
 */
export function withoutEmptyPages(draft: PostDraft): PostDraft {
  const pages = writtenPages(draft.body, draft.decor);
  if (pages.length < 2) return draft;
  const filled = filledPages(pages);
  const paper = draft.decor?.paper ?? DEFAULT_PAPER;
  const album = filled.every(({ words, on }, i) => on.picture !== undefined && (i === 0 || !words.trim()));
  if (album) return { ...draft, body: filled[0]!.words, decor: { paper, strokes: [], notes: [] } };
  const kept = filled.length > 1 ? filled : filled.map(({ words, on: { poll: _, ...on } }) => ({ words, on }));
  const { body, decor } = bindPages(kept, paper);
  return { ...draft, body, ...(draft.decor ? { decor } : {}) };
}

/** Pictures still to be added before `max`, this person's own limit (`slideshowMaxPictures`). */
export function roomForPictures(state: ComposerState, max: number): number {
  return Math.max(0, max - state.pictures.length);
}

/** The pictures with the one at `from` moved to `to`, the rest keeping their order; out of range changes nothing. */
export function movePicture(state: ComposerState, from: number, to: number): ComposerState {
  const n = state.pictures.length;
  if (from === to || from < 0 || to < 0 || from >= n || to >= n) return state;
  const pictures = [...state.pictures];
  const [moved] = pictures.splice(from, 1);
  pictures.splice(to, 0, moved!);
  return { ...state, pictures };
}

/** The pictures of a post its author can edit: all but one moderation took down, which stays with it on the server. */
export function editablePictures(post: Pick<ComposerPost, 'media'>): ComposerPost['media'] {
  return post.media.filter((m) => m.state !== 'removed');
}

/** A post being edited (or an old draft being finished), as the composer's state; each picture takes its stickers. */
export function fromPost(post: ComposerPost): ComposerState {
  const pictures: ComposerPicture[] = editablePictures(post).map((m) => ({
    ...stuckOn(post, m),
    ...(m.width && m.height ? { aspect: m.width / m.height } : {}),
    id: pictureId(),
    mediaKey: m.mediaKey,
    localUri: m.url,
    altText: m.altText ?? '',
    status: 'done',
    progress: 1,
    error: null,
    existing: true,
    // one still waiting for a person is marked, as on the post
    ...(m.state === 'held' ? { review: 'held' as const } : {}),
  }));
  const keys = (media: ComposerPost['media']): string[] => media.map((m) => m.mediaKey);
  const { body, decor } = unstuck(post.body, paperBefore(post), keys(post.media), keys(editablePictures(post)));
  return {
    draft: {
      ...emptyPostDraft(0),
      type: post.type,
      title: post.title ?? '',
      body,
      meme: post.meme,
      sourceCredit: post.sourceCredit ?? '',
      decor,
      // Its poll and its quote stay as posted; who may reply can change.
      replyRule: post.replyRule ?? DEFAULT_REPLY_RULE,
      tags: post.tags ?? [],
      voice: post.audioMediaId ? { localUri: post.audioUrl ?? null, mediaKey: post.audioMediaId, ms: post.voice?.ms ?? 0, bars: post.voice?.bars ?? '' } : null,
    },
    pictures,
  };
}

/** The stickers on one of a post's pictures, by its place among all the post's pictures. */
function stuckOn(post: ComposerPost, media: ComposerPost['media'][number]): { stickers?: PaperSticker[] } {
  const stickers = stickersOn(stickersOnPictures(post.decor), post.media.indexOf(media));
  return stickers.length > 0 ? { stickers } : {};
}

/**
 * The state with each picture's stickers on the draft's paper, marked with the picture's place, as it is saved and sent.
 * Those on the paper itself stay with them. A picture on a page of its own has them there.
 */
export function withPictureStickers(state: ComposerState): ComposerState {
  const mixed = state.draft.decor;
  if (mixed && holdsAnything(mixed)) {
    const stuck = <P extends PaperPage>(page: P): P => {
      const { picture: on } = page;
      const stickers = on === undefined ? undefined : state.pictures[on]?.stickers;
      return stickers?.length ? { ...page, stickers: stickers.map((s) => ({ ...s, on })) } : page;
    };
    return { ...state, draft: { ...state.draft, decor: { ...stuck(mixed), ...(mixed.pages ? { pages: mixed.pages.map(stuck) } : {}) } } };
  }
  const onPictures = numberedStickers(state.pictures);
  const decor = state.draft.decor ?? (onPictures.length > 0 ? { paper: DEFAULT_PAPER, strokes: [], notes: [] } : null);
  if (!decor) return state;
  return { ...state, draft: { ...state.draft, decor: decorWithStickers(decor, [...paperStickers(decor.stickers), ...onPictures]) } };
}

/** Whether a new post holds no more than the pictures it was opened with, as they were. */
export function onlyBrought(state: ComposerState): boolean {
  const theirs = state.pictures.every((p) => p.brought !== undefined && p.altText === p.brought && !p.stickers?.length);
  return theirs && isEmptyComposerDraft(toStoredDraft({ ...state, pictures: [] }));
}

/** Whether a draft holds nothing to keep: the shared test, and no sticker either. */
export function isEmptyComposerDraft(draft: PostDraft): boolean {
  return isEmptyDraft(draft) && !draft.decor?.stickers?.length;
}

/**
 * What an edit changes, as `PATCH /library/posts/:id` takes it: only the fields that differ, so an unchanged edit sends
 * nothing, and a cleared field is sent as cleared.
 */
export function toUpdateRequest(before: ComposerPost, state: ComposerState): UpdatePostRequest | null {
  if (state.pictures.some((p) => p.status !== 'done' || !p.mediaKey)) return null;
  const patch: UpdatePostRequest = {};
  const type = keptAs(state.draft);
  if (type !== before.type) patch.type = type;
  const title = cleanPostText(state.draft.title);
  if (title !== (before.title ?? '')) patch.title = title || null;
  const body = cleanPostBody(state.draft.body);
  if (body !== before.body) patch.body = body;
  const media = state.pictures.map((p) => {
    const alt = cleanPostText(p.altText);
    return alt ? { mediaKey: p.mediaKey!, altText: alt } : { mediaKey: p.mediaKey! };
  });
  const mediaBefore = editablePictures(before).map((m) => ({ mediaKey: m.mediaKey, altText: m.altText ?? '' }));
  const mediaChanged =
    media.length !== mediaBefore.length ||
    media.some((m, i) => m.mediaKey !== mediaBefore[i]!.mediaKey || (m.altText ?? '') !== mediaBefore[i]!.altText);
  if (mediaChanged) patch.media = media;
  const meme = state.draft.meme && state.pictures.length > 0;
  if (meme !== before.meme) patch.meme = meme;
  const source = cleanPostText(state.draft.sourceCredit);
  if (source !== (before.sourceCredit ?? '')) patch.sourceCredit = source || null;
  // The paper only when the writer changed it: left out, the server keeps what the post has.
  const decor = decorToSend({ ...state.draft, pictures: state.pictures });
  // A picture's place among its pages is by number, so with other pictures the pages are said again.
  if (decorKey(decor) !== decorKey(paperBefore(before)) || (mediaChanged && holdsAnything(decor))) patch.decor = decor;
  const rule = state.draft.replyRule ?? DEFAULT_REPLY_RULE;
  if (rule !== (before.replyRule ?? DEFAULT_REPLY_RULE)) patch.replyRule = rule;
  const tags = state.draft.tags ?? [];
  if (tags.join() !== (before.tags ?? []).join()) patch.tags = tags;
  // One still to go up is sent under its key as the edit is saved.
  const voice = state.draft.voice ? (state.draft.voice.mediaKey ?? '') : null;
  if (voice !== (before.audioMediaId ?? null)) patch.audioMediaId = voice;
  return patch;
}

/** The paper a post is on as it is posted: its own, or without pictures the ready-made one it is shown on. */
export function paperBefore(post: Pick<ComposerPost, 'id' | 'decor' | 'media'>): LetterDecor | null {
  if (post.decor && !isPlainDecor(post.decor)) return post.decor;
  return post.media.length === 0 ? { paper: paperOfPost({ id: post.id }), strokes: [], notes: [] } : null;
}

/** Whether an edit has anything to save. */
export function hasChanges(patch: UpdatePostRequest | null): boolean {
  return patch === null || Object.keys(patch).length > 0;
}

// ---- the paper

/** Something drawn or noted on the paper, or stuck or held on a page after the first. */
export function drawnOrNoted(decor: LetterDecor | null | undefined): boolean {
  return paperPages(decor).some((page, i) => !isBarePage(i === 0 ? { ...page, stickers: [] } : page));
}

/**
 * The paper a post goes up with. Words of their own always say which paper they are on, plain or not; over pictures only
 * the paper and face go, and only when they are not the plain ones, with the stickers on the pictures, since a drawing,
 * notes or stickers on the paper cannot go there. Stickers on the paper wait, unsent, in case the pictures are taken out
 * again. Two sides go only while there is something on both. Pages of several kinds go as they are.
 */
export function decorToSend(draft: { decor?: LetterDecor | null; pictures: readonly unknown[]; title: string; body: string }): LetterDecor | null {
  const decor = draft.decor;
  if (!decor || holdsAnything(decor)) return decor ?? null;
  const count = draft.pictures.length;
  const stickers = (decor.stickers ?? []).filter((s) => (count > 0 ? s.on !== undefined && s.on < count : s.on === undefined));
  const sides = postSides({ decor, pictures: count, words: draft.title.trim() || draft.body }) ?? undefined;
  const { strokes, notes, pages } = decor;
  const paper = count > 0 ? { ...decor.paper } : decor.paper;
  // A caption has a size of its own, whatever its paper.
  if (count > 0) delete paper.text;
  const kept = decorWithStickers(count > 0 ? { paper, strokes: [], notes: [], sides } : { paper, strokes, notes, ...(pages ? { pages } : {}) }, stickers);
  return isPlainDecor(kept) ? null : kept;
}

/** A decor in one canonical form, so an edit that leaves the paper as it was sends nothing for it; the words' size follows them. */
function decorKey(decor: LetterDecor | null): string {
  if (!decor) return '';
  const { style, tone, ink, font } = decor.paper;
  return JSON.stringify([
    style,
    tone,
    ink,
    font ?? DEFAULT_WRITING_FONT,
    paperPages(decor).map((page) => [
      page.strokes.map((s) => [s.tool, s.color, s.width, s.points, s.press ?? null]),
      page.notes.map((n) => [n.text, n.x, n.y, n.size, n.color, n.turn]),
      (page.stickers ?? []).map((k) => [k.kind, k.x, k.y, k.size, k.turn, k.on ?? null]),
      ...(page.poll ? ['poll'] : page.picture === undefined ? [] : [page.picture]),
    ]),
    decor.sides?.front ?? null,
  ]);
}

/** What the server keeps a post as: a story once it has a title, or the poem it was posted as. Nobody is asked; its tags say what it is about. */
const keptAs = (draft: PostDraft): WrittenPostType => (cleanPostText(draft.title) ? (draft.type === 'poem' ? 'poem' : 'story') : 'gotin');

/**
 * What the shared checks read: the draft, whether a line is drawn or a sticker stuck on one of its pages (either a post
 * even without words), whether it stands under a quoted post, and its poll as it would be sent, an unused third or fourth choice let go.
 */
export function postContent(draft: PostDraft): PostContent {
  const pages = draft.pictures.length === 0 || holdsAnything(draft.decor) ? paperPages(draft.decor) : [];
  return {
    ...draft,
    type: keptAs(draft),
    poll: pollRequest(draft.poll),
    drawn: pages.some((page) => page.strokes.length > 0),
    stuck: pages.some((page) => paperStickers(page.stickers).length > 0),
    quoting: !!draft.quoteOf,
    voiced: !!draft.voice,
  };
}

/** The request for a finished draft with its paper (null when plain), or null while a picture is still uploading. */
export function toPostRequest(draft: PostDraft): CreatePostRequest | null {
  const request = toCreatePostRequest({ ...draft, type: keptAs(draft) });
  return request ? { ...request, decor: decorToSend(draft) } : null;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** A paper as this phone kept it; null for one this app does not know. */
export function readStoredPaper(raw: unknown): LetterPaper | null {
  if (!isRecord(raw)) return null;
  const { style, tone, ink, font, text, feel, edge } = raw;
  if (!oneOf(PAPER_STYLES, style) || !oneOf(PAPER_TONES, tone) || !oneOf(INKS, ink)) return null;
  return {
    style,
    tone,
    ink,
    ...(isWritingFont(font) && font !== DEFAULT_WRITING_FONT ? { font } : {}),
    ...(isPaperText(text) ? { text } : {}),
    ...(oneOf(PAPER_FEELS, feel) ? { feel } : {}),
    ...(oneOf(PAPER_EDGES, edge) ? { edge } : {}),
  };
}

/**
 * A draft's paper as this phone kept it, read back leniently: an unknown paper reads as none, and a line, note or
 * sticker that is not one is left out. Notes are not held to the rules here, since one half written may hold what the
 * rules refuse; the composer says so as it is written, and the server checks what is sent.
 */
export function readStoredDecor(raw: unknown): LetterDecor | null {
  const paper = isRecord(raw) ? readStoredPaper(raw.paper) : null;
  if (!isRecord(raw) || !paper) return null;
  const { stickers, ...first } = unsizedPage(readStoredPage(raw));
  const sides = readPostSides(raw.sides) ?? undefined;
  const pages = (Array.isArray(raw.pages) ? raw.pages : []).slice(0, POST_PAGES_MAX_PLUS - 1).map((page: unknown) => readStoredPage(isRecord(page) ? page : {}));
  return decorWithStickers({ paper, ...first, sides, ...(pages.length > 0 ? { pages } : {}) }, stickers ?? []);
}

/** The first page keeps the size of its writing with the paper, so it isn't kept twice. */
const unsizedPage = ({ text: _text, ...page }: PaperPage): Omit<PaperPage, 'text'> => page;

/** What is on one page, as this phone kept it. */
function readStoredPage(raw: Record<string, unknown>): PaperPage {
  const strokes = (Array.isArray(raw.strokes) ? raw.strokes : []).flatMap((s: unknown): PaperStroke[] => {
    if (!isRecord(s) || !oneOf(STROKE_TOOLS, s.tool) || !oneOf(PAINTS, s.color) || !isNum(s.width) || !Array.isArray(s.points)) return [];
    const points: unknown[] = s.points;
    if (points.length < 2 || points.length % 2 !== 0 || !points.every(isNum)) return [];
    const press = isPress(s.press, points.length / 2) ? { press: s.press } : {};
    return [{ tool: s.tool, color: s.color, width: s.width, points: points as number[], ...press }];
  });
  const notes = (Array.isArray(raw.notes) ? raw.notes : []).flatMap((n: unknown): PaperNote[] => {
    if (!isRecord(n) || typeof n.text !== 'string' || !oneOf(NOTE_SIZES, n.size) || !oneOf(PAINTS, n.color) || !isNum(n.x) || !isNum(n.y) || !isNum(n.turn)) return [];
    return [{ text: n.text, x: n.x, y: n.y, size: n.size, color: n.color, turn: n.turn }];
  });
  const stickers = (Array.isArray(raw.stickers) ? raw.stickers : []).flatMap((k: unknown): PaperSticker[] => {
    if (!isRecord(k) || !oneOf(STICKERS, k.kind) || !isNum(k.x) || !isNum(k.y) || !isNum(k.size) || !isNum(k.turn)) return [];
    if (k.on !== undefined && (!Number.isInteger(k.on) || (k.on as number) < 0)) return [];
    const sticker: PaperSticker = { kind: k.kind, x: k.x, y: k.y, size: k.size, turn: k.turn };
    return [k.on === undefined ? sticker : { ...sticker, on: k.on as number }];
  });
  const sized = isPaperText(raw.text) ? { text: raw.text } : {};
  const holds = raw.poll === true ? { poll: true as const } : Number.isInteger(raw.picture) && (raw.picture as number) >= 0 ? { picture: raw.picture as number } : {};
  return { ...sized, strokes, notes, ...(stickers.length > 0 ? { stickers } : {}), ...holds };
}
