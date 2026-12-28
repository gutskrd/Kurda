import { describe, expect, it } from 'vitest';
import {
  countdownParts,
  countedWord,
  formatCompact,
  formatCountdown,
  formatDay,
  formatExpectedAt,
  formatNumber,
  fromRight,
  interpolate,
  isRTL,
  plainDigits,
  remainingUntil,
  sideBySide,
} from './format.js';

describe('isRTL', () => {
  it('is true for the Arabic-script locales (Arabic + Soranî)', () => {
    expect(isRTL('ar')).toBe(true);
    expect(isRTL('ckb')).toBe(true); // Soranî — Arabic script.
    expect(isRTL('ku')).toBe(false); // Kurmancî — Latin script.
    expect(isRTL('en')).toBe(false);
    expect(isRTL('fr')).toBe(false);
  });
});

describe('countedWord', () => {
  it('sets the number apart so that no dot beside it reads as a zero', () => {
    expect(countedWord('Friends', '3')).toBe('Friends\u00A0·\u00A03');
    expect(countedWord('هاوڕێیان', '٣')).toBe('هاوڕێیان\u00A0(٣)');
    expect(countedWord('دوستان', '۳')).toBe('دوستان\u00A0(۳)');
  });
});

describe('fromRight', () => {
  it('marks a right-to-left line that opens on a Latin word, so the phone lays it out from the right', () => {
    expect(fromRight('*Hevalo*، الكردية لمن *تحبّ*')).toBe('\u200F*Hevalo*، الكردية لمن *تحبّ*');
    expect(fromRight('XPی بەدەستهاتوو')).toBe('\u200FXPی بەدەستهاتوو');
  });

  it('leaves alone a line that opens in Arabic script, one in Latin letters only, and one already marked', () => {
    expect(fromRight('لأعضاء Hevalo فقط')).toBe('لأعضاء Hevalo فقط');
    expect(fromRight('Tîpa Dawî')).toBe('Tîpa Dawî');
    expect(fromRight('\u200FHevalo تەنها')).toBe('\u200FHevalo تەنها');
  });

  it('reads past an isolated name to the first letter outside it, as the phone does', () => {
    expect(fromRight('\u2068Hevalo+\u2069 للعائلة')).toBe('\u2068Hevalo+\u2069 للعائلة');
    expect(fromRight('\u2068١٢\u2069 Zêr للهدايا')).toBe('\u200F\u2068١٢\u2069 Zêr للهدايا');
  });
});

describe('interpolate', () => {
  it('replaces named placeholders and leaves unknowns intact', () => {
    expect(interpolate('Ends in {time}', { time: '2d 3h' })).toBe('Ends in 2d 3h');
    expect(interpolate('Hi {name}', {})).toBe('Hi {name}');
    expect(interpolate('no vars')).toBe('no vars');
  });

  it('ends a sentence once where the word filled in has a full stop of its own', () => {
    expect(interpolate('Neue Runden in {time}.', { time: '23 Std. 45 Min.' })).toBe('Neue Runden in 23 Std. 45 Min.');
    expect(interpolate('New rounds in {time}. {n}...', { time: '45m', n: 3 })).toBe('New rounds in 45m. 3...');
  });

  it('writes a number in the reader’s own digits, ungrouped, and leaves words as they are', () => {
    expect(interpolate('{n} لە {total}', { n: 3, total: 12 }, plainDigits('ckb'))).toBe('٣ لە ١٢');
    expect(interpolate('{n} of {total}', { n: 3, total: 2026 }, plainDigits('en'))).toBe('3 of 2026');
    expect(interpolate('{x} km', { x: 1.5 }, plainDigits('de'))).toBe('1,5 km');
    // A code is text: its digits stay as they were typed.
    expect(interpolate('{code}', { code: '1234' }, plainDigits('ckb'))).toBe('1234');
  });
});

describe('formatNumber', () => {
  it('writes a figure to the tenth with the reader’s own decimal mark', () => {
    const tenths = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
    expect(formatNumber(3.1, 'en', tenths)).toBe('3.1');
    expect(formatNumber(3.1, 'de', tenths)).toBe('3,1');
    expect(formatNumber(3, 'en', tenths)).toBe('3.0');
  });
});

describe('countdownParts', () => {
  it('breaks ms into d/h/m/s', () => {
    const ms = ((2 * 24 + 3) * 60 + 4) * 60_000 + 5_000; // 2d 3h 4m 5s.
    expect(countdownParts(ms)).toMatchObject({ days: 2, hours: 3, minutes: 4, seconds: 5, done: false });
  });

  it('clamps negatives to zero and flags done', () => {
    expect(countdownParts(-1000)).toMatchObject({ days: 0, hours: 0, minutes: 0, seconds: 0, done: true });
  });
});

describe('formatCountdown', () => {
  const words = { 'time.daysHours': '{days}d {hours}h', 'time.hoursMinutes': '{hours}h {minutes}m', 'time.minutes': '{count}m' };
  const t = (key: keyof typeof words, vars: Record<string, number>) => interpolate(words[key], vars);
  it('shows the two largest units, in the words it is given', () => {
    expect(formatCountdown((2 * 24 + 3) * 3_600_000, t)).toBe('2d\u00a03h');
    expect(formatCountdown((5 * 60 + 12) * 60_000, t)).toBe('5h\u00a012m');
    expect(formatCountdown(3 * 60_000 + 40_000, t)).toBe('3m');
    // The last minute is a minute, not seconds counting down.
    expect(formatCountdown(20_000, t)).toBe('1m');
    expect(formatCountdown(0, t)).toBe('');
  });
});

describe('remainingUntil', () => {
  it('is the ms between now and the target', () => {
    const now = Date.parse('2026-03-21T00:00:00.000Z');
    expect(remainingUntil('2026-03-21T01:00:00.000Z', now)).toBe(3_600_000);
    expect(remainingUntil('not-a-date', now)).toBe(0);
  });
});

describe('formatCompact', () => {
  it('leaves values under 1000 as plain numbers', () => {
    expect(formatCompact(500, 'en')).toBe('500');
    expect(formatCompact(0, 'en')).toBe('0');
  });

  it('compacts thousands and millions', () => {
    expect(formatCompact(300, 'en')).toBe('300');
    expect(formatCompact(3400, 'en')).toBe('3.4K');
    expect(formatCompact(5_600_000, 'en')).toBe('5.6M');
    expect(formatCompact(1234, 'en')).toBe('1.2K');
    expect(formatCompact(12000, 'en')).toBe('12K');
    expect(formatCompact(1_500_000, 'en')).toBe('1.5M');
  });

  it('handles negatives', () => {
    expect(formatCompact(-2500, 'en')).toBe('-2.5K');
  });
});

describe('formatExpectedAt', () => {
  // A Monday morning in Berlin; the times are asked for in that zone, as a phone there would.
  const now = new Date('2026-10-26T08:00:00.000Z');
  const zone = 'Europe/Berlin';
  // Newer ICU puts a narrow no-break space before AM/PM; the words are what is checked here.
  const said = (iso: string, locale: 'en' | 'de', timeZone = zone): string => formatExpectedAt(iso, locale, now, timeZone).replace(/\s/g, ' ');

  it('is the time alone when it is today', () => {
    expect(said('2026-10-26T13:30:00.000Z', 'en')).toBe('2:30 PM');
    expect(said('2026-10-26T13:30:00.000Z', 'de')).toBe('14:30');
  });

  it('names the weekday within the coming week, in the reader’s language', () => {
    expect(said('2026-10-28T13:30:00.000Z', 'en')).toMatch(/^Wednesday,? 2:30 PM$/);
    expect(said('2026-10-28T13:30:00.000Z', 'de')).toMatch(/^Mittwoch.*14:30$/);
  });

  it('goes by the reader’s own day, not the server’s', () => {
    // 23:30 in Berlin is still Monday there, and already Tuesday in Baghdad.
    expect(said('2026-10-26T22:30:00.000Z', 'en')).toBe('11:30 PM');
    expect(said('2026-10-26T22:30:00.000Z', 'en', 'Asia/Baghdad')).toMatch(/^Tuesday,? 1:30 AM$/);
  });

  it('adds the date when a weekday alone would name the wrong one', () => {
    expect(said('2026-11-04T13:30:00.000Z', 'en')).toMatch(/Nov.*4.*2:30 PM/);
  });

  it('hands back what it could not read', () => {
    expect(formatExpectedAt('not-a-date', 'en', now)).toBe('not-a-date');
  });
});

describe('facts told on one line', () => {
  it('have a middle dot between them, and a comma where that dot is a zero', () => {
    expect(sideBySide(['Short', null, '5 questions', false], 'en')).toBe('Short · 5 questions');
    expect(sideBySide(['a', 'b'], 'ku')).toBe('a · b');
    for (const locale of ['ckb', 'fa'] as const) expect(sideBySide(['a', 'b', 'c'], locale)).toBe('a، b، c');
    expect(sideBySide(['a', undefined], 'ckb')).toBe('a');
  });
});

describe('formatDay', () => {
  const day = new Date('2026-11-11T23:59:00.000Z');

  it('names a day in full, in the reader’s language, with no clock time', () => {
    expect(formatDay(day, 'en', 'UTC')).toMatch(/^Wednesday, (November 11|11 November)$/);
    expect(formatDay(day, 'de', 'UTC')).toBe('Mittwoch, 11. November');
    expect(formatDay(day, 'fr', 'UTC')).toBe('mercredi 11 novembre');
    expect(formatDay(day, 'en', 'UTC')).not.toMatch(/\d:\d/);
  });

  it('goes by the reader’s own day', () => {
    // A minute before midnight UTC is already Thursday in Baghdad.
    expect(formatDay(day, 'en', 'Asia/Baghdad')).toMatch(/^Thursday/);
  });

  it('has words for the day in both Kurdish catalogues', () => {
    for (const locale of ['ku', 'ckb'] as const) expect(formatDay(day, locale, 'UTC').length).toBeGreaterThan(4);
  });
});
