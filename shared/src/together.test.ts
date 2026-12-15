import { describe, expect, it } from 'vitest';
import {
  CHEERS,
  CHEER_WORDS,
  CIRCLE_MAX,
  LEARNING_DAY_MARKS,
  SHARE_RANGE,
  TOGETHER_EACH,
  goalShare,
  isCheer,
  isLearningDayMark,
  togetherKind,
  togetherShare,
  togetherTarget,
  togetherWeek,
} from './together.js';

describe('togetherKind', () => {
  it('takes turns week by week', () => {
    const a = togetherKind('2026-12-07');
    const b = togetherKind('2026-12-14');
    const c = togetherKind('2026-12-21');
    expect(a).not.toBe(b);
    expect(c).toBe(a);
  });

  it('gives the same kind to every circle in a week', () => {
    expect(togetherKind('2026-12-14')).toBe(togetherKind(togetherWeek(new Date('2026-12-20T23:59:00Z'))));
  });
});

describe('togetherShare', () => {
  it('gives someone new, or back after quiet weeks, the newcomer’s share', () => {
    expect(togetherShare('days', [])).toBe(TOGETHER_EACH.days);
    expect(togetherShare('lessons', [0, 0, 0])).toBe(TOGETHER_EACH.lessons);
  });

  it('reaches a little past the recent weeks, the latest counting most', () => {
    expect(togetherShare('lessons', [10, 10, 10])).toBe(11);
    expect(togetherShare('lessons', [10, 0, 0])).toBeGreaterThan(togetherShare('lessons', [0, 0, 10]));
  });

  it('stays within the range for each kind', () => {
    expect(togetherShare('days', [7, 7, 7])).toBe(SHARE_RANGE.days.max);
    expect(togetherShare('days', [1, 0, 0])).toBe(SHARE_RANGE.days.min);
    expect(togetherShare('lessons', [80, 80, 80])).toBe(SHARE_RANGE.lessons.max);
    expect(togetherShare('lessons', [Number.NaN, -4, 2])).toBe(SHARE_RANGE.lessons.min);
  });
});

describe('togetherTarget', () => {
  it('adds up the shares of those who joined', () => {
    expect(togetherTarget('days', [3, 4, 5])).toBe(12);
    expect(togetherTarget('lessons', [4, 4, 4, 4])).toBe(16);
  });

  it('counts at least two people’s shares and at most a full circle’s', () => {
    expect(togetherTarget('days', [5])).toBe(5 + TOGETHER_EACH.days);
    expect(togetherTarget('days', [])).toBe(2 * TOGETHER_EACH.days);
    expect(togetherTarget('days', Array(9).fill(3))).toBe(CIRCLE_MAX * 3);
    expect(togetherTarget('lessons', [Number.NaN, 0, 6])).toBe(6 + TOGETHER_EACH.lessons);
  });

  it('keeps a days goal one person alone can never meet in a circle of three or more', () => {
    for (let people = 3; people <= CIRCLE_MAX; people++) {
      expect(togetherTarget('days', Array(people).fill(SHARE_RANGE.days.min))).toBeGreaterThan(7);
    }
  });
});

describe('togetherWeek', () => {
  it('starts on Monday at midnight UTC', () => {
    expect(togetherWeek(new Date('2026-12-14T00:00:00Z'))).toBe('2026-12-14');
    expect(togetherWeek(new Date('2026-12-13T23:59:59Z'))).toBe('2026-12-07');
  });
});

describe('goalShare', () => {
  it('fills the bar by progress and never past the end', () => {
    expect(goalShare({ progress: 3, target: 6 })).toBe(0.5);
    expect(goalShare({ progress: 9, target: 6 })).toBe(1);
    expect(goalShare({ progress: -1, target: 6 })).toBe(0);
    expect(goalShare({ progress: 0, target: 0 })).toBe(1);
  });
});

describe('milestones and cheers', () => {
  it('marks only the listed learning-day counts', () => {
    for (const n of LEARNING_DAY_MARKS) expect(isLearningDayMark(n)).toBe(true);
    expect(isLearningDayMark(8)).toBe(false);
    expect(isLearningDayMark(0)).toBe(false);
  });

  it('writes every cheer in both scripts', () => {
    for (const c of CHEERS) {
      expect(isCheer(c)).toBe(true);
      expect(CHEER_WORDS[c].latin.length).toBeGreaterThan(0);
      expect(CHEER_WORDS[c].arabic).toMatch(/[؀-ۿ]/);
    }
    expect(isCheer('boo')).toBe(false);
    expect(isCheer(1)).toBe(false);
  });
});
