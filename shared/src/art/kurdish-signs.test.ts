import { describe, expect, it } from 'vitest';
import { KURDISH_SIGNS, kurdishSignSvg } from '../index.js';

const all = KURDISH_SIGNS.flatMap((sign) => [false, true].map((dark) => ({ sign, dark })));
const count = (svg: string, what: RegExp): number => [...svg.matchAll(what)].length;

describe('the pictures of Kurdish and you', () => {
  it('draws each answer by day and by evening, the same every time and each its own', () => {
    const drawn = new Set(all.map((o) => kurdishSignSvg(o)));
    expect(drawn.size).toBe(all.length);
    for (const o of all) expect(kurdishSignSvg(o)).toBe(kurdishSignSvg(o));
  });

  it('gives all four the same canvas and a shade to stand on, so none looks lower than another', () => {
    for (const o of all) {
      const svg = kurdishSignSvg({ ...o, size: 72 });
      expect(svg, o.sign).toContain('width="72" height="72" viewBox="0 0 120 120"');
      expect(count(svg, /fill-opacity="/g), o.sign).toBeGreaterThan(0);
    }
  });

  it('is flat and light enough to draw on every tile at once, with ids of its own', () => {
    for (const o of all) {
      const svg = kurdishSignSvg({ ...o, idPrefix: 'ks' });
      expect(svg, o.sign).not.toMatch(/radialGradient|filter|mask|clip-path|clipPath|<text|<image/);
      expect(svg.length, o.sign).toBeLessThan(9 * 1024);
      expect(count(svg, /<(path|linearGradient|stop|g)\b/g), o.sign).toBeLessThan(80);
      const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);
      for (const id of ids) expect(id.startsWith('ks'), o.sign).toBe(true);
      for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids, o.sign).toContain(ref);
    }
  });

  it('is decoration unless named, and refuses what it cannot draw', () => {
    expect(kurdishSignSvg({ sign: 'hear' })).toContain('aria-hidden="true"');
    expect(kurdishSignSvg({ sign: 'hear', title: 'a & b', idPrefix: 'k' })).toContain('<title id="kt">a &amp; b</title>');
    expect(() => kurdishSignSvg({ sign: 'fluent' as never })).toThrow(RangeError);
    expect(() => kurdishSignSvg({ sign: 'hear', size: 0 })).toThrow(RangeError);
  });
});
