/**
 * The free week's push waits for the member's daytime: nothing by day, until nine the next morning where they are by
 * night, and the notice it carries says the day in the same words as the apps.
 */
import { describe, expect, it } from 'vitest';
import { PUSH_DAY_HOURS, daytimeDelayMs, plusReminderNotice } from './reminders.js';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('daytimeDelayMs', () => {
  it('sends at once in the member’s daytime', () => {
    expect(daytimeDelayMs(new Date('2026-12-20T09:00:00Z'), 'UTC')).toBe(0);
    expect(daytimeDelayMs(new Date('2026-12-20T20:59:00Z'), 'UTC')).toBe(0);
  });

  it('waits from late evening until nine the next morning', () => {
    expect(daytimeDelayMs(new Date('2026-12-20T21:00:00Z'), 'UTC')).toBe(12 * HOUR);
    expect(daytimeDelayMs(new Date('2026-12-20T23:30:00Z'), 'UTC')).toBe(9 * HOUR + 30 * MINUTE);
  });

  it('waits from the small hours until nine the same morning', () => {
    expect(daytimeDelayMs(new Date('2026-12-20T03:15:00Z'), 'UTC')).toBe(5 * HOUR + 45 * MINUTE);
  });

  it('reads the hour where the member is, and treats an unknown zone as UTC', () => {
    // 07:00 in UTC is 08:00 in Amsterdam in winter: an hour to wait there, two in UTC
    expect(daytimeDelayMs(new Date('2026-12-20T07:00:00Z'), 'Europe/Amsterdam')).toBe(HOUR);
    expect(daytimeDelayMs(new Date('2026-12-20T07:00:00Z'), 'Not/AZone')).toBe(2 * HOUR);
    expect(daytimeDelayMs(new Date('2026-12-20T07:00:00Z'), null)).toBe(2 * HOUR);
  });

  it('keeps the daytime to the hours it names', () => {
    expect(PUSH_DAY_HOURS).toEqual([9, 21]);
  });
});

describe('plusReminderNotice', () => {
  it('names the day a free week ends in its title, where it is for the member', () => {
    const notice = plusReminderNotice({ kind: 'plus_trial_ends', at: new Date('2026-12-22T23:30:00Z'), plan: 'yearly', platform: 'apple', timezone: 'Asia/Baghdad' });
    expect(notice.title).toBe('Your free week ends on 23 December 2026');
    expect(notice.data).toEqual({ kind: 'plus_trial_ends', at: '2026-12-22T23:30:00.000Z', plan: 'yearly', platform: 'ios' });
  });
});
