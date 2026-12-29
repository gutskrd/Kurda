/**
 * Roj: what someone shares of their day. The word means day, and a Roj lasts twenty-four hours. It is a photo, a Rûbirû
 * (the view and the face in front of it, in one picture), words on a painted ground, or a painted card of something
 * they finished or grew, or a short video (roj-video.ts), with texts and stickers laid over it as data, so they can be read aloud and checked. A photo
 * can have a page of words as its other side, small in a corner like the face of a Rûbirû. Friends see it for a day, or
 * everyone where its owner says so; they may keep it on their profile as a memory. Nobody is told to post, nothing
 * counts who posts, and no number is public. The rules here are the server's and the app's alike.
 */
import type { GardenGlimpse } from './garden.js';
import { WORD_PICTURES, type WordPictureId } from './art/word-pictures.js';
import { cleanNoteText } from './letter-paper.js';
import type { RojMark, RojReacted } from './roj-faces.js';
import type { RojVideoPosters } from './roj-video.js';
import { isRecord } from './sanitize.js';
import { isAnySticker, type AnySticker } from './own-stickers.js';
import { WRITING_FONTS, type WritingFont } from './writing-fonts.js';

/** The frame every Roj is laid out in, tall as a phone held upright: positions are in its units, whatever the screen. */
export const ROJ_W = 1000;
export const ROJ_H = 1778;

/** How long others see it. */
export const ROJ_HOURS = 24;
/** The most one person shares in a day. */
export const ROJ_PER_DAY_MAX = 20;
/** How long a day that has ended stays with its owner, to keep as a memory, before it is deleted. */
export const ROJ_KEEP_DAYS = 30;

/** Who sees a Roj while its day runs. Everyone is anybody with an account of their own; a member under 18 has friends only. */
export const ROJ_AUDIENCES = ['friends', 'everyone'] as const;
export type RojAudience = (typeof ROJ_AUDIENCES)[number];

/** Who may react to it. A written answer goes to the chat two friends have, so friends alone write one, and nobody where nobody may react. */
export const ROJ_ANSWERS = ['everyone', 'friends', 'nobody'] as const;
export type RojAnswers = (typeof ROJ_ANSWERS)[number];

/** Who a Roj is for, as its owner chose it. */
export interface RojWho {
  audience: RojAudience;
  answers: RojAnswers;
}
/** Who the first one is for until its owner chooses, which `settledRojWho` keeps to friends for anybody not known to be an adult. */
export const ROJ_WHO: Readonly<RojWho> = { audience: 'everyone', answers: 'everyone' };

/** `who` as it can be: only an adult shares with everyone, and only those who see a Roj can answer it. */
export function settledRojWho({ audience, answers }: RojWho, adult: boolean): RojWho {
  const seen = adult ? audience : 'friends';
  return { audience: seen, answers: seen === 'friends' && answers === 'everyone' ? 'friends' : answers };
}

export const ROJ_KINDS = ['photo', 'rubiru', 'words', 'card', 'video'] as const;
export type RojKind = (typeof ROJ_KINDS)[number];

/** What a painted card can be of: a lesson, a chapter or the whole road finished, or the sharer's garden as it stood. */
export const ROJ_CARDS = ['lesson', 'chapter', 'road', 'garden'] as const;
export type RojCardOf = (typeof ROJ_CARDS)[number];

/** What a finished road is called on its card; the lesson road is Kurmancî. */
export const ROJ_ROAD_TITLE = 'Hemû rê qediya';

/** A card as its viewers get it, written by the server from what it knows is so. It never says a score, a rank or a place. */
export interface RojCard {
  of: RojCardOf;
  /** the chapter's place in its course from 0, whose land it is painted in; 0 for a road and a garden */
  unit: number;
  /** what the lesson or the chapter is called, in the Kurdish it teaches */
  title: string | null;
  /** the garden as it stood when it was shared */
  garden: GardenGlimpse | null;
}

/** What a card is asked for by: the lesson or the chapter it is of. */
export interface NewRojCard {
  of: RojCardOf;
  id?: string;
}

/** The painted grounds words stand on. */
export const ROJ_GROUNDS = ['meadow', 'dawn', 'tea', 'clay', 'sky', 'night'] as const;
export type RojGround = (typeof ROJ_GROUNDS)[number];

/** Where the small side of two stands, so it never has to cover what matters. */
export const ROJ_CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'] as const;
export type RojCorner = (typeof ROJ_CORNERS)[number];

/** What a text is written in, over a picture or a ground. */
export const ROJ_INKS = ['white', 'black', 'sun', 'leaf', 'rose', 'sea'] as const;
export type RojInk = (typeof ROJ_INKS)[number];

export const ROJ_TEXTS_MAX = 6;
export const ROJ_TEXT_MAX = 200;
export const ROJ_STICKERS_MAX = 12;
/** Letter height, sticker width and how far either turns, in the frame's units and degrees. */
export const ROJ_TEXT_SIZES: readonly [min: number, max: number] = [40, 200];
export const ROJ_STICKER_SIZES: readonly [min: number, max: number] = [120, 640];
export const ROJ_TURN_MAX = 180;

export interface RojText {
  text: string;
  /** its centre */
  x: number;
  y: number;
  size: number;
  turn: number;
  font: WritingFont;
  ink: RojInk;
  /** on a solid plate, so it reads over any picture */
  plate: boolean;
}

export interface RojSticker {
  kind: AnySticker;
  x: number;
  y: number;
  size: number;
  turn: number;
}

/** A painted thing with its Kurdish name, as some days that people kept have on them. New ones are not made. */
export interface RojWord {
  id: WordPictureId;
  x: number;
  y: number;
}

/** The most letters on a page. */
export const ROJ_PAGE_MAX = 280;

/** A photo's other side: a page of words on a painted ground, set as large as they fit. */
export interface RojPage {
  text: string;
  ground: RojGround;
  font: WritingFont;
  /** the words are the large side when it is opened, and the photo stands small in the corner */
  first?: true;
}

export interface RojLayers {
  texts: RojText[];
  stickers: RojSticker[];
  word: RojWord | null;
  /** where the small one of two sides stands; the first corner when it is not said */
  corner?: RojCorner;
  /** a photo's own */
  page?: RojPage;
}

export const NO_LAYERS: RojLayers = { texts: [], stickers: [], word: null };

/**
 * One Roj as its viewer gets it. `picture` is the view and `face` the second picture of a Rûbirû; both null for words and a
 * card. A video's `picture` is its first frame.
 */
export interface RojItem {
  id: string;
  kind: RojKind;
  picture: string | null;
  face: string | null;
  /** a video's own: where it is played from, null while nobody may, and how long it is */
  video?: { url: string | null; ms: number };
  ground: RojGround | null;
  card: RojCard | null;
  layers: RojLayers;
  createdAt: string;
  expiresAt: string;
  /** the reader has opened it; always true of their own */
  seen: boolean;
  /** the reader's own reaction */
  reaction: RojMark | null;
  /** the reader's own face behind it, while they have one */
  reactionFace?: string | null;
  /** the owner's own only: a person is checking a picture before friends see it */
  checking?: boolean;
  /** the owner's own video only: the server is still getting it ready, which takes seconds */
  making?: true;
  /** the owner's own only, and only from 18: how many friends opened it */
  seenBy?: number;
  /** the owner's own only: how many reacted, and the newest few of them */
  reacted?: { count: number; latest: RojReacted[] };
  /** the owner's own only: who it is for */
  who?: RojWho;
  /** somebody else's only, each missing where the reader may: react to it, and write to its owner about it */
  mayReact?: false;
  mayWrite?: false;
  /** somebody else's only: shared with their friends alone, so passing it on opens it to nobody else */
  friendsOnly?: true;
}

export interface RojPerson {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
}

/** One person's day, their Roj oldest first, as they are played. */
export interface RojDay {
  user: RojPerson;
  items: RojItem[];
}

/** `GET /roj/of/:userId`: one person's day as the reader may see it, friends or not; null when there is none for them. */
export interface RojDayAnswer {
  day: RojDay | null;
}

/** That somebody's day is open to the reader, beside their name on the wall and on their profile. */
export interface RojSign {
  /** when the newest of it ends */
  until: string;
  /** the reader has not seen all of it */
  fresh: boolean;
}

/** `GET /roj`: the reader's own day and those of whoever they follow, in the order the row shows them. */
export interface RojTray {
  own: RojItem[];
  /** friends' days, and what others the reader follows shared with everyone */
  friends: RojDay[];
  /** who may share a video now (roj-video.ts `rojVideoDoor`); nobody where it is not said */
  videos?: RojVideoPosters;
}

/**
 * What `POST /roj` takes: the pictures by the keys their upload answered with (images/upload), the view first and for a
 * Rûbirû the face, or a ground for words alone, or what a card is of.
 */
export interface NewRoj {
  kind: RojKind;
  pictureKey?: string;
  faceKey?: string;
  ground?: RojGround;
  card?: NewRojCard;
  /** a video's upload (`POST /roj/videos`), in place of pictures */
  videoId?: string;
  layers?: RojLayers;
  /** friends alone, and friends' reactions, when it is not said */
  who?: RojWho;
}

/** One person who opened a Roj, for its owner (`GET /roj/:id/seen`); for an owner under 18, one who reacted to it. */
export interface RojSeenBy {
  user: RojPerson;
  seenAt: string;
  reacted: RojReacted | null;
}

/** A memory on a profile: days kept under a name, its first picture the cover. */
export interface RojMemory {
  id: string;
  title: string;
  cover: Pick<RojItem, 'kind' | 'picture' | 'ground' | 'card' | 'layers'> | null;
  count: number;
  /** Whether the day asked about is in it already; left out where none was. */
  holds?: boolean;
}

/** `GET /roj/memories/:id`: a memory opened, played like a day. */
export interface RojMemoryOpen {
  memory: RojMemory;
  user: RojPerson;
  items: RojItem[];
}

/** `GET /roj/kept`: the owner's own days that have ended but can still be kept, newest first. */
export interface RojKept {
  items: RojItem[];
  /** pass as `before` for the days before these; null at the end */
  next: string | null;
}

/** The Roj a chat message answers. `picture` is null for words and a card, and all but the id once it is gone. */
export interface ChatRoj {
  id: string;
  kind: RojKind | null;
  picture: string | null;
  ground: RojGround | null;
  card: RojCard | null;
  /** it can still be opened by the reader */
  open: boolean;
  /** the memory it is opened from, once its day is over */
  memoryId: string | null;
}

/** The most memories on a profile, the most days in one, and how long a name may be. */
export const ROJ_MEMORIES_MAX = 30;
export const ROJ_MEMORY_ITEMS_MAX = 100;
export const ROJ_MEMORY_TITLE_MAX = 24;

/** Where a day opens: at the first one not yet seen, or from the start when all are. */
export function firstUnseen(items: readonly Pick<RojItem, 'seen'>[]): number {
  const at = items.findIndex((i) => !i.seen);
  return at < 0 ? 0 : at;
}

/** The row's order: whoever has something new first, then the rest, each newest first. */
export function orderDays(days: readonly RojDay[]): RojDay[] {
  const newest = (d: RojDay): number => Math.max(0, ...d.items.map((i) => Date.parse(i.createdAt)));
  const fresh = (d: RojDay): boolean => d.items.some((i) => !i.seen);
  return [...days].filter((d) => d.items.length > 0).sort((a, b) => Number(fresh(b)) - Number(fresh(a)) || newest(b) - newest(a));
}

/** How long one stays on the screen: a video as long as it is, else longer with a second side and with more to read, and never hurried. */
export function rojMillis(layers: RojLayers, kind: RojKind, videoMs?: number): number {
  if (kind === 'video' && videoMs) return videoMs;
  const letters = layers.texts.reduce((sum, t) => sum + t.text.length, layers.page?.text.length ?? 0);
  const base = kind === 'rubiru' || layers.page ? 7000 : 6000;
  return Math.min(15_000, base + Math.max(0, letters - 40) * 55);
}

export type RojLayersProblem = 'shape' | 'too-many' | 'text' | 'empty';
export type RojLayersCheck = { ok: true; value: RojLayers } | { ok: false; problem: RojLayersProblem };

const has = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** A number from outside, rounded to a tenth and held inside its bounds; null when it is no number. */
function within(v: unknown, lo: number, hi: number): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.round(clamp(v, lo, hi) * 10) / 10 : null;
}

/** A text as kept: cleaned like a note, line by line, without empty lines around it. */
export function cleanRojText(text: string): string {
  return text.split(/\r\n|\r|\n/).map(cleanNoteText).join('\n').trim();
}

/** A page's words as kept: cleaned like a text, with one empty line between its verses at most, since the page has only so much room. */
export const cleanPageText = (text: string): string => cleanRojText(text).replace(/\n{3,}/g, '\n\n');

/** A page as it came from outside; null for one without words, which is no page. */
function checkPage(raw: unknown): RojPage | null | 'shape' | 'text' {
  if (raw === undefined || raw === null) return null;
  if (!isRecord(raw) || typeof raw.text !== 'string') return 'shape';
  const text = cleanPageText(raw.text);
  if (text === '') return null;
  if ([...text].length > ROJ_PAGE_MAX) return 'text';
  if (!has(ROJ_GROUNDS, raw.ground) || !has(WRITING_FONTS, raw.font)) return 'shape';
  return { text, ground: raw.ground, font: raw.font, ...(raw.first === true ? { first: true } : {}) };
}

/**
 * What lies over a picture, as it came from outside: known fields only, every place inside the frame and every size
 * inside its bounds. Words alone need something to say. A photo alone has a page, and a corner
 * is only for what has two sides.
 */
export function checkRojLayers(raw: unknown, kind: RojKind): RojLayersCheck {
  const fail = (problem: RojLayersProblem): RojLayersCheck => ({ ok: false, problem });
  if (raw !== undefined && raw !== null && !isRecord(raw)) return fail('shape');
  const { texts: rawTexts = [], stickers: rawStickers = [], word: rawWord = null, corner, page: rawPage } = raw ?? {};
  if (!Array.isArray(rawTexts) || !Array.isArray(rawStickers)) return fail('shape');
  if (corner !== undefined && !has(ROJ_CORNERS, corner)) return fail('shape');
  if (rawTexts.length > ROJ_TEXTS_MAX || rawStickers.length > ROJ_STICKERS_MAX) return fail('too-many');

  const texts: RojText[] = [];
  for (const t of rawTexts) {
    if (!isRecord(t) || typeof t.text !== 'string') return fail('shape');
    const text = cleanRojText(t.text);
    if (text === '') continue;
    if ([...text].length > ROJ_TEXT_MAX) return fail('text');
    const [x, y, size, turn] = [within(t.x, 0, ROJ_W), within(t.y, 0, ROJ_H), within(t.size, ...ROJ_TEXT_SIZES), within(t.turn ?? 0, -ROJ_TURN_MAX, ROJ_TURN_MAX)];
    if (x === null || y === null || size === null || turn === null || !has(WRITING_FONTS, t.font) || !has(ROJ_INKS, t.ink)) return fail('shape');
    texts.push({ text, x, y, size, turn, font: t.font, ink: t.ink, plate: t.plate === true });
  }

  const stickers: RojSticker[] = [];
  for (const s of rawStickers) {
    if (!isRecord(s) || !isAnySticker(s.kind)) return fail('shape');
    const [x, y, size, turn] = [within(s.x, 0, ROJ_W), within(s.y, 0, ROJ_H), within(s.size, ...ROJ_STICKER_SIZES), within(s.turn ?? 0, -ROJ_TURN_MAX, ROJ_TURN_MAX)];
    if (x === null || y === null || size === null || turn === null) return fail('shape');
    stickers.push({ kind: s.kind, x, y, size, turn });
  }

  let word: RojWord | null = null;
  if (rawWord !== null) {
    if (!isRecord(rawWord) || typeof rawWord.id !== 'string' || !Object.prototype.hasOwnProperty.call(WORD_PICTURES, rawWord.id)) return fail('shape');
    const [x, y] = [within(rawWord.x, 0, ROJ_W), within(rawWord.y, 0, ROJ_H)];
    if (x === null || y === null) return fail('shape');
    word = { id: rawWord.id as WordPictureId, x, y };
  }

  const checked = checkPage(rawPage);
  if (checked === 'shape' || checked === 'text') return fail(checked);
  const page = kind === 'photo' ? checked : null;

  if (kind === 'words' && texts.length === 0 && !word) return fail('empty');
  return { ok: true, value: { texts, stickers, word, ...((kind === 'rubiru' || page) && corner ? { corner } : {}), ...(page ? { page } : {}) } };
}

/** Everything written on a Roj, for the word filter, a report and a screen reader; the side seen first is read first. */
export function rojWords({ texts, page }: RojLayers): string {
  const over = texts.map((t) => t.text);
  return (page ? (page.first ? [page.text, ...over] : [...over, page.text]) : over).join('\n');
}
