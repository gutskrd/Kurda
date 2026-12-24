import { describe, expect, it } from 'vitest';
import { DAY_WINDOW, WALL_INK, dayWallSvg, dayWindowPlace, dayWindowSvg } from './day-window.js';

const PARTS = ['back', 'left', 'right'] as const;

/** Contrast of two plain hex colours, as WCAG counts it. */
const contrast = (a: string, b: string): number => {
  const light = (hex: string): number => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * bl!;
  };
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

describe('the window of the day’s word', () => {
  it('is drawn from flat shapes, light enough to show a wall of them', () => {
    for (const part of PARTS) {
      for (const dark of [false, true]) {
        const svg = dayWindowSvg({ part, dark });
        expect(svg).not.toMatch(/Gradient|<mask|<filter|<image|NaN|undefined/);
        expect(svg.length, `${part} ${dark}`).toBeLessThan(5_000);
        expect(dayWindowSvg({ part, dark })).toBe(svg);
      }
    }
  });

  it('closes with two shutters that meet in the middle and cover the whole opening', () => {
    const [left, right] = [dayWindowPlace('left'), dayWindowPlace('right')];
    const o = DAY_WINDOW.opening;
    expect(left).toEqual({ x: o.x, y: o.y, w: o.w / 2, h: o.h });
    expect(right).toEqual({ x: o.x + o.w / 2, y: o.y, w: o.w / 2, h: o.h });
  });

  it('stands its thing inside the opening', () => {
    const { thing: t, opening: o } = DAY_WINDOW;
    expect(t.x).toBeGreaterThanOrEqual(o.x);
    expect(t.x + t.size).toBeLessThanOrEqual(o.x + o.w);
    expect(t.y + t.size).toBeLessThanOrEqual(o.y + o.h + 2);
  });

  it('keeps words readable on the wall', () => {
    for (const light of [WALL_INK.day, WALL_INK.night]) {
      expect(contrast(light.ink, light.wall)).toBeGreaterThan(7);
      expect(contrast(light.quiet, light.wall)).toBeGreaterThan(4.5);
    }
  });

  it('plasters a wall of any size', () => {
    expect(dayWallSvg({ width: 361, height: 196 })).toContain('viewBox="0 0 361 196"');
    expect(dayWallSvg({ width: 361, height: 900, dark: true }).length).toBeLessThan(4_000);
  });
});
