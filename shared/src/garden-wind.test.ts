import { describe, expect, it } from 'vitest';
import { GARDEN_KEYS, GARDEN_KINDS, isTree } from './garden.js';
import { layOutGarden } from './garden-scene.js';
import { gardenSway } from './garden-wind.js';

const laid = (kind: (typeof GARDEN_KEYS)[number], stage: 0 | 1 | 2, id = 'a') => layOutGarden([{ id, kind, stage, u: 3, v: 3, ready: false }])[0]!;

describe('garden wind', () => {
  it('sways trees and flowers that have come up, and nothing else', () => {
    for (const kind of GARDEN_KEYS) {
      const p = laid(kind, 2);
      const sways = isTree(kind) || GARDEN_KINDS[kind].family === 'flower';
      expect(gardenSway(p.thing, p.picture) !== null, kind).toBe(sways);
    }
    const seed = laid('roses', 0);
    expect(gardenSway(seed.thing, seed.picture)).toBeNull();
  });

  it('leans a tree less than a flower, slowly, from where it meets the ground', () => {
    const tree = laid('kaj', 2);
    const flower = laid('roses', 2);
    const a = gardenSway(tree.thing, tree.picture)!;
    const b = gardenSway(flower.thing, flower.picture)!;
    expect(a.lean).toBeLessThan(b.lean);
    expect(b.lean).toBeLessThanOrEqual(2);
    for (const s of [a, b]) {
      expect(s.period).toBeGreaterThanOrEqual(4000);
      expect(s.period).toBeLessThanOrEqual(7000);
      expect(s.origin[0]).toBeGreaterThan(0.2);
      expect(s.origin[0]).toBeLessThan(0.8);
      expect(s.origin[1]).toBeGreaterThan(0.5);
      expect(s.origin[1]).toBeLessThanOrEqual(1);
    }
  });

  it('gives each thing its own swing, the same every time', () => {
    const one = laid('tulips', 2, 'first');
    const two = laid('tulips', 2, 'second');
    expect(gardenSway(one.thing, one.picture)).toEqual(gardenSway(one.thing, one.picture));
    const a = gardenSway(one.thing, one.picture)!;
    const b = gardenSway(two.thing, two.picture)!;
    expect([a.period, a.phase]).not.toEqual([b.period, b.phase]);
    expect(a.phase).toBeGreaterThanOrEqual(0);
    expect(a.phase).toBeLessThan(1);
  });
});
