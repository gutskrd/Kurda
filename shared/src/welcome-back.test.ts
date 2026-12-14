import { describe, expect, it } from 'vitest';
import { WARMUP_SIZE, daysMissed, showWelcomeBack, warmupSize, welcomeBackTier, type WelcomeBackView } from './welcome-back.js';

const view = (over: Partial<WelcomeBackView> = {}): WelcomeBackView => ({
  daysMissed: 5,
  tier: 'warm',
  since: '2026-03-01',
  warmup: 6,
  built: null,
  memories: null,
  ...over,
});

describe('days missed', () => {
  it('counts the whole days between the last learning day and today', () => {
    expect(daysMissed('2026-03-01', '2026-03-01')).toBe(0);
    expect(daysMissed('2026-03-01', '2026-03-02')).toBe(0);
    expect(daysMissed('2026-03-01', '2026-03-03')).toBe(1);
    expect(daysMissed('2026-02-27', '2026-03-03')).toBe(3);
  });

  it('crosses a change of clocks and a year without miscounting', () => {
    expect(daysMissed('2026-03-28', '2026-03-31')).toBe(2);
    expect(daysMissed('2025-12-30', '2026-01-02')).toBe(2);
  });

  it('is null for someone who never learned, or a date it cannot read', () => {
    expect(daysMissed(null, '2026-03-01')).toBeNull();
    expect(daysMissed('not a day', '2026-03-01')).toBeNull();
  });
});

describe('welcome-back tiers', () => {
  it('grades an absence by days missed', () => {
    expect(welcomeBackTier(null)).toBeNull();
    expect(welcomeBackTier(0)).toBeNull();
    expect([1, 2].map(welcomeBackTier)).toEqual(['kept', 'kept']);
    expect([3, 7].map(welcomeBackTier)).toEqual(['warm', 'warm']);
    expect([8, 30].map(welcomeBackTier)).toEqual(['built', 'built']);
    expect([31, 90].map(welcomeBackTier)).toEqual(['memories', 'memories']);
    expect([91, 400].map(welcomeBackTier)).toEqual(['fresh', 'fresh']);
  });

  it('keeps a warm-up short and never the whole backlog', () => {
    expect(warmupSize(4)).toBe(WARMUP_SIZE.warm);
    expect(warmupSize(20)).toBe(WARMUP_SIZE.built);
    expect(warmupSize(null)).toBe(WARMUP_SIZE.warm);
    for (const size of Object.values(WARMUP_SIZE)) expect(size).toBeLessThanOrEqual(10);
  });
});

describe('showing the card', () => {
  it('shows from three days away until the learner learns again', () => {
    expect(showWelcomeBack(view(), false, null)).toBe(true);
    expect(showWelcomeBack(view(), true, null)).toBe(false);
    expect(showWelcomeBack(view({ daysMissed: 2, tier: 'kept' }), false, null)).toBe(false);
    expect(showWelcomeBack(null, false, null)).toBe(false);
  });

  it('stays away once put away for this absence, and comes back for the next', () => {
    expect(showWelcomeBack(view(), false, '2026-03-01')).toBe(false);
    expect(showWelcomeBack(view({ since: '2026-04-10' }), false, '2026-03-01')).toBe(true);
  });
});
