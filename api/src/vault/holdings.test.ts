import { describe, expect, it } from 'vitest';
import { VAULT_MONTHLY_ZER, vaultQuote } from '@kurda/shared';
import { planSale, rowStanding, vaultItem, vaultItems, type HeldRow } from './holdings.js';

const DAY = 86_400_000;
const NOW = new Date('2026-12-15T12:00:00.000Z');
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);
const url = () => null;

let n = 0;
const row = (over: Partial<HeldRow> = {}): HeldRow => ({
  id: `g${++n}`,
  sku: 'gift-gul',
  name: 'Gul',
  category: 'gift',
  asset_key: null,
  shop_price: 25,
  limited: false,
  price: 25,
  left: 1,
  paid_with: 'zer',
  gewher: false,
  giver_held: false,
  created_at: ago(10),
  ...over,
});

describe('which gift units the vault buys back', () => {
  it('buys a gift its giver paid for in Zêr, a week after it came, at 70% rounded down', () => {
    expect(rowStanding(row())).toMatchObject({ keep: null, zerEach: 17, onHold: false });
    expect(rowStanding(row({ price: 143 }))).toMatchObject({ keep: null, zerEach: 100 });
    expect(rowStanding(row({ category: 'sticker', price: 50 }))).toMatchObject({ keep: null, zerEach: 35 });
    const at = new Date('2026-12-01T09:30:00.000Z');
    expect(rowStanding(row({ created_at: at }))).toMatchObject({ sellableAt: new Date('2026-12-08T09:30:00.000Z') });
  });

  it('never buys Hevalo+, an item to wear, or a gift from a bag, a free gift or the old currency', () => {
    expect(rowStanding(row({ category: 'plus_gift', sku: 'plus-gift-month', price: 0, paid_with: 'bag' }))).toEqual({ keep: 'plus' });
    expect(rowStanding(row({ category: 'background' }))).toEqual({ keep: 'wearable' });
    expect(rowStanding(row({ category: 'icon' }))).toEqual({ keep: 'wearable' });
    expect(rowStanding(row({ paid_with: 'bag' }))).toEqual({ keep: 'from_bag' });
    expect(rowStanding(row({ paid_with: 'free_gift' }))).toEqual({ keep: 'free_gift' });
    expect(rowStanding(row({ gewher: true }))).toEqual({ keep: 'not_zer' });
    expect(rowStanding(row({ price: 0 }))).toEqual({ keep: 'not_zer' });
  });

  it('never buys a unit worth under one Zêr, or more than a whole month’s allowance', () => {
    expect(rowStanding(row({ price: 1 }))).toEqual({ keep: 'too_small' });
    expect(rowStanding(row({ price: 2 }))).toMatchObject({ keep: null, zerEach: 1 });
    expect(rowStanding(row({ price: Math.floor(VAULT_MONTHLY_ZER / 0.7) }))).toMatchObject({ keep: null, zerEach: VAULT_MONTHLY_ZER - 1 });
    expect(rowStanding(row({ price: 5000 }))).toEqual({ keep: 'over_allowance' });
  });

  it('holds, with no date, what came from an account held while it is reviewed', () => {
    expect(rowStanding(row({ giver_held: true }))).toMatchObject({ keep: null, onHold: true });
  });
});

describe('a kind in the vault', () => {
  it('counts what is held, what sells now and when more can, and quotes as a sale takes them', () => {
    const rows = [
      row({ left: 2, created_at: ago(20) }),
      row({ left: 1, created_at: ago(12), price: 30 }),
      row({ left: 1, created_at: ago(11) }),
      row({ left: 3, created_at: ago(3) }),
      row({ left: 4, paid_with: 'bag', created_at: ago(2) }),
      row({ left: 2, giver_held: true, created_at: ago(9) }),
    ];
    const item = vaultItem(rows, NOW, url);
    expect(item).toMatchObject({
      sku: 'gift-gul',
      units: 13,
      sellableNow: 4,
      nextSellableAt: new Date(ago(3).getTime() + 7 * DAY).toISOString(),
      zerEach: 17,
      onHold: 2,
      sellable: true,
      keep: null,
      tier: 'common',
      price: 25,
      lastAt: ago(2).toISOString(),
    });
    expect(item.lots.map((l) => [l.units, l.zerEach])).toEqual([
      [2, 17],
      [1, 21],
      [1, 17],
      [3, 17],
    ]);
    for (const units of [1, 2, 3, 4]) {
      const parts = planSale(rows, units, NOW)!;
      expect(parts.reduce((sum, p) => sum + p.zer, 0)).toBe(vaultQuote(item.lots, units, NOW));
    }
    expect(planSale(rows, 3, NOW)).toEqual([
      { giftId: rows[0]!.id, units: 2, unitPrice: 25, zer: 34 },
      { giftId: rows[1]!.id, units: 1, unitPrice: 30, zer: 21 },
    ]);
    expect(planSale(rows, 5, NOW)).toBeNull();
  });

  it('says why a kind can never be sold', () => {
    expect(vaultItem([row({ paid_with: 'bag' }), row({ paid_with: 'free_gift' })], NOW, url)).toMatchObject({
      sellable: false,
      keep: 'from_bag',
      sellableNow: 0,
      zerEach: null,
      lots: [],
    });
    const plus = vaultItem([row({ sku: 'plus-gift-year', category: 'plus_gift', price: 0, shop_price: 0, paid_with: 'bag' })], NOW, url);
    expect(plus).toMatchObject({ sellable: false, keep: 'plus', plus: 'year', tier: 'legendary', price: null });
  });

  it('keeps each kind apart', () => {
    const items = vaultItems([row(), row({ sku: 'gift-kew', name: 'Kew', price: 300, shop_price: 300 }), row()], NOW, url);
    expect(items.map((i) => [i.sku, i.units])).toEqual([
      ['gift-gul', 2],
      ['gift-kew', 1],
    ]);
  });
});
