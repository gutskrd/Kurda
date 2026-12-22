import { describe, expect, it } from 'vitest';
import { dateTag, englishFor } from './date-tag.js';

describe('dateTag', () => {
  it('keeps Persian dates in the months the app counts, in Persian words and digits', () => {
    const at = new Date(Date.UTC(2026, 11, 20));
    expect(at.toLocaleDateString(dateTag('fa'), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })).toBe('۲۰ دسامبر ۲۰۲۶');
    expect(dateTag('de')).toBe('de');
    expect(dateTag(undefined)).toBeUndefined();
  });
});

describe('englishFor', () => {
  it('writes English dates the way the phone’s region does, and American only in America', () => {
    expect(englishFor('en-GB')).toBe('en-GB');
    expect(englishFor('nl-NL')).toBe('en-NL');
    expect(englishFor('de-Latn-DE')).toBe('en-DE');
    expect(englishFor('tr-TR')).toBe('en-150');
    expect(englishFor('en-US')).toBe('en');
    expect(englishFor('en')).toBe('en');
    expect(englishFor('')).toBe('en');
    // Day before month, on a 24-hour clock, for a British phone.
    const at = new Date(Date.UTC(2026, 11, 20, 20, 45));
    expect(at.toLocaleString(englishFor('en-GB'), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'UTC' })).toBe('20 Dec, 20:45');
  });
});
