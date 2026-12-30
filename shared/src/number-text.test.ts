import { describe, expect, it } from 'vitest';
import { APP_LOCALE_CODES } from './locales.js';
import { megabytesText, numberFormat, numberText, type NumberOptions } from './number-text.js';

/** The languages the platform that runs these tests writes as they should be; Kurdish it does not know. */
const KNOWN = APP_LOCALE_CODES.filter((l) => l !== 'ku' && l !== 'ckb');
const VALUES = [0, 1, 7, 12, 0.5, 1.25, 2.55, 3.14159, 999, 1000, 1299, 9999, 10_000, 12_345.678, 999_999, 1_000_000, 45_600_000, -1, -1299, -12_345.6, 0.1 + 0.2, 1.005, 8.345];

describe('numberFormat', () => {
  it.each(KNOWN)('writes %s just as the platform that knows it does', (locale) => {
    const ways: NumberOptions[] = [
      {},
      { maximumFractionDigits: 0 },
      { maximumFractionDigits: 1 },
      { minimumFractionDigits: 1, maximumFractionDigits: 1 },
      { minimumFractionDigits: 2, maximumFractionDigits: 2 },
      { minimumIntegerDigits: 2 },
      { useGrouping: false },
      { useGrouping: false, maximumFractionDigits: 20 },
    ];
    for (const options of ways) {
      const platform = new Intl.NumberFormat(locale, options);
      for (const value of VALUES) expect(numberFormat(locale, options).format(value), `${value} ${JSON.stringify(options)}`).toBe(platform.format(value));
    }
    for (const options of [{ style: 'percent' }, { style: 'percent', maximumFractionDigits: 1 }] as const) {
      const platform = new Intl.NumberFormat(locale, options);
      for (const value of [0, 0.07, 0.125, 0.5, 1, 12.5]) expect(numberFormat(locale, options).format(value), `${value} of one`).toBe(platform.format(value));
    }
  });

  it('writes Kurdish numbers, which no platform can be trusted with', () => {
    expect([numberText(1299, 'ku'), numberText(3.4, 'ku'), numberText(0.12, 'ku', { style: 'percent' })]).toEqual(['1.299', '3,4', '%12']);
    expect([numberText(1299, 'ckb'), numberText(3.4, 'ckb'), numberText(0.12, 'ckb', { style: 'percent' })]).toEqual(['١٬٢٩٩', '٣٫٤', '١٢٪']);
    expect(numberText(4.99, 'ku', { style: 'currency', currency: 'EUR' })).toBe('4,99\u00a0€');
    expect(numberText(4.99, 'ckb', { style: 'currency', currency: 'EUR' })).toBe('\u200f٤٫٩٩\u00a0€');
  });

  it('gives nothing at all no sign', () => {
    expect(numberText(-0.004, 'en', { maximumFractionDigits: 1 })).toBe('0');
  });

  it('writes a tag it cannot read in plain figures', () => {
    expect(numberText(1299, 'not a language')).toBe('1299');
  });
});

it('megabytesText names the unit as the language does', () => {
  expect(['en', 'ku', 'fr', 'ar', 'fa', 'ckb'].map((locale) => megabytesText(4.2, locale).replace('\u00a0', ' '))).toEqual(['4.2 MB', '4,2 MB', '4,2 Mo', '4.2 م.ب', '۴٫۲ MB', '٤٫٢ MB']);
});
