import { describe, expect, it } from 'vitest';
import { compactCount } from './counts.js';

describe('compactCount', () => {
  it('keeps a count under a thousand whole, and shortens the rest to a few characters', () => {
    expect(compactCount(0, 'en')).toBe('0');
    expect(compactCount(999, 'en')).toBe('999');
    expect(compactCount(1000, 'en')).toBe('1K');
    expect(compactCount(1340, 'en')).toBe('1.3K');
    expect(compactCount(5000, 'en')).toBe('5K');
    expect(compactCount(12_345, 'en')).toBe('12.3K');
    expect(compactCount(128_450, 'en')).toBe('128K');
    expect(compactCount(1_240_000, 'en')).toBe('1.2M');
    expect(compactCount(-5000, 'en')).toBe('-5K');
    // the owner's own examples
    expect(compactCount(300, 'en')).toBe('300');
    expect(compactCount(3400, 'en')).toBe('3.4K');
    expect(compactCount(5_600_000, 'en')).toBe('5.6M');
  });

  it('cuts down, so a balance never reads as more than it holds', () => {
    expect(compactCount(1240, 'en')).toBe('1.2K');
    expect(compactCount(1299, 'en')).toBe('1.2K');
    expect(compactCount(19_999, 'en')).toBe('19.9K');
    expect(compactCount(999_950, 'en')).toBe('999K');
    expect(compactCount(1_999_999, 'de')).toMatch(/^1,9\sMio\.$/);
    expect(compactCount(12_399, 'de')).toMatch(/^12,3\sTsd\.$/);
    expect(compactCount(1299, 'ku')).toBe('1,2K');
    expect(compactCount(-2599, 'en')).toBe('-2.5K');
  });

  it('cuts up when asked, so what is still needed never reads as less, and shows a thousand of one unit in the next', () => {
    expect(compactCount(4050, 'en', 'up')).toBe('4.1K');
    expect(compactCount(4000, 'en', 'up')).toBe('4K');
    expect(compactCount(999_950, 'en', 'up')).toBe('1M');
    expect(compactCount(999_950, 'de', 'up')).toMatch(/^1\sMio\.$/);
    expect(compactCount(999_950, 'ku', 'up')).toBe('1M');
  });

  it('gives Kurmancî and Soranî the letters every social app shows, in their own digits', () => {
    expect(compactCount(3400, 'ku')).toBe('3,4K');
    expect(compactCount(5_600_000, 'ku')).toBe('5,6M');
    expect(compactCount(1_250_000_000, 'ku')).toBe('1,2B');
    expect(compactCount(300, 'ckb')).toBe('٣٠٠');
    expect(compactCount(3400, 'ckb')).toBe('٣٫٤K');
    expect(compactCount(1_250_000_000, 'ckb')).toBe('١٫٢B');
  });

  it('writes the short form in the reader’s language, German with Tsd. where its own short form keeps thousands whole', () => {
    expect(compactCount(5000, 'de')).toMatch(/^5\sTsd\.$/);
    expect(compactCount(12_345, 'de')).toMatch(/^12,3\sTsd\.$/);
    expect(compactCount(1_240_000, 'de')).toMatch(/^1,2\sMio\.$/);
    expect(compactCount(12_345, 'fr')).toMatch(/^12,3\sk$/);
    expect(compactCount(5000, 'ar')).not.toMatch(/000/);
    // a word that cannot break from its number
    expect(compactCount(5000, 'de')).not.toContain(' ');
    for (const locale of ['en', 'ku', 'ckb', 'ar', 'de', 'es', 'fr', 'nl', 'tr']) {
      // never longer than a short word, so four figures sit side by side beside a face
      expect(compactCount(128_450, locale).length, locale).toBeLessThanOrEqual(10);
    }
  });

  it('says it as a platform that knows the language does', () => {
    const counts = [1000, 2000, 3000, 3400, 7000, 10_000, 11_000, 12_300, 100_000, 123_000, 1_000_000, 1_200_000, 3_000_000, 45_600_000, 123_000_000];
    // German is left out: its own short form keeps thousands whole.
    for (const locale of ['en', 'nl', 'es', 'fr', 'sv', 'tr', 'ar', 'fa']) {
      const platform = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 });
      for (const count of counts) expect(compactCount(count, locale), locale).toBe(platform.format(count));
    }
  });

  it('writes a language it does not know with the letters', () => {
    expect(compactCount(5000, 'zz')).toBe('5K');
  });
});
