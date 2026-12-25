import { describe, expect, it } from 'vitest';
import { GARDEN_KEYS, GARDEN_KINDS, GARDEN_MOST, newGarden, thingView, type GardenKey, type GardenThingView } from '@kurda/shared';
import { SEED_STALLS, isEnough, pickStall, shortOf, stallShelf, type SeedStall } from './stalls';

const TODAY = '2026-12-25';
const fresh = newGarden('oak', 'patch', 'well');
const things: GardenThingView[] = fresh.things.map((x) => thingView(fresh, x, Date.parse(TODAY)));
const garden = (over: Partial<Parameters<typeof stallShelf>[1]> = {}) => ({ days: 40, today: TODAY, zerBuys: true, gewher: 100, zer: 0, things, ...over });
const priceOf = (k: GardenKey): number => GARDEN_KINDS[k].price;

/** A garden holding as many of `kind` as it can. */
const full = (kind: GardenKey): GardenThingView[] => [
  ...things.filter((x) => x.kind !== kind),
  ...Array.from({ length: GARDEN_MOST[kind] }, (_, i) => ({ ...things[0]!, id: `x${i}`, kind })),
];

describe('Hamo’s stalls', () => {
  it('sell every kind that is for sale, each on one shelf, and never a keepsake or a second well', () => {
    const sold = SEED_STALLS.flatMap((s) => stallShelf(s, garden({ gewher: 9999, zer: 9999, today: '2027-04-01' })).kinds);
    expect(new Set(sold).size).toBe(sold.length);
    expect([...sold].sort()).toEqual(GARDEN_KEYS.filter((k) => GARDEN_KINDS[k].family !== 'keepsake' && k !== 'well').sort());
  });

  it('put what the gems cover first, then the rest from the nearest price, and mark the next one', () => {
    const { kinds, next } = stallShelf('food', garden({ gewher: 35 }));
    expect(kinds.slice(0, 2)).toEqual(['tomatoes', 'cabbage']);
    expect(next).toBe('pumpkin');
    const waiting = kinds.slice(2).filter((k) => GARDEN_KINDS[k].currency === 'gewher' && !isEnough(k, garden())).map(priceOf);
    expect(waiting).toEqual([...waiting].sort((a, b) => a - b));
  });

  it('never call a kind sold for Zêr alone the next one, however near it is', () => {
    const { kinds, next } = stallShelf('food', garden({ gewher: 9999, zer: 0 }));
    expect(next).toBeNull();
    expect(kinds.some((k) => GARDEN_KINDS[k].currency === 'zer')).toBe(true);
  });

  it('put a kind the garden is full of last, though the gems cover it', () => {
    const { kinds, next } = stallShelf('flowers', garden({ gewher: 9999, things: full('daisies') }));
    expect(kinds.at(-1)).toBe('daisies');
    expect(next).toBeNull();
  });

  it('show two kinds still closed in the first week, and none after it', () => {
    for (const stall of SEED_STALLS) {
      const early = stallShelf(stall, garden({ days: 2 }));
      expect(early.soon.length).toBeLessThanOrEqual(2);
      expect(early.soon.some((k) => early.kinds.includes(k))).toBe(false);
      expect(stallShelf(stall, garden()).soon).toEqual([]);
    }
    expect(stallShelf('flowers', garden({ days: 2 }))).toMatchObject({ kinds: ['daisies', 'tulips'], soon: ['poppies', 'narcissus'] });
  });

  it('count what is missing in the kind’s own money', () => {
    expect(shortOf('tulips', garden({ gewher: 20 }))).toBe(10);
    expect(shortOf('tulips', garden())).toBe(0);
    const rare = GARDEN_KEYS.find((k) => GARDEN_KINDS[k].currency === 'zer')!;
    expect(shortOf(rare, garden({ gewher: 9999, zer: 100 }))).toBe(priceOf(rare) - 100);
  });

  it('open on the stall asked for, else the first', () => {
    expect(pickStall('things')).toBe<SeedStall>('things');
    expect(pickStall('potions')).toBe<SeedStall>('flowers');
    expect(pickStall(null)).toBe<SeedStall>('flowers');
  });
});
