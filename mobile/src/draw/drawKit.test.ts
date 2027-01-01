import { describe, expect, it } from 'vitest';
import { PAPER_H, PAPER_W, STROKE_WIDTHS, checkLetterDecor, DEFAULT_PAPER, pressAt, type PaperStroke } from '@kurda/shared';
import {
  EMPTY_DRAWING,
  HAND_TOOLS,
  ZOOM_MOST,
  addStroke,
  beginLine,
  clearDrawing,
  drawingFrom,
  endLine,
  followTo,
  goneBy,
  gripped,
  heldIn,
  laidOn,
  putAway,
  redo,
  strokeOf,
  undo,
  wholeScale,
  widthAt,
  type Line,
  type Pen,
} from './drawKit';

const PEN: Pen = { tool: 'pen', color: 'navy', width: 6 };
const stroke = (points: number[], over: Partial<PaperStroke> = {}): PaperStroke => ({ tool: 'pen', color: 'navy', width: 6, points, ...over });

/** A hand along a path, at a speed in points a second on a screen of 0.4 points to a page unit. */
function hand(pen: Pen, path: (share: number) => readonly [number, number], { speed, scale = 0.4, most = 4000 }: { speed: number; scale?: number; most?: number }): Line {
  const [x0, y0] = path(0);
  const line = beginLine(pen, x0, y0, PAPER_H, 0, most);
  let way = 0;
  for (let i = 1; i <= 200; i++) way += Math.hypot(path(i / 200)[0] - path((i - 1) / 200)[0], path(i / 200)[1] - path((i - 1) / 200)[1]) * scale;
  const frames = Math.max(1, Math.round((way / speed) * 120));
  for (let i = 1; i <= frames; i++) followTo(line, ...path(i / frames), PAPER_H, scale, (i * 1000) / 120);
  endLine(line, ...path(1), PAPER_H, scale);
  return line;
}

/** How far a spot is from a straight piece of line. */
function offLine(x: number, y: number, [ax, ay, bx, by]: readonly [number, number, number, number]): number {
  const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1)));
  return Math.hypot(ax + (bx - ax) * t - x, ay + (by - ay) * t - y);
}

describe('a line under a finger', () => {
  it('ends where the finger lifts, however quick the hand was', () => {
    for (const speed of [60, 600, 3000]) {
      const { points } = hand(PEN, (k) => [100 + 700 * k, 300 + 200 * k], { speed });
      expect(points.slice(0, 2)).toEqual([100, 300]);
      expect(points.slice(-2)).toEqual([800, 500]);
    }
  });

  it('takes the shaking out of a slow hand, and follows a quick one closely', () => {
    const shakes = (k: number): readonly [number, number] => [100 + 600 * k, 400 + (k === 0 || k === 1 ? 0 : 4 * Math.sin(k * 300))];
    const off = ({ points }: Line): number => points.reduce((most, v, i) => (i % 2 ? Math.max(most, Math.abs(v - 400)) : most), 0);
    expect(off(hand(PEN, shakes, { speed: 50 }))).toBeLessThan(3);
    // A quick hand's round turns, sharp corners and small letters are kept to a hair: distances in points on the screen.
    const most = (path: (k: number) => readonly [number, number], speed: number): number => {
      const { points } = hand(PEN, path, { speed });
      let far = 0;
      for (let i = 0; i <= 300; i++) {
        const [x, y] = path(i / 300);
        let near = Infinity;
        for (let k = 0; k + 3 < points.length; k += 2) near = Math.min(near, offLine(x, y, points.slice(k, k + 4) as [number, number, number, number]));
        far = Math.max(far, near);
      }
      return far * 0.4;
    };
    const turn = 2 * Math.PI;
    expect(most((k) => [500 + 200 * Math.cos(k * turn), 700 + 200 * Math.sin(k * turn)], 900)).toBeLessThan(1);
    expect(most((k) => [300 + 90 * k + 13 * Math.sin(k * 6 * turn), 700 - 13 * Math.cos(k * 6 * turn)], 160)).toBeLessThan(1);
    expect(most((k) => (k < 0.5 ? [300 + 100 * k, 300] : [350, 300 + 100 * (k - 0.5)]), 150)).toBeLessThan(1.3);
  });

  it('stays on the sheet, and has no more points than there is room for', () => {
    const { points } = hand(PEN, (k) => [500 + 900 * k, 1300 + 500 * k], { speed: 500 });
    for (let i = 0; i < points.length; i += 2) expect(points[i]! <= PAPER_W && points[i + 1]! <= PAPER_H).toBe(true);
    expect(hand(PEN, (k) => [100 + 700 * k, 300], { speed: 300, most: 12 }).points).toHaveLength(24);
  });

  it('presses a brush where the hand is slow, and thins it where it is quick or flicked away', () => {
    const brush: Pen = { tool: 'brush', color: 'sea', width: 40 };
    const along = (k: number): readonly [number, number] => [80 + 840 * k, 500];
    const middle = ({ press = '' }: Line): number => pressAt(press, Math.floor(press.length / 2));
    const [slow, quick] = [hand(brush, along, { speed: 120 }), hand(brush, along, { speed: 2400 })];
    expect(middle(slow)).toBeGreaterThan(0.95);
    expect(middle(quick)).toBeLessThan(0.7);
    expect(pressAt(quick.press!, quick.press!.length - 1)).toBeLessThan(0.2);
    expect(slow.press).toHaveLength(slow.points.length / 2);
    // Only a brush is pressed.
    expect(hand(PEN, along, { speed: 300 }).press).toBeUndefined();
  });

  it('is kept with far fewer points than were drawn, each brush point with its pressure, as the server takes it', () => {
    const wave = (k: number): readonly [number, number] => [100 + 800 * k, 600 + 90 * Math.sin(k * 9)];
    for (const pen of [PEN, { tool: 'brush', color: 'poppy', width: 40 }, { tool: 'eraser', color: 'charcoal', width: 60 }] as const) {
      const line = hand(pen, wave, { speed: 500 });
      const kept = strokeOf(line, pen, 0.4);
      expect(kept.points.length).toBeLessThan(line.points.length / 2);
      expect(kept.press?.length).toBe(pen.tool === 'brush' ? kept.points.length / 2 : undefined);
      expect(checkLetterDecor({ paper: DEFAULT_PAPER, strokes: [kept], notes: [] }, { strokes: true }).ok).toBe(true);
      // Drawn close up, it keeps more.
      expect(strokeOf(line, pen, 1.6).points.length).toBeGreaterThan(kept.points.length);
    }
  });

  it('is a dot when the finger never moves', () => {
    const line = beginLine(PEN, 40, 50, PAPER_H, 0, 100);
    endLine(line, 40, 50, PAPER_H, 0.4);
    expect(strokeOf(line, PEN, 0.4).points).toEqual([40, 50, 40, 50]);
    expect(goneBy(line, 0.4)).toBe(0);
  });
});

it('draws every tool from its thinnest to its widest, never past what the server takes', () => {
  for (const tool of HAND_TOOLS) {
    if (tool === 'bucket') continue;
    const [least, most] = STROKE_WIDTHS[tool];
    const widths = [0, 0.25, 0.5, 0.75, 1].map((share) => widthAt(tool, share));
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(widths[0]).toBeGreaterThanOrEqual(least);
    expect(widths[4]).toBeLessThanOrEqual(most);
  }
});

describe('where the sheet lies', () => {
  const stage = { width: 377, height: 532 };
  const scale = wholeScale(stage, PAPER_H);

  it('is whole and in the middle at first, and a long letter as wide as the stage', () => {
    expect(PAPER_H * scale).toBeLessThanOrEqual(532);
    const { x, y } = heldIn({ zoom: 1, x: 40, y: -90 }, stage, scale, PAPER_H);
    expect(x * 2 + PAPER_W * scale).toBeCloseTo(377);
    expect(y * 2 + PAPER_H * scale).toBeCloseTo(532);
    expect(wholeScale(stage, PAPER_H * 2)).toBeCloseTo(0.377);
  });

  it('keeps what is under two fingers under them, and never shows past an edge', () => {
    const from = heldIn({ zoom: 1, x: 0, y: 0 }, stage, scale, PAPER_H);
    const under = (view: typeof from, x: number, y: number): number[] => [(x - view.x) / view.zoom, (y - view.y) / view.zoom];
    const near = gripped(from, { x: 200, y: 260, apart: 90 }, { x: 180, y: 240, apart: 270 });
    expect(near.zoom).toBeCloseTo(3);
    expect(under(near, 180, 240)[0]).toBeCloseTo(under(from, 200, 260)[0]!);
    expect(under(near, 180, 240)[1]).toBeCloseTo(under(from, 200, 260)[1]!);
    expect(gripped(from, { x: 200, y: 260, apart: 30 }, { x: 200, y: 260, apart: 900 }).zoom).toBe(ZOOM_MOST);
    expect(gripped(near, { x: 200, y: 260, apart: 200 }, { x: 200, y: 260, apart: 20 }).zoom).toBe(1);
    const pushed = heldIn({ zoom: 3, x: 500, y: -9000 }, stage, scale, PAPER_H);
    expect(pushed.x).toBe(0);
    expect(pushed.y).toBeCloseTo(532 - PAPER_H * scale * 3);
  });
});

describe('the drawing and its history', () => {
  const [a, b, c] = [stroke([10, 10, 50, 50]), stroke([60, 60, 90, 90]), stroke([200, 200, 300, 300])];

  it('goes back and forward one step at a time, and a clear is a step like any other', () => {
    let d = [a, b].reduce(addStroke, EMPTY_DRAWING);
    d = undo(d);
    expect(d.strokes).toEqual([a]);
    d = redo(d);
    expect(d.strokes).toEqual([a, b]);
    d = undo(clearDrawing(d));
    expect(d.strokes).toEqual([a, b]);
    // Drawing after an undo starts anew, so nothing is left to go forward to.
    d = addStroke(undo(d), c);
    expect(d.strokes).toEqual([a, c]);
    expect(redo(d)).toBe(d);
    expect(clearDrawing(EMPTY_DRAWING)).toBe(EMPTY_DRAWING);
    expect(undo(EMPTY_DRAWING)).toBe(EMPTY_DRAWING);
  });

  it('undoes a kept drawing line by line, as it was made', () => {
    const d = drawingFrom([a, b, c]);
    expect(undo(d).strokes).toEqual([a, b]);
    expect(undo(undo(undo(d))).strokes).toEqual([]);
  });

  it('knows when all that changed was laid on top of what was there', () => {
    expect(laidOn([a], [a, b, c])).toEqual([b, c]);
    expect(laidOn([], [a])).toEqual([a]);
    expect(laidOn([a, b], [a])).toBeNull();
    expect(laidOn([a, b], [a, b])).toBeNull();
    // A line painted another colour, paint that runs under the lines, and an eraser that takes of them.
    expect(laidOn([a, b], [{ ...a, color: 'leaf' }, b, c])).toBeNull();
    expect(laidOn([a], [a, stroke([0, 0, 90, 0, 90, 90], { tool: 'fill' })])).toBeNull();
    expect(laidOn([a], [a, stroke([5, 5, 55, 55], { tool: 'eraser' })])).toBeNull();
  });

  it('is put away without what was rubbed out whole, which an undo still brings back', () => {
    const rubbed = [a, c, stroke([5, 5, 55, 55], { tool: 'eraser', width: 60 })].reduce(addStroke, EMPTY_DRAWING);
    const away = putAway(rubbed, PAPER_H);
    expect(away.strokes).toEqual([c]);
    expect(undo(away).strokes).toEqual([a, c]);
    const whole = drawingFrom([a, c]);
    expect(putAway(whole, PAPER_H)).toBe(whole);
  });
});
