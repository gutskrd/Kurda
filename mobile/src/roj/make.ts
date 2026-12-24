import {
  NO_LAYERS,
  ROJ_CORNERS,
  ROJ_GROUND_INK,
  ROJ_H,
  ROJ_PAGE_MAX,
  ROJ_STICKERS_MAX,
  ROJ_STICKER_SIZES,
  ROJ_TEXTS_MAX,
  ROJ_TEXT_MAX,
  ROJ_TEXT_SIZES,
  ROJ_W,
  cleanPageText,
  type RojCorner,
  type RojGround,
  type RojInk,
  type RojLayers,
  type RojPage,
  type RojSticker,
  type RojText,
  type RojWord,
  type StickerKind,
  type WordPictureId,
  type RojKind,
} from '@kurda/shared';
import { rested, type Limits, type Pose } from '../theme/holding';
import { SMALL, smallAt } from './stage';

/** Whether a Roj is painted by the app itself, so nothing of it has to load. */
export const isPainted = (kind: RojKind): boolean => kind === 'words' || kind === 'card';

/**
 * What is laid over a Roj while it is made, as rules without a screen behind them: words, stickers and the day's word,
 * each with a place that a finger, two fingers or a screen reader's step can change. RojBoard.tsx moves them.
 */

export type Thing =
  | { key: number; kind: 'sticker'; at: RojSticker }
  | { key: number; kind: 'text'; at: RojText }
  | { key: number; kind: 'word'; at: RojWord };

/** Where a thing stands. The day's word keeps one size and stays upright. */
export type Spot = Pose;

/** A thing's centre stays this far inside the frame, so it can always be taken hold of again. */
const EDGE = 40;

export const spotOf = (thing: Thing): Spot =>
  thing.kind === 'word' ? { x: thing.at.x, y: thing.at.y, size: 1, turn: 0 } : { x: thing.at.x, y: thing.at.y, size: thing.at.size, turn: thing.at.turn };

/** How far a thing of one kind may go: its size within its kind's, and all the way round unless it is the day's word. */
export function limitsOf(kind: Thing['kind']): Limits {
  const size = kind === 'text' ? ROJ_TEXT_SIZES : kind === 'sticker' ? ROJ_STICKER_SIZES : ([1, 1] as const);
  return { x: [EDGE, ROJ_W - EDGE], y: [EDGE, ROJ_H - EDGE], size, turn: kind === 'word' ? [0, 0] : null };
}

/** The nearest spot to `spot` that `thing` may stand at. */
export const fitSpot = (thing: Thing, spot: Spot): Spot => rested(spot, limitsOf(thing.kind));

export function moved(thing: Thing, spot: Spot): Thing {
  const { x, y, size, turn } = fitSpot(thing, spot);
  if (thing.kind === 'word') return { ...thing, at: { ...thing.at, x, y } };
  if (thing.kind === 'text') return { ...thing, at: { ...thing.at, x, y, size, turn } };
  return { ...thing, at: { ...thing.at, x, y, size, turn } };
}

/** The steps a screen reader moves a thing by. */
export const STEPS = ['up', 'down', 'left', 'right', 'bigger', 'smaller', 'turnLeft', 'turnRight'] as const;
export type Step = (typeof STEPS)[number];

const STEP_BY = 80;
const STEP_TURN = 15;
const STEP_SIZE = 1.2;

export function steppedSpot(spot: Spot, step: Step): Spot {
  switch (step) {
    case 'up':
      return { ...spot, y: spot.y - STEP_BY };
    case 'down':
      return { ...spot, y: spot.y + STEP_BY };
    case 'left':
      return { ...spot, x: spot.x - STEP_BY };
    case 'right':
      return { ...spot, x: spot.x + STEP_BY };
    case 'bigger':
      return { ...spot, size: spot.size * STEP_SIZE };
    case 'smaller':
      return { ...spot, size: spot.size / STEP_SIZE };
    case 'turnLeft':
      return { ...spot, turn: spot.turn - STEP_TURN };
    case 'turnRight':
      return { ...spot, turn: spot.turn + STEP_TURN };
  }
}

/** The steps that would change anything for this thing where it stands. */
export function stepsFor(thing: Thing): Step[] {
  const from = spotOf(thing);
  return STEPS.filter((step) => {
    const to = fitSpot(thing, steppedSpot(from, step));
    return Math.abs(to.x - from.x) + Math.abs(to.y - from.y) + Math.abs(to.size - from.size) + Math.abs(to.turn - from.turn) > 0.5;
  });
}

/** Whether one more of its kind has room. */
export function roomFor(things: readonly Thing[], kind: Thing['kind']): boolean {
  const count = things.filter((t) => t.kind === kind).length;
  return count < (kind === 'text' ? ROJ_TEXTS_MAX : kind === 'sticker' ? ROJ_STICKERS_MAX : 1);
}

/** How large a text starts: a few words fill the width, a long one still fits the frame. */
export function startSize(text: string): number {
  const longest = Math.max(...text.split('\n').map((line) => line.length));
  if (text.length <= 24 && longest <= 12) return 130;
  if (text.length <= 60) return 96;
  return text.length <= 120 ? 76 : 62;
}

const nextKey = (things: readonly Thing[]): number => things.reduce((most, t) => Math.max(most, t.key), 0) + 1;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The width a text's lines wrap at: the frame's at the size it starts in, and with its size after that, so its lines break in the same places however large two fingers make it. */
export const textWidth = ({ text, size }: Pick<RojText, 'text' | 'size'>): number => (ROJ_W * 0.94 * size) / startSize(text);

/** About the room a text takes: its longest line and all its lines, wrapped where they are too wide. */
function textRoom({ text, size }: Pick<RojText, 'text' | 'size'>): { w: number; h: number } {
  const letters = size * 0.56;
  const most = textWidth({ text, size });
  const lines = text.split('\n').map((line) => line.length * letters);
  return { w: Math.min(most, Math.max(...lines)), h: lines.reduce((sum, w) => sum + Math.max(1, Math.ceil(w / most)), 0) * size * 1.25 };
}

const WORD_ROOM = { w: 300, h: 300 };

function boxOf(thing: Thing): Box {
  const room = thing.kind === 'text' ? textRoom(thing.at) : thing.kind === 'word' ? WORD_ROOM : { w: thing.at.size, h: thing.at.size };
  return { x: thing.at.x, y: thing.at.y, ...room };
}

const shared = (a: Box, b: Box): number =>
  Math.max(0, (a.w + b.w) / 2 - Math.abs(a.x - b.x)) * Math.max(0, (a.h + b.h) / 2 - Math.abs(a.y - b.y));

function smallBox(corner: RojCorner): Box {
  const { x, y } = smallAt(corner);
  return { x: x + SMALL.width / 2, y: y + SMALL.height / 2, w: SMALL.width, h: SMALL.height };
}

const MIDDLE = { x: ROJ_W / 2, y: ROJ_H * 0.46 };

/**
 * The free place nearest `from` for something `room` large, clear of the things already there and of the small side in
 * `corner`; when it is crowded, the place that covers least.
 */
function freePlace(things: readonly Thing[], corner: RojCorner | null, room: { w: number; h: number }, from: { x: number; y: number } = MIDDLE): { x: number; y: number } {
  const taken = things.map(boxOf);
  if (corner) taken.push(smallBox(corner));
  const columns = room.w > ROJ_W * 0.6 ? [ROJ_W / 2] : [ROJ_W / 2, 230, 770];
  const places = [from, ...columns.flatMap((x) => Array.from({ length: 13 }, (_, i) => ({ x, y: 340 + i * 90 })))];
  const near = (p: { x: number; y: number }): number => Math.hypot(p.x - from.x, p.y - from.y);
  const covers = (p: { x: number; y: number }): number => taken.reduce((sum, box) => sum + shared({ ...p, ...room }, box), 0);
  return places.map((p) => ({ p, covers: covers(p), near: near(p) })).sort((a, b) => a.covers - b.covers || a.near - b.near)[0]!.p;
}

export type NewText = Pick<RojText, 'text' | 'font' | 'ink' | 'plate'>;

/** `corner` is where the small side of two stands, which new things land clear of; null without one. */
export function withText(things: readonly Thing[], text: NewText, corner: RojCorner | null = null): Thing[] {
  const size = startSize(text.text);
  return [...things, { key: nextKey(things), kind: 'text', at: { ...text, ...freePlace(things, corner, textRoom({ text: text.text, size })), size, turn: 0 } }];
}

const STICKER = 280;

export function withSticker(things: readonly Thing[], kind: StickerKind, corner: RojCorner | null = null): Thing[] {
  return [...things, { key: nextKey(things), kind: 'sticker', at: { kind, ...freePlace(things, corner, { w: STICKER, h: STICKER }), size: STICKER, turn: 0 } }];
}

/** The day's word stands low and to one side, clear of a face in the middle, where there is room for it there. */
export function withWord(things: readonly Thing[], id: WordPictureId, corner: RojCorner | null = null): Thing[] {
  const others = things.filter((t) => t.kind !== 'word');
  return [...others, { key: nextKey(things), kind: 'word', at: { id, ...freePlace(others, corner, WORD_ROOM, { x: 790, y: 1380 }) } }];
}

/** This much of the small side under the day's word is too much: both are tapped, so neither may cover the other. */
const COVERED = 0.1;

const wordOver = (things: readonly Thing[], corner: RojCorner): boolean =>
  things.some((t) => t.kind === 'word' && shared(boxOf(t), smallBox(corner)) > SMALL.width * SMALL.height * COVERED);

/** The corners the small side may not be dragged to, since the day's word lies there to be heard. */
export const shutCorners = ({ word }: Pick<RojLayers, 'word'>): RojCorner[] => (word ? ROJ_CORNERS.filter((corner) => wordOver([{ key: 0, kind: 'word', at: word }], corner)) : []);

/** The corner the small side stands in once the day's word was let go: its own, or the nearest one left free. */
export function freeCorner(things: readonly Thing[], corner: RojCorner): RojCorner {
  if (!wordOver(things, corner)) return corner;
  const from = smallAt(corner);
  const far = (to: RojCorner): number => Math.hypot(smallAt(to).x - from.x, smallAt(to).y - from.y);
  return ROJ_CORNERS.filter((to) => !wordOver(things, to)).sort((a, b) => far(a) - far(b))[0] ?? corner;
}

/** The things once the small side stands in `corner`: the day's word makes way for it. */
export function clearOf(things: readonly Thing[], corner: RojCorner): Thing[] {
  if (!wordOver(things, corner)) return [...things];
  const others = things.filter((t) => t.kind !== 'word');
  return things.map((t) => (t.kind === 'word' ? { ...t, at: { ...t.at, ...freePlace(others, corner, WORD_ROOM, t.at) } } : t));
}

/**
 * The things as they are kept, in the order they are drawn: stickers, then texts, then the day's word over both; the
 * `corner` the small side of two stands in, where it is not the first one; and the `page` that is a photo's other side.
 */
export function layersOf(things: readonly Thing[], corner?: RojCorner, page?: RojPage | null): RojLayers {
  const layers: RojLayers = { ...NO_LAYERS, texts: [], stickers: [], ...(corner && corner !== ROJ_CORNERS[0] ? { corner } : {}), ...(page ? { page } : {}) };
  for (const thing of things) {
    if (thing.kind === 'text') layers.texts.push(thing.at);
    else if (thing.kind === 'sticker') layers.stickers.push(thing.at);
    else layers.word = thing.at;
  }
  return layers;
}

/** The things in the order they are drawn. */
export const drawOrder = (things: readonly Thing[]): Thing[] => {
  const level = { sticker: 0, text: 1, word: 2 } as const;
  return things.map((thing, i) => ({ thing, i })).sort((a, b) => level[a.thing.kind] - level[b.thing.kind] || a.i - b.i).map(({ thing }) => thing);
};

/** The one just touched comes to the front of its kind. */
export function raised(things: readonly Thing[], key: number): Thing[] {
  const thing = things.find((t) => t.key === key);
  return thing && things[things.length - 1] !== thing ? [...things.filter((t) => t.key !== key), thing] : [...things];
}

/** The ground words start on, by the hour: first light, the open day, the evening's glass of tea, the night. */
export function groundFor(hour: number): RojGround {
  if (hour >= 5 && hour < 10) return 'dawn';
  if (hour >= 10 && hour < 17) return 'meadow';
  return hour >= 17 && hour < 21 ? 'tea' : 'night';
}

/** The things on another ground: letters in the old ground's plain ink take the new one's, so they still read. */
export function onGround(things: readonly Thing[], was: RojInk, now: RojInk): Thing[] {
  return things.map((t) => (t.kind === 'text' && !t.at.plate && t.at.ink === was ? { ...t, at: { ...t.at, ink: now } } : t));
}

/** Words changed after they were placed: where they stand, in the size they were given or the one that suits the new length. */
export function rewritten(at: RojText, to: NewText): RojText {
  return { ...at, ...to, size: at.size === startSize(at.text) ? startSize(to.text) : at.size };
}

/** The page's other way round: large first where it was small, small where it was large. */
export const traded = ({ first, ...page }: RojPage): RojPage => (first ? page : { ...page, first: true });

const textsOf = (things: readonly Thing[]): (Thing & { kind: 'text' })[] => things.filter((t) => t.kind === 'text');

/** The words on a ground of their own as one page, read from the top down, for the photo that comes beside them; null without any, or with more than a page holds. */
export function pageOf(things: readonly Thing[], ground: RojGround): RojPage | null {
  const texts = textsOf(things).sort((a, b) => a.at.y - b.at.y);
  const text = cleanPageText(texts.map((t) => t.at.text).join('\n'));
  return text === '' || [...text].length > ROJ_PAGE_MAX ? null : { text, ground, font: texts[0]!.at.font, first: true };
}

/** A page's words as pieces no longer than a text may be, each ending at a line's end or between two words. */
function piecesOf(text: string): string[] {
  if (text.length <= ROJ_TEXT_MAX) return [text];
  const part = text.slice(0, ROJ_TEXT_MAX);
  const at = Math.max(part.lastIndexOf('\n'), part.lastIndexOf(' '));
  const end = at > 0 ? at : ROJ_TEXT_MAX;
  return [text.slice(0, end), ...piecesOf(text.slice(end).trim())];
}

/** The way back: a page's words laid on its ground, as they lay there before (`were`) or as texts of their own. */
export function withPage(things: readonly Thing[], page: RojPage, were: readonly Thing[]): Thing[] {
  if (pageOf(were, page.ground)?.text === page.text) {
    const from = nextKey(things);
    return [...things, ...textsOf(were).map((t, i) => ({ ...t, key: from + i }))];
  }
  const ink = ROJ_GROUND_INK[page.ground] === 'white' ? 'white' : 'black';
  return piecesOf(page.text).reduce<Thing[]>((all, text) => withText(all, { text, font: page.font, ink, plate: false }), [...things]);
}
