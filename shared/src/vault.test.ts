import { describe, expect, it } from 'vitest';
import {
  VAULT_HOLD_DAYS,
  VAULT_MONTHLY_ZER,
  VAULT_SELL_RATE,
  vaultAllowance,
  vaultAllowanceShare,
  vaultMonth,
  vaultOrder,
  vaultQuote,
  vaultResetsAt,
  vaultSellMax,
  vaultSellableFrom,
  vaultSellableNow,
  vaultUnitZer,
  vaultEntry,
  type VaultItem,
  type VaultLot,
} from './vault.js';

const NOW = new Date('2026-12-15T12:00:00.000Z');
const PAST = '2026-12-01T00:00:00.000Z';
const LATER = '2026-12-20T00:00:00.000Z';

const item = (sku: string, over: Partial<VaultItem> = {}): VaultItem => ({
  sku,
  name: sku,
  category: 'gift',
  assetUrl: null,
  tier: 'common',
  price: 10,
  units: 1,
  sellableNow: 0,
  nextSellableAt: null,
  zerEach: null,
  lots: [],
  onHold: 0,
  sellable: false,
  keep: null,
  lastAt: PAST,
  ...over,
});

describe('the vault’s numbers', () => {
  it('pays 70% of what the giver paid, a week after it came, up to 3,000 Zêr a month', () => {
    expect(VAULT_SELL_RATE).toBe(0.7);
    expect(VAULT_HOLD_DAYS).toBe(7);
    expect(VAULT_MONTHLY_ZER).toBe(3000);
  });

  it('rounds a unit down to whole Zêr, never losing one to a float', () => {
    expect(vaultUnitZer(10)).toBe(7);
    expect(vaultUnitZer(30)).toBe(21);
    expect(vaultUnitZer(25)).toBe(17);
    expect(vaultUnitZer(143)).toBe(100);
    expect(vaultUnitZer(3000)).toBe(2100);
    expect(vaultUnitZer(100_000)).toBe(70_000);
    for (let price = 1; price <= 2000; price++) expect(vaultUnitZer(price)).toBe(Math.floor((price * 7) / 10));
  });

  it('brings nothing for a gift of one Zêr, or for nothing at all', () => {
    expect(vaultUnitZer(1)).toBe(0);
    expect(vaultUnitZer(2)).toBe(1);
    expect(vaultUnitZer(0)).toBe(0);
    expect(vaultUnitZer(-5)).toBe(0);
    expect(vaultUnitZer(Number.NaN)).toBe(0);
  });

  it('follows another rate when one is given', () => {
    expect(vaultUnitZer(10, 0.75)).toBe(7);
    expect(vaultUnitZer(100, 0.75)).toBe(75);
  });
});

describe('the month’s allowance', () => {
  it('counts the UTC month, and starts again at the first moment of the next', () => {
    expect(vaultMonth(new Date('2026-12-31T23:59:59.999Z'))).toBe('2026-12-01');
    expect(vaultMonth(new Date('2027-01-01T00:00:00.000Z'))).toBe('2027-01-01');
    expect(vaultResetsAt(new Date('2026-12-31T23:59:59.999Z')).toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(vaultResetsAt(new Date('2026-02-10T00:00:00.000Z')).toISOString()).toBe('2026-03-01T00:00:00.000Z');
  });

  it('says what is paid and left, and how full the meter is', () => {
    expect(vaultAllowance(1200, NOW)).toEqual({ cap: 3000, paid: 1200, left: 1800, resetsAt: '2027-01-01T00:00:00.000Z' });
    expect(vaultAllowance(3500, NOW).left).toBe(0);
    expect(vaultAllowanceShare({ cap: 3000, paid: 750 })).toBe(0.25);
    expect(vaultAllowanceShare({ cap: 3000, paid: 4000 })).toBe(1);
    expect(vaultAllowanceShare({ cap: 0, paid: 0 })).toBe(1);
  });

  it('holds a gift a week from when it came', () => {
    expect(vaultSellableFrom('2026-12-01T10:00:00.000Z').toISOString()).toBe('2026-12-08T10:00:00.000Z');
  });
});

describe('a quote', () => {
  const lots: VaultLot[] = [
    { units: 2, zerEach: 17, sellableAt: PAST },
    { units: 1, zerEach: 21, sellableAt: PAST },
    { units: 3, zerEach: 17, sellableAt: LATER },
  ];

  it('takes the oldest units that can be sold now', () => {
    expect(vaultSellableNow(lots, NOW)).toBe(3);
    expect(vaultQuote(lots, 1, NOW)).toBe(17);
    expect(vaultQuote(lots, 3, NOW)).toBe(17 + 17 + 21);
  });

  it('is null when fewer can be sold now, or for no units', () => {
    expect(vaultQuote(lots, 4, NOW)).toBeNull();
    expect(vaultQuote(lots, 0, NOW)).toBeNull();
    expect(vaultQuote(lots, 1.5, NOW)).toBeNull();
    expect(vaultQuote(lots, 6, new Date(LATER))).toBe(17 * 5 + 21);
  });

  it('lets a sale take only as many as the month’s allowance covers, oldest first', () => {
    expect(vaultSellMax(lots, { left: 3000 }, NOW)).toBe(3);
    expect(vaultSellMax(lots, { left: 40 }, NOW)).toBe(2);
    expect(vaultSellMax(lots, { left: 16 }, NOW)).toBe(0);
    // the third unit costs 21, so 50 stops at two, never skipping to a cheaper one behind it
    expect(vaultSellMax(lots, { left: 50 }, NOW)).toBe(2);
    expect(vaultSellMax(lots, { left: 0 }, NOW)).toBe(0);
  });
});

describe('the vault’s order', () => {
  it('shows the rarest first, as the gift wall does', () => {
    const order = vaultOrder([
      item('gift-cay', { units: 9 }),
      item('gift-heyv', { tier: 'grand', price: 20_000 }),
      item('plus-gift-month', { plus: 'month', tier: 'legendary', price: 0 }),
      item('gift-pet', { tier: 'legendary', price: 2000 }),
      item('gift-gul', { price: 25 }),
    ]);
    expect(order.map((i) => i.sku)).toEqual(['plus-gift-month', 'gift-heyv', 'gift-pet', 'gift-gul', 'gift-cay']);
    expect(order[0]).toMatchObject({ plus: 'month', units: 1 });
  });
});

describe('who is shown the way into the vault', () => {
  const at = Date.parse('2026-12-15T12:00:00.000Z');
  const member = { kind: 'person' as const, knownAdult: true, premiumUntil: '2027-01-15T00:00:00.000Z' };

  it('opens it for a member known to be an adult, and locks it for an adult who could join', () => {
    expect(vaultEntry(member, false, at)).toBe('open');
    expect(vaultEntry({ ...member, premiumUntil: '2026-12-01T00:00:00.000Z' }, true, at)).toBe('locked');
    expect(vaultEntry({ ...member, premiumUntil: null }, true, at)).toBe('locked');
  });

  it('shows nothing to a child’s profile, a guest, anyone not known to be an adult, or an adult who could not join', () => {
    expect(vaultEntry({ ...member, kind: 'child' }, true, at)).toBeNull();
    expect(vaultEntry({ ...member, guest: true }, true, at)).toBeNull();
    expect(vaultEntry({ ...member, knownAdult: false }, true, at)).toBeNull();
    expect(vaultEntry({ ...member, knownAdult: undefined }, true, at)).toBeNull();
    expect(vaultEntry({ ...member, premiumUntil: null }, false, at)).toBeNull();
    expect(vaultEntry(null, true, at)).toBeNull();
  });
});
