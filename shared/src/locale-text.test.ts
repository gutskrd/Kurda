import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { DAY_NAMES, dateText, listText, MONTH_NAMES } from './locale-text.js';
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

  it('writes Persian dates as a platform that knows Persian does, whatever is asked for', () => {
    const asked: Intl.DateTimeFormatOptions[] = [
      { dateStyle: 'full' },
      { dateStyle: 'long' },
      { dateStyle: 'medium' },
      { dateStyle: 'short' },
      { dateStyle: 'medium', timeStyle: 'short' },
      { timeStyle: 'short' },
      { timeStyle: 'medium' },
      { day: 'numeric' },
      { month: 'long' },
      { year: 'numeric' },
      { day: 'numeric', month: 'short' },
      { month: 'long', year: 'numeric' },
      { day: 'numeric', month: 'short', year: 'numeric' },
      { day: 'numeric', month: 'numeric' },
      { day: '2-digit', month: '2-digit', year: 'numeric' },
      { weekday: 'narrow' },
      { weekday: 'long', day: 'numeric', month: 'long' },
      { weekday: 'short', hour: 'numeric', minute: '2-digit' },
      { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' },
    ];
    // Every month, and every day of the week.
    for (let month = 0; month < 12; month += 1) {
      const day = Date.UTC(2026, month, 2 + month, 7 + month, 5, 9);
      for (const options of asked) {
        const platform = new Intl.DateTimeFormat('fa-u-ca-gregory', utc(options)).format(day);
        // It joins a month to a year that is not there, and does not always join it to one that is.
        const bare = (text: string): string => text.replace(/\u0654/g, '');
        expect(bare(dateText(day, 'fa', utc(options))), JSON.stringify(options)).toBe(bare(platform));
      }
    }
    const january = Date.UTC(2026, 0, 2);
    expect(dateText(january, 'fa', utc({ dateStyle: 'long' }))).toBe('۲ ژانویهٔ ۲۰۲۶');
    expect(dateText(january, 'fa', utc({ day: 'numeric', month: 'long' }))).toBe('۲ ژانویه');
  });

  it('makes the platform’s writer once, however many dates a page has', () => {
    const { DateTimeFormat } = Intl;
    const made = vi.fn();
    onTestFinished(() => void vi.unstubAllGlobals());
    vi.stubGlobal('Intl', {
      DateTimeFormat: class extends DateTimeFormat {
        constructor(...asked: ConstructorParameters<typeof DateTimeFormat>) {
          super(...asked);
          made();
        }
      },
    });
    for (let day = 0; day < 50; day++) dateText(at.getTime() + day * 86_400_000, 'nl', utc({ weekday: 'long', minute: 'numeric' }));
    expect(made).toHaveBeenCalledTimes(1);
  });

  it('goes by the clock of where the device is now, after a journey too', () => {
    const time: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit' };
    onTestFinished(() => void vi.unstubAllEnvs());
    vi.stubEnv('TZ', 'Europe/Berlin');
    expect([dateText(at, 'de', time), dateText(at, 'ku', time)]).toEqual(['19:05', '19:05']);
    vi.stubEnv('TZ', 'Asia/Baghdad');
    expect([dateText(at, 'de', time), dateText(at, 'ku', time)]).toEqual(['21:05', '21:05']);
  });

  it('leaves every other language to the platform', () => {
    expect(dateText(at, 'de', utc({ dateStyle: 'long' }))).toBe('22. Dezember 2026');
    expect(dateText(at, 'ar', utc({ dateStyle: 'long' }))).toBe('22 ديسمبر 2026');
  });

  it('says nothing for a date that is not one', () => expect(dateText('soon', 'ku', { dateStyle: 'long' })).toBe(''));

  it('names the days as the course teaches them', () => {
    // The course counts its week from Saturday.
    expect(DAY_NAMES.ku).toEqual([...DAYS.slice(1), DAYS[0]!].map((d) => d.kmr));
    expect(DAY_NAMES.ckb).toEqual([...DAYS.slice(1), DAYS[0]!].map((d) => d.ckb));
  });

  it('names the months as the course teaches them', () => {
    // The course writes a month as a heading, with every word capitalised.
    expect(MONTH_NAMES.ku.map((m) => m.toLowerCase())).toEqual(CALENDAR_MONTHS.map((m) => m.kmr.toLowerCase()));
    expect(MONTH_NAMES.ckb).toEqual(CALENDAR_MONTHS.map((m) => m.ckb));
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
    expect(listText(names, 'en')).toBe('Dara, Rojda and Baran');
    expect(listText([], 'en')).toBe('');
  });

  it('says it as a platform that knows the language does', () => {
    for (const locale of ['en', 'nl', 'de', 'es', 'fr', 'sv', 'tr', 'ar', 'fa']) {
      const platform = new Intl.ListFormat(locale);
      for (const last of ['Baran', 'Iman', 'Hikmet', 'Hiede']) expect(listText(['Dara', last], locale), locale).toBe(platform.format(['Dara', last]));
    }
  });
});
