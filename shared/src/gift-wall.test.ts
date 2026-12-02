import { describe, expect, it } from 'vitest';
import type { CollectionGift } from './collection.js';
import { giftWallCount, giftWallGiving, giftWallItems, giftWallOrder, giftWallPlus, type GiftWallItem } from './gift-wall.js';

const item = (sku: string, over: Partial<GiftWallItem> = {}): GiftWallItem => ({
  sku,
  name: sku,
  category: 'gift',
  assetUrl: null,
  count: 1,
  lastAt: '2026-11-01T00:00:00.000Z',
  tier: 'common',
  people: [],
  ...over,
});

describe('the gift wall’s shelf', () => {
  it('puts Hevalo+ first, a year before a month, then the rarer tier, the dearer gift, the more often given and the newest', () => {
    const shelf = giftWallOrder([
      item('gift-cay', { count: 9 }),
      item('gift-heyv', { tier: 'grand', price: 20_000 }),
      item('plus-month', { plus: 'month', tier: 'rare' }),
      item('gift-roj', { tier: 'grand', price: 50_000 }),
      item('gift-pet', { tier: 'legendary' }),
      item('gift-gul', { count: 2, lastAt: '2026-10-01T00:00:00.000Z' }),
      item('gift-lale', { count: 2, lastAt: '2026-11-20T00:00:00.000Z' }),
      item('plus-year', { plus: 'year', tier: 'grand' }),
    ]);
    expect(shelf.map((g) => g.sku)).toEqual(['plus-year', 'plus-month', 'gift-roj', 'gift-heyv', 'gift-pet', 'gift-cay', 'gift-lale', 'gift-gul']);
  });

  it('settles a tie by the sku, so every screen shows the same shelf, and leaves the list it was given alone', () => {
    const given = [item('b'), item('a')];
    expect(giftWallOrder(given).map((g) => g.sku)).toEqual(['a', 'b']);
    expect(given.map((g) => g.sku)).toEqual(['b', 'a']);
  });

  it('counts every gift that came, however many of a kind', () => {
    expect(giftWallCount([item('a', { count: 3 }), item('b', { count: 2 })])).toBe(5);
    expect(giftWallCount([])).toBe(0);
  });
});

describe('the wall from a collection', () => {
  const received = (sku: string, over: Partial<CollectionGift> = {}): CollectionGift => ({
    sku,
    name: sku,
    category: sku.startsWith('plus-') ? 'plus_gift' : 'gift',
    assetUrl: null,
    count: 1,
    lastAt: '2026-11-01T00:00:00.000Z',
    people: [],
    ...over,
  });
  const azad = { id: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null };

  it('gives each gift its tier and price from the catalogue, and tags Hevalo+ with its length', () => {
    const items = giftWallItems([received('gift-cay'), received('gift-heyv'), received('gift-pet'), received('plus-gift-year'), received('sticker-old')]);
    expect(items.map((g) => [g.sku, g.tier, g.plus, g.price])).toEqual([
      ['gift-cay', 'common', null, 1],
      ['gift-heyv', 'grand', null, 20_000],
      ['gift-pet', 'legendary', null, 2_000],
      ['plus-gift-year', 'legendary', 'year', null],
      ['sticker-old', 'common', null, null],
    ]);
    expect(giftWallOrder(items)[0]!.sku).toBe('plus-gift-year');
  });

  it('ribbons the Hevalo+ given most lately, by its newest giver, and none without one', () => {
    const items = giftWallItems([
      received('plus-gift-year', { lastAt: '2026-10-01T00:00:00.000Z', people: [{ person: null, at: '2026-10-01T00:00:00.000Z' }] }),
      received('plus-gift-month', { lastAt: '2026-11-20T00:00:00.000Z', people: [{ person: azad, at: '2026-11-20T00:00:00.000Z' }] }),
    ]);
    expect(giftWallPlus(items)).toEqual({ term: 'month', from: azad });
    expect(giftWallPlus(giftWallItems([received('gift-cay')]))).toBeNull();
  });

  it('shows a giver’s seal only once they have given someone a gift', () => {
    expect(giftWallGiving({ givenTo: 31 })).toEqual({ level: 4, givenTo: 31 });
    expect(giftWallGiving({ givenTo: 0 })).toBeNull();
    expect(giftWallGiving(undefined)).toBeNull();
  });
});
