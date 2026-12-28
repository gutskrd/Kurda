import { describe, expect, it } from 'vitest';
import { broadLineAt, fillFrom, inShape, tidied } from './bucket.js';
import type { PaperStroke } from './letter-paper.js';

type Line = Pick<PaperStroke, 'tool' | 'width' | 'points' | 'press' | 'hand'>;
const pen = (...points: number[]): Line => ({ tool: 'pen', width: 4, points });
/** A box drawn as four lines, open by `gap` at the lower end of its right side. */
const box = (x: number, y: number, size: number, gap = 0): Line[] => [pen(x, y, x + size, y), pen(x + size, y, x + size, y + size - gap), pen(x + size, y + size, x, y + size), pen(x, y + size, x, y)];
const H = 1414;

/** How much of the page a shape covers, by looking every ten units. */
function share(p: readonly number[], left = 0, top = 0, right = 1000, foot = H): number {
  let [inside, all] = [0, 0];
  for (let y = top + 5; y < foot; y += 10) for (let x = left + 5; x < right; x += 10) [inside, all] = [inside + (inShape(x, y, p) ? 1 : 0), all + 1];
  return inside / all;
}

describe('the paint bucket', () => {
  it('fills what the lines round the finger close in, to their middle, and nothing else', () => {
    const p = fillFrom(300, 300, box(200, 200, 200), H)!;
    expect(share(p, 200, 200, 400, 400)).toBe(1);
    expect(share(p, 400, 0)).toBe(0);
    const xs = p.filter((_, i) => i % 2 === 0);
    expect([Math.min(...xs), Math.max(...xs)].map((x, i) => Math.abs(x - [200, 400][i]!) <= 3)).toEqual([true, true]);
  });

  it('fills right into a sharp corner', () => {
    const p = fillFrom(300, 420, [pen(200, 500, 300, 200), pen(300, 200, 400, 500), pen(400, 500, 200, 500)], H)!;
    expect(inShape(300, 216, p)).toBe(true);
    expect(inShape(210, 494, p)).toBe(true);
  });

  it('is held by a line with a small gap in it, and runs over the page through a wide one', () => {
    expect(share(fillFrom(300, 300, box(200, 200, 200, 14), H)!, 450, 0)).toBe(0);
    expect(share(fillFrom(300, 300, box(200, 200, 200, 34), H)!, 450, 0)).toBe(0);
    expect(share(fillFrom(300, 300, box(200, 200, 200, 90), H)!, 450, 0)).toBe(1);
  });

  it('goes round what stands inside, and fills the page round everything drawn', () => {
    const lines = [...box(200, 200, 400), ...box(350, 350, 100)];
    const ring = fillFrom(250, 250, lines, H)!;
    expect(inShape(400, 400, ring)).toBe(false);
    expect(inShape(550, 400, ring)).toBe(true);
    const ground = fillFrom(800, 1200, lines, H)!;
    expect([inShape(5, 5, ground), inShape(995, 1410, ground), inShape(300, 300, ground), inShape(400, 400, ground)]).toEqual([true, true, false, false]);
  });

  it('gets round a shape that all but touches the page’s edge, and between two that all but touch', () => {
    const ring = (cx: number, cy: number, r: number): Line => pen(...Array.from({ length: 41 }, (_, i) => (i * Math.PI) / 20).flatMap((a) => [cx + Math.cos(a) * r, cy + Math.sin(a) * r]));
    const near = [ring(255, 255, 250), ring(745, 255, 230)];
    const ground = fillFrom(500, 1200, near, H)!;
    // The corners behind them and the wedge between them, and neither of the two.
    expect([[8, 8], [992, 8], [507, 40]].map(([x, y]) => inShape(x!, y!, ground))).toEqual([true, true, true]);
    expect([inShape(255, 255, ground), inShape(745, 255, ground)]).toEqual([false, false]);
    expect(share(fillFrom(8, 8, near, H)!)).toBeCloseTo(share(ground), 2);
  });

  it('stays on its side of a line across the page that stops just short of the edge', () => {
    const sky = fillFrom(500, 200, [pen(0, 700, 500, 690, 985, 700)], H)!;
    expect([inShape(990, 400, sky), inShape(500, 1000, sky)]).toEqual([true, false]);
  });

  it('goes through the thin waist of a shape, but not through a gap in the line between two rooms', () => {
    const glass = [pen(300, 200, 700, 200, 504, 600, 700, 1000, 300, 1000, 496, 600, 300, 200)];
    const both = fillFrom(500, 300, glass, H)!;
    expect([inShape(500, 900, both), inShape(900, 600, both)]).toEqual([true, false]);
    const rooms = [...box(200, 200, 400), pen(400, 200, 400, 390), pen(400, 402, 400, 600)];
    expect([inShape(300, 400, fillFrom(300, 300, rooms, H)!), inShape(500, 400, fillFrom(300, 300, rooms, H)!)]).toEqual([true, false]);
  });

  it('stays within the paint it is poured on, and covers it when it is the same shape', () => {
    const lines = box(200, 200, 200);
    const first = fillFrom(300, 300, lines, H)!;
    const poured: Line[] = [...lines, { tool: 'fill', width: 1, points: first }];
    const again = fillFrom(300, 300, poured, H)!;
    expect(tidied([...poured, { tool: 'fill', width: 1, points: again }], H)).toEqual([...lines, { tool: 'fill', width: 1, points: again }]);
    const half = fillFrom(230, 300, [...poured, pen(300, 200, 300, 400)], H)!;
    expect([inShape(230, 300, half), inShape(370, 300, half)]).toEqual([true, false]);
    expect(tidied([...poured, { tool: 'fill', width: 1, points: half }], H)).toHaveLength(6);
  });

  it('is held by a line another hand’s eraser went over, and not by one its own hand rubbed out', () => {
    const lines = box(200, 200, 200);
    const gap: Line = { tool: 'eraser', width: 80, points: [400, 260, 400, 340] };
    const whole = share(fillFrom(300, 300, lines, H)!, 200, 200, 400, 400);
    expect(share(fillFrom(300, 300, [...lines, { ...gap, hand: 1 }], H)!, 200, 200, 400, 400)).toBeCloseTo(whole, 2);
    expect(inShape(700, 300, fillFrom(300, 300, [...lines, { ...gap, hand: 1 }], H)!)).toBe(false);
    expect(inShape(700, 300, fillFrom(300, 300, [...lines, gap], H)!)).toBe(true);
  });

  it('begins beside a thin line the finger landed on, and has nothing to fill on a broad one', () => {
    expect(share(fillFrom(202, 300, box(200, 200, 200), H)!, 200, 200, 400, 400)).toBeGreaterThan(0.99);
    const blot: Line = { tool: 'brush', width: 60, points: [500, 500, 560, 500], press: 'zz' };
    expect(fillFrom(530, 500, [blot], H)).toBeNull();
    expect(broadLineAt(530, 500, [...box(200, 200, 200), blot])).toBe(4);
    expect(broadLineAt(300, 200, box(200, 200, 200))).toBe(-1);
  });

  it('goes no farther than the middle of a broad line with crayon on its far side', () => {
    const crayon: Line = { tool: 'crayon', width: 70, points: [0, 300, 1000, 300] };
    const hill: Line = { tool: 'brush', width: 60, points: [0, 350, 1000, 350] };
    const roof = [pen(300, 600, 500, 300), pen(500, 300, 700, 600), pen(700, 600, 300, 600)];
    const paint = fillFrom(500, 550, [crayon, hill, ...roof], H)!;
    const top = Math.min(...paint.filter((_, i) => i % 2 === 1));
    expect(top).toBeGreaterThan(340);
    expect(top).toBeLessThan(375);
  });

  it('takes few points', () => {
    const wavy = Array.from({ length: 120 }, (_, i) => [500 + Math.cos(i / 19) * (260 + 14 * Math.sin(i)), 700 + Math.sin(i / 19) * (260 + 14 * Math.sin(i))]).flat();
    expect(fillFrom(500, 700, [{ tool: 'crayon', width: 20, points: wavy }], H)!.length / 2).toBeLessThan(160);
  });

  it('flows through what an eraser opened, and is held by what it left', () => {
    const rub: Line = { tool: 'eraser', width: 80, points: [400, 300, 400, 301] };
    expect(share(fillFrom(300, 250, [...box(200, 200, 200), rub], H)!, 600, 0)).toBe(1);
    const pool: Line = { tool: 'fill', width: 1, points: fillFrom(300, 300, box(200, 200, 200), H)! };
    const bare = fillFrom(300, 300, [...box(200, 200, 200), pool, { tool: 'eraser', width: 60, points: [300, 300] }], H)!;
    expect([inShape(300, 300, bare), inShape(300, 350, bare)]).toEqual([true, false]);
  });
});

describe('a drawing worked on for long', () => {
  const rub = (...points: number[]): Line => ({ tool: 'eraser', width: 60, points });

  it('forgets a line that was rubbed out whole, with the eraser that did it', () => {
    const [kept, gone] = [pen(100, 100, 300, 100), pen(100, 600, 300, 600)];
    expect(tidied([kept, gone, rub(80, 600, 320, 600)], H)).toEqual([kept]);
    expect(tidied([gone, rub(80, 600, 320, 600)], H)).toEqual([]);
    expect(tidied([rub(80, 600, 320, 600), kept], H)).toEqual([kept]);
  });

  it('keeps a line that was rubbed in part, and the drawing itself where nothing is gone', () => {
    const part = [pen(100, 100, 500, 100), rub(300, 100)];
    expect(tidied(part, H)).toBe(part);
    // An eraser that went over nothing is not kept.
    expect(tidied([...part, rub(300, 900)], H)).toEqual(part);
  });

  it('keeps what another hand’s eraser went over', () => {
    const [theirs, mine] = [pen(100, 600, 300, 600), { ...rub(80, 600, 320, 600), hand: 1 }];
    expect(tidied([theirs, mine], H)).toEqual([theirs]);
  });
});
