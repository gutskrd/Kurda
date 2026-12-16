import { describe, expect, it } from 'vitest';
import {
  allows,
  defaultPrefs,
  inQuietHours,
  minorNight,
  minuteOfDayInTz,
  minutesToQuietEnd,
  NIGHT_16_17,
  NIGHT_UNDER_16,
  type NotificationPrefs,
} from './prefs.js';

function prefs(over: Partial<NotificationPrefs> = {}): NotificationPrefs {
  return { ...defaultPrefs(), ...over };
}

describe('defaultPrefs', () => {
  it('enables everything except marketing (GDPR opt-in)', () => {
    const p = defaultPrefs();
    expect(p.marketing).toBe(false);
    expect([p.streak, p.friends, p.games, p.events]).toEqual([true, true, true, true]);
  });

  it('sends league and badge news to adults, and waits for a minor to choose it', () => {
    expect(defaultPrefs().progress).toBe(true);
    expect(defaultPrefs({ minor: true }).progress).toBe(false);
  });

  it('starts a minor with streak reminders off, and nothing else changed', () => {
    const p = defaultPrefs({ minor: true });
    expect(p.streak).toBe(false);
    expect([p.friends, p.games, p.events, p.marketing]).toEqual([true, true, true, false]);
  });
});

describe('minuteOfDayInTz', () => {
  it('converts a UTC instant to local minute-of-day', () => {
    const noonUtc = new Date('2026-03-21T12:00:00.000Z');
    expect(minuteOfDayInTz(noonUtc, 'UTC')).toBe(12 * 60);
    // Berlin is UTC+1 in March (before DST) → 13:00
    expect(minuteOfDayInTz(noonUtc, 'Europe/Berlin')).toBe(13 * 60);
  });
});

describe('inQuietHours', () => {
  it('is false when unset', () => {
    expect(inQuietHours(prefs(), 500)).toBe(false);
  });

  it('handles a same-day window', () => {
    const p = prefs({ quietStartMin: 9 * 60, quietEndMin: 17 * 60 });
    expect(inQuietHours(p, 8 * 60)).toBe(false);
    expect(inQuietHours(p, 12 * 60)).toBe(true);
    expect(inQuietHours(p, 17 * 60)).toBe(false); // end exclusive
  });

  it('handles a window wrapping midnight (22:00–07:00)', () => {
    const p = prefs({ quietStartMin: 22 * 60, quietEndMin: 7 * 60 });
    expect(inQuietHours(p, 23 * 60)).toBe(true);
    expect(inQuietHours(p, 2 * 60)).toBe(true);
    expect(inQuietHours(p, 12 * 60)).toBe(false);
    expect(inQuietHours(p, 7 * 60)).toBe(false); // end exclusive
  });
});

describe('allows', () => {
  it('blocks a disabled category', () => {
    expect(allows(prefs({ marketing: false }), 'marketing', 600)).toBe(false);
    expect(allows(prefs({ games: true }), 'games', 600)).toBe(true);
  });

  it('blocks any category during quiet hours', () => {
    const p = prefs({ quietStartMin: 22 * 60, quietEndMin: 7 * 60 });
    expect(allows(p, 'streak', 23 * 60)).toBe(false);
    expect(allows(p, 'streak', 12 * 60)).toBe(true);
  });
});

describe('minutesToQuietEnd', () => {
  it('counts the minutes left in the quiet window, across midnight too', () => {
    const p = prefs({ quietStartMin: 22 * 60, quietEndMin: 7 * 60 });
    expect(minutesToQuietEnd(p, 23 * 60)).toBe(8 * 60);
    expect(minutesToQuietEnd(p, 6 * 60 + 59)).toBe(1);
    expect(minutesToQuietEnd(p, 12 * 60)).toBeNull();
    expect(minutesToQuietEnd(prefs(), 12 * 60)).toBeNull();
  });

  it('gives letters a setting of their own, on for everybody at first', () => {
    expect(defaultPrefs().letters).toBe(true);
    expect(defaultPrefs({ minor: true }).letters).toBe(true);
  });

  it('gives messages a setting of their own, on for everybody at first', () => {
    expect(defaultPrefs().messages).toBe(true);
    expect(defaultPrefs({ minor: true }).messages).toBe(true);
  });
});

describe('minorNight', () => {
  it('keeps nights quiet from 21:00 below 16 and from 22:00 at 16 and 17, until 07:00', () => {
    expect(minorNight({ knownAdult: false, sixteenOrOver: false })).toEqual({ startMin: 21 * 60, endMin: 7 * 60 });
    expect(minorNight({ knownAdult: false, sixteenOrOver: true })).toEqual({ startMin: 22 * 60, endMin: 7 * 60 });
    expect(minorNight({ knownAdult: true, sixteenOrOver: true })).toBeNull();
  });

  it('stops every category in the night, and lets them through from seven', () => {
    for (const minute of [21 * 60, 23 * 60 + 59, 0, 6 * 60 + 59]) expect(allows(prefs(), 'letters', minute, NIGHT_UNDER_16), String(minute)).toBe(false);
    expect(allows(prefs(), 'letters', 7 * 60, NIGHT_UNDER_16)).toBe(true);
    expect(allows(prefs(), 'friends', 20 * 60 + 59, NIGHT_UNDER_16)).toBe(true);
    expect(allows(prefs(), 'friends', 21 * 60 + 30, NIGHT_16_17)).toBe(true);
    expect(allows(prefs(), 'friends', 22 * 60, NIGHT_16_17)).toBe(false);
  });

  it('holds a push until both the night and the person’s own quiet hours are over', () => {
    expect(minutesToQuietEnd(prefs(), 23 * 60, NIGHT_UNDER_16)).toBe(8 * 60);
    expect(minutesToQuietEnd(prefs(), 12 * 60, NIGHT_UNDER_16)).toBeNull();
    // their own hours run on past the night
    const late = prefs({ quietStartMin: 6 * 60, quietEndMin: 9 * 60 });
    expect(minutesToQuietEnd(late, 23 * 60, NIGHT_UNDER_16)).toBe(10 * 60);
    // and start before it, ending inside it
    const early = prefs({ quietStartMin: 20 * 60, quietEndMin: 22 * 60 });
    expect(minutesToQuietEnd(early, 20 * 60 + 30, NIGHT_UNDER_16)).toBe(10 * 60 + 30);
    expect(allows(early, 'letters', 22 * 60 + 30, NIGHT_UNDER_16)).toBe(false);
  });
});
