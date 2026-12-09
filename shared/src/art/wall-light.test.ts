/** The sign-in page's picture: a valid drawing at any page size, the light kept above the page's words, and its ink. */
import { describe, expect, it } from 'vitest';
import { wallLightInk, wallLightPatch, wallLightSvg, wallLightWall } from './wall-light.js';

const ALLOWED = new Set(['svg', 'title', 'defs', 'linearGradient', 'radialGradient', 'stop', 'filter', 'feGaussianBlur', 'clipPath', 'pattern', 'circle', 'g', 'rect', 'ellipse', 'path']);

function check(svg: string): void {
  const problems: string[] = [];
  for (const m of svg.matchAll(/<([A-Za-z][\w:-]*)/g)) if (!ALLOWED.has(m[1]!)) problems.push(`<${m[1]}>`);
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!);
  if (new Set(ids).size !== ids.length) problems.push('an id twice');
  for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) if (!ids.includes(m[1]!)) problems.push(`url(#${m[1]}) points at nothing`);
  if (/\bon\w+=|href=|NaN|Infinity|undefined|e[-+]\d/.test(svg)) problems.push('a handler, link or broken number');
  expect(problems).toEqual([]);
}

describe('wallLightSvg', () => {
  it('draws a valid picture in both lights, the same every time', () => {
    for (const dark of [false, true]) {
      const svg = wallLightSvg({ width: 390, height: 844, dark });
      check(svg);
      expect(wallLightSvg({ width: 390, height: 844, dark })).toBe(svg);
      expect(svg.startsWith('<svg')).toBe(true);
    }
    expect(wallLightSvg({ width: 390, height: 844, dark: true })).not.toBe(wallLightSvg({ width: 390, height: 844 }));
  });

  it('is drawn at the page’s own size and refuses a broken one', () => {
    expect(wallLightSvg({ width: 320, height: 568 })).toContain('width="320" height="568" viewBox="0 0 320 568"');
    expect(() => wallLightSvg({ width: 0, height: 844 })).toThrow(RangeError);
    expect(() => wallLightSvg({ width: 390, height: Number.NaN })).toThrow(RangeError);
  });

  it('keeps two pictures on one page apart by their ids', () => {
    const ids = (svg: string) => [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!);
    const a = ids(wallLightSvg({ width: 390, height: 844, idPrefix: 'a' }));
    const b = ids(wallLightSvg({ width: 390, height: 844, idPrefix: 'b' }));
    expect(a.filter((id) => b.includes(id))).toEqual([]);
  });

  it('sits behind the page unless it is given a name', () => {
    expect(wallLightSvg({ width: 390, height: 844 })).toContain('aria-hidden="true"');
    const named = wallLightSvg({ width: 390, height: 844, title: 'Light & shade' });
    expect(named).toContain('role="img"');
    expect(named).toMatch(/<title id="[^"]+">Light &amp; shade<\/title>/);
  });
});

describe('wallLightPatch', () => {
  it('lets the light fall only in the share of the page left free above its words', () => {
    for (const [width, height] of [
      [320, 568],
      [390, 844],
      [430, 932],
      [768, 1024],
    ] as const) {
      for (const lightIn of [0.23, 0.35, 0.5, 0.6]) {
        const p = wallLightPatch(width, height, lightIn);
        if (!p) throw new Error(`no window at ${width}×${height}, ${lightIn}`);
        expect(p.x).toBeGreaterThanOrEqual(0);
        expect(p.x + p.width).toBeLessThanOrEqual(width);
        expect(p.y).toBeGreaterThan(0);
        expect(p.y + p.height).toBeLessThanOrEqual(height * lightIn);
        // A window, taller than it is wide, in the middle of the page.
        expect(p.height).toBeGreaterThan(p.width);
        expect(p.x * 2 + p.width).toBeCloseTo(width, 6);
      }
    }
  });

  it('leaves the wall bare when the words take nearly the whole page, never drawing the light behind them', () => {
    expect(wallLightPatch(390, 844, 0.05)).toBeNull();
    const svg = wallLightSvg({ width: 390, height: 844, lightIn: 0.05 });
    expect(svg).not.toContain('clip-path');
    check(svg);
  });
});

describe('wallLightInk', () => {
  it('gives every colour of what stands on the wall, different in each light', () => {
    for (const dark of [false, true]) for (const c of Object.values(wallLightInk(dark))) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
    expect(wallLightInk(true).ink).not.toBe(wallLightInk(false).ink);
    expect(wallLightWall(true)).not.toBe(wallLightWall(false));
  });
});
