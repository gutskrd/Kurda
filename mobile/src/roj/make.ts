import {
  NO_LAYERS,
  ROJ_H,
  ROJ_STICKERS_MAX,
  ROJ_STICKER_SIZES,
  ROJ_TEXTS_MAX,
  ROJ_TEXT_SIZES,
  ROJ_W,
  type RojGround,
  type RojInk,
  type RojLayers,
  type RojSticker,
  type RojText,
  type RojWord,
  type StickerKind,
  type WordPictureId,
} from '@kurda/shared';

/**
 * What is laid over a Roj while it is made, as rules without a screen behind them: words, stickers and the day's word,
 * each with a place that a finger, two fingers or a screen reader's step can change. RojBoard.tsx moves them.
 */

export type Thing =
  | { key: number; kind: 'sticker'; at: RojSticker }
  | { key: number; kind: 'text'; at: RojText }
  | { key: number; kind: 'word'; at: RojWord };

/** Where a thing stands. The day's word keeps one size and stays upright. */
export interface Spot {
  x: number;
  y: number;
  size: number;
  turn: number;
}

/** A thing's centre stays this far inside the frame, so it can always be taken hold of again. */
const EDGE = 40;
/** A turn this close to upright, or to lying on its side, is meant to be. */
const NEARLY_STRAIGHT = 5;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

export const spotOf = (thing: Thing): Spot =>
  thing.kind === 'word' ? { x: thing.at.x, y: thing.at.y, size: 1, turn: 0 } : { x: thing.at.x, y: thing.at.y, size: thing.at.size, turn: thing.at.turn };

/** An angle within half a turn either way, straightened when it nearly is. */
export function settledTurn(turn: number): number {
  const short = ((((turn + 180) % 360) + 360) % 360) - 180;
  const straight = Math.round(short / 90) * 90;
  return Math.abs(short - straight) <= NEARLY_STRAIGHT ? straight : short;
}

/** The nearest spot to `spot` that `thing` may stand at. */
export function fitSpot(thing: Thing, spot: Spot): Spot {
  const [least, most] = thing.kind === 'text' ? ROJ_TEXT_SIZES : thing.kind === 'sticker' ? ROJ_STICKER_SIZES : [1, 1];
  return {
    x: clamp(spot.x, EDGE, ROJ_W - EDGE),
    y: clamp(spot.y, EDGE, ROJ_H - EDGE),
    size: clamp(spot.size, least, most),
    turn: thing.kind === 'word' ? 0 : settledTurn(spot.turn),
  };
}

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

/** Each new thing lands a little away from the last, so none hides another. */
const landing = (things: readonly Thing[]): { x: number; y: number } => {
  const n = things.length % 5;
  return { x: ROJ_W / 2 + (n - 2) * 34 * (things.length > 0 ? 1 : 0), y: ROJ_H * 0.46 + n * 74 };
};

export type NewText = Pick<RojText, 'text' | 'font' | 'ink' | 'plate'>;

export function withText(things: readonly Thing[], text: NewText): Thing[] {
  const place = things.length === 0 ? { x: ROJ_W / 2, y: ROJ_H * 0.46 } : { x: ROJ_W / 2, y: landing(things).y };
  return [...things, { key: nextKey(things), kind: 'text', at: { ...text, ...place, size: startSize(text.text), turn: 0 } }];
}

export function withSticker(things: readonly Thing[], kind: StickerKind): Thing[] {
  return [...things, { key: nextKey(things), kind: 'sticker', at: { kind, ...landing(things), size: 280, turn: 0 } }];
}

/** The day's word stands low and to one side, clear of a Rûbirû's small picture and of a face in the middle. */
export function withWord(things: readonly Thing[], id: WordPictureId): Thing[] {
  return [...things.filter((t) => t.kind !== 'word'), { key: nextKey(things), kind: 'word', at: { id, x: 790, y: 1380 } }];
}

/** The things as they are kept, in the order they are drawn: stickers, then texts, then the day's word over both. */
export function layersOf(things: readonly Thing[]): RojLayers {
  const layers: RojLayers = { ...NO_LAYERS, texts: [], stickers: [] };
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
