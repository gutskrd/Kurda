import { describe, expect, it } from 'vitest';
import {
  CHEERS,
  CHEER_WORDS,
  CIRCLE_MAX,
  LEARNING_DAY_MARKS,
  TOGETHER_EACH,
  goalShare,
  isCheer,
  isLearningDayMark,
  togetherKind,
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

describe('togetherTarget', () => {
  it('asks each joined person for one share', () => {
    expect(togetherTarget('days', 3)).toBe(3 * TOGETHER_EACH.days);
    expect(togetherTarget('lessons', 4)).toBe(4 * TOGETHER_EACH.lessons);
  });

  it('asks for at least two people’s shares and at most a full circle’s', () => {
    expect(togetherTarget('days', 1)).toBe(2 * TOGETHER_EACH.days);
    expect(togetherTarget('days', 0)).toBe(2 * TOGETHER_EACH.days);
    expect(togetherTarget('days', 9)).toBe(CIRCLE_MAX * TOGETHER_EACH.days);
    expect(togetherTarget('lessons', Number.NaN)).toBe(2 * TOGETHER_EACH.lessons);
  });

  it('keeps a days goal one person alone can never meet in a circle of three or more', () => {
    for (let people = 3; people <= CIRCLE_MAX; people++) expect(togetherTarget('days', people)).toBeGreaterThan(7);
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
