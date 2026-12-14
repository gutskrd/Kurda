import { describe, expect, it } from 'vitest';
import {
  PLUS_FREE_REPAIRS_PER_MONTH,
  STREAK_REPAIR_MIN_DAYS,
  STREAK_REPAIR_WINDOW_DAYS,
  STREAK_WIN_BACK_SESSIONS,
  freeRestoreAvailable,
  monthStart,
  repairLastDay,
  repairOpen,
  repairStanding,
  streakEndedOn,
  winBackSessions,
  winsBack,
  type EndedStreak,
} from './streak-repair.js';

const ended = (over: Partial<EndedStreak> = {}): EndedStreak => ({ days: 12, lastActiveOn: '2026-11-03', restoredOn: null, ...over });

describe('the rules for restoring a streak', () => {
  it('are the numbers the product was given', () => {
    expect(STREAK_WIN_BACK_SESSIONS).toBe(3);
    expect(STREAK_REPAIR_MIN_DAYS).toBe(3);
    expect(STREAK_REPAIR_WINDOW_DAYS).toBe(3);
    expect(PLUS_FREE_REPAIRS_PER_MONTH).toBe(1);
  });

  it('ends a streak on the day after its last, and keeps the offer through the third day after that', () => {
    expect(streakEndedOn(ended())).toBe('2026-11-04');
    expect(repairLastDay(ended())).toBe('2026-11-07');
    // the first day the learner can see it has ended, and the last it can be restored on
    expect(repairOpen(ended(), '2026-11-05')).toBe(true);
    expect(repairOpen(ended(), '2026-11-07')).toBe(true);
    expect(repairOpen(ended(), '2026-11-08')).toBe(false);
  });

  it('crosses a month and a year by the calendar', () => {
    expect(repairLastDay({ lastActiveOn: '2026-12-29' })).toBe('2027-01-02');
    expect(repairLastDay({ lastActiveOn: '2028-02-27' })).toBe('2028-03-02');
  });

  it('says why a streak is not on offer', () => {
    expect(repairStanding(null, '2026-11-05')).toBe('nothing');
    expect(repairStanding(undefined, '2026-11-05')).toBe('nothing');
    expect(repairStanding(ended({ days: 0 }), '2026-11-05')).toBe('nothing');
    expect(repairStanding(ended({ restoredOn: '2026-11-05' }), '2026-11-05')).toBe('restored');
    expect(repairStanding(ended({ days: STREAK_REPAIR_MIN_DAYS - 1 }), '2026-11-05')).toBe('too_short');
    expect(repairStanding(ended({ days: STREAK_REPAIR_MIN_DAYS }), '2026-11-05')).toBe('open');
    expect(repairStanding(ended(), '2026-11-08')).toBe('expired');
  });

  it('wins a streak back with the third session since it ended, whatever its length', () => {
    expect(winsBack(0)).toBe(false);
    expect(winsBack(2)).toBe(false);
    expect(winsBack(3)).toBe(true);
    expect(winsBack(5)).toBe(true);
  });

  it('counts sessions on any day of the offer, but none from before the break or after the offer', () => {
    // two sessions on the first day back and one counted on the next both count
    expect(winBackSessions(ended(), { on: '2026-11-05', sessions: 2 }, '2026-11-06')).toBe(2);
    expect(winBackSessions(ended(), { on: '2026-11-07', sessions: 2 }, '2026-11-07')).toBe(2);
    // the count was last kept on the streak’s own last day: that learning came before the break
    expect(winBackSessions(ended(), { on: '2026-11-03', sessions: 4 }, '2026-11-05')).toBe(0);
    expect(winBackSessions(ended(), { on: null, sessions: 0 }, '2026-11-05')).toBe(0);
    // no offer, no count
    expect(winBackSessions(null, { on: '2026-11-05', sessions: 2 }, '2026-11-05')).toBe(0);
    expect(winBackSessions(ended(), { on: '2026-11-07', sessions: 2 }, '2026-11-08')).toBe(0);
    expect(winBackSessions(ended({ restoredOn: '2026-11-06' }), { on: '2026-11-06', sessions: 3 }, '2026-11-06')).toBe(0);
  });

  it('gives a Hevalo+ member the month’s first restore and no second', () => {
    expect(freeRestoreAvailable({ plus: true, freeRepairsThisMonth: 0 })).toBe(true);
    expect(freeRestoreAvailable({ plus: true, freeRepairsThisMonth: 1 })).toBe(false);
    // a free one is never for somebody who is not a member now
    expect(freeRestoreAvailable({ plus: false, freeRepairsThisMonth: 0 })).toBe(false);
  });

  it('counts free restores from the first of the calendar month', () => {
    expect(monthStart('2026-11-30')).toBe('2026-11-01');
    expect(monthStart('2027-01-01')).toBe('2027-01-01');
  });
});
