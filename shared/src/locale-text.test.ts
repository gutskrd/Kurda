import { describe, expect, it } from 'vitest';
import { dateText, KURDISH_DAYS, KURDISH_MONTHS, listText, numberText } from './locale-text.js';
import { CALENDAR_MONTHS, DAYS } from './word-sets/words.js';

const at = new Date(Date.UTC(2026, 11, 22, 18, 5, 9));
const utc = (options: Intl.DateTimeFormatOptions): Intl.DateTimeFormatOptions => ({ timeZone: 'UTC', ...options });

describe('dateText', () => {
  it('writes Kurmancî dates from the app’s own names', () => {
    const ku = (options: Intl.DateTimeFormatOptions): string => dateText(at, 'ku', utc(options));
    expect(ku({ dateStyle: 'long' })).toBe('22 Kanûna pêşîn 2026');
    expect(ku({ dateStyle: 'full' })).toBe('Sêşem, 22 Kanûna pêşîn 2026');
    expect(ku({ dateStyle: 'medium', timeStyle: 'short' })).toBe('22 Kanûna pêşîn 2026, 18:05');
    expect(ku({ timeStyle: 'medium' })).toBe('18:05:09');
    expect(ku({ day: 'numeric', month: 'short' })).toBe('22 Kanûna pêşîn');
    expect(ku({ month: 'long', year: 'numeric' })).toBe('Kanûna pêşîn 2026');
    expect(ku({ month: 'long' })).toBe('Kanûna pêşîn');
    expect(ku({ weekday: 'short', hour: '2-digit', minute: '2-digit' })).toBe('Sêşem, 18:05');
    expect(ku({ weekday: 'narrow' })).toBe('S');
    expect(ku({ dateStyle: 'short' })).toBe('22.12.2026');
    expect(ku({ day: '2-digit', month: '2-digit', year: '2-digit' })).toBe('22.12.26');
  });

  it('writes Soranî dates with its joining sounds, its digits and its half-day clock', () => {
    const ckb = (options: Intl.DateTimeFormatOptions): string => dateText(at, 'ckb', utc(options));
    expect(ckb({ dateStyle: 'long' })).toBe('٢٢ی کانوونی یەکەمی ٢٠٢٦');
    expect(ckb({ weekday: 'long', day: 'numeric', month: 'long' })).toBe('سێشەممە، ٢٢ی کانوونی یەکەم');
    expect(ckb({ month: 'long', year: 'numeric' })).toBe('کانوونی یەکەمی ٢٠٢٦');
    expect(ckb({ hour: 'numeric', minute: '2-digit' })).toBe('٦:٠٥ د.ن');
    expect(ckb({ hour: '2-digit', minute: '2-digit' })).toBe('٠٦:٠٥ د.ن');
    expect(ckb({ dateStyle: 'short' })).toBe('٢٢/١٢/٢٠٢٦');
    expect(dateText(Date.UTC(2026, 0, 1, 0, 30), 'ckb', utc({ hour: 'numeric', minute: '2-digit' }))).toBe('١٢:٣٠ پ.ن');
  });

  it('reads the day where the reader is', () => {
    expect(dateText('2026-12-22T22:30:00Z', 'ku', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Amsterdam' })).toBe('Sêşem, 22 Kanûna pêşîn');
    expect(dateText('2026-12-22T22:30:00Z', 'ku', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Baghdad' })).toBe('Çarşem, 23 Kanûna pêşîn');
    expect(dateText('2026-12-22T21:00:00Z', 'ku', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Baghdad' })).toBe('23.12.2026, 00:00');
    // Without a zone the device's own clock is the reader's, on either side of the summer hour.
    for (const month of [0, 6]) expect(dateText(new Date(2026, month, 5, 23, 30), 'ku', { dateStyle: 'short', timeStyle: 'short' })).toBe(`5.${month + 1}.2026, 23:30`);
  });

  it('leaves every other language to the platform', () => {
    expect(dateText(at, 'de', utc({ dateStyle: 'long' }))).toBe('22. Dezember 2026');
    expect(dateText(at, 'fa', utc({ dateStyle: 'long' }))).toBe('۲۲ دسامبر ۲۰۲۶');
  });

  it('says nothing for a date that is not one', () => expect(dateText('soon', 'ku', { dateStyle: 'long' })).toBe(''));

  it('names the days as the course teaches them', () => {
    // The course counts its week from Saturday.
    expect(KURDISH_DAYS.ku).toEqual([...DAYS.slice(1), DAYS[0]!].map((d) => d.kmr));
    expect(KURDISH_DAYS.ckb).toEqual([...DAYS.slice(1), DAYS[0]!].map((d) => d.ckb));
  });

  it('names the months as the course teaches them', () => {
    // The course writes a month as a heading, with every word capitalised.
    expect(KURDISH_MONTHS.ku.map((m) => m.toLowerCase())).toEqual(CALENDAR_MONTHS.map((m) => m.kmr.toLowerCase()));
    expect(KURDISH_MONTHS.ckb).toEqual(CALENDAR_MONTHS.map((m) => m.ckb));
  });
});

describe('numberText', () => {
  it('writes Kurdish numbers without the platform knowing Kurdish', () => {
    expect([numberText(1299, 'ku'), numberText(3.4, 'ku'), numberText(0.12, 'ku', { style: 'percent' })]).toEqual(['1.299', '3,4', '%12']);
    expect([numberText(1299, 'ckb'), numberText(3.4, 'ckb'), numberText(0.12, 'ckb', { style: 'percent' })]).toEqual(['١٬٢٩٩', '٣٫٤', '١٢٪']);
    expect(numberText(4.99, 'ku', { style: 'currency', currency: 'EUR' })).toBe('4,99\u00a0€');
    expect(numberText(4.99, 'ckb', { style: 'currency', currency: 'EUR' })).toBe('\u200f٤٫٩٩\u00a0€');
    expect(numberText(12.3, 'ckb', { style: 'unit', unit: 'megabyte' })).toMatch(/^١٢٫٣\s*MB$/);
  });

  it('leaves every other language to the platform, and a tag it cannot read to plain figures', () => {
    expect([numberText(1299, 'en'), numberText(1299, 'fa'), numberText(1299, 'not a language')]).toEqual(['1,299', '۱٬۲۹۹', '1299']);
  });
});

describe('listText', () => {
  it('joins the last name with the language’s own “and”', () => {
    const names = ['Dara', 'Rojda', 'Baran'];
    expect(listText(names, 'ku')).toBe('Dara, Rojda û Baran');
    expect(listText(names.slice(0, 2), 'ckb')).toBe('Dara و Rojda');
    expect(listText(names, 'ckb', 'unit')).toBe('Dara، Rojda، Baran');
    expect(listText(['Dara'], 'ku')).toBe('Dara');
    expect(listText(names, 'nl')).toBe('Dara, Rojda en Baran');
  });
});
