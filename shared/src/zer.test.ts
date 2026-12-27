import { describe, expect, it } from 'vitest';
import { GIFTS } from './gift-catalogue.js';
import { ZER_BASE_RATE, ZER_PACKS, formatZerValue, minorDigits, zerValue } from './zer.js';

describe('what Zêr is worth', () => {
  it('is 100 Zêr to the euro', () => {
    expect(ZER_BASE_RATE).toEqual({ amountMinor: 100, currency: 'EUR', zer: 100 });
  });

  it('sells the packs the money model lists, at one price a Zêr', () => {
    expect(ZER_PACKS.map((p) => [p.productId, p.zer, p.priceCents])).toEqual([
      ['app.hevalo.zer.100', 100, 99],
      ['app.hevalo.zer.300', 300, 299],
      ['app.hevalo.zer.500', 500, 499],
    ]);
    for (const pack of ZER_PACKS) {
      // the id names what lands, and a Zêr is a cent each, less a cent for the pack
      expect(pack.productId).toBe(`app.hevalo.zer.${pack.zer}`);
      expect(pack.priceCents).toBe(pack.zer - 1);
    }
    // the biggest buys the dearest gift there is
    expect(ZER_PACKS.at(-1)!.zer).toBeGreaterThanOrEqual(GIFTS.at(-1)!.price);
  });

  it('prices an amount in cents, rounded, never free above nothing', () => {
    expect(zerValue(100)).toEqual({ amountMinor: 100, currency: 'EUR' });
    expect(zerValue(250)).toEqual({ amountMinor: 250, currency: 'EUR' });
    expect(zerValue(20)).toEqual({ amountMinor: 20, currency: 'EUR' });
    expect(zerValue(1)).toEqual({ amountMinor: 1, currency: 'EUR' });
    expect(zerValue(0)).toEqual({ amountMinor: 0, currency: 'EUR' });
  });

  it('takes the store’s own price for the smallest pack', () => {
    expect(zerValue(300, { amountMinor: 99, currency: 'USD', zer: 100 })).toEqual({ amountMinor: 297, currency: 'USD' });
    expect(zerValue(100, { amountMinor: 160, currency: 'JPY', zer: 100 })).toEqual({ amountMinor: 160, currency: 'JPY' });
  });

  it('falls back to euros for a rate it cannot use', () => {
    expect(zerValue(100, { amountMinor: 0, currency: 'USD', zer: 100 })).toEqual({ amountMinor: 100, currency: 'EUR' });
    expect(zerValue(100, { amountMinor: 99, currency: 'dollars', zer: 100 })).toEqual({ amountMinor: 100, currency: 'EUR' });
  });

  it('knows how many decimals a currency has', () => {
    expect(minorDigits('EUR')).toBe(2);
    expect(minorDigits('JPY')).toBe(0);
  });

  it('writes a whole amount without cents and anything else with both, for the reader’s locale', () => {
    expect(formatZerValue(600, 'en')).toBe('≈ €6');
    expect(formatZerValue(50, 'en')).toBe('≈ €0.50');
    expect(formatZerValue(250, 'en')).toBe('≈ €2.50');
    expect(formatZerValue(600, 'de')).toMatch(/^≈ 6\s€$/);
    expect(formatZerValue(50, 'de')).toMatch(/^≈ 0,50\s€$/);
    expect(formatZerValue(300, 'en', { amountMinor: 99, currency: 'USD', zer: 100 })).toBe('≈ $2.97');
    expect(formatZerValue(100, 'en', { amountMinor: 160, currency: 'JPY', zer: 100 })).toBe('≈ ¥160');
    expect(formatZerValue(0, 'en')).toBe('');
  });

  it('writes something for every app language', () => {
    for (const locale of ['en', 'ku', 'de', 'es', 'tr', 'ar', 'fr', 'nl', 'ckb', 'fa', 'sv']) {
      expect(formatZerValue(500, locale)).toMatch(/^≈ \S/);
      expect(formatZerValue(250, locale)).toMatch(/^≈ \S/);
    }
  });
});
