import { describe, expect, it } from 'vitest';
import { isCircleWork } from './circle-works.js';
import {
  GARDEN_KEYS,
  GARDEN_KINDS,
  zerForGems,
  zerPriceOf,
  GARDEN_HOLD_DAYS,
  GARDEN_LEVELS,
  GARDEN_MOST,
  GARDEN_RAISE,
  GARDEN_SIDE,
  GARDEN_TOP_LEVEL,
  GARDEN_WATER_MOST,
  GARDEN_FIRST_WELL,
  LANDING_ORDER,
  WELL_HURRY,
  WELL_LEVELS,
  WELL_RESTS,
  WELL_TOP_LEVEL,
  TREE_CROP_DROPS,
  cropGewherOf,
  TREE_GROWN_DROPS,
  clockOf,
  fetchWater,
  gardenGlimpse,
  gardenNewDay,
  hurryPrice,
  gardenUse,
  harvestEvery,
  harvestThing,
  squareNextTo,
  isOpen,
  isReady,
  keepsakesDue,
  landingFor,
  lookOf,
  moveThing,
  standsOn,
  newGarden,
  nextLevel,
  pourGarden,
  raiseOf,
  raiseThing,
  ringOf,
  roomFor,
  stageOf,
  thingView,
  topLevelOf,
  towardOf,
  type GardenKey,
  type GardenState,
  type MyGarden,
  type GardenThing,
  GARDEN_STEP_MOST,
  wellReadyIn,
} from './garden.js';
import { gardenBuys, gardenNextStep, gardenStepThing, gardenTap } from './garden-step.js';
import { TREE_SPECIES } from './tree.js';
import { noTileStock } from './garden-tiles.js';

const thing = (id: string, kind: GardenKey, u: number | null, v: number | null, growth = 0, extra: Partial<GardenThing> = {}): GardenThing => ({
  id,
  kind,
  u,
  v,
  growth,
  harvests: 0,
  held: 0,
  level: 1,
  ...extra,
});

const garden = (things: GardenThing[], extra: Partial<GardenState> = {}): GardenState => ({ level: 1, water: 0, poured: 0, fetchedAt: null, things, ...extra });

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 1, 9);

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

  it('sells a decoration for gems or a tenth as many Zêr, rounded up to a tidy 5, and what gathers gems for gems alone', () => {
    expect([zerPriceOf('daisies'), zerPriceOf('crownImperials'), zerPriceOf('flowerBush'), zerPriceOf('bench'), zerPriceOf('birdhouse')]).toEqual([5, 10, 10, 15, 15]);
    expect([zerPriceOf('beru'), zerPriceOf('spindar'), zerPriceOf('behiv')]).toEqual([15, 20, 30]);
    for (const key of GARDEN_KEYS) {
      const zer = zerPriceOf(key);
      if (gardenUse(key) === 'harvest' || key === 'well' || GARDEN_KINDS[key].currency !== 'gewher') expect(zer, key).toBeNull();
      else expect(zer! * 10, key).toBeGreaterThanOrEqual(GARDEN_KINDS[key].price);
    }
    expect([zerForGems(0), zerForGems(5), zerForGems(50), zerForGems(51), zerForGems(400)]).toEqual([0, 5, 5, 10, 40]);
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

  it('gives tall things room: a new tree lands beside another across the view, never just in front of or behind it', () => {
    const s = garden([thing('w', 'well', 3, 3)]);
    expect([[2, 4], [4, 2]]).toContainEqual(landingFor(s, null, 'apple'));
    const crowding = [[2, 2], [2, 3], [3, 2], [3, 4], [4, 3], [4, 4]];
    expect(crowding).not.toContainEqual(landingFor(garden([thing('w', 'well', 3, 3)], { level: 2 }), null, 'kaj'));
  });

  it('keeps low things out from behind tall ones, setting them down at the front of the land', () => {
    const s = garden([thing('t', 'beru', 3, 3)]);
    expect(landingFor(s, null, 'daisies')).toEqual([4, 4]);
    const behind = [[2, 2], [2, 3], [3, 2]];
    let crowded = garden([thing('t', 'beru', 3, 3)]);
    for (let i = 0; i < 5; i++) {
      const square = landingFor(crowded, null, 'tulips')!;
      expect(behind).not.toContainEqual(square);
      crowded = garden([...crowded.things, thing(`f${i}`, 'tulips', square[0], square[1])]);
    }
  });

  it('leans tall things to the back of the land and low ones to the front, as in a garden border', () => {
    const s = garden([], { level: 3 });
    const tree = landingFor(s, null, 'apple')!;
    const bed = landingFor(s, null, 'cabbage')!;
    expect(tree[0] + tree[1]).toBeLessThan(bed[0] + bed[1]);
  });

  it('opens the next ring only once enough drops are poured, and says how many are left', () => {
    expect(nextLevel({ level: 1, poured: 10 })).toEqual({ to: 2, price: 250, poured: 40, dropsLeft: 30 });
    expect(nextLevel({ level: 2, poured: 200 })?.dropsLeft).toBe(0);
    expect(nextLevel({ level: 3, poured: 999 })).toBeNull();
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
    expect(thingView(out.state, out.state.things[1]!, NOW).watered).toBe(true);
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
    expect(thingView(out.state, out.state.things[0]!, NOW)).toMatchObject({ ready: true, pays: 3, perDay: 3 });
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
    expect(thingView(s, s.things[0]!, NOW).full).toBe(true);
    const picked = harvestThing(s, 'a')!;
    expect(picked.gewher).toBe(GARDEN_KINDS.apple.yields * GARDEN_HOLD_DAYS);
    expect(thingView(picked.state, picked.state.things[0]!, NOW).full).toBe(false);
  });

  it('lets a grown tree bear every twenty drops for the bag and a member’s Zêr, and stops it drinking while its crop waits', () => {
    const oak = thing('o', 'beru', 3, 3, TREE_GROWN_DROPS * 2);
    const first = pourGarden(garden([oak], { water: 40 }), 40);
    expect(first.poured).toBe(TREE_CROP_DROPS);
    expect(first.ready).toEqual(['o']);
    expect(towardOf(first.state.things[0]!)).toBeNull();
    const picked = harvestThing(first.state, 'o')!;
    expect([picked.gewher, picked.tree, picked.crop]).toEqual([0, true, 3]);
    expect(isReady(picked.state.things[0]!)).toBe(false);
    expect(pourGarden(picked.state, 20).poured).toBe(TREE_CROP_DROPS);
  });

  it('picks a fruit tree’s gems and its crop together', () => {
    const tree = thing('a', 'hinar', 3, 3, (TREE_GROWN_DROPS + TREE_CROP_DROPS) * 2, { held: 8 });
    const picked = harvestThing(garden([tree]), 'a')!;
    expect([picked.gewher, picked.tree, picked.crop]).toEqual([8, true, 10]);
    expect(picked.state.things[0]).toMatchObject({ held: 0, harvests: 1 });
  });

  it('finds the next square of a row: beside the last, on along it, then the row after, and none on a full hill', () => {
    const s = garden([]);
    expect(squareNextTo({ ...s, things: [thing('a', 'tulips', 2, 2, 0)] }, 2, 2)).toEqual([3, 2]);
    const row = [2, 3, 4].map((u) => thing(`r${u}`, 'tulips', u, 2, 0));
    expect(squareNextTo({ ...s, things: row }, 4, 2)).toEqual([4, 3]);
    const all = LANDING_ORDER.filter(([u, v]) => isOpen(u, v, s.level)).map(([u, v]) => thing(`f${u}${v}`, 'flag', u, v, 0));
    expect(squareNextTo({ ...s, things: all }, 3, 3)).toBeNull();
  });

  it('picks everything that stands ready at once, and leaves what does not and what is in the shed', () => {
    const ripe = thing('v', 'tomatoes', 2, 3, GARDEN_KINDS.tomatoes.drops * 2, { held: 2 });
    const bed = thing('p', 'pumpkin', 4, 3, GARDEN_KINDS.pumpkin.drops * 2);
    const tree = thing('a', 'hinar', 3, 3, (TREE_GROWN_DROPS + TREE_CROP_DROPS) * 2, { held: 8 });
    const away = thing('s', 'tomatoes', null, null, GARDEN_KINDS.tomatoes.drops * 2, { held: 2 });
    const s = garden([ripe, bed, tree, away]);
    const all = harvestEvery(s);
    expect(all.picks).toEqual([
      { id: 'v', gewher: 2, tree: false, crop: 0 },
      { id: 'a', gewher: 8, tree: true, crop: 10 },
    ]);
    // the garden after it is the one picking them one by one leaves
    expect(all.state).toEqual(harvestThing(harvestThing(s, 'v')!.state, 'a')!.state);
    expect(harvestEvery(all.state)).toEqual({ state: all.state, picks: [] });
  });

  it('pays every gem-bought tree’s crop in gems by its price, and a rare tree’s in none', () => {
    expect(['beru', 'spindar', 'kaj', 'behiv', 'apple', 'hinar'].map((k) => cropGewherOf(k as GardenKey))).toEqual([3, 5, 6, 8, 9, 10]);
    expect(['payiz', 'miraz', 'sev', 'tomatoes', 'bench'].map((k) => cropGewherOf(k as GardenKey))).toEqual([0, 0, 0, 0, 0]);
  });

  it('shows a crop’s gems on the tree while the day’s crops still pay', () => {
    const s = garden([thing('o', 'beru', 3, 3, (TREE_GROWN_DROPS + TREE_CROP_DROPS) * 2)]);
    expect(thingView(s, s.things[0]!, NOW).pays).toBe(3);
    expect(thingView(s, s.things[0]!, NOW, false).pays).toBe(0);
  });

  it('gives a tree that moved in with years of water one crop, not one for every crop it passed', () => {
    const old = thing('o', 'behiv', 3, 3, 400, { harvests: 3 });
    expect(isReady(old)).toBe(true);
    const out = harvestThing(garden([old]), 'o')!;
    expect([out.gewher, out.tree, out.crop]).toEqual([0, true, 8]);
    expect(isReady(out.state.things[0]!)).toBe(false);
  });

  it('gathers honey each day, sweeter for each bloomed flower bed beside the hive', () => {
    const hive = thing('h', 'beehive', 3, 3);
    const bloom = thing('r', 'roses', 2, 3, GARDEN_KINDS.roses.drops * 2);
    const tulips = thing('t', 'tulips', 3, 2, GARDEN_KINDS.tulips.drops * 2);
    const bud = thing('d', 'daisies', 4, 3, 0);
    const s = garden([hive, bloom, tulips, bud]);
    expect(isReady(hive)).toBe(false);
    expect(thingView(s, hive, NOW).perDay).toBe(GARDEN_KINDS.beehive.yields + 2);
    const out = harvestThing(gardenNewDay(s).state, 'h')!;
    expect(out.gewher).toBe(GARDEN_KINDS.beehive.yields + 2);
    expect(isReady(out.state.things[0]!)).toBe(false);
  });
});

describe('the well', () => {
  it('brings its level’s drops when fetched, then rests until its time is up, when it is full again', () => {
    const s = garden([thing('w', 'well', 3, 3, 0, { level: 2 })], { water: 5 });
    expect(wellReadyIn(s, NOW)).toBe(0);
    expect(thingView(s, s.things[0]!, NOW)).toMatchObject({ ready: true, pays: 0, perDay: 0, fetch: { drops: 5, rest: 240 } });
    const got = fetchWater(s, NOW);
    if (typeof got === 'string') throw new Error(got);
    expect([got.drops, got.gewher, got.state.water, got.state.fetchedAt]).toEqual([5, 0, 10, NOW]);
    expect(wellReadyIn(got.state, NOW + 60 * MIN)).toBe(180 * MIN);
    expect(thingView(got.state, got.state.things[0]!, NOW + 60 * MIN).ready).toBe(false);
    expect(fetchWater(got.state, NOW + 60 * MIN)).toBe('resting');
    expect(wellReadyIn(got.state, NOW + 240 * MIN)).toBe(0);
    expect(fetchWater(got.state, NOW + 240 * MIN)).toMatchObject({ drops: 5, gewher: 0 });
  });

  it('fetches a resting well at once for the gems its time left asks, the lower price when it has fallen, and refuses one that rose', () => {
    const s = garden([thing('w', 'well', 3, 3)], { fetchedAt: NOW });
    const left = (m: number) => NOW + 240 * MIN - m * MIN;
    expect(fetchWater(s, left(100), 6)).toMatchObject({ drops: 4, gewher: 6 });
    expect(fetchWater(s, left(100), 99)).toMatchObject({ gewher: 6 });
    expect(fetchWater(s, left(100), 5)).toBe('price');
    expect(fetchWater(s, left(3), 2)).toMatchObject({ gewher: 1 });
    expect(fetchWater(s, left(0), 0)).toMatchObject({ gewher: 0 });
  });

  it('asks fewer gems the less time is left, a gem in the last five minutes and ten with four hours to go', () => {
    expect(hurryPrice(0)).toBe(0);
    expect(hurryPrice(-5)).toBe(0);
    expect(hurryPrice(1)).toBe(1);
    expect(hurryPrice(5 * MIN)).toBe(1);
    expect(hurryPrice(5 * MIN + 1)).toBe(2);
    expect(hurryPrice(59 * MIN)).toBe(4);
    expect(hurryPrice(240 * MIN)).toBe(10);
    WELL_HURRY.forEach((h, i) => i > 0 && expect([h.within, h.gewher]).toEqual([expect.any(Number), expect.any(Number)]));
    WELL_HURRY.forEach((h, i) => i > 0 && expect(h.gewher).toBeGreaterThan(WELL_HURRY[i - 1]!.gewher));
    expect(WELL_HURRY.at(-1)!.within).toBe(Math.max(...WELL_RESTS));
  });

  it('counts a wait down in whole hours, minutes and seconds, rounding a part second up', () => {
    expect(clockOf(240 * MIN)).toEqual({ hours: 4, minutes: 0, seconds: 0 });
    expect(clockOf(61 * MIN + 1500)).toEqual({ hours: 1, minutes: 1, seconds: 2 });
    expect(clockOf(1)).toEqual({ hours: 0, minutes: 0, seconds: 1 });
    expect(clockOf(-5)).toEqual({ hours: 0, minutes: 0, seconds: 0 });
  });

  it('fetches only what the garden’s store has room for, and nothing when it is full', () => {
    const s = garden([thing('w', 'well', 3, 3)], { water: GARDEN_WATER_MOST - 3 });
    expect(fetchWater(s, NOW)).toMatchObject({ drops: 3, state: { water: GARDEN_WATER_MOST } });
    expect(fetchWater(garden([thing('w', 'well', 3, 3)], { water: GARDEN_WATER_MOST }), NOW)).toBe('full');
    expect(fetchWater(garden([]), NOW)).toBe('nowell');
  });

  it('stays in the garden: it moves to another square but never into the shed', () => {
    const s = garden([thing('w', 'well', 3, 3)]);
    expect(moveThing(s, 'w', null)).toBe('stays');
    expect(moveThing(s, 'w', [2, 2])).toMatchObject({ things: [{ u: 2, v: 2 }] });
  });

  it('reaches the four corners from its third look, and gives its sides twice the water from its fifth', () => {
    const at = (level: number) => {
      const s = garden([thing('w', 'well', 3, 3, 0, { level }), thing('side', 'pumpkin', 2, 3), thing('corner', 'pumpkin', 2, 2), thing('far', 'pumpkin', 1, 3)], { water: 3 });
      return pourGarden(s, 3).state.things.slice(1).map((t) => t.growth);
    };
    expect(at(1)).toEqual([3, 2, 2]);
    expect(at(6)).toEqual([3, 2, 2]);
    expect(at(7)).toEqual([3, 3, 2]);
    expect(at(13)).toEqual([4, 3, 2]);
    expect(at(WELL_TOP_LEVEL)).toEqual([4, 3, 2]);
  });

  it('brings a drop more with each level, from four to twenty-seven, and rests less with each new look, four hours down to one', () => {
    expect(WELL_LEVELS).toHaveLength(WELL_TOP_LEVEL);
    expect(WELL_LEVELS.map((w) => w.drops)).toEqual(Array.from({ length: WELL_TOP_LEVEL }, (_, i) => i + 4));
    expect([WELL_LEVELS[0]!.rest, WELL_LEVELS[3]!.rest, WELL_LEVELS.at(-1)!.rest]).toEqual([240, 210, 60]);
    WELL_LEVELS.forEach((w, i) => i > 0 && expect(w.rest).toBeLessThanOrEqual(WELL_LEVELS[i - 1]!.rest));
  });

  it('keeps no gathering of its own: a lesson’s day gathers gems in harvest things alone', () => {
    const s = garden([thing('w', 'well', 3, 3, 0, { level: 9 })]);
    expect(gardenNewDay(s).state.things[0]!.held).toBe(0);
  });
});

describe('raising things', () => {
  it('prices each step higher than the last, and adds gems a day to harvest things and drops to each of the well’s fetches', () => {
    for (const r of Object.values(GARDEN_RAISE)) r.costs.forEach((c, i) => i > 0 && expect(c).toBeGreaterThan(r.costs[i - 1]!));
    expect(GARDEN_RAISE.crop.costs).toHaveLength(GARDEN_TOP_LEVEL - 1);
    expect(GARDEN_RAISE.well.costs).toHaveLength(WELL_TOP_LEVEL - 1);
    expect(raiseOf('tomatoes', 1)).toEqual({ gewher: 60, more: 1, of: 'gewher' });
    expect(raiseOf('apple', 4)).toEqual({ gewher: GARDEN_RAISE.big.costs[3], more: 1, of: 'gewher', looks: true });
    expect(raiseOf('tomatoes', GARDEN_RAISE.crop.until)).toMatchObject({ more: 0, of: 'look' });
    expect(raiseOf('apple', GARDEN_RAISE.big.until)).toMatchObject({ more: 0, of: 'look' });
    expect(raiseOf('well', 1)).toEqual({ gewher: 150, more: 1, of: 'water' });
    expect(raiseOf('well', 3)).toMatchObject({ more: 1, of: 'water', looks: true, rest: 210 });
    expect(raiseOf('well', 6)).toMatchObject({ reach: 'corners', looks: true, rest: 180 });
    expect(raiseOf('well', 12)).toMatchObject({ reach: 'twice', looks: true, rest: 120 });
    expect(raiseOf('well', WELL_TOP_LEVEL - 1)).not.toBeNull();
    expect([raiseOf('flag', 1), raiseOf('tomatoes', GARDEN_TOP_LEVEL), raiseOf('well', WELL_TOP_LEVEL), raiseOf('roses', GARDEN_TOP_LEVEL)]).toEqual([null, null, null, null]);
  });

  it('raises what is there to be looked at for its looks alone, never for more gems', () => {
    expect(raiseOf('roses', 1)).toEqual({ gewher: GARDEN_RAISE.flower.costs[0], more: 0, of: 'look' });
    expect(raiseOf('bench', 4)).toEqual({ gewher: GARDEN_RAISE.fine.costs[3], more: 0, of: 'look', looks: true });
    expect(raiseOf('kaj', 1)).toMatchObject({ of: 'look' });
    expect(raiseOf('sev', 1)).toMatchObject({ of: 'look' });
    expect(GARDEN_RAISE.flower.costs[0]).toBeLessThan(GARDEN_RAISE.fine.costs[0]!);
    for (const key of GARDEN_KEYS) {
      const family = GARDEN_KINDS[key].family;
      expect(topLevelOf(key)).toBe(family === 'keepsake' ? 1 : key === 'well' ? WELL_TOP_LEVEL : GARDEN_TOP_LEVEL);
    }
  });

  it('changes a thing’s look every few levels: five looks for a bed or a ring, eight for the well', () => {
    expect([1, 4, 5, 8, 9, 17, 20].map((l) => lookOf('pumpkin', l))).toEqual([1, 1, 2, 2, 3, 5, 5]);
    expect([1, 3, 4, 7, 22, 24].map((l) => lookOf('well', l))).toEqual([1, 1, 2, 3, 8, 8]);
    expect([topLevelOf('pumpkin'), topLevelOf('beehive'), topLevelOf('well'), topLevelOf('flag')]).toEqual([GARDEN_TOP_LEVEL, GARDEN_TOP_LEVEL, WELL_TOP_LEVEL, 1]);
  });

  it('keeps the first steps within days of a light learner’s gems, no step past a keen week, and each top weeks away', () => {
    const light = 65;
    const keen = 250;
    const sum = (costs: readonly number[]) => costs.reduce((a, b) => a + b, 0);
    for (const r of Object.values(GARDEN_RAISE)) {
      expect(r.costs[0]! / light).toBeLessThanOrEqual(3);
      expect(Math.max(...r.costs)).toBeLessThanOrEqual(GARDEN_STEP_MOST);
      expect([...r.costs].sort((a, b) => a - b)).toEqual(r.costs);
    }
    expect(GARDEN_STEP_MOST / keen).toBeLessThan(7);
    expect(sum(GARDEN_RAISE.crop.costs) / keen).toBeGreaterThan(25);
    expect(sum(GARDEN_RAISE.well.costs) / keen).toBeGreaterThan(45);
  });

  it('raises a grown thing, a well or a bench a level, standing or in the shed, and refuses a keepsake, a bud and the top', () => {
    const s = garden([
      thing('v', 'tomatoes', 2, 3, GARDEN_KINDS.tomatoes.drops * 2),
      thing('y', 'cabbage', 3, 2),
      thing('b', 'bench', 4, 3),
      thing('k', 'flag', 5, 3),
      thing('d', 'daisies', 1, 3),
      thing('w', 'well', null, null),
      thing('top', 'pumpkin', 3, 4, GARDEN_KINDS.pumpkin.drops * 2, { level: GARDEN_TOP_LEVEL }),
    ]);
    const up = raiseThing(s, 'v');
    expect(up).toMatchObject({ gewher: 60, level: 2 });
    if (typeof up === 'string') throw new Error(up);
    expect(thingView(up.state, up.state.things[0]!, NOW).perDay).toBe(GARDEN_KINDS.tomatoes.yields + 1);
    expect(raiseThing(s, 'w')).toMatchObject({ gewher: 150, level: 2 });
    expect(raiseThing(s, 'b')).toMatchObject({ gewher: GARDEN_RAISE.fine.costs[0], level: 2 });
    expect([raiseThing(s, 'y'), raiseThing(s, 'd'), raiseThing(s, 'k'), raiseThing(s, 'top'), raiseThing(s, 'nope')]).toEqual(['growing', 'growing', 'keepsake', 'top', 'missing']);
  });
});

describe('how many of a kind', () => {
  it('keeps what gathers gems few, and lets flowers, bushes and benches fill a row across the hill', () => {
    expect([GARDEN_MOST.well, GARDEN_MOST.beehive, GARDEN_MOST.apple, GARDEN_MOST.kaj, GARDEN_MOST.pumpkin]).toEqual([1, 1, 1, 1, 2]);
    for (const k of GARDEN_KEYS) {
      if (GARDEN_KINDS[k].yields > 0) expect(GARDEN_MOST[k], k).toBeLessThanOrEqual(2);
      if (GARDEN_KINDS[k].family === 'flower' || k === 'flowerBush' || k === 'bench') expect(GARDEN_MOST[k], k).toBeGreaterThan(GARDEN_SIDE);
    }
    // One of everything leaves room on the open hill for a learner's own choice of more.
    expect(GARDEN_KEYS.filter((k) => !isCircleWork(k)).length).toBeLessThan(GARDEN_SIDE * GARDEN_SIDE - 10);
  });

  it('lets a whole garden at its top gather a steady day’s gems, not a runaway one', () => {
    const topDay = (k: GardenKey) => {
      let day = GARDEN_KINDS[k].yields;
      for (let l = 1; l < topLevelOf(k); l++) day += raiseOf(k, l)?.of === 'gewher' ? raiseOf(k, l)!.more : 0;
      return day;
    };
    const most = GARDEN_KEYS.filter((k) => GARDEN_KINDS[k].yields > 0).reduce((n, k) => n + topDay(k) * GARDEN_MOST[k], 0);
    expect(most).toBeGreaterThan(90);
    expect(most).toBeLessThanOrEqual(150);
  });

  it('counts what stands and what waits in the shed', () => {
    const s = garden([thing('w', 'well', null, null), thing('p', 'pumpkin', 2, 3)]);
    expect([roomFor(s, 'well'), roomFor(s, 'pumpkin'), roomFor(s, 'beehive')]).toEqual([false, true, true]);
    expect(roomFor(garden([thing('p', 'pumpkin', 2, 3), thing('q', 'pumpkin', 4, 3)]), 'pumpkin')).toBe(false);
  });
});

describe('moving things', () => {
  it('moves onto a free square or into the shed, and refuses a closed square or one something else stands on', () => {
    const a = thing('a', 'bench', 2, 3);
    const b = thing('b', 'well', null, null);
    const s = garden([a, b]);
    const moved = moveThing(s, 'b', [3, 3]) as GardenState;
    expect(moved.things.map((t) => [t.id, t.u, t.v])).toEqual([['a', 2, 3], ['b', 3, 3]]);
    expect(moveThing(s, 'b', [2, 3])).toBe('taken');
    expect(moveThing(s, 'a', [2, 3])).toEqual(s);
    expect((moveThing(s, 'a', null) as GardenState).things[0]).toMatchObject({ u: null, v: null });
    expect(moveThing(s, 'a', [0, 0])).toBe('closed');
    expect(moveThing(s, 'nope', null)).toBe('missing');
  });

  it('tells the apps what else stands on a square, leaving out the thing being moved', () => {
    const things = [thing('a', 'bench', 2, 3), thing('b', 'well', 3, 3), thing('c', 'flag', null, null)];
    expect(standsOn(things, 3, 3)?.id).toBe('b');
    expect(standsOn(things, 3, 3, 'a')?.id).toBe('b');
    expect(standsOn(things, 3, 3, 'b')).toBeNull();
    expect(standsOn(things, 4, 4)).toBeNull();
  });
});

describe('keepsakes and the glimpse', () => {
  it('gives each keepsake once, when its moment comes', () => {
    expect(keepsakesDue(new Set(), { days: 7, poured: 10 })).toEqual(['flag']);
    expect(keepsakesDue(new Set<GardenKey>(['flag']), { days: 30, poured: 120, promoted: true })).toEqual(['sunStone', 'awardCup', 'kilim']);
    expect(keepsakesDue(new Set<GardenKey>(['flag', 'sunStone', 'awardCup', 'kilim']), { days: 400, poured: 9999, promoted: true })).toEqual([]);
  });

  it('gives the apple cup for the finished lesson road, and only for that', () => {
    const rest = new Set<GardenKey>(['flag', 'sunStone', 'awardCup', 'kilim']);
    expect(keepsakesDue(rest, { days: 400, poured: 9999, promoted: true, road: false })).toEqual([]);
    expect(keepsakesDue(rest, { road: true })).toEqual(['appleCup']);
    expect(keepsakesDue(new Set<GardenKey>([...rest, 'appleCup']), { road: true })).toEqual([]);
  });

  it('starts a garden with an oak sapling, a tomato patch the first fetch ripens, and a full well beside the patch', () => {
    const s = newGarden('oak', 'patch', 'well');
    expect(s.things.map((t) => [t.id, t.kind, t.u, t.v])).toEqual([
      ['oak', 'beru', 3, 3],
      ['patch', 'tomatoes', 4, 3],
      ['well', 'well', GARDEN_FIRST_WELL.u, GARDEN_FIRST_WELL.v],
    ]);
    expect([s.water, s.fetchedAt, wellReadyIn(s, NOW)]).toEqual([0, null, 0]);
    const patch = s.things[1]!;
    expect(isReady(patch)).toBe(false);
    const fetched = fetchWater(s, NOW);
    if (typeof fetched === 'string') throw new Error(fetched);
    const poured = pourGarden(fetched.state, fetched.state.water);
    expect(isReady(poured.state.things.find((t) => t.id === 'patch')!)).toBe(true);
    expect(poured.state.things.find((t) => t.id === 'oak')!.growth).toBeGreaterThan(0);
  });

  it('says the one thing most worth doing next, from a first visit to a full hill', () => {
    const view = (s: GardenState, gewher: number, now = NOW): MyGarden => ({
      level: s.level,
      water: s.water,
      poured: s.poured,
      things: s.things.map((t) => thingView(s, t, now)),
      well: s.things.some((t) => t.kind === 'well') ? { id: 'well', drops: 4, rest: 240, readyIn: wellReadyIn(s, now), hurry: 0 } : null,
      next: nextLevel(s),
      gewher,
      zer: 0,
      zerBuys: false,
      tiles: [],
      tileStock: noTileStock(),
    });
    const start = newGarden('oak', 'patch', 'well');
    expect(gardenNextStep(view(start, 0))).toBe('fetch');
    const fetched = fetchWater(start, NOW);
    if (typeof fetched === 'string') throw new Error(fetched);
    expect(gardenNextStep(view(fetched.state, 0))).toBe('pour');
    const poured = pourGarden(fetched.state, 1, 'patch').state;
    expect(gardenNextStep(view(poured, 0))).toBe('pick');
    const picked = pourGarden(harvestThing(poured, 'patch')!.state, 99).state;
    const cheapest = Math.min(...GARDEN_KEYS.map((k) => GARDEN_KINDS[k]).filter((k) => k.currency === 'gewher').map((k) => k.price));
    expect(gardenNextStep(view(picked, cheapest))).toBe('plant');
    expect(gardenNextStep(view(picked, cheapest - 1))).toBe('wait');
    expect(gardenNextStep(view(picked, 0, NOW + 240 * MIN))).toBe('fetch');
    expect(gardenNextStep(view({ ...picked, poured: GARDEN_LEVELS[0]!.poured }, GARDEN_LEVELS[0]!.price))).toBe('land');
    const full = garden(
      LANDING_ORDER.filter(([u, v]) => isOpen(u, v, 1)).map(([u, v], i) => thing(`f${i}`, 'bench', u, v)),
      { water: 0 },
    );
    // On a full hill the gems are for the next land: until they reach it the garden says to save them, whatever they could raise.
    const price = GARDEN_LEVELS[0]!.price;
    expect(gardenNextStep(view(full, price - 1))).toBe('save');
    expect(gardenNextStep(view({ ...full, poured: 0 }, price))).toBe('learn');
    // Nothing is left to buy once a garden has the most of every kind, however many gems it holds.
    const everything = GARDEN_KEYS.flatMap((k) => Array.from({ length: GARDEN_MOST[k] }, (_, i) => thing(`${k}${i}`, k, null, null)));
    expect(gardenBuys({ ...view(garden(everything), 5000), days: 30 })).toEqual([]);
    expect(gardenBuys({ ...view(garden([]), 5000), days: 30 }).length).toBeGreaterThan(15);
  });

  it('raises only with what the next land does not need', () => {
    const grown = thing('well', 'well', 0, 0);
    const bench = LANDING_ORDER.filter(([u, v]) => isOpen(u, v, 1) && (u !== 0 || v !== 0)).map(([u, v], i) => thing(`f${i}`, 'bench', u, v));
    const s = garden([grown, ...bench]);
    const at = (gewher: number, now = NOW): MyGarden => ({
      level: 1,
      water: 0,
      poured: 0,
      things: s.things.map((t) => thingView(s, t, now)),
      well: { id: 'well', drops: 4, rest: 240, readyIn: 60_000, hurry: 0 },
      next: nextLevel(s),
      gewher,
      zer: 0,
      zerBuys: false,
      tiles: [],
      tileStock: noTileStock(),
    });
    const raise = thingView(s, grown, NOW).raise!.gewher;
    const land = GARDEN_LEVELS[0]!.price;
    expect(gardenNextStep(at(raise))).toBe('save');
    expect(gardenNextStep(at(land + raise - 1))).not.toBe('raise');
    expect(gardenNextStep(at(land + raise))).toBe('raise');
    expect(gardenStepThing(at(land + raise), 'raise', false)).toBe('well');
  });

  it('lets one tap do the obvious thing and points at what the next step is done on', () => {
    const view = (s: GardenState, gewher: number, now = NOW): MyGarden => ({
      level: s.level,
      water: s.water,
      poured: s.poured,
      things: s.things.map((t) => thingView(s, t, now)),
      well: s.things.some((t) => t.kind === 'well') ? { id: 'well', drops: 4, rest: 240, readyIn: wellReadyIn(s, now), hurry: 0 } : null,
      next: nextLevel(s),
      gewher,
      zer: 0,
      zerBuys: false,
      tiles: [],
      tileStock: noTileStock(),
    });
    const of = (g: MyGarden, id: string) => g.things.find((t) => t.id === id)!;
    const start = view(newGarden('oak', 'patch', 'well'), 0);
    expect(gardenTap(start, of(start, 'well'))).toBe('fetch');
    expect(gardenTap(start, of(start, 'patch'))).toBe('open');
    expect(gardenStepThing(start, gardenNextStep(start), true)).toBe('well');
    const fetched = fetchWater(newGarden('oak', 'patch', 'well'), NOW);
    if (typeof fetched === 'string') throw new Error(fetched);
    const thirsty = view(fetched.state, 0);
    expect(gardenTap(thirsty, of(thirsty, 'well'))).toBe('open');
    expect(gardenStepThing(thirsty, 'pour', true)).not.toBeNull();
    expect(gardenStepThing(thirsty, 'pour', false)).toBeNull();
    const ripe = view(pourGarden(fetched.state, 1, 'patch').state, 0);
    expect(gardenTap(ripe, of(ripe, 'patch'))).toBe('pick');
    expect(gardenStepThing(ripe, 'pick', false)).toBe('patch');
    expect(gardenStepThing(ripe, 'plant', false)).toBeNull();
    const stored = garden([thing('s', 'roses', null, null, 20)], { water: 3 });
    expect(gardenTap(view(stored, 0), of(view(stored, 0), 's'))).toBe('open');
  });

  it('shows others what stands in the garden, never what waits in the shed or what is held', () => {
    const s = garden([thing('a', 'roses', 2, 3, 20), thing('b', 'well', null, null)], { water: 30 });
    expect(gardenGlimpse(s)).toEqual({ level: 1, tiles: [], theme: 'default', things: [{ kind: 'roses', u: 2, v: 3, stage: 2, ready: false, level: 1 }] });
  });
});
