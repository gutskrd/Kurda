import { describe, expect, it } from 'vitest';
import { CIRCLE_MIN, SHARE_RANGE, TOGETHER_EACH, TOGETHER_GEWHER, previousWeek, togetherKind } from '@kurda/shared';
import { goalFor, helped, type PersonWeeks, type WeekCounts } from './goal.js';

const WEEK = '2026-12-14';
const KIND = togetherKind(WEEK);
const LAST = previousWeek(WEEK);

/** A person's weeks from a list of [week, days, sessions]. */
const weeks = (...rows: Array<[string, number, number]>): PersonWeeks =>
  new Map<string, WeekCounts>(rows.map(([w, days, sessions]) => [w, { days, sessions }]));

/** Counts this week that give `n` of whatever the week asks. */
const doing = (n: number): [string, number, number] => [WEEK, KIND === 'days' ? n : 1, KIND === 'lessons' ? n : 1];

describe('a circle’s weekly goal', () => {
  it('asks two newcomers for two newcomers’ shares', () => {
    const goal = goalFor(WEEK, new Map([['a', weeks()], ['b', weeks()]]), 'a', false);
    expect(goal).toMatchObject({ week: WEEK, kind: KIND, target: 2 * TOGETHER_EACH[KIND], progress: 0, done: false, claimable: false, gems: TOGETHER_GEWHER });
    expect(goal.yourShare).toBe(TOGETHER_EACH[KIND]);
  });

  it('counts everyone’s learning into one bar, capped at the target', () => {
    const each = TOGETHER_EACH[KIND];
    const goal = goalFor(WEEK, new Map([['a', weeks(doing(each + 3))], ['b', weeks(doing(each))]]), 'a', false);
    expect(goal.progress).toBe(goal.target);
    expect(goal.done).toBe(true);
    expect(goal.claimable).toBe(true);
  });

  it('pays only those who learned that week, and only once', () => {
    const each = TOGETHER_EACH[KIND];
    const joined = new Map([['a', weeks(doing(2 * each))], ['b', weeks()]]);
    expect(goalFor(WEEK, joined, 'a', false)).toMatchObject({ done: true, claimable: true });
    expect(goalFor(WEEK, joined, 'b', false)).toMatchObject({ done: true, claimable: false });
    expect(goalFor(WEEK, joined, 'a', true)).toMatchObject({ claimable: false, claimed: true });
  });

  it('is never met by someone alone', () => {
    const goal = goalFor(WEEK, new Map([['a', weeks(doing(99))]]), 'a', false);
    expect(CIRCLE_MIN).toBeGreaterThan(1);
    expect(goal.done).toBe(false);
    expect(goal.claimable).toBe(false);
  });

  it('follows each person’s recent weeks, within the share’s range', () => {
    const busy = weeks(...[LAST, previousWeek(LAST), previousWeek(previousWeek(LAST))].map((w): [string, number, number] => [w, 7, 40]));
    const goal = goalFor(WEEK, new Map([['a', busy], ['b', weeks()]]), 'a', false);
    expect(goal.yourShare).toBe(SHARE_RANGE[KIND].max);
    expect(goal.target).toBe(SHARE_RANGE[KIND].max + TOGETHER_EACH[KIND]);
  });

  it('tells who helped by days learned alone', () => {
    expect(helped(weeks([WEEK, 1, 1]), WEEK)).toBe(true);
    expect(helped(weeks([LAST, 3, 3]), WEEK)).toBe(false);
    expect(helped(undefined, WEEK)).toBe(false);
  });
});
