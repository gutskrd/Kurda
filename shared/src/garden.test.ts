import { describe, expect, it } from 'vitest';
import {
  GARDEN_CHEAPEST,
  GARDEN_KEYS,
  GARDEN_KINDS,
  GARDEN_HOLD_DAYS,
  GARDEN_LEVELS,
  LANDING_ORDER,
  TREE_CROP_DROPS,
  TREE_GROWN_DROPS,
  gardenGlimpse,
  gardenNewDay,
  gardenNextStep,
  gardenUse,
  harvestThing,
  isOpen,
  isReady,
  keepsakesDue,
  landingFor,
  moveThing,
  newGarden,
  nextLevel,
  pourGarden,
  ringOf,
  stageOf,
  thingView,
  towardOf,
  type GardenKey,
  type GardenState,
  type MyGarden,
  type GardenThing,
} from './garden.js';
import { TREE_SPECIES } from './tree.js';

const thing = (id: string, kind: GardenKey, u: number | null, v: number | null, growth = 0, extra: Partial<GardenThing> = {}): GardenThing => ({
  id,
  kind,
  u,
  v,
  growth,
  harvests: 0,
  held: 0,
  ...extra,
});

const garden = (things: GardenThing[], extra: Partial<GardenState> = {}): GardenState => ({ level: 1, water: 0, earned: 0, poured: 0, things, ...extra });

describe('the garden’s kinds', () => {
  it('prices everything sold in gems except the three rare trees, and sells no keepsake', () => {
    for (const key of GARDEN_KEYS) {
      const k = GARDEN_KINDS[key];
      expect(k.key).toBe(key);
      if (k.family === 'keepsake') expect([k.currency, k.price]).toEqual([null, 0]);
      else if (k.family === 'rare') expect(k.currency).toBe('zer');
      else expect(k.currency).toBe('gewher');
    }
  });

  it('grows every one of the tree’s kinds, so a tree moves in as itself', () => {
    for (const species of TREE_SPECIES) expect(GARDEN_KEYS).toContain(species);
  });

  it('makes vegetables, fruit trees and the beehive the harvest kinds, and everything else a decoration', () => {
    const harvest = GARDEN_KEYS.filter((k) => gardenUse(k) === 'harvest');
    expect(harvest).toEqual(['tomatoes', 'cabbage', 'pumpkin', 'tu', 'apple', 'hinar', 'beehive']);
  });

  it('gathers no gems from what Zêr buys, so Zêr never turns into gems', () => {
    for (const key of GARDEN_KEYS) if (GARDEN_KINDS[key].currency !== 'gewher') expect(gardenUse(key)).toBe('decoration');
  });

  it('earns a vegetable’s seed back within a month of days, the dearer crops giving more from one square', () => {
    const veg = ['tomatoes', 'cabbage', 'pumpkin'] as const;
    for (const key of veg) expect(GARDEN_KINDS[key].price / GARDEN_KINDS[key].yields).toBeLessThanOrEqual(30);
    expect(veg.map((k) => GARDEN_KINDS[k].yields)).toEqual([...veg.map((k) => GARDEN_KINDS[k].yields)].sort((a, b) => a - b));
  });
});

describe('the land', () => {
  it('opens the middle 3 by 3 first, then 5 by 5, then the whole hill', () => {
    const count = (level: 1 | 2 | 3): number => LANDING_ORDER.filter(([u, v]) => isOpen(u, v, level)).length;
    expect([count(1), count(2), count(3)]).toEqual([9, 25, 49]);
    expect(isOpen(-1, 3, 3)).toBe(false);
    expect(isOpen(7, 0, 3)).toBe(false);
  });

  it('lands new things ring by ring from the middle, the front of each ring first', () => {
    expect(LANDING_ORDER[0]).toEqual([3, 3]);
    const rings = LANDING_ORDER.map(([u, v]) => ringOf(u, v));
    expect(rings).toEqual([...rings].sort((a, b) => a - b));
    // The front square of the first ring is the one nearest the viewer.
    expect(LANDING_ORDER[1]).toEqual([4, 4]);
  });

  it('takes the square asked for when it is open and free, and otherwise the next free one', () => {
    const s = garden([thing('t', 'beru', 3, 3)]);
    expect(landingFor(s, [2, 2])).toEqual([2, 2]);
    expect(landingFor(s, [3, 3])).toEqual([4, 4]);
    expect(landingFor(s, [0, 0])).toEqual([4, 4]);
    const full = garden(LANDING_ORDER.filter(([u, v]) => isOpen(u, v, 1)).map(([u, v], i) => thing(`x${i}`, 'daisies', u, v)));
    expect(landingFor(full, null)).toBeNull();
  });

  it('opens the next ring only once enough drops are earned, and says how many lessons are left', () => {
    expect(nextLevel({ level: 1, earned: 10 })).toEqual({ to: 2, price: 250, earned: 40, lessonsLeft: 15 });
    expect(nextLevel({ level: 2, earned: 200 })?.lessonsLeft).toBe(0);
    expect(nextLevel({ level: 3, earned: 999 })).toBeNull();
  });
});

describe('watering', () => {
  it('brings a bed from seeds to a sprout to bloom by the drops it is given', () => {
    const t = thing('f', 'tulips', 2, 3);
    expect(stageOf(t)).toBe(0);
    const once = pourGarden(garden([t], { water: 2 }), 2);
    expect(stageOf(once.state.things[0]!)).toBe(1);
    expect(once.grew).toEqual([{ id: 'f', stage: 1 }]);
    const twice = pourGarden({ ...once.state, water: 10 }, 10);
    expect(stageOf(twice.state.things[0]!)).toBe(2);
    // A bloomed bed drinks nothing more, so the rest of the water stays held.
    expect(twice.poured).toBe(4);
    expect(twice.state.water).toBe(6);
  });

  it('shares the water a drop at a time, the plants still growing up before a grown tree', () => {
    const grown = thing('tree', 'beru', 3, 3, TREE_GROWN_DROPS * 2);
    const a = thing('a', 'tomatoes', 2, 3);
    const b = thing('b', 'cabbage', 3, 2);
    const out = pourGarden(garden([grown, a, b], { water: 4 }), 4);
    expect(out.state.things.map((t) => t.growth)).toEqual([TREE_GROWN_DROPS * 2, 4, 4]);
    expect(out.state.poured).toBe(4);
  });

  it('gives half as much again beside a well', () => {
    const well = thing('w', 'well', 3, 3);
    const near = thing('n', 'pumpkin', 2, 3);
    const far = thing('f', 'pumpkin', 2, 2);
    const out = pourGarden(garden([well, near, far], { water: 4 }), 4);
    expect(out.state.things.find((t) => t.id === 'n')!.growth).toBe(6);
    expect(out.state.things.find((t) => t.id === 'f')!.growth).toBe(4);
    expect(thingView(out.state, out.state.things[1]!).watered).toBe(true);
  });

  it('pours onto one thing alone when asked, and never more than is held', () => {
    const a = thing('a', 'tomatoes', 2, 3);
    const b = thing('b', 'tomatoes', 3, 2);
    const out = pourGarden(garden([a, b], { water: 3 }), 50, 'b');
    expect(out.state.things.map((t) => t.growth)).toEqual([0, 6]);
    expect(out.state.water).toBe(0);
  });

  it('leaves what waits in the shed dry', () => {
    const out = pourGarden(garden([thing('s', 'tulips', null, null)], { water: 5 }), 5);
    expect(out.poured).toBe(0);
  });
});

describe('harvests', () => {
  it('gathers a crop’s first day of gems the moment it ripens, and keeps the crop in its bed once picked', () => {
    const almost = thing('v', 'pumpkin', 2, 3, GARDEN_KINDS.pumpkin.drops * 2 - 2);
    const out = pourGarden(garden([almost], { water: 1 }), 1);
    expect(out.ready).toEqual(['v']);
    expect(thingView(out.state, out.state.things[0]!)).toMatchObject({ ready: true, pays: 3, perDay: 3 });
    const picked = harvestThing(out.state, 'v')!;
    expect([picked.gewher, picked.tree]).toEqual([3, false]);
    expect(picked.state.things[0]).toMatchObject({ id: 'v', held: 0, harvests: 1 });
    expect(isReady(picked.state.things[0]!)).toBe(false);
    expect(harvestThing(picked.state, 'v')).toBeNull();
  });

  it('gathers a day’s gems on each day the learner comes, only for grown harvest kinds standing in the garden', () => {
    const ripe = thing('v', 'tomatoes', 2, 3, GARDEN_KINDS.tomatoes.drops * 2);
    const young = thing('y', 'cabbage', 3, 2, 2);
    const rose = thing('r', 'roses', 4, 3, GARDEN_KINDS.roses.drops * 2);
    const shed = thing('s', 'pumpkin', null, null, GARDEN_KINDS.pumpkin.drops * 2);
    const day = gardenNewDay(garden([ripe, young, rose, shed]));
    expect(day.ready).toEqual(['v']);
    expect(day.state.things.map((t) => t.held)).toEqual([1, 0, 0, 0]);
    expect(gardenNewDay(day.state).ready).toEqual([]);
  });

  it('holds a week of days unpicked and then waits full, whatever the days after', () => {
    let s = garden([thing('a', 'apple', 3, 3, TREE_GROWN_DROPS * 2)]);
    for (let day = 0; day < GARDEN_HOLD_DAYS + 5; day++) s = gardenNewDay(s).state;
    expect(s.things[0]!.held).toBe(GARDEN_KINDS.apple.yields * GARDEN_HOLD_DAYS);
    expect(thingView(s, s.things[0]!).full).toBe(true);
    const picked = harvestThing(s, 'a')!;
    expect(picked.gewher).toBe(GARDEN_KINDS.apple.yields * GARDEN_HOLD_DAYS);
    expect(thingView(picked.state, picked.state.things[0]!).full).toBe(false);
  });

  it('lets a grown tree bear every twenty drops for the bag and a member’s Zêr, and stops it drinking while its crop waits', () => {
    const oak = thing('o', 'beru', 3, 3, TREE_GROWN_DROPS * 2);
    const first = pourGarden(garden([oak], { water: 40 }), 40);
    expect(first.poured).toBe(TREE_CROP_DROPS);
    expect(first.ready).toEqual(['o']);
    expect(towardOf(first.state.things[0]!)).toBeNull();
    const picked = harvestThing(first.state, 'o')!;
    expect([picked.gewher, picked.tree]).toEqual([0, true]);
    expect(isReady(picked.state.things[0]!)).toBe(false);
    expect(pourGarden(picked.state, 20).poured).toBe(TREE_CROP_DROPS);
  });

  it('picks a fruit tree’s gems and its crop together', () => {
    const tree = thing('a', 'hinar', 3, 3, (TREE_GROWN_DROPS + TREE_CROP_DROPS) * 2, { held: 8 });
    const picked = harvestThing(garden([tree]), 'a')!;
    expect([picked.gewher, picked.tree]).toEqual([8, true]);
    expect(picked.state.things[0]).toMatchObject({ held: 0, harvests: 1 });
  });

  it('gives a tree that moved in with years of water one crop, not one for every crop it passed', () => {
    const old = thing('o', 'behiv', 3, 3, 400, { harvests: 3 });
    expect(isReady(old)).toBe(true);
    const out = harvestThing(garden([old]), 'o')!;
    expect([out.gewher, out.tree]).toEqual([0, true]);
    expect(isReady(out.state.things[0]!)).toBe(false);
  });

  it('gathers honey each day, sweeter for each bloomed flower bed beside the hive', () => {
    const hive = thing('h', 'beehive', 3, 3);
    const bloom = thing('r', 'roses', 2, 3, GARDEN_KINDS.roses.drops * 2);
    const tulips = thing('t', 'tulips', 3, 2, GARDEN_KINDS.tulips.drops * 2);
    const bud = thing('d', 'daisies', 4, 3, 0);
    const s = garden([hive, bloom, tulips, bud]);
    expect(isReady(hive)).toBe(false);
    expect(thingView(s, hive).perDay).toBe(GARDEN_KINDS.beehive.yields + 2);
    const out = harvestThing(gardenNewDay(s).state, 'h')!;
    expect(out.gewher).toBe(GARDEN_KINDS.beehive.yields + 2);
    expect(isReady(out.state.things[0]!)).toBe(false);
  });
});

describe('moving things', () => {
  it('swaps with what stands on the square, the shed included, and refuses a closed square', () => {
    const a = thing('a', 'bench', 2, 3);
    const b = thing('b', 'well', null, null);
    const s = garden([a, b]);
    const swapped = moveThing(s, 'b', [2, 3]);
    expect(typeof swapped).toBe('object');
    const after = swapped as GardenState;
    expect(after.things.find((t) => t.id === 'b')).toMatchObject({ u: 2, v: 3 });
    expect(after.things.find((t) => t.id === 'a')).toMatchObject({ u: null, v: null });
    expect(moveThing(s, 'a', [0, 0])).toBe('closed');
    expect(moveThing(s, 'nope', null)).toBe('missing');
  });
});

describe('keepsakes and the glimpse', () => {
  it('gives each keepsake once, when its moment comes', () => {
    expect(keepsakesDue(new Set(), { streak: 7, earned: 10 })).toEqual(['flag']);
    expect(keepsakesDue(new Set<GardenKey>(['flag']), { streak: 30, earned: 120, promoted: true })).toEqual(['sunStone', 'awardCup', 'kilim']);
    expect(keepsakesDue(new Set<GardenKey>(['flag', 'sunStone', 'awardCup', 'kilim']), { streak: 400, earned: 9999, promoted: true })).toEqual([]);
  });

  it('gives the apple cup for the finished lesson road, and only for that', () => {
    const rest = new Set<GardenKey>(['flag', 'sunStone', 'awardCup', 'kilim']);
    expect(keepsakesDue(rest, { streak: 400, earned: 9999, promoted: true, road: false })).toEqual([]);
    expect(keepsakesDue(rest, { road: true })).toEqual(['appleCup']);
    expect(keepsakesDue(new Set<GardenKey>([...rest, 'appleCup']), { road: true })).toEqual([]);
  });

  it('starts a garden with an oak sapling, a tomato patch its first water ripens, and that water for both', () => {
    const s = newGarden('oak', 'patch');
    expect(s.things.map((t) => [t.id, t.kind, t.u, t.v])).toEqual([
      ['oak', 'beru', 3, 3],
      ['patch', 'tomatoes', 4, 3],
    ]);
    expect(s.water).toBe(2);
    const patch = s.things[1]!;
    expect(isReady(patch)).toBe(false);
    const poured = pourGarden(s, s.water);
    expect(isReady(poured.state.things.find((t) => t.id === 'patch')!)).toBe(true);
    expect(poured.state.things.find((t) => t.id === 'oak')!.growth).toBeGreaterThan(0);
  });

  it('says the one thing most worth doing next, from a first visit to a full hill', () => {
    const view = (s: GardenState, gewher: number): MyGarden => ({
      level: s.level,
      water: s.water,
      earned: s.earned,
      poured: s.poured,
      things: s.things.map((t) => thingView(s, t)),
      next: nextLevel(s),
      gewher,
      zer: 0,
      zerBuys: false,
    });
    const start = newGarden('oak', 'patch');
    expect(gardenNextStep(view(start, 0))).toBe('pour');
    const poured = pourGarden(start, start.water).state;
    expect(gardenNextStep(view(poured, 0))).toBe('pick');
    const picked = harvestThing(poured, 'patch')!.state;
    expect(gardenNextStep(view(picked, GARDEN_CHEAPEST))).toBe('plant');
    expect(gardenNextStep(view(picked, GARDEN_CHEAPEST - 1))).toBe('learn');
    expect(gardenNextStep(view({ ...picked, earned: GARDEN_LEVELS[0]!.earned }, GARDEN_LEVELS[0]!.price))).toBe('land');
    const full = garden(
      LANDING_ORDER.filter(([u, v]) => isOpen(u, v, 1)).map(([u, v], i) => thing(`f${i}`, 'bench', u, v)),
      { water: 0 },
    );
    expect(gardenNextStep(view(full, 500))).toBe('learn');
  });

  it('shows others what stands in the garden, never what waits in the shed or what is held', () => {
    const s = garden([thing('a', 'roses', 2, 3, 20), thing('b', 'well', null, null)], { water: 30 });
    expect(gardenGlimpse(s)).toEqual({ level: 1, things: [{ kind: 'roses', u: 2, v: 3, stage: 2, ready: false }] });
  });
});
