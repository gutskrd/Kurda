import { describe, expect, it } from 'vitest';
import { CIRCLE_WORKS, type CircleWorkKey } from '../circle-works.js';
import { circleWorkSvg, workPartsAt, workPartsOf } from './circle-works.js';

const count = (svg: string): number => (svg.match(/<(path|circle|ellipse|rect|polygon|line)\b/g) ?? []).length;

describe('the things a circle builds', () => {
  it('draws every step of each, light and the same every time', () => {
    for (const kind of CIRCLE_WORKS) {
      const parts = workPartsOf(kind);
      expect(parts, kind).toBeGreaterThanOrEqual(12);
      for (const dark of [false, true]) {
        for (let to = 0; to <= parts; to++) {
          const svg = circleWorkSvg({ kind, to, ground: true, dark });
          expect(svg, `${kind} ${to}`).not.toMatch(/<text|<filter|<mask|<pattern|<image|NaN|undefined|null/);
          expect(svg.length, `${kind} ${to}`).toBeLessThan(30_000);
          expect(circleWorkSvg({ kind, to, ground: true, dark })).toBe(svg);
        }
      }
    }
  });

  it('shows something new with every part laid', () => {
    for (const kind of CIRCLE_WORKS) {
      for (let to = 1; to <= workPartsOf(kind); to++) {
        expect(circleWorkSvg({ kind, to }), `${kind} ${to}`).not.toBe(circleWorkSvg({ kind, to: to - 1 }));
        expect(count(circleWorkSvg({ kind, from: to - 1, to })), `${kind} ${to}`).toBeGreaterThan(0);
      }
    }
  });

  it('spreads its parts over however many pieces it takes, the first and the last always seen', () => {
    for (const kind of CIRCLE_WORKS) {
      const parts = workPartsOf(kind);
      for (const of of [6, 9, parts, 30]) {
        expect(workPartsAt(kind, 0, of)).toBe(0);
        expect(workPartsAt(kind, 1, of)).toBeGreaterThan(0);
        expect(workPartsAt(kind, of, of)).toBe(parts);
        expect(workPartsAt(kind, of - 1, of)).toBeLessThan(parts);
        // a day's piece never adds much more, or much less, than another's
        for (let p = 2; p < of; p++) {
          const step = workPartsAt(kind, p, of) - workPartsAt(kind, p - 1, of);
          expect(step, `${kind} ${p} of ${of}`).toBeGreaterThanOrEqual(Math.floor(parts / of));
          expect(step, `${kind} ${p} of ${of}`).toBeLessThanOrEqual(Math.ceil(parts / of));
        }
      }
    }
  });

  it('keeps its ids to itself, so many may stand on one screen', () => {
    const ids = (svg: string): string[] => [...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]!);
    const all = CIRCLE_WORKS.flatMap((kind) => ids(circleWorkSvg({ kind, ground: true })));
    expect(new Set(all).size).toBe(all.length);
    for (const id of ids(circleWorkSvg({ kind: 'pir', ground: true, idPrefix: 'mine' }))) expect(id.startsWith('mine')).toBe(true);
  });

  it('says what it is only where it is given a title', () => {
    expect(circleWorkSvg({ kind: 'pir' })).toContain('aria-hidden="true"');
    expect(circleWorkSvg({ kind: 'pir', title: 'Pir & av' })).toContain('Pir &amp; av');
  });

  it('refuses what it does not know', () => {
    expect(() => circleWorkSvg({ kind: 'house' as CircleWorkKey })).toThrow(RangeError);
    expect(() => circleWorkSvg({ kind: 'pir', size: 0 })).toThrow(RangeError);
  });
});
