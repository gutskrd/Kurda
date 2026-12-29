import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOGO_GROUND, LOGO_MOODS, isLogoMood, isYearDay, logoOn, logoTimes, type LogoDay, type LogoMood } from './logo-days.js';

const day = (mood: LogoMood, more: Partial<LogoDay> = {}): LogoDay => ({ mood, starts: null, ends: null, active: true, shownFrom: null, shownUntil: null, ...more });
const newroz = day('newroz', { starts: '03-20', ends: '03-21' });
const turn = day('berf', { starts: '12-28', ends: '01-03' });

describe('Hevalo’s logo on its own days', () => {
  it('stands on the ground each face is painted for', () => {
    const painting = readFileSync(new URL('../../scripts/brand/moods.mjs', import.meta.url), 'utf8');
    const painted = Object.fromEntries([...painting.matchAll(/^  (\w+): \{\s+ground: '(#\w{6})'/gm)].map(([, mood, ground]) => [mood, ground]));
    expect(LOGO_GROUND).toEqual(painted);
  });

  it('is worn from the first of its days to the last, every year', () => {
    const times = logoTimes([newroz], '2027-01-05');
    expect(times).toEqual([{ mood: 'newroz', from: '2027-03-20', until: '2027-03-21' }]);
    expect(['2027-03-19', '2027-03-20', '2027-03-21', '2027-03-22'].map((d) => logoOn(times, d))).toEqual([null, 'newroz', 'newroz', null]);
    // Once it is over, the next year's is told.
    expect(logoTimes([newroz], '2027-03-21')[0]!.from).toBe('2027-03-20');
    expect(logoTimes([newroz], '2027-03-22')[0]!.from).toBe('2028-03-20');
  });

  it('runs over the new year when its last day comes before its first', () => {
    for (const at of ['2026-12-28', '2027-01-03']) expect(logoTimes([turn], at)).toEqual([{ mood: 'berf', from: '2026-12-28', until: '2027-01-03' }]);
    expect(logoTimes([turn], '2027-01-04')[0]).toMatchObject({ from: '2027-12-28', until: '2028-01-03' });
  });

  it('gives way to one shown by hand until that is over, and leaves out one that is off or has no days', () => {
    const asleep = day('xew', { active: false, shownFrom: '2027-03-18', shownUntil: '2027-03-20' });
    const times = logoTimes([newroz, asleep, day('sev'), { ...turn, active: false }], '2027-03-18');
    expect(times.map((t) => t.mood)).toEqual(['xew', 'newroz']);
    expect(['2027-03-20', '2027-03-21'].map((d) => logoOn(times, d))).toEqual(['xew', 'newroz']);
    expect(logoTimes([asleep], '2027-03-21')).toEqual([]);
  });

  it('keeps the usual face for one this app does not know', () => {
    expect(logoOn([{ mood: 'comet' as LogoMood, from: '2027-01-01', until: '2027-12-31' }, ...logoTimes([newroz], '2027-03-20')], '2027-03-20')).toBe('newroz');
    expect([isLogoMood('toString'), isLogoMood(null), LOGO_MOODS.every(isLogoMood)]).toEqual([false, false, true]);
  });

  it('knows a day of the year', () => {
    expect(['03-21', '02-29', '12-31'].every(isYearDay)).toBe(true);
    expect(['3-21', '02-30', '13-01', '00-10', '2027-03-21', ''].some(isYearDay)).toBe(false);
  });
});
