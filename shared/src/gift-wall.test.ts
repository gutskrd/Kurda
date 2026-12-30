import { describe, expect, it } from 'vitest';
import { giftWallCount, giftWallOrder, type GiftWallItem } from './gift-wall.js';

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
