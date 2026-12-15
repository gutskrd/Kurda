import { describe, expect, it } from 'vitest';
import {
  BREAK_MAX_DAYS,
  BREAK_YEAR_DAYS,
  breakDayOpen,
  breakDaysLeft,
  breakMonths,
  breakRefusal,
  currentBreak,
  firstRestDay,
  isHeld,
  monthWeeks,
  nextRestDay,
  restDaysAhead,
  restStartsOn,
  shiftMonth,
  streakHoldsView,
  tapBreakDay,
  type StreakHold,
} from './streak-holds.js';

// 15 December 2026 is a Tuesday; the Saturday after is the 19th.
const TODAY = '2026-12-15';
const SAT = 6;
const SUN = 0;

const rest = (weekday: number, startsOn: string, endsOn: string | null = null): StreakHold => ({ kind: 'rest', weekday, startsOn, endsOn });
const pause = (startsOn: string, endsOn: string): StreakHold => ({ kind: 'break', weekday: null, startsOn, endsOn });

describe('held days', () => {
  it('holds a rest rule’s weekday from its first day and until it ends', () => {
    const holds = [rest(SAT, '2026-12-01', '2026-12-12')];
    expect(isHeld(holds, '2026-11-28')).toBe(false);
    expect(isHeld(holds, '2026-12-05')).toBe(true);
    expect(isHeld(holds, '2026-12-06')).toBe(false);
    expect(isHeld(holds, '2026-12-12')).toBe(true);
    expect(isHeld(holds, '2026-12-19')).toBe(false);
  });

  it('holds every day of a break, first and last included', () => {
    const holds = [pause('2026-12-20', '2026-12-22')];
    expect(['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22', '2026-12-23'].map((d) => isHeld(holds, d))).toEqual([false, true, true, true, false]);
  });
});

describe('choosing a rest day', () => {
  it('begins tomorrow when there was none before', () => {
    expect(restStartsOn([], TODAY)).toBe('2026-12-16');
  });

  it('waits a week after the last rest day when one is changed', () => {
    // the last Saturday was the 12th, so a new day begins on the 19th at the earliest
    expect(restStartsOn([rest(SAT, '2026-11-01')], TODAY)).toBe('2026-12-19');
    // changed on the rest day itself: a week from today
    expect(restStartsOn([rest(2, '2026-11-01')], TODAY)).toBe('2026-12-22');
  });

  it('counts a rest rule that ended, and ignores one that never began', () => {
    expect(restStartsOn([rest(SAT, '2026-11-01', '2026-12-13')], TODAY)).toBe('2026-12-19');
    expect(restStartsOn([rest(SAT, '2026-12-20')], TODAY)).toBe('2026-12-16');
  });

  it('finds the next rest day under the rule in force or to come', () => {
    expect(firstRestDay(SUN, '2026-12-19')).toBe('2026-12-20');
    expect(nextRestDay([rest(SAT, '2026-11-01')], TODAY)).toBe('2026-12-19');
    expect(nextRestDay([rest(SAT, '2026-11-01', TODAY), rest(SUN, '2026-12-19')], TODAY)).toBe('2026-12-20');
    expect(nextRestDay([rest(2, '2026-11-01')], TODAY)).toBe(TODAY);
    expect(nextRestDay([], TODAY)).toBeNull();
  });
});

describe('planning a break', () => {
  it('takes a break from tomorrow of up to a month', () => {
    expect(breakRefusal([], '2026-12-16', '2026-12-16', TODAY)).toBeNull();
    expect(breakRefusal([], '2026-12-16', '2027-01-14', TODAY)).toBeNull();
    expect(breakRefusal([], '2026-12-16', '2027-01-15', TODAY)).toBe('too_long');
  });

  it('refuses a break that would rescue today or a day gone, or ends before it begins', () => {
    expect(breakRefusal([], TODAY, '2026-12-20', TODAY)).toBe('too_soon');
    expect(breakRefusal([], '2026-12-10', '2026-12-20', TODAY)).toBe('too_soon');
    expect(breakRefusal([], '2026-12-20', '2026-12-18', TODAY)).toBe('order');
  });

  it('refuses one too far ahead', () => {
    expect(breakRefusal([], '2027-03-15', '2027-03-20', TODAY)).toBeNull();
    expect(breakRefusal([], '2027-03-16', '2027-03-20', TODAY)).toBe('too_far');
  });

  it('takes one break at a time', () => {
    const holds = [pause('2026-12-20', '2026-12-25')];
    expect(currentBreak(holds, TODAY)?.startsOn).toBe('2026-12-20');
    expect(breakRefusal(holds, '2027-01-10', '2027-01-12', TODAY)).toBe('overlap');
    expect(currentBreak(holds, '2026-12-26')).toBeNull();
    // a break ended early, or on its last day, leaves room to plan the next from tomorrow
    expect(breakRefusal([pause('2026-12-10', TODAY)], '2026-12-16', '2026-12-18', TODAY)).toBeNull();
    expect(currentBreak([pause('2026-12-10', TODAY), pause('2026-12-16', '2026-12-18')], TODAY)?.startsOn).toBe('2026-12-16');
    expect(currentBreak([pause('2026-12-10', TODAY)], TODAY)?.startsOn).toBe('2026-12-10');
  });

  it('keeps the year’s breaks to their days', () => {
    const holds = [pause('2026-03-01', '2026-03-30'), pause('2026-07-01', '2026-07-25')];
    expect(breakDaysLeft(holds, TODAY)).toBe(BREAK_YEAR_DAYS - 55);
    expect(breakRefusal(holds, '2026-12-20', '2026-12-24', TODAY)).toBeNull();
    expect(breakRefusal(holds, '2026-12-20', '2026-12-25', TODAY)).toBe('year');
    // a break begun more than a year ago no longer counts
    expect(breakDaysLeft(holds, '2027-03-02')).toBe(BREAK_YEAR_DAYS - 25);
    expect(BREAK_MAX_DAYS).toBeLessThanOrEqual(BREAK_YEAR_DAYS);
  });
});

describe('what the apps are told', () => {
  it('says the rest day, the next one, the break and the days left', () => {
    const view = streakHoldsView([rest(SAT, '2026-11-01', TODAY), rest(SUN, '2026-12-19'), pause('2027-01-02', '2027-01-08')], TODAY);
    expect(view).toEqual({ rest: { weekday: SUN, from: '2026-12-19' }, nextRest: '2026-12-20', break: { from: '2027-01-02', until: '2027-01-08' }, breakDaysLeft: BREAK_YEAR_DAYS - 7 });
    expect(streakHoldsView([], TODAY)).toEqual({ rest: null, nextRest: null, break: null, breakDaysLeft: BREAK_YEAR_DAYS });
  });
});

describe('the days ahead in the week row', () => {
  it('lists the rest days and break days after today, and nothing else', () => {
    const view = streakHoldsView([rest(SAT, '2026-11-01'), pause('2026-12-17', '2026-12-18')], TODAY);
    expect(restDaysAhead(view, TODAY)).toEqual([
      { date: '2026-12-17', kind: 'rest' },
      { date: '2026-12-18', kind: 'rest' },
      { date: '2026-12-19', kind: 'rest' },
    ]);
    // a changed rest day counts only from the day it begins
    expect(restDaysAhead(streakHoldsView([rest(SUN, '2026-12-21')], TODAY), TODAY)).toEqual([]);
    expect(restDaysAhead(streakHoldsView([], TODAY), TODAY)).toEqual([]);
  });
});

describe('picking a break on the calendar', () => {
  it('lays a month out in weeks from the reader’s first weekday', () => {
    // December 2026 begins on a Tuesday
    const weeks = monthWeeks('2026-12', 1);
    expect(weeks[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(weeks.at(-1)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
    expect(monthWeeks('2026-12', SAT)[0]!.slice(0, 4)).toEqual([null, null, null, '2026-12-01']);
    expect(monthWeeks('2027-02', 1).flat().filter(Boolean)).toHaveLength(28);
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });

  it('spans the months from tomorrow to the last day of the latest break', () => {
    expect(breakMonths(TODAY)).toEqual({ first: '2026-12', last: '2027-04' });
    expect(breakMonths('2026-12-31')).toEqual({ first: '2027-01', last: '2027-04' });
  });

  it('takes a first day, then a last, and begins again on a day that cannot end it', () => {
    const none = { from: null, until: null };
    expect(breakDayOpen(none, TODAY, TODAY, 60)).toBe(false);
    expect(tapBreakDay(none, TODAY, TODAY, 60)).toEqual(none);
    const first = tapBreakDay(none, '2026-12-20', TODAY, 60);
    expect(first).toEqual({ from: '2026-12-20', until: null });
    expect(tapBreakDay(first, '2026-12-24', TODAY, 60)).toEqual({ from: '2026-12-20', until: '2026-12-24' });
    expect(tapBreakDay(first, '2026-12-20', TODAY, 60)).toEqual({ from: '2026-12-20', until: '2026-12-20' });
    // earlier than the first day, or past the longest break, it begins again
    expect(tapBreakDay(first, '2026-12-18', TODAY, 60)).toEqual({ from: '2026-12-18', until: null });
    expect(tapBreakDay(first, '2027-01-19', TODAY, 60)).toEqual({ from: '2027-01-19', until: null });
    // a last day may fall past the ninety days a first day may not
    const late = tapBreakDay(none, '2027-03-15', TODAY, 60);
    expect(breakDayOpen(late, '2027-03-20', TODAY, 60)).toBe(true);
    expect(breakDayOpen(none, '2027-03-20', TODAY, 60)).toBe(false);
    // the year’s days left bound it too
    expect(tapBreakDay(first, '2026-12-22', TODAY, 3)).toEqual({ from: '2026-12-20', until: '2026-12-22' });
    expect(tapBreakDay(first, '2026-12-23', TODAY, 3)).toEqual({ from: '2026-12-23', until: null });
    expect(breakDayOpen(none, '2026-12-20', TODAY, 0)).toBe(false);
  });
});
