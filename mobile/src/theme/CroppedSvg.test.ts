import { describe, expect, it, vi } from 'vitest';
import { cropped } from './CroppedSvg';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));

const FRAME = { x: -14, y: 42, w: 278, h: 664 };
const MOUTH = { x: 179, y: 136, w: 27, h: 17 };

describe('a drawing no larger than what is painted in it', () => {
  it('stands on whole dots of the screen, holds all of the part, and is small', () => {
    for (const dots of [1, 2, 2.625, 3, 3.5]) {
      for (const width of [26, 82.5, 144]) {
        const at = cropped(FRAME, MOUTH, width, dots);
        for (const v of [at.left, at.top, at.width, at.height]) expect(Math.abs(v * dots - Math.round(v * dots)), `${dots} ${width}`).toBeLessThan(1e-9);
        const [x, y, w, h] = at.viewBox.split(' ').map(Number) as [number, number, number, number];
        expect(x).toBeLessThanOrEqual(MOUTH.x);
        expect(y).toBeLessThanOrEqual(MOUTH.y);
        expect(x + w).toBeGreaterThanOrEqual(MOUTH.x + MOUTH.w);
        expect(y + h).toBeGreaterThanOrEqual(MOUTH.y + MOUTH.h);
        // Three dots at the most are added to a side by the rounding and the room for its smoothed edge.
        const k = width / FRAME.w;
        expect(at.width).toBeLessThan(MOUTH.w * k + 4 / dots);
        expect(at.height).toBeLessThan(MOUTH.h * k + 4 / dots);
      }
    }
  });

  it('draws every part at the scale of the whole and in its own place, so parts laid over each other stay in line', () => {
    for (const part of [MOUTH, { x: 130, y: 60, w: 84, h: 143 }, undefined]) {
      const at = cropped(FRAME, part, 101, 2.625);
      const [x, y, w, h] = at.viewBox.split(' ').map(Number) as [number, number, number, number];
      const k = 101 / FRAME.w;
      expect(at.width / w).toBeCloseTo(k, 4);
      expect(at.height / h).toBeCloseTo(k, 4);
      expect((x - FRAME.x) * k).toBeCloseTo(at.left, 2);
      expect((y - FRAME.y) * k).toBeCloseTo(at.top, 2);
    }
  });

  it('keeps within its frame, as the whole drawing does', () => {
    const at = cropped(FRAME, { x: -400, y: -400, w: 2000, h: 2000 }, 100, 3);
    expect([at.left, at.top]).toEqual([0, 0]);
    expect(at.width).toBeLessThan(100.4);
    expect(at.height).toBeLessThan((100 * FRAME.h) / FRAME.w + 0.4);
  });
});
