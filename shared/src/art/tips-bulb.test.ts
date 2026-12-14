/**
 * The lesson's tips bulb (tips-bulb.ts): every part a valid picture on its own at the sizes the apps show it, in the
 * palette's colours only, simpler when small, the same for the same request, and a switch-on that ends lit.
 */
import { describe, expect, it } from 'vitest';
import { TIPS_BULB_COLOURS, TIPS_BULB_ON, TIPS_BULB_PARTS, TIPS_BULB_SMALL, tipsBulbSvg } from './tips-bulb.js';

/** Only what the phone's SVG renderer draws the same as a browser. */
const ALLOWED = new Set(['svg', 'title', 'defs', 'g', 'path', 'circle', 'ellipse', 'rect', 'clipPath', 'linearGradient', 'radialGradient', 'stop']);
const PALETTE = new Set<string>(Object.values(TIPS_BULB_COLOURS).flatMap((tone) => Object.values(tone)));

const tags = (svg: string): string[] => [...svg.matchAll(/<([A-Za-z][\w:-]*)/g)].map((m) => m[1] ?? '');
const colours = (svg: string): string[] => [...new Set(svg.match(/#[0-9a-f]{6}/g) ?? [])];

function checkSvg(svg: string, label: string): void {
  const names = tags(svg);
  expect(names[0], label).toBe('svg');
  expect(names.filter((name) => !ALLOWED.has(name)), label).toEqual([]);
  expect(svg.match(/</g)?.length, label).toBe((svg.match(/>/g) ?? []).length);
  const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
  expect(new Set(ids).size, label).toBe(ids.length);
  for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) expect(ids, label).toContain(ref);
  expect(/NaN|Infinity|undefined/.test(svg), label).toBe(false);
}

describe('the tips bulb', () => {
  it('is a sound picture whole and in each part, at the bar’s size and larger, in both schemes', () => {
    for (const dark of [false, true]) {
      for (const size of [24, 34, 64, 120]) {
        checkSvg(tipsBulbSvg({ size, dark }), `all ${size} ${dark}`);
        for (const part of TIPS_BULB_PARTS) checkSvg(tipsBulbSvg({ part, size, dark }), `${part} ${size} ${dark}`);
      }
    }
  });

  it('is drawn in its own colours only', () => {
    for (const dark of [false, true]) {
      for (const size of [34, 120]) for (const c of colours(tipsBulbSvg({ size, dark }))) expect(PALETTE, c).toContain(c);
    }
  });

  it('drops its finest strokes below the small size', () => {
    const marks = (size: number): number => tags(tipsBulbSvg({ size })).length;
    expect(marks(TIPS_BULB_SMALL - 1)).toBeLessThan(marks(TIPS_BULB_SMALL));
  });

  it('glows a little more on a dark page', () => {
    expect(tipsBulbSvg({ part: 'glow', dark: true })).not.toBe(tipsBulbSvg({ part: 'glow', dark: false }));
  });

  it('draws the same picture for the same request, and keeps two on one page apart by their ids', () => {
    expect(tipsBulbSvg({ size: 34 })).toBe(tipsBulbSvg({ size: 34 }));
    const ids = (svg: string): string[] => [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1] ?? '');
    const a = ids(tipsBulbSvg({ idPrefix: 'a' }));
    expect(ids(tipsBulbSvg({ idPrefix: 'b' })).some((id) => a.includes(id))).toBe(false);
  });

  it('refuses a part it does not have and a size that is not one', () => {
    expect(() => tipsBulbSvg({ part: 'cap' as never })).toThrow(RangeError);
    expect(() => tipsBulbSvg({ size: 0 })).toThrow(RangeError);
  });

  it('switches on from dark to fully lit, in order', () => {
    const { at, light } = TIPS_BULB_ON;
    expect(at.length).toBe(light.length);
    expect(at[0]).toBe(0);
    expect(at.at(-1)).toBe(1);
    for (let i = 1; i < at.length; i += 1) expect(at[i]).toBeGreaterThan(at[i - 1] ?? 0);
    expect(light[0]).toBe(0);
    expect(light.at(-1)).toBe(1);
  });
});
