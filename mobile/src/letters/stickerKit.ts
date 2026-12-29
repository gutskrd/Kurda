import { PICTURE_W, STICKER_SIZES, STICKER_TURN_MAX, peeksFrom, stickerSize, stickerSpot, stickersOnPictures, type AnySticker, type LetterDecor, type PaperSticker } from '@kurda/shared';

/**
 * The phone's arithmetic for stickers (shared letter-paper.ts defines them and their limits): where a new one lands,
 * keeping one whole and on its sheet or picture, a screen reader's steps, how a picture's own units map onto the box it
 * is shown in, and which picture each sticker of a post is on. Pure, so tests call it directly; StickerBoard.tsx wires
 * it to touches.
 */

/** A sticker with a stable key, so the same sticker stays under a finger while others come and go. */
export interface Stuck {
  key: number;
  sticker: PaperSticker;
}

/** Stickers as a board holds them, keyed by their place. */
export const stuckFrom = (stickers: readonly PaperSticker[] = []): Stuck[] => stickers.map((sticker, key) => ({ key, sticker }));

/** The stickers as they are kept and sent. */
export const keptStickers = (stuck: readonly Stuck[]): PaperSticker[] => stuck.map((s) => s.sticker);

/** A key past every key in use. */
export const nextStickerKey = (stuck: readonly Stuck[]): number => stuck.reduce((next, s) => Math.max(next, s.key + 1), 0);

/** What a sticker lies on, in that surface's own units: a sheet (PAPER_W across) or a picture (PICTURE_W across). */
export interface StickerArea {
  width: number;
  height: number;
}

/** How an area's units land on a box on screen: points per unit, and where the area's corner is. */
export interface StickerFrame {
  scale: number;
  left: number;
  top: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const roundTurn = (turn: number): number => Math.round(turn * 10) / 10 || 0;

/** A sticker kept to its limits and its surface: its centre on the area, its size and turn within bounds, whole units. */
export function fitSticker(s: PaperSticker, area: StickerArea): PaperSticker {
  return {
    kind: s.kind,
    x: Math.round(clamp(s.x, 0, area.width)),
    y: Math.round(clamp(s.y, 0, area.height)),
    size: Math.round(clamp(s.size, STICKER_SIZES[0], STICKER_SIZES[1])),
    turn: roundTurn(clamp(s.turn, -STICKER_TURN_MAX, STICKER_TURN_MAX)),
  };
}

/** The empty part of a sheet in sight, under its words, and the stickers already on the sheet. */
export interface FreeRoom {
  top: number;
  bottom: number;
  stuck: readonly PaperSticker[];
}

/** How far apart two stickers' middles lie, as a share of both sizes: clear of each other, then as close as neither hides the other. */
const APART = [0.55, 0.48, 0.42];

/** Under the words a sticker may reach out of sight by this share of its size rather than cover them. */
const OUT_OF_SIGHT = 0.3;

/** The spot nearest the middle of the free room where a sticker covers neither words nor another sticker, if there is one. */
function clearSpot(size: number, area: StickerArea, { stuck, ...room }: FreeRoom): { x: number; y: number } | null {
  const [top, seen] = [Math.ceil(room.top), Math.floor(room.bottom)];
  const bottom = seen - top >= size * (1 - OUT_OF_SIGHT) ? Math.min(Math.max(seen, top + size), area.height) : seen;
  const middle = { x: area.width / 2, y: (top + bottom) / 2 };
  // From the middle out to every edge in steps of about a quarter of the sticker.
  const [side, up] = [(area.width - size) / 2, (bottom - top - size) / 2];
  if (side < 0 || up < 0) return null;
  const [across, down] = [Math.ceil(side / (size / 4)), Math.ceil(up / (size / 4))];
  const spots: { x: number; y: number; far: number }[] = [];
  for (let j = -down; j <= down; j += 1) {
    for (let i = -across; i <= across; i += 1) {
      const [dx, dy] = [across && (i / across) * side, down && (j / down) * up];
      spots.push({ x: middle.x + dx, y: middle.y + dy, far: Math.hypot(dx, dy) });
    }
  }
  spots.sort((a, b) => a.far - b.far);
  for (const apart of APART) {
    const spot = spots.find(({ x, y }) => stuck.every((s) => Math.hypot(s.x - x, s.y - y) >= (s.size + size) * apart));
    if (spot) return spot;
  }
  return null;
}

/**
 * A new sticker, in the `free` room while that has a place for it; otherwise near `centre`, the `count`th on this
 * surface, where the shared spiral puts it (letter-paper.ts `stickerSpot`). One that looks round a corner lands on the
 * edge it looks in from.
 */
export function placeSticker(kind: AnySticker, centre: { x: number; y: number }, area: StickerArea, count: number, free?: FreeRoom): PaperSticker {
  const size = stickerSize(kind);
  const { turn, ...near } = stickerSpot(centre, area, count, size);
  const { x, y } = (free && clearSpot(size, area, free)) ?? near;
  const from = peeksFrom(kind);
  if (!from) return fitSticker({ kind, x, y, size, turn }, area);
  const at = from === 'bottom' ? { x, y: area.height - size / 2 } : { x: from === 'left' ? size / 2 : area.width - size / 2, y };
  return fitSticker({ kind, ...at, size, turn: 0 }, area);
}

/** A screen reader's steps, each one action. */
export type StickerStep = 'up' | 'down' | 'left' | 'right' | 'bigger' | 'smaller' | 'turnLeft' | 'turnRight';
export const STICKER_STEPS: readonly StickerStep[] = ['up', 'down', 'left', 'right', 'bigger', 'smaller', 'turnLeft', 'turnRight'];

/** How far one step moves, grows and turns a sticker: a note's nudge across, a quarter bigger, a twelfth of a turn. */
const MOVE_STEP = 60;
const GROW_STEP = 1.25;
const TURN_STEP = 15;

/** A sticker one step on, within its limits. */
export function stepSticker(s: PaperSticker, step: StickerStep, area: StickerArea): PaperSticker {
  const next = { ...s };
  if (step === 'up') next.y -= MOVE_STEP;
  if (step === 'down') next.y += MOVE_STEP;
  if (step === 'left') next.x -= MOVE_STEP;
  if (step === 'right') next.x += MOVE_STEP;
  if (step === 'bigger') next.size *= GROW_STEP;
  if (step === 'smaller') next.size /= GROW_STEP;
  if (step === 'turnLeft') next.turn -= TURN_STEP;
  if (step === 'turnRight') next.turn += TURN_STEP;
  return fitSticker(next, area);
}

/** Whether a step would change anything, so a screen reader is not offered one that cannot. */
export function canStep(s: PaperSticker, step: StickerStep, area: StickerArea): boolean {
  const next = stepSticker(s, step, area);
  return next.x !== s.x || next.y !== s.y || next.size !== s.size || next.turn !== s.turn;
}

/** A picture's height in its own units for its shape (width over height); a sticker reaches no lower than 1 : 4. */
export function pictureArea(aspect: number | null | undefined): StickerArea {
  const shape = aspect && Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  return { width: PICTURE_W, height: Math.min(PICTURE_W * 4, Math.round(PICTURE_W / shape)) };
}

/**
 * Where a picture's own units land in a box it is shown in, fitted whole (`contain`) or filling it (`cover`), centred
 * either way, as an image's resize mode places it; its stickers go through the same frame, so they crop as it crops.
 */
export function pictureFrame(box: { width: number; height: number }, aspect: number | null | undefined, fit: 'contain' | 'cover'): StickerFrame {
  const shape = aspect && Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const tall = PICTURE_W / shape;
  const across = box.width / PICTURE_W;
  const down = box.height / tall;
  const scale = fit === 'cover' ? Math.max(across, down) : Math.min(across, down);
  return { scale, left: (box.width - PICTURE_W * scale) / 2, top: (box.height - tall * scale) / 2 };
}

/**
 * The middle of the part of a sheet in sight, in page units: `top` and `height` are the sheet's on screen, `seen` the
 * screen's height. Off screen, or not measured, it is the middle of the sheet's first screenful; a screen of unknown
 * height is taken to show the whole sheet.
 */
export function middleInSight(top: number, height: number, seen: number, scale: number, area: StickerArea): { x: number; y: number } {
  const { from, to } = partInSight(top, height, seen);
  return { x: area.width / 2, y: clamp((from + to) / 2 / (scale || 1), 0, area.height) };
}

function partInSight(top: number, height: number, seen: number): { from: number; to: number } {
  const screen = seen > 0 ? seen : height;
  const from = clamp(-top, 0, height);
  const to = clamp(screen - top, 0, height);
  return to > from ? { from, to } : { from: 0, to: Math.min(height, screen) };
}

/** The bar with the main button covers this much of the screen's foot. */
const FOOT_BAR = 96;
/** Kept free under the last line of the words, in page units. */
const UNDER_WORDS = 20;

/** The part of a sheet in sight, measured as for `middleInSight`, that lies under its words: they end at `words`, in page units. */
export function freeInSight(top: number, height: number, seen: number, scale: number, area: StickerArea, words: number): { top: number; bottom: number } {
  const { from, to } = partInSight(top, height, seen > FOOT_BAR ? seen - FOOT_BAR : seen);
  const s = scale || 1;
  return { top: Math.max(from / s, words && words + UNDER_WORDS), bottom: Math.min(to / s, area.height) };
}

// ── which picture each sticker is on

/** The stickers on the paper itself. */
export const paperStickers = (stickers: readonly PaperSticker[] | undefined): PaperSticker[] => (stickers ?? []).filter((s) => s.on === undefined);

/** The stickers on picture `on`, as that picture holds them (without saying which it is). */
export function stickersOn(stickers: readonly PaperSticker[] | undefined, on: number): PaperSticker[] {
  return (stickers ?? []).filter((s) => s.on === on).map(({ kind, x, y, size, turn }) => ({ kind, x, y, size, turn }));
}

/** Each picture's stickers, marked with the picture's place in the post. */
export function numberedStickers(pictures: readonly { stickers?: readonly PaperSticker[] }[]): PaperSticker[] {
  return pictures.flatMap((p, on) => (p.stickers ?? []).map(({ kind, x, y, size, turn }) => ({ kind, x, y, size, turn, on })));
}

/**
 * Stickers once some pictures are left out or reordered: `kept` gives, for each picture now shown, its place before.
 * A sticker on a picture no longer there goes with it; those on the paper stay.
 */
export function renumberStickers(stickers: readonly PaperSticker[] | undefined, kept: readonly number[]): PaperSticker[] {
  return (stickers ?? []).flatMap((s) => {
    if (s.on === undefined) return [s];
    const at = kept.indexOf(s.on);
    return at < 0 ? [] : [{ ...s, on: at }];
  });
}

/** A decor carrying `stickers` on its first page, which are left out altogether when there are none. */
export function decorWithStickers({ stickers: _before, sides, pages, ...rest }: LetterDecor, stickers: readonly PaperSticker[]): LetterDecor {
  return { ...rest, ...(stickers.length > 0 ? { stickers: [...stickers] } : {}), ...(sides ? { sides } : {}), ...(pages?.length ? { pages } : {}) };
}

/** Each picture with the stickers on it, by its place in the post. */
export function withStickers<T extends object>(pictures: readonly T[], decor: Pick<LetterDecor, 'stickers' | 'pages'> | null | undefined): (T & { stickers?: PaperSticker[] })[] {
  const stuck = stickersOnPictures(decor);
  return pictures.map((p, i) => {
    const on = stickersOn(stuck, i);
    return on.length > 0 ? { ...p, stickers: on } : p;
  });
}
