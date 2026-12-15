import { describe, expect, it } from 'vitest';
import type { TodayDay, TodayWeeks } from './daily-view.js';
import type { LeagueWeekResult } from './leagues.js';
import { LESSON_MILESTONES, WEEK_RECAP_STATS, lessonMilestone, weekRecap, weekRecapDue, type WeekRecapExtras } from './week-recap.js';

function day(date: string, over: Partial<TodayDay> = {}): TodayDay {
  return { date, learned: false, frozen: false, lessons: 0, practice: 0, xp: 0, ...over };
}

function week(learned: readonly number[], over: Partial<TodayDay> = {}): TodayDay[] {
  return Array.from({ length: 7 }, (_, i) => day(`2026-12-0${i + 1}`, learned.includes(i) ? { learned: true, lessons: 1, xp: 20, ...over } : {}));
}

const extras: WeekRecapExtras = { weekOf: '2026-12-01', stories: 0, savedWords: 0, planted: 0, lessonsBefore: 12, lessonsAfter: 14, league: null };

function league(over: Partial<LeagueWeekResult>): LeagueWeekResult {
  return {
    weekKey: '2026-11-30',
    mode: 'league',
    tier: 'dilop',
    tierAfter: 'kani',
    outcome: 'promoted',
    rank: 3,
    groupSize: 30,
    weeklyXp: 140,
    goalXp: 100,
    goalMet: true,
    trophy: false,
    zer: 50,
    ...over,
  };
}

describe('weekRecapDue', () => {
  const weeks = (at: number, last: TodayDay[]): TodayWeeks => ({ last, current: week([]), at });

  it('looks back in the first three days of a week after a week with learning', () => {
    expect(weekRecapDue(weeks(0, week([2])))).toBe(true);
    expect(weekRecapDue(weeks(2, week([2])))).toBe(true);
    expect(weekRecapDue(weeks(3, week([2])))).toBe(false);
  });

  it('says nothing after a week with no learning, even one kept by a freeze', () => {
    expect(weekRecapDue(weeks(0, week([])))).toBe(false);
    const kept = week([]).map((d, i) => (i === 1 ? { ...d, frozen: true } : d));
    expect(weekRecapDue(weeks(0, kept))).toBe(false);
  });
});

describe('weekRecap', () => {
  it('heads a week by its days learned', () => {
    expect(weekRecap(week([0, 1, 2, 3, 4, 5, 6]), extras)?.headline).toBe('everyDay');
    expect(weekRecap(week([0, 1, 2, 3, 4]), extras)?.headline).toBe('strong');
    expect(weekRecap(week([0, 3, 5]), extras)?.headline).toBe('good');
    expect(weekRecap(week([4]), extras)?.headline).toBe('start');
  });

  it('calls the week of a first finished lesson the first week, however many days it held', () => {
    expect(weekRecap(week([0, 1, 2, 3, 4, 5, 6]), { ...extras, lessonsBefore: 0, lessonsAfter: 9 })?.headline).toBe('first');
  });

  it('returns nothing for a week with no learning', () => {
    expect(weekRecap(week([]), extras)).toBeNull();
  });

  it('marks each day learned, kept or neither, in order', () => {
    const days = week([0, 2]).map((d, i) => (i === 1 ? { ...d, frozen: true } : d));
    const recap = weekRecap(days, extras)!;
    expect(recap.days).toEqual(['learned', 'kept', 'learned', 'none', 'none', 'none', 'none']);
    expect(recap.daysLearned).toBe(2);
  });

  it('shows only numbers above zero, in a fixed order, at most four', () => {
    const quiet = weekRecap(week([1]), extras)!;
    expect(quiet.stats).toEqual([
      { key: 'lessons', value: 1 },
      { key: 'xp', value: 20 },
    ]);
    const busy = weekRecap(week([0, 1], { practice: 2 }), { ...extras, stories: 1, savedWords: 5, planted: 2 })!;
    expect(busy.stats.map((s) => s.key)).toEqual(['lessons', 'xp', 'stories', 'practice']);
    expect(busy.stats).toHaveLength(WEEK_RECAP_STATS);
  });

  it('says a lesson milestone passed during the week, the biggest one', () => {
    expect(weekRecap(week([1]), { ...extras, lessonsBefore: 8, lessonsAfter: 27 })?.milestone).toBe(25);
    expect(weekRecap(week([1]), extras)?.milestone).toBeNull();
  });

  it('keeps a league result and a personal goal met, and drops a personal week without one', () => {
    expect(weekRecap(week([1]), { ...extras, league: league({}) })?.league?.outcome).toBe('promoted');
    const personal = league({ mode: 'personal', tier: null, tierAfter: null, outcome: null, rank: null, groupSize: null });
    expect(weekRecap(week([1]), { ...extras, league: personal })?.league?.mode).toBe('personal');
    expect(weekRecap(week([1]), { ...extras, league: { ...personal, goalMet: false } })?.league).toBeNull();
  });
});

describe('lessonMilestone', () => {
  it('needs the count to reach a milestone during the week', () => {
    expect(lessonMilestone(9, 10)).toBe(10);
    expect(lessonMilestone(10, 11)).toBeNull();
    expect(lessonMilestone(0, 0)).toBeNull();
    expect(lessonMilestone(0, 1000)).toBe(1000);
  });

  it('lists the milestones in rising order', () => {
    expect([...LESSON_MILESTONES].sort((a, b) => a - b)).toEqual([...LESSON_MILESTONES]);
  });
});
