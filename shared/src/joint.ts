/**
 * A post made by several people at once. Two to five friends share sheets of one paper, and each lays things on them at
 * the same time: lines, notes, stickers and photos. Every thing is one person's alone. Nobody changes or takes away
 * another's, so nothing two people do at the same moment can undo either, and each person's way back and forward goes
 * over their own things only. Photos lie under everything drawn, so none ever covers somebody's line. Each may also say
 * something, in one recording that belongs to the post rather than to a page.
 *
 * The server numbers every change to a board. A phone keeps the number it has seen and asks for what came after it, so
 * one that was away misses nothing. What moves while a finger is down (`JointLive`) is passed on and kept nowhere.
 */
import {
  DEFAULT_PAPER, PHOTOS_MAX, PHOTO_SIZES, PHOTO_TURN_MAX, PAPER_H, PAPER_W, checkLetterDecor,
  type DecorLimits, type DecorProblem, type LetterDecor, type LetterPaper, type PaperNote, type PaperPage, type PaperPhoto, type PaperSticker, type PaperStroke,
} from './letter-paper.js';
import type { PostVoice } from './post-voice.js';
import type { RojReaction } from './roj-faces.js';
import { isRecord } from './sanitize.js';

/** Everyone on a board, whoever started it included. */
export const JOINT_PEOPLE_MAX = 5;
/** Boards one person has open, or is asked to, at once. */
export const JOINT_OPEN_MAX = 5;
export const JOINT_PAGES_MAX = 10;
/** Photos on the whole of it, as many as a slideshow has. */
export const JOINT_PHOTOS_MAX = 10;
/** An open board nobody has touched for this long is thrown away, with what is on it. */
export const JOINT_QUIET_DAYS = 30;
/** The most changes sent at once. */
export const JOINT_BATCH_MAX = 60;

/**
 * What one sheet carries when several draw on it, and what all of them carry together. The counts are what a board is held
 * to as things are laid; the bytes are more than those counts ever come to, so a board that took everything can be posted.
 */
export const JOINT_SHEET: DecorLimits = { strokes: 600, points: 9000, notes: 16, stickers: 24, bytes: 128 * 1024, hands: JOINT_PEOPLE_MAX };
export const JOINT_ALL: DecorLimits = { strokes: 900, points: 16_000, notes: 160, stickers: 240, bytes: 288 * 1024, hands: JOINT_PEOPLE_MAX };

export const JOINT_KINDS = ['line', 'note', 'sticker', 'photo'] as const;
export type JointKind = (typeof JOINT_KINDS)[number];

/** Where a photo lies; which of the post's pictures it is follows from its place among the others once it is posted. */
export type LaidPhoto = Omit<PaperPhoto, 'picture'>;

export type JointWhat =
  | { kind: 'line'; line: PaperStroke }
  | { kind: 'note'; note: PaperNote }
  | { kind: 'sticker'; sticker: PaperSticker }
  | { kind: 'photo'; photo: LaidPhoto; mediaKey: string };

/** A picture's file as a thing carries it; null until others may see it. */
export interface JointPicture {
  url: string | null;
  width: number | null;
  height: number | null;
  /** A person checks it before anyone else sees it. */
  held?: true;
}

/** Something on a page: whose, and its number in the order things were laid, later ones over earlier ones of their kind. */
export type JointThing = JointWhat & { id: string; page: string; by: string; n: number; picture?: JointPicture };
/** A thing taken away, as whoever missed that is told. */
export interface JointGone {
  id: string;
  gone: true;
}

export interface JointPage {
  id: string;
  /** Who added it; only they can take it away, and only while nobody else has anything on it. */
  by: string;
}

/** What a phone sends: a thing laid or changed, one of its own taken away, a page added or taken away. */
export type JointChange =
  | { put: JointWhat & { id: string; page: string } }
  | { take: string }
  /** `at` puts one taken away back where it was. */
  | { addPage: string; at?: number }
  | { takePage: string };

export type JointRefusal =
  | DecorProblem
  /** Another person's, or on a page that is gone. */
  | 'not-yours'
  | 'page-gone'
  | 'too-many-pages'
  /** The only page, or one somebody else has something on. */
  | 'page-stays'
  /** The picture is not one of the sender's own waiting ones. */
  | 'picture';

/** What came of a batch: the changes kept, and why others were not, by their place in it. */
export interface JointChanged {
  /** The board's number before and after; the same when nothing was kept. */
  from: number;
  seq: number;
  things: (JointThing | JointGone)[];
  pages?: JointPage[];
  refused: { at: number; why: JointRefusal }[];
}

/** Why somebody cannot be asked: no friend of the one asking, not a friend of everybody on it, or a parent said no. */
export type JointMisfit = 'not_friends' | 'not_with_everyone' | 'switch';

export interface JointPerson {
  id: string;
  /** Their place on this board, which is what a report of what they laid there names. */
  part: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  /** Asked, and not here yet. */
  asked: boolean;
  /** Done with their part. Others may go on; changing something of their own takes it back. */
  ready: boolean;
  voice?: JointVoice;
}

/** What somebody says on it. */
export interface JointVoice extends PostVoice {
  /** A person listens to it before anyone else hears it. */
  held?: true;
}

/** What came of putting one's recording on it, or taking it off: the board's number before and after, and who says what. */
export interface JointSpoken {
  from: number;
  seq: number;
  people: JointPerson[];
}

/** A friend who could be asked, or why not. */
export interface JointFriend extends Omit<JointPerson, 'part' | 'asked' | 'ready' | 'voice'> {
  no?: JointMisfit | 'full';
}

export type JointStatus = 'open' | 'posted';

/** A board as one person opens it; `things` are those changed after the number they had. */
export interface JointView {
  id: string;
  status: JointStatus;
  /** Who started it, chooses its paper and posts it. */
  starter: string;
  paper: LetterPaper;
  seq: number;
  people: JointPerson[];
  pages: JointPage[];
  things: (JointThing | JointGone)[];
  postId: string | null;
}

/** An open board in the list of a person's own. */
export interface JointCard {
  id: string;
  starter: string;
  people: JointPerson[];
  /** The reader is asked and has not said yes. */
  asked: boolean;
  pages: number;
  updatedAt: string;
}

/** What the server tells everyone on a board, on the room `jointRoom(id)`. */
export type JointEvent =
  /** `from` is the number before it: whoever has another has missed something. */
  | { type: 'joint_things'; from: number; seq: number; by: string; things: (JointThing | JointGone)[]; pages?: JointPage[]; paper?: LetterPaper }
  /** Something changed that is to be asked for, as a picture's check decided. */
  | { type: 'joint_behind'; seq: number }
  | { type: 'joint_people'; people: JointPerson[] }
  | { type: 'joint_posted'; postId: string }
  /** Thrown away, or the reader is no longer on it. */
  | { type: 'joint_over' }
  | ({ type: 'joint_live'; by: string } & JointLive);

export const jointRoom = (id: string): string => `joint:${id}`;

/** What a hand is doing, for the face shown at it. */
export const JOINT_DOING = ['look', 'line', 'note', 'sticker', 'photo'] as const;
export type JointDoing = (typeof JOINT_DOING)[number];

/** Sent by whoever is on a board while they look and touch, at most `JOINT_LIVE_MS` apart. */
export interface JointLive {
  page: string;
  /** Where the hand is, in page units; absent when it is lifted. */
  at?: readonly [x: number, y: number];
  doing: JointDoing;
  /** The line under the pen: its look once, and the points since the last message, `from` counting them. */
  line?: { id: string; from: number; points: number[]; look?: Omit<PaperStroke, 'points'> };
  /** A thing of one's own under the finger, where it is now. */
  held?: { id: string; x: number; y: number; size?: number; turn: number };
  /** A face for everyone on the board, seen for a moment and kept nowhere. */
  face?: RojReaction;
  /** Just opened it: everyone else answers with where they are. */
  hello?: true;
  /** Left it. */
  bye?: true;
}

export const JOINT_LIVE_MS = 200;
/** Points in one message at most; a hand draws a tenth of this between two. */
export const JOINT_LIVE_POINTS = 120;

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const isJointId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

const laidOf = (raw: unknown): LaidPhoto | null => {
  if (!isRecord(raw) || !isNum(raw.x) || !isNum(raw.y) || !isNum(raw.size) || !isNum(raw.turn)) return null;
  const [x, y, size] = [Math.round(raw.x), Math.round(raw.y), Math.round(raw.size)];
  const off = x < 0 || x > PAPER_W || y < 0 || y > PAPER_H;
  return off || size < PHOTO_SIZES[0] || size > PHOTO_SIZES[1] || Math.abs(raw.turn) > PHOTO_TURN_MAX ? null : { x, y, size, turn: Math.round(raw.turn * 10) / 10 || 0 };
};

/** Whether everything of a thing lies on its one sheet; a letter's own paper is longer. */
const onSheet = (what: JointWhat): boolean => {
  if (what.kind === 'line') return what.line.points.every((p, i) => i % 2 === 0 || p <= PAPER_H);
  return what.kind === 'photo' || (what.kind === 'note' ? what.note : what.sticker).y <= PAPER_H;
};

/** One thing as received, held to the same rules as on a letter. */
export function checkJointWhat(raw: unknown): { ok: true; value: JointWhat } | { ok: false; problem: DecorProblem } {
  const fail = (problem: DecorProblem) => ({ ok: false, problem }) as const;
  if (!isRecord(raw)) return fail('shape');
  if (raw.kind === 'photo') {
    const photo = laidOf(raw.photo);
    return photo && typeof raw.mediaKey === 'string' ? { ok: true, value: { kind: 'photo', photo, mediaKey: raw.mediaKey } } : fail('shape');
  }
  const on = raw.kind === 'line' ? { strokes: [raw.line] } : raw.kind === 'note' ? { notes: [raw.note] } : raw.kind === 'sticker' ? { stickers: [raw.sticker] } : null;
  if (!on) return fail('shape');
  const checked = checkLetterDecor({ paper: DEFAULT_PAPER, ...on }, { strokes: true, own: true });
  if (!checked.ok) return checked;
  const { strokes, notes, stickers = [] } = checked.value;
  const value: JointWhat = strokes[0] ? { kind: 'line', line: strokes[0] } : notes[0] ? { kind: 'note', note: notes[0] } : { kind: 'sticker', sticker: stickers[0]! };
  return onSheet(value) ? { ok: true, value } : fail('off-page');
}

type Laid = JointWhat & Pick<JointThing, 'n' | 'by'>;
const inOrderOf = <T extends Pick<JointThing, 'n'>>(things: readonly T[]): T[] => [...things].sort((a, b) => a.n - b.n);

/** Everyone who drew on these, in the order they began, which is the number their lines carry. */
export const handsOf = (things: readonly Laid[]): string[] => [...new Set(inOrderOf(things).flatMap((t) => (t.kind === 'line' ? [t.by] : [])))];

/**
 * The things of one page as its sheet carries them, in the order they were laid; `from` is the first of its photos' number
 * in the post, and `hands` everyone who drew on any of its pages.
 */
export function jointSheet(things: readonly Laid[], from = 0, hands: readonly string[] = handsOf(things)): { on: PaperPage; mediaKeys: string[] } {
  const inOrder = inOrderOf(things);
  const strokes = inOrder.flatMap((t): PaperStroke[] => {
    if (t.kind !== 'line') return [];
    const hand = hands.indexOf(t.by);
    return [hand > 0 ? { ...t.line, hand } : t.line];
  });
  const notes = inOrder.flatMap((t) => (t.kind === 'note' ? [t.note] : []));
  const stickers = inOrder.flatMap((t) => (t.kind === 'sticker' ? [t.sticker] : []));
  const laid = inOrder.flatMap((t) => (t.kind === 'photo' ? [t] : []));
  const photos = laid.map((t, i): PaperPhoto => ({ picture: from + i, ...t.photo }));
  return {
    on: { strokes, notes, ...(stickers.length > 0 ? { stickers } : {}), ...(photos.length > 0 ? { photos } : {}) },
    mediaKeys: laid.map((t) => t.mediaKey),
  };
}

/** A whole board as the post it becomes: its sheets without the empty ones, and its pictures in their order. */
export function bindJoint(paper: LetterPaper, pages: readonly Pick<JointPage, 'id'>[], things: readonly (Laid & Pick<JointThing, 'page'>)[]): { decor: LetterDecor; mediaKeys: string[] } {
  const mediaKeys: string[] = [];
  const sheets: PaperPage[] = [];
  const hands = handsOf(things);
  for (const { id } of pages) {
    const on = things.filter((t) => t.page === id);
    if (on.length === 0) continue;
    const sheet = jointSheet(on, mediaKeys.length, hands);
    sheets.push(sheet.on);
    mediaKeys.push(...sheet.mediaKeys);
  }
  const [first = { strokes: [], notes: [] }, ...rest] = sheets;
  return { decor: { paper, ...first, ...(rest.length > 0 ? { pages: rest } : {}) }, mediaKeys };
}

/** How much lies on a sheet, or on all of them. */
export type JointLoad = Record<'strokes' | 'points' | 'notes' | 'stickers' | 'photos', number>;
export const NO_LOAD: Readonly<JointLoad> = { strokes: 0, points: 0, notes: 0, stickers: 0, photos: 0 };

const LOADS: Readonly<Record<JointKind, keyof JointLoad>> = { line: 'strokes', note: 'notes', sticker: 'stickers', photo: 'photos' };

/** `load` with one more thing of this kind, or with one fewer (`by` -1). */
export const loadWith = (load: Readonly<JointLoad>, kind: JointKind, points = 0, by: 1 | -1 = 1): JointLoad => ({
  ...load,
  points: load.points + by * points,
  [LOADS[kind]]: load[LOADS[kind]] + by,
});

export const pointsOf = (what: JointWhat): number => (what.kind === 'line' ? what.line.points.length / 2 : 0);

export const jointLoad = (things: readonly JointWhat[]): JointLoad => things.reduce((load, t) => loadWith(load, t.kind, pointsOf(t)), { ...NO_LOAD });

/** What a sheet with this on it, on a board with that on all of it, has too much of; null while there is room. */
export function jointFull(sheet: Readonly<JointLoad>, all: Readonly<JointLoad>): DecorProblem | null {
  if (sheet.strokes > JOINT_SHEET.strokes || all.strokes > JOINT_ALL.strokes) return 'too-many-strokes';
  if (sheet.points > JOINT_SHEET.points || all.points > JOINT_ALL.points) return 'too-many-points';
  if (sheet.notes > JOINT_SHEET.notes) return 'too-many-notes';
  if (sheet.stickers > JOINT_SHEET.stickers) return 'too-many-stickers';
  return sheet.photos > PHOTOS_MAX || all.photos > JOINT_PHOTOS_MAX ? 'too-many-photos' : null;
}
