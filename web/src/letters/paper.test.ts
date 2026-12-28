import { describe, it, expect } from 'vitest';
import { DECOR_BYTES_MAX, DECOR_POINTS_MAX, DECOR_STROKES_MAX, DEFAULT_PAPER, PAPER_W, decorBytes, type LetterDecor, type PaperStroke } from '@kurda/shared';
import { ERASER_REACH, PAGE_FOOT, START_WIDTH, eraseAlong, onPage, pagePoint, pointsLeft, pointsUsed, widthFor } from './paper';

/* The paper's arithmetic: pointer positions on the page, the eraser's reach, and how much more drawing a letter can carry. */

const line = (points: number): PaperStroke => ({ tool: 'pen', color: 'navy', width: 4, points: Array.from({ length: points * 2 }, (_, i) => (i % 2 ? 100 : i % 1000)) });
const decor = (strokes: PaperStroke[]): LetterDecor => ({ paper: DEFAULT_PAPER, strokes, notes: [] });

describe('the letter’s paper, in sums', () => {
  it('finds a pointer on the page in its own units, whatever size the sheet is shown at', () => {
    expect(pagePoint({ left: 20, top: 100, width: 500 }, 270, 350)).toEqual({ x: 500, y: 500 });
    expect(pagePoint({ left: 0, top: 0, width: 2000 }, 1000, 100)).toEqual({ x: 500, y: 50 });
  });

  it('keeps a point on the page, down to its foot', () => {
    expect(onPage(-20, 40.4, 1414)).toEqual({ x: 0, y: 40 });
    expect(onPage(PAPER_W + 5, 5000, PAGE_FOOT)).toEqual({ x: PAPER_W, y: PAGE_FOOT });
  });

  it('keeps each tool to the widths it draws', () => {
    expect(widthFor('pen', 40)).toBe(24);
    expect(widthFor('brush', 2)).toBe(10);
    expect(widthFor('marker', 16.4)).toBe(16);
  });

  it('starts the pencil fine and the crayon broad, each within what it draws', () => {
    expect(widthFor('pencil', START_WIDTH.pencil)).toBe(START_WIDTH.pencil);
    expect(widthFor('crayon', START_WIDTH.crayon)).toBe(START_WIDTH.crayon);
    expect(START_WIDTH.crayon).toBeGreaterThan(START_WIDTH.pencil * 4);
    expect(widthFor('pencil', 30)).toBe(14);
  });

  it('rubs out every line the eraser passes over, whole, and leaves the rest', () => {
    const across: PaperStroke = { tool: 'pencil', color: 'navy', width: 4, points: [100, 300, 900, 300] };
    const below: PaperStroke = { tool: 'crayon', color: 'sun', width: 20, points: [100, 600, 400, 640, 900, 600] };
    const dot: PaperStroke = { tool: 'pen', color: 'navy', width: 6, points: [500, 900] };
    const strokes = [across, below, dot];
    // a pass that crosses the first line between its points takes it, though it touches neither end
    expect(eraseAlong(strokes, { x: 500, y: 200 }, { x: 500, y: 400 })).toEqual([below, dot]);
    // near enough counts: half the crayon's width and the eraser's reach
    expect(eraseAlong(strokes, { x: 400, y: 640 + 10 + ERASER_REACH - 1 }, { x: 420, y: 640 + 10 + ERASER_REACH - 1 })).toEqual([across, dot]);
    expect(eraseAlong(strokes, { x: 490, y: 905 }, { x: 490, y: 905 })).toEqual([across, below]);
    // a pass over empty paper hands back the same list, so nothing redraws
    expect(eraseAlong(strokes, { x: 50, y: 1200 }, { x: 950, y: 1200 })).toBe(strokes);
  });

  it('counts the points left before the page is full, by count and by size', () => {
    expect(pointsLeft(decor([]))).toBeGreaterThan(5000);
    const half = decor([line(1000), line(1000)]);
    expect(pointsUsed(half.strokes)).toBe(2000);
    // whichever limit comes first: the points, or the bytes they would take
    expect(pointsLeft(half)).toBeLessThanOrEqual(DECOR_POINTS_MAX - 2000);
    expect(decorBytes(half) + pointsLeft(half) * 13).toBeLessThanOrEqual(DECOR_BYTES_MAX);
    expect(pointsLeft(decor([line(DECOR_POINTS_MAX)]))).toBe(0);
    expect(pointsLeft(decor(Array.from({ length: DECOR_STROKES_MAX }, () => line(2))))).toBe(0);
  });
});
