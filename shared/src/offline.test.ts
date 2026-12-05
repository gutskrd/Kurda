import { describe, expect, it } from 'vitest';
import { offlineRetryMs, offlineScore, offlineUpToDate, onServerClock } from './offline.js';

describe('offlineUpToDate', () => {
  it('is up to date only while the unit holds the same lessons', () => {
    expect(offlineUpToDate(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(offlineUpToDate(['a', 'b'], ['a', 'c'])).toBe(false);
    expect(offlineUpToDate(['a', 'b'], ['a', 'b', 'c'])).toBe(false);
  });
});

describe('onServerClock', () => {
  it('moves a phone’s times by how far its clock was off as it sent them', () => {
    const now = new Date('2026-12-04T12:00:00Z');
    // the phone runs an hour fast
    expect(onServerClock('2026-12-04T12:30:00Z', '2026-12-04T13:00:00Z', now)?.toISOString()).toBe('2026-12-04T11:30:00.000Z');
    expect(onServerClock('not a time', '2026-12-04T13:00:00Z', now)).toBeNull();
  });
});

describe('offlineRetryMs', () => {
  it('waits half a minute, doubling, and never more than an hour', () => {
    expect(offlineRetryMs(1)).toBe(30_000);
    expect(offlineRetryMs(2)).toBe(60_000);
    expect(offlineRetryMs(20)).toBe(3_600_000);
  });
});

describe('offlineScore', () => {
  const exercises = [
    { id: 'a', type: 'translate' as const },
    { id: 'b', type: 'multiple_choice' as const },
    { id: 'c', type: 'listening' as const },
  ];

  it('counts as the server does, leaving out a listening item put off', () => {
    const score = offlineScore(exercises, {
      a: { verdict: 'typo', accepted: true },
      b: { verdict: 'wrong', accepted: false, correction: 'Apple' },
    });
    expect(score).toEqual({ correct: 1, total: 2, accuracy: 0.5, mistakes: [{ exerciseId: 'b', verdict: 'wrong', correction: 'Apple' }] });
  });

  it('gives nothing out of nothing', () => {
    expect(offlineScore([], {})).toEqual({ correct: 0, total: 0, accuracy: 0, mistakes: [] });
  });
});
