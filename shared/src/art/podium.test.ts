import { describe, expect, it } from 'vitest';
import { PODIUM_CROWN_BOX, PODIUM_LAUREL_BOX, podiumCrownSvg, podiumLaurelSvg } from './index.js';

/** Every point a drawing's paths name, control points included. */
const points = (svg: string): [number, number][] =>
  [...svg.matchAll(/ d="([^"]*)"/g)].flatMap(([, d]) => [...d!.matchAll(/[MLCQ]([^MLCQAZa-z]*)/g)].flatMap(([, run]) => pairs(run!)));
const pairs = (run: string): [number, number][] => {
  const n = [...run.matchAll(/-?\d*\.?\d+/g)].map(([v]) => Number(v));
  return Array.from({ length: Math.floor(n.length / 2) }, (_, i) => [n[2 * i]!, n[2 * i + 1]!]);
};

describe('what the podium wears', () => {
  const drawings = [
    ['the crown', PODIUM_CROWN_BOX, (size: number) => podiumCrownSvg(size)],
    ['the laurel', PODIUM_LAUREL_BOX, (size: number) => podiumLaurelSvg(size, '#96650A')],
  ] as const;

  it.each(drawings)('draws %s the same each time, inside its own canvas and in its shape', (_, box, draw) => {
    const svg = draw(96);
    expect(svg).toBe(draw(96));
    expect(svg).toContain(`width="96" height="${Math.round((96 * box.height) / box.width)}" viewBox="0 0 ${box.width} ${box.height}"`);
    const all = points(svg);
    expect(all.length).toBeGreaterThan(8);
    for (const [x, y] of all) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(box.width);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(box.height);
    }
  });

  it.each(drawings)('refuses a size that draws nothing for %s', (_, __, draw) => {
    expect(() => draw(0)).toThrow(RangeError);
    expect(() => draw(Number.NaN)).toThrow(RangeError);
  });

  it('leaves the middle of the laurel free for the number', () => {
    const middle = PODIUM_LAUREL_BOX.width / 2;
    for (const [x] of points(podiumLaurelSvg(96, '#96650A'))) expect(Math.abs(x - middle)).toBeGreaterThan(14);
  });
});
