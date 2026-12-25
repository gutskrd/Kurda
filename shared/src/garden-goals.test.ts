import { describe, expect, it } from 'vitest';
import {
  GARDEN_KEYS,
  GARDEN_KINDS,
  GARDEN_LEVELS,
  GARDEN_LOOK_PRICES,
  newGarden,
  nextLevel,
  thingView,
  topLevelOf,
  type GardenState,
  type GardenThing,
  type MyGarden,
} from './garden.js';
import { VISITOR_BEAUTY } from './garden-beauty.js';
import { gardenGoals } from './garden-goals.js';
import { noTileStock } from './garden-tiles.js';

const thing = (id: string, kind: GardenThing['kind'], u: number | null, v: number | null, growth = 0, extra: Partial<GardenThing> = {}): GardenThing => ({
  id,
  kind,
  u,
  v,
  growth,
  harvests: 0,
  held: 0,
  level: 1,
  worn: null,
  ...extra,
});
const mine = (s: GardenState, extra: Partial<MyGarden> = {}): MyGarden => ({
  level: s.level,
  water: s.water,
  poured: s.poured,
  things: s.things.map((t) => thingView(s, t, 0)),
  well: null,
  next: nextLevel(s),
  gewher: 0,
  zer: 0,
  zerBuys: true,
  tiles: [],
  tileStock: noTileStock(),
  woke: false,
  rain: 0,
  ...extra,
});

describe('the garden’s goals', () => {
  it('asks a new garden for a lesson today, points to the first visitor and to the next ring of land', () => {
    const goals = gardenGoals(mine(newGarden('oak', 'patch', 'well')));
    expect(goals.today).toEqual({ learned: false, picked: true, poured: true });
    expect(goals.visitor).toEqual({ kind: 'butterflies', beauty: { done: goals.beauty, of: VISITOR_BEAUTY.butterflies } });
    const ring = GARDEN_LEVELS[0]!;
    expect(goals.season).toEqual({ goal: 'land', to: 2, drops: { done: 0, of: ring.poured }, gewher: { done: 0, of: ring.price } });
  });

  it('marks today done once a lesson has woken the garden, what was ready is picked and the water poured', () => {
    const s: GardenState = { ...newGarden('oak', 'patch', 'well'), water: 0 };
    s.things[1] = { ...s.things[1]!, growth: GARDEN_KINDS.tomatoes.drops * 2, held: 1 };
    expect(gardenGoals(mine(s, { woke: true })).today).toEqual({ learned: true, picked: false, poured: true });
    s.things[1] = { ...s.things[1]!, held: 0 };
    expect(gardenGoals(mine(s, { woke: true })).today).toEqual({ learned: true, picked: true, poured: true });
    expect(gardenGoals(mine({ ...s, water: 4 })).today.poured).toBe(false);
  });

  it('counts drops poured and gems toward the next ring, never past what it asks', () => {
    const ring = GARDEN_LEVELS[0]!;
    const s: GardenState = { ...newGarden('oak', 'patch', 'well'), poured: 12 };
    expect(gardenGoals(mine(s)).season).toMatchObject({ goal: 'land', drops: { done: 12, of: ring.poured } });
    const season = gardenGoals(mine({ ...s, poured: ring.poured + 10 }, { gewher: ring.price * 3 })).season;
    expect(season).toMatchObject({ goal: 'land', drops: { done: ring.poured, of: ring.poured }, gewher: { done: ring.price, of: ring.price } });
  });

  it('turns to the cheapest finer look once all the land is open, and passes over a seedling, the shed and what stands at its finest', () => {
    const grown = GARDEN_KINDS.pumpkin.drops * 2;
    const s: GardenState = {
      level: 3,
      water: 0,
      poured: 999,
      fetchedAt: null,
      things: [
        thing('t', 'tomatoes', 4, 4, grown, { level: topLevelOf('tomatoes') }),
        thing('b', 'bench', 1, 1, 0, { level: 9 }),
        thing('p', 'pumpkin', 2, 2, grown, { level: 5 }),
        thing('r', 'roses', 3, 3, 0),
        thing('shed', 'cabbage', null, null, grown),
      ],
    };
    const season = gardenGoals(mine(s, { gewher: 30 })).season;
    expect(season).toEqual({ goal: 'look', id: 'p', kind: 'pumpkin', to: 9, gewher: { done: 30, of: GARDEN_LOOK_PRICES[1] } });
    expect(gardenGoals(mine({ ...s, things: [s.things[0]!] })).season).toBeNull();
  });

  it('has no next visitor once every animal has come', () => {
    const s: GardenState = { level: 3, water: 0, poured: 999, fetchedAt: null, things: [] };
    const tiles = Array.from({ length: 49 }, (_, i) => ({ u: i % 7, v: Math.floor(i / 7), kind: 'mosaic' as const }));
    const many = GARDEN_KEYS.map((kind) => thing(kind, kind, null, null, 999, { level: topLevelOf(kind) }));
    const goals = gardenGoals(mine({ ...s, things: many }, { tiles }));
    expect(goals.beauty).toBeGreaterThanOrEqual(VISITOR_BEAUTY.nightingale);
    expect(goals.visitor).toBeNull();
  });
});
