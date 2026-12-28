import { describe, expect, it } from 'vitest';
import { neatShape } from './neat-shapes.js';

/** A hand that trembles a little, the same way each time. */
const shaky = (points: readonly number[], by = 3): number[] => points.map((v, i) => v + Math.sin(i * 2.7) * by);
const along = (corners: readonly (readonly [number, number])[], steps = 12): number[] =>
  corners.slice(1).flatMap(([x, y], i) => Array.from({ length: steps }, (_, k) => [corners[i]![0] + ((x - corners[i]![0]) * k) / steps, corners[i]![1] + ((y - corners[i]![1]) * k) / steps]).flat());
const oval = (rx: number, ry: number, to = 2 * Math.PI): number[] => Array.from({ length: 40 }, (_, i) => [500 + Math.cos((i * to) / 39) * rx, 500 + Math.sin((i * to) / 39) * ry]).flat();

describe('a line held at its end', () => {
  it('is straight where it nearly was, and level where it nearly was', () => {
    expect(neatShape(shaky(along([[100, 100], [500, 380]])))).toMatchObject({ shape: 'straight' });
    const level = neatShape(shaky([100, 100, 200, 104, 300, 98, 420, 110]))!;
    expect(level.points[1]).toBe(level.points[3]);
    expect(level.points).toHaveLength(4);
  });

  it('is the box or triangle it nearly was, with its corners sharp', () => {
    const box = neatShape(shaky(along([[200, 200], [500, 205], [505, 400], [203, 402], [200, 200]])))!;
    expect(box.shape).toBe('corners');
    const [xs, ys] = [new Set(box.points.filter((_, i) => i % 2 === 0)), new Set(box.points.filter((_, i) => i % 2 === 1))];
    expect([xs.size, ys.size]).toEqual([2, 2]);
    expect(neatShape(shaky(along([[300, 200], [500, 520], [120, 500], [300, 200]])))).toMatchObject({ shape: 'corners' });
  });

  it('is a circle or an oval, closed all round', () => {
    const { shape, points } = neatShape(shaky(oval(200, 190, 2 * Math.PI * 0.97)))!;
    expect(shape).toBe('oval');
    const radii = points.flatMap((x, i) => (i % 2 ? [] : [Math.hypot(x - 500, points[i + 1]! - 500)]));
    expect(Math.max(...radii) - Math.min(...radii)).toBeLessThan(12);
    expect(neatShape(shaky(oval(240, 110)))).toMatchObject({ shape: 'oval' });
  });

  it('stays as it was where it is none of these', () => {
    expect(neatShape(oval(200, 200, Math.PI))).toBeNull();
    const heart = Array.from({ length: 60 }, (_, i) => {
      const t = (i * 2 * Math.PI) / 59;
      return [500 + 160 * Math.sin(t) ** 3, 500 - 10 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))];
    }).flat();
    expect(neatShape(heart)?.shape).not.toBe('oval');
    expect(neatShape([5, 5])).toBeNull();
  });
});
