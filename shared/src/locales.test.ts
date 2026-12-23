/** Which languages the apps list and which a device is given, while one is still being checked (locales.ts). */
import { describe, expect, it } from 'vitest';
import { APP_LOCALES, LOCALES_IN_REVIEW, isAppLocale, localeDir, localeFromTag, offeredLocales } from './locales.js';
import { persianDigits } from './digits.js';

const codes = (current?: string): string[] => offeredLocales(current).map((l) => l.code);

describe('the languages a chooser lists', () => {
  it('leave out one still in review, unless it is the one in use', () => {
    expect(codes()).toEqual(APP_LOCALES.map((l) => l.code).filter((code) => !LOCALES_IN_REVIEW.includes(code)));
    for (const code of LOCALES_IN_REVIEW) {
      expect(codes(code), code).toEqual(APP_LOCALES.map((l) => l.code).filter((c) => c === code || !LOCALES_IN_REVIEW.includes(c)));
      expect(isAppLocale(code), `${code} is a language the apps speak all the same`).toBe(true);
      expect(localeFromTag(code), `no device starts in ${code} by itself`).toBeNull();
    }
  });
});

describe('a language', () => {
  it('is matched to a device by its subtag alone', () => {
    expect(localeFromTag('de-AT')).toBe('de');
    expect(localeFromTag('AR-iq')).toBe('ar');
    expect(localeFromTag('fa-IR')).toBe('fa');
    expect(localeFromTag('ja-JP')).toBeNull();
    expect(localeFromTag(null)).toBeNull();
  });

  it('runs from the right in Arabic script', () => {
    expect(APP_LOCALES.filter((l) => localeDir(l.code) === 'rtl').map((l) => l.code).sort()).toEqual(['ar', 'ckb', 'fa']);
  });
});

describe('persianDigits', () => {
  it('writes a number or a time in Persian digits and leaves the rest', () => {
    expect(persianDigits(1404)).toBe('۱۴۰۴');
    expect(persianDigits('18:05 UTC')).toBe('۱۸:۰۵ UTC');
  });
});
