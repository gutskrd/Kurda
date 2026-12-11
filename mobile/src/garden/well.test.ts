import { describe, expect, it } from 'vitest';
import { WELL_HURRY } from '@kurda/shared';
import { en } from '../i18n/catalogues/en';
import { interpolate } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { hurryRowOf, hurryRows, minutesWords, waitWords, wellClock } from './well';

/* The well’s clock as the phone shows it: the countdown, the waits in words, and the rows of what fetching early costs. */

const t = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(en[key] ?? key, vars);
const number = String;
const MINUTE = 60_000;

describe('the well’s countdown', () => {
  it('ticks as hours, minutes and seconds, minutes and seconds under an hour, rounded up to the second', () => {
    expect(wellClock(4 * 60 * MINUTE, 'en')).toBe('4:00:00');
    expect(wellClock(65 * MINUTE + 9_000, 'en')).toBe('1:05:09');
    expect(wellClock(4 * MINUTE + 8_200, 'en')).toBe('4:09');
    expect(wellClock(400, 'en')).toBe('0:01');
  });

  it('is written in the reader’s own digits', () => {
    expect(wellClock(65 * MINUTE + 9_000, 'ckb')).toBe('١:٠٥:٠٩');
  });
});

describe('the well’s waits in words', () => {
  it('says hours, minutes, or both', () => {
    expect(minutesWords(t, 240, number)).toBe('4 h');
    expect(minutesWords(t, 210, number)).toBe('3 h 30 min');
    expect(minutesWords(t, 45, number)).toBe('45 min');
  });

  it('rounds a wait up to the minute, and never says nothing is left while something is', () => {
    expect(waitWords(t, 14 * MINUTE + 1, number)).toBe('15 min');
    expect(waitWords(t, 500, number)).toBe('1 min');
  });
});

describe('the price of fetching early', () => {
  it('has a row for each stretch up to the well’s whole rest, the last cut at the rest itself', () => {
    expect(hurryRows(240)).toEqual(WELL_HURRY.map((h) => ({ upTo: h.within, gewher: h.gewher })));
    expect(hurryRows(75)).toEqual([
      { upTo: 5, gewher: 1 },
      { upTo: 15, gewher: 2 },
      { upTo: 30, gewher: 3 },
      { upTo: 60, gewher: 4 },
      { upTo: 75, gewher: 6 },
    ]);
    expect(hurryRows(60).map((r) => r.upTo)).toEqual([5, 15, 30, 60]);
  });

  it('marks the stretch the time left falls in, and none once the well is full', () => {
    const rows = hurryRows(240);
    expect(hurryRowOf(rows, 15 * MINUTE)).toBe(1);
    expect(hurryRowOf(rows, 15 * MINUTE + 1)).toBe(2);
    expect(hurryRowOf(rows, 1)).toBe(0);
    expect(hurryRowOf(rows, 0)).toBe(-1);
  });
});
