import { describe, expect, it } from 'vitest';
import { emailDay, emailMoment } from './dates.js';

describe('dates in emails', () => {
  const at = new Date('2026-12-01T21:30:00Z');

  it('names the month where every reader’s language has its name, and gives figures elsewhere', () => {
    expect(emailDay(at, 'en')).toBe('1 December 2026');
    expect(emailDay(at, 'de')).toBe('1. Dezember 2026');
    expect(emailDay(at, 'nl')).toBe('1 december 2026');
    expect(emailDay(at, 'fr')).toBe('1er décembre 2026');
    expect(emailDay(new Date('2026-12-11T12:00:00Z'), 'fr')).toBe('11 décembre 2026');
    expect(emailDay(at, 'es')).toBe('1 de diciembre de 2026');
    expect(emailDay(at, 'tr')).toBe('1 Aralık 2026');
    expect(emailDay(at, 'fa')).toBe('۱ دسامبر ۲۰۲۶');
    for (const locale of ['ku', 'ckb', 'ar'] as const) expect(emailDay(at, locale), locale).toBe('01.12.2026');
  });

  it('dates the day where the reader is', () => {
    expect(emailDay(at, 'en', 'Asia/Baghdad')).toBe('2 December 2026');
    expect(emailDay(at, 'ar', 'Asia/Baghdad')).toBe('02.12.2026');
  });

  it('gives a moment in UTC with its hour', () => {
    expect(emailMoment(new Date('2026-12-14T18:05:00Z'), 'de')).toBe('14. Dezember 2026, 18:05 UTC');
    expect(emailMoment(new Date('2026-12-14T18:05:00Z'), 'ckb')).toBe('14.12.2026, 18:05 UTC');
    expect(emailMoment(new Date('2026-12-14T18:05:00Z'), 'fa')).toBe('۱۴ دسامبر ۲۰۲۶، ۱۸:۰۵ UTC');
  });
});
