import { describe, expect, it } from 'vitest';
import { GARDEN_KEYS, GARDEN_MOST, newGarden, stageOf, topLevelOf, type GardenKey } from './garden.js';
import { GARDEN_TILE_KEYS, noTileStock, type GardenTile } from './garden-tiles.js';
import {
  BEAUTY_PER_LOOK,
  gardenBeauty,
  thingBeauty,
  visitorsByBeauty,
  type BeautyGarden,
  type BeautyThing,
} from './garden-beauty.js';

const one = (kind: GardenKey, level = 1, stage: 0 | 1 | 2 = 2): BeautyThing => ({ kind, level, stage });
const hill = (things: BeautyThing[], extra: Partial<BeautyGarden> = {}): BeautyGarden => ({ level: 1, things, tiles: [], tileStock: noTileStock(), ...extra });
const row = (kind: GardenTile['kind'], n: number): GardenTile[] => Array.from({ length: n }, (_, i) => ({ u: i % 7, v: Math.floor(i / 7), kind }));

describe('a garden’s beauty', () => {
  it('starts too small to have brought anyone, and brought the first animal with the first thing bought', () => {
    const start = newGarden('oak', 'patch', 'well');
    const things = start.things.map((t) => ({ kind: t.kind, level: t.level, stage: stageOf(t) }));
    const beauty = gardenBeauty(hill(things));
    expect(visitorsByBeauty(beauty)).toEqual([]);
    const grown = things.map((t) => (t.kind === 'tomatoes' ? { ...t, stage: 2 as const } : t));
    expect(visitorsByBeauty(gardenBeauty(hill([...grown, one('daisies', 1, 0)])))).toEqual(['butterflies']);
  });

  it('adds for each finer look a thing has reached, whichever it wears, and a point for a seedling until it has grown', () => {
    expect(thingBeauty(one('pumpkin', 5)) - thingBeauty(one('pumpkin', 1))).toBe(BEAUTY_PER_LOOK);
    expect(thingBeauty({ ...one('pumpkin', 1), reached: 9 })).toBe(thingBeauty(one('pumpkin', 9)));
    expect(thingBeauty(one('roses', 1, 0))).toBe(1);
    expect(thingBeauty(one('roses', 1, 2))).toBeGreaterThan(1);
    expect(thingBeauty(one('flag'))).toBeGreaterThan(thingBeauty(one('bench')));
  });

  it('never falls: a thing in the shed and a tile taken up still count', () => {
    const things = [one('apple', 9), one('bench', 5)];
    const laid = hill(things, { tiles: row('cobbles', 5) });
    const stock = { ...noTileStock(), cobbles: 5 };
    expect(gardenBeauty(hill(things, { tiles: [], tileStock: stock }))).toBe(gardenBeauty(laid));
  });

  it('counts the finest two of a kind, so more kinds make a garden more beautiful than more of one', () => {
    const of = (...things: ReturnType<typeof one>[]) => gardenBeauty(hill(things)) - gardenBeauty(hill([]));
    const [plain, fine] = [thingBeauty(one('tulips')), thingBeauty(one('tulips', topLevelOf('tulips')))];
    expect(of(one('tulips'), one('tulips'), one('tulips'), one('tulips', topLevelOf('tulips')))).toBe(fine + plain);
    expect(of(one('tulips'), one('tulips'), one('roses'))).toBe(2 * plain + thingBeauty(one('roses')));
    // Another of a kind never takes beauty away.
    expect(of(one('tulips'), one('tulips'), one('tulips'))).toBe(of(one('tulips'), one('tulips')));
  });

  it('counts tiles only as many as the hill has squares, the finer ones twice', () => {
    const plain = (n: number) => gardenBeauty(hill([], { tiles: row('gravel', Math.min(n, 49)), tileStock: { ...noTileStock(), gravel: Math.max(0, n - 49) } }));
    expect(plain(10) - plain(0)).toBe(10);
    expect(plain(80)).toBe(plain(49));
    expect(gardenBeauty(hill([], { tiles: row('mosaic', 5) })) - plain(0)).toBe(10);
  });

  it('adds for each ring of open land', () => {
    expect(gardenBeauty(hill([], { level: 3 })) - gardenBeauty(hill([], { level: 1 }))).toBe(20);
  });

  it('brought them one by one, all of them to a garden with everything at its finest', () => {
    const things = GARDEN_KEYS.flatMap((k) => Array.from({ length: GARDEN_MOST[k] }, () => one(k, topLevelOf(k))));
    const all = visitorsByBeauty(gardenBeauty(hill(things, { level: 3, tiles: row('mosaic', 49) })));
    expect(all).toHaveLength(8);
    expect(visitorsByBeauty(100)).toEqual(all.slice(0, 3));
    expect(visitorsByBeauty(0)).toEqual([]);
  });

  it('knows every tile kind', () => {
    for (const k of GARDEN_TILE_KEYS) expect(gardenBeauty(hill([], { tiles: row(k, 1) }))).toBeGreaterThan(gardenBeauty(hill([])));
  });
});
