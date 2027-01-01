import {
  DRAW_TOOLS,
  PAPER_H,
  PAPER_W,
  STROKE_WIDTHS,
  pointsKept,
  pressAt,
  pressMark,
  tidied,
  type DrawTool,
  type Paint,
  type PaperStroke,
} from '@kurda/shared';

/**
 * The arithmetic of drawing on a sheet: the tools and their sizes, how a finger's path becomes a line, where the sheet lies
 * on the screen while it is zoomed, and the drawing's undo and redo. What the phone's own thread runs while a finger draws is
 * marked for it (useHand.ts). Lines are in page units (shared letter-paper.ts), fingers in points.
 */

/** What a hand can hold: a drawing tool, the bucket or the eraser. */
export type HandTool = DrawTool | 'bucket' | 'eraser';
export const HAND_TOOLS: readonly HandTool[] = [...DRAW_TOOLS, 'bucket', 'eraser'];

/** Each tool's thinnest and widest line within what the server takes, and the share between them it starts at. */
const SIZES: Readonly<Record<Exclude<HandTool, 'bucket'>, readonly [least: number, most: number, start: number]>> = {
  pen: [2.5, 24, 0.36],
  pencil: [2.5, 14, 0.4],
  crayon: [9, 70, 0.45],
  marker: [8, 60, 0.45],
  brush: [10, 90, 0.42],
  watercolour: [20, 120, 0.5],
  eraser: [10, 150, 0.45],
};
export type Sizes = Readonly<Record<Exclude<HandTool, 'bucket'>, number>>;
export const START_SIZES = Object.fromEntries(Object.entries(SIZES).map(([tool, [, , start]]) => [tool, start])) as Sizes;

/** A tool's width at a share of its range: each step of the share grows it as much as the last, as the eye reads sizes. */
export function widthAt(tool: Exclude<HandTool, 'bucket'>, share: number): number {
  const [least, most] = SIZES[tool];
  const [min, max] = STROKE_WIDTHS[tool];
  return Math.max(min, Math.min(max, Math.round(least * (most / least) ** Math.max(0, Math.min(1, share)))));
}

/** What a finger draws with. */
export interface Pen {
  tool: DrawTool | 'eraser';
  color: Paint;
  width: number;
}

// ── a line under a finger

/** A line in progress: its points in page units, and for a brush how hard each was pressed. */
export interface Line {
  tool: Pen['tool'];
  width: number;
  points: number[];
  press?: string;
  /** Where the hand is once its shaking is taken out. */
  x: number;
  y: number;
  /** Where it was last felt and when, and which way and how fast it goes. */
  feltX: number;
  feltY: number;
  toX: number;
  toY: number;
  speed: number;
  at: number;
  /** The most points it may have. */
  most: number;
}

/**
 * How closely the line follows the hand: a slow hand's shaking is held back, a quick one is followed at once. The share of
 * the way taken grows with the speed, in points a second.
 */
const CALM = { least: 2.2, quick: 0.1 };
/** The speeds between which a brush goes from its whole width to its thinnest, and how thin that is. */
const QUICK = { from: 260, to: 2100, thin: 0.42 };
/** Two points of a line are never closer than this on the screen. */
const STEP = 1.6;
/** Points a brush takes to come down on the paper. */
const LANDS = 5;

const onPage = (x: number, y: number, length: number): [number, number] => {
  'worklet';
  return [Math.max(0, Math.min(PAPER_W, x)), Math.max(0, Math.min(length, y))];
};

/** A line begun at a place on a sheet, at a time in milliseconds, that may have `most` points. */
export function beginLine({ tool, width }: Pick<Pen, 'tool' | 'width'>, x: number, y: number, length: number, at: number, most: number): Line {
  'worklet';
  const [px, py] = onPage(x, y, length);
  return { tool, width, points: [px, py], ...(tool === 'brush' ? { press: pressMark(0.62) } : {}), x, y, feltX: x, feltY: y, toX: 0, toY: 0, speed: 0, at, most };
}

/** Takes the line on to (x, y), once that is far enough for a point of its own. */
function take(line: Line, x: number, y: number, length: number, step: number): boolean {
  'worklet';
  const p = line.points;
  const count = p.length / 2;
  if (count >= line.most) return false;
  const [px, py] = onPage(x, y, length);
  if (Math.hypot(px - p[p.length - 2]!, py - p[p.length - 1]!) < step) return false;
  p.push(px, py);
  if (line.press !== undefined) {
    const quick = Math.max(0, Math.min(1, (line.speed - QUICK.from) / (QUICK.to - QUICK.from)));
    const wanted = (1 - (1 - QUICK.thin) * quick) * Math.min(1, 0.62 + (0.38 * count) / LANDS);
    const before = pressAt(line.press, count - 1);
    // A brush swells and thins gently: never by more than this from one point to the next.
    line.press += pressMark(before + Math.max(-0.07, Math.min(0.07, wanted - before)));
  }
  return true;
}

/** Follows the finger to (x, y), `scale` points to a page unit; returns whether the line grew. */
export function followTo(line: Line, x: number, y: number, length: number, scale: number, at: number): boolean {
  'worklet';
  const passed = Math.max(1, at - line.at) / 1000;
  const [dx, dy] = [((x - line.feltX) * scale) / passed, ((y - line.feltY) * scale) / passed];
  line.feltX = x;
  line.feltY = y;
  const share = Math.min(1, passed / 0.05);
  line.toX += (dx - line.toX) * share;
  line.toY += (dy - line.toY) * share;
  // Shaking goes to and fro and gets nowhere, so what counts is how fast the hand gets on.
  line.speed += (Math.max(Math.hypot(line.toX, line.toY), Math.hypot(dx, dy) / 2) - line.speed) * share;
  const pull = 1 - Math.exp(-2 * Math.PI * (CALM.least + CALM.quick * line.speed) * passed);
  line.x += (x - line.x) * pull;
  line.y += (y - line.y) * pull;
  line.at = at;
  return take(line, line.x, line.y, length, STEP / scale);
}

/** Lets the line go: it ends where the finger lifted, and a brush flicked away ends in a point. */
export function endLine(line: Line, x: number, y: number, length: number, scale: number): void {
  'worklet';
  const p = line.points;
  if (!take(line, x, y, length, STEP / scale) && p.length > 2) {
    const [px, py] = onPage(x, y, length);
    p[p.length - 2] = px;
    p[p.length - 1] = py;
  }
  if (line.press === undefined || line.speed < QUICK.from * 1.6) return;
  const flick = Math.min(12, Math.floor(line.press.length / 2));
  const kept = line.press.length - flick;
  let tail = '';
  for (let i = 0; i < flick; i++) tail += pressMark(pressAt(line.press, kept + i) * (1 - (0.8 * (i + 1)) / flick));
  line.press = line.press.slice(0, kept) + tail;
}

/** How far a line has gone, in points on the screen. */
export function goneBy(line: Line, scale: number): number {
  'worklet';
  const p = line.points;
  let far = 0;
  for (let i = 2; i < p.length; i += 2) far = Math.max(far, Math.hypot(p[i]! - p[0]!, p[i + 1]! - p[1]!));
  return far * scale;
}

const tenth = (v: number): number => Math.round(v * 10) / 10;

/** A finished line as it is kept: no more points than draw it again, the finer the closer it was drawn. */
export function strokeOf(line: Pick<Line, 'points' | 'press'>, pen: Pen, scale: number): PaperStroke {
  const { points, press } = line;
  const fine = { minStep: Math.min(3, 0.9 / scale), tolerance: Math.min(1, 0.35 / scale) };
  const kept = press === undefined ? pointsKept(points, fine) : withPress(pointsKept(points, fine), press);
  const at = kept.length > 1 ? kept : [0, 0];
  return {
    tool: pen.tool,
    color: pen.color,
    width: pen.width,
    points: at.flatMap((i) => [tenth(points[i * 2]!), tenth(points[i * 2 + 1]!)]),
    ...(press === undefined ? {} : { press: at.map((i) => press[i]).join('') }),
  };
}

/** The points a brush's line needs besides, so that it swells and thins where it did. */
function withPress(kept: readonly number[], press: string): number[] {
  const all: number[] = [];
  const between = (a: number, b: number): void => {
    let [far, at] = [2.2, -1];
    for (let i = a + 1; i < b; i++) {
      const straight = press.charCodeAt(a) + ((press.charCodeAt(b) - press.charCodeAt(a)) * (i - a)) / (b - a);
      const off = Math.abs(press.charCodeAt(i) - straight);
      if (off > far) [far, at] = [off, i];
    }
    if (at < 0) return;
    between(a, at);
    all.push(at);
    between(at, b);
  };
  kept.forEach((i, k) => {
    if (k > 0) between(kept[k - 1]!, i);
    all.push(i);
  });
  return all;
}

// ── where the sheet lies

/** The room the sheet is shown in, in points. */
export interface Stage {
  width: number;
  height: number;
}
/** How many times larger than whole the sheet is, and where its top left corner lies on the stage. */
export interface View {
  zoom: number;
  x: number;
  y: number;
}
export const ZOOM_MOST = 6;

/** Points to a page unit with the sheet whole on the stage; a letter of two pages is as wide as the stage instead. */
export function wholeScale({ width, height }: Stage, length: number): number {
  const across = width / PAPER_W;
  return length > PAPER_H * 1.2 ? across : Math.min(across, height / length);
}

/** The sheet held on the stage: in the middle where it is smaller, and never away from an edge where it is larger. */
export function heldIn({ zoom, x, y }: View, stage: Stage, scale: number, length: number): View {
  'worklet';
  const [wide, tall] = [PAPER_W * scale * zoom, length * scale * zoom];
  const held = (at: number, size: number, room: number): number => (size <= room ? (room - size) / 2 : Math.max(room - size, Math.min(0, at)));
  return { zoom, x: held(x, wide, stage.width), y: held(y, tall, stage.height) };
}

/** Two fingers as one: the middle between them, and how far apart they are. */
export interface Grip {
  x: number;
  y: number;
  apart: number;
}
/** The view with what was under two fingers still under them. */
export function gripped(from: View, was: Grip, now: Grip): View {
  'worklet';
  const zoom = Math.max(1, Math.min(ZOOM_MOST, (from.zoom * Math.max(20, now.apart)) / Math.max(20, was.apart)));
  const by = zoom / from.zoom;
  return { zoom, x: now.x - (was.x - from.x) * by, y: now.y - (was.y - from.y) * by };
}

// ── the drawing and its history

/** A drawing in progress: its strokes, and every state before it (newest last) and undone after it (latest last). */
export interface Drawing {
  strokes: readonly PaperStroke[];
  before: readonly (readonly PaperStroke[])[];
  after: readonly (readonly PaperStroke[])[];
}
export const EMPTY_DRAWING: Drawing = { strokes: [], before: [], after: [] };
/** How many steps back a drawing keeps. */
const STEPS = 200;

/** The drawing with other strokes, as one step that can be undone. */
export function changed(drawing: Drawing, strokes: readonly PaperStroke[]): Drawing {
  return { strokes, before: [...drawing.before, drawing.strokes].slice(-STEPS), after: [] };
}
export const addStroke = (drawing: Drawing, stroke: PaperStroke): Drawing => changed(drawing, [...drawing.strokes, stroke]);
export const clearDrawing = (drawing: Drawing): Drawing => (drawing.strokes.length > 0 ? changed(drawing, []) : drawing);

export function undo(drawing: Drawing): Drawing {
  const strokes = drawing.before[drawing.before.length - 1];
  return strokes ? { strokes, before: drawing.before.slice(0, -1), after: [...drawing.after, drawing.strokes] } : drawing;
}
export function redo(drawing: Drawing): Drawing {
  const strokes = drawing.after[drawing.after.length - 1];
  return strokes ? { strokes, before: [...drawing.before, drawing.strokes], after: drawing.after.slice(0, -1) } : drawing;
}

/**
 * What was laid on top of a drawing to come to the next, or null where that is not all that changed. Paint from the bucket
 * goes under the lines, and an eraser takes of them.
 */
export function laidOn(before: readonly PaperStroke[], after: readonly PaperStroke[]): PaperStroke[] | null {
  const more = after.slice(before.length);
  const onTop = more.length > 0 && more.every(({ tool }) => tool !== 'fill' && tool !== 'eraser');
  return onTop && before.every((stroke, i) => stroke === after[i]) ? more : null;
}

/** A kept drawing, which can be undone stroke by stroke as it was made. */
export function drawingFrom(strokes: readonly PaperStroke[]): Drawing {
  const from = Math.max(0, strokes.length - STEPS);
  return { strokes, before: strokes.slice(from).map((_, i) => strokes.slice(0, from + i)), after: [] };
}

/** The drawing as it is put away: what was rubbed out or painted over whole is really gone, not only out of sight. */
export function putAway(drawing: Drawing, length: number): Drawing {
  const strokes = tidied(drawing.strokes, length);
  return strokes === drawing.strokes ? drawing : { ...drawing, strokes };
}
