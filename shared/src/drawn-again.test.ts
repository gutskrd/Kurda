import { describe, expect, it } from 'vitest';
import { drawnAgain, drawnBy, drawnPages } from './drawn-again.js';
import { DEFAULT_PAPER, type LetterDecor, type PaperStroke } from './letter-paper.js';

const line = (from: number, points = 30, over: Partial<PaperStroke> = {}): PaperStroke => ({ tool: 'pen', color: 'navy', width: 6, points: Array.from({ length: points }, (_, i) => [from + i * 10, 200]).flat(), ...over });
const decor = (strokes: PaperStroke[], over: Partial<LetterDecor> = {}): LetterDecor => ({ paper: DEFAULT_PAPER, strokes, notes: [], ...over });

describe('what is drawn by hand', () => {
  it('is a sheet with a drawing on it, in a post without a photo', () => {
    expect(drawnPages(decor([line(100), line(300)]), 0)).toEqual([0]);
    expect(drawnPages(decor([line(100), line(300)]), 1)).toEqual([]);
    expect(drawnPages(decor([line(100), line(300)], { photos: [{ picture: 0, x: 500, y: 500, size: 520, turn: 0 }] }), 0)).toEqual([]);
    expect(drawnPages(null, 0)).toEqual([]);
  });

  it('is not a word that was underlined, nor a sheet with only paint poured on it', () => {
    expect(drawnPages(decor([line(100, 8)]), 0)).toEqual([]);
    expect(drawnPages(decor([line(0, 90, { tool: 'fill', width: 1 })]), 0)).toEqual([]);
  });
});

describe('a drawing drawn again', () => {
  const [a, b] = [line(100), line(400, 11, { tool: 'brush', width: 40, press: 'ABCDEFGHIJK' })];

  it('draws line after line in their order, each along its own way', () => {
    const again = drawnAgain([[a, b]]);
    const [first, second] = again.sheets[0]!.ends as [number, number];
    expect(second).toBe(again.whole);
    expect(drawnBy(again, 0).strokes).toEqual([]);
    const half = drawnBy(again, first / 2).strokes;
    expect(half).toHaveLength(1);
    expect(half[0]!.points.slice(0, 4)).toEqual([100, 200, 110, 200]);
    expect(half[0]!.points.at(-2)).toBeCloseTo(100 + 290 / 2, 5);
    const later = drawnBy(again, (first + second) / 2).strokes;
    expect(later[0]).toBe(a);
    expect(later[1]!.press).toHaveLength(later[1]!.points.length / 2);
    expect(drawnBy(again, again.whole).strokes).toEqual([a, b]);
    expect(drawnBy(again, again.whole + 500).strokes).toEqual([a, b]);
  });

  it('pours paint at once, and goes on to the next sheet', () => {
    const paint = line(0, 20, { tool: 'fill', width: 1 });
    const again = drawnAgain([[a, paint], [b]]);
    const [first, poured] = again.sheets[0]!.ends as [number, number];
    expect(drawnBy(again, first + 5).strokes).toEqual([a, paint]);
    expect(drawnBy(again, poured)).toEqual({ sheet: 0, strokes: [a, paint] });
    expect(drawnBy(again, poured + 5).sheet).toBe(1);
  });

  it('is over in fifteen seconds however much was drawn', () => {
    expect(drawnAgain([Array.from({ length: 500 }, () => a)]).whole).toBeCloseTo(15_000, 5);
    expect(drawnAgain([[a]]).whole).toBeLessThan(1000);
  });
});
