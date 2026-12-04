/** The learner's road seal: a clean, self-contained drawing with a smooth field where the apps set the first letter. */
import { describe, expect, it } from 'vitest';
import { ROAD_SEAL_FIELD, roadSealInk, roadSealSvg } from './road-seal.js';

const ALLOWED = new Set(['svg', 'defs', 'g', 'path', 'clipPath']);

function check(svg: string): void {
  const problems: string[] = [];
  for (const m of svg.matchAll(/<([A-Za-z][\w:-]*)/g)) if (!ALLOWED.has(m[1]!)) problems.push(`<${m[1]}>`);
  const ids = [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!);
  if (new Set(ids).size !== ids.length) problems.push('an id twice');
  for (const m of svg.matchAll(/url\(#([^)]+)\)/g)) if (!ids.includes(m[1]!)) problems.push(`url(#${m[1]}) points at nothing`);
  if (/\bon\w+=|href=|NaN|Infinity|undefined|<text/.test(svg)) problems.push('a handler, link, letter or broken number');
  expect(problems).toEqual([]);
}

describe('roadSealSvg', () => {
  it('draws a valid seal in both lights, the same every time', () => {
    for (const dark of [false, true]) {
      const svg = roadSealSvg({ dark });
      check(svg);
      expect(roadSealSvg({ dark })).toBe(svg);
    }
    expect(roadSealSvg({ dark: true })).not.toBe(roadSealSvg());
  });

  it('keeps two seals on one page apart by their ids', () => {
    const a = roadSealSvg({ idPrefix: 'a' });
    const b = roadSealSvg({ idPrefix: 'b' });
    const ids = (svg: string) => [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!);
    expect(ids(a).filter((id) => ids(b).includes(id))).toEqual([]);
  });

  it('takes its size and refuses a broken one', () => {
    expect(roadSealSvg({ size: 40 })).toContain('width="40" height="40"');
    expect(() => roadSealSvg({ size: 0 })).toThrow(RangeError);
    expect(() => roadSealSvg({ size: Number.NaN })).toThrow(RangeError);
  });

  it('leaves the letter’s field inside the seal and gives its ink as colours', () => {
    expect(ROAD_SEAL_FIELD.r).toBeGreaterThan(0.15);
    expect(ROAD_SEAL_FIELD.r).toBeLessThan(0.35);
    for (const dark of [false, true]) for (const c of Object.values(roadSealInk(dark))) expect(c).toMatch(/^#[0-9a-f]{6}$/i);
  });
});
