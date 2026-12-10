import { describe, expect, it } from 'vitest';
import { BADGE_ROW_MAX, GIVER_SEAL_THRESHOLDS, badgeRow, badgesInOrder, giverSealLevel } from './collection.js';
import type { ProfileBadge } from './badges.js';
import type { GardenGlimpse } from './garden.js';

const earned = (key: string): ProfileBadge => ({ key, family: 'learning', tier: 1, tierKey: 'sifir', earnedAt: null, rarity: null });
const garden: GardenGlimpse = { level: 1, things: [{ kind: 'hinar', u: 3, v: 3, stage: 1, ready: false }] };

describe('the badge row', () => {
  it('puts the chosen three first, in their order, then the other earned badges as they came', () => {
    const all = ['a', 'b', 'c', 'd', 'e'].map(earned);
    expect(badgesInOrder([earned('d'), earned('b')], all).map((b) => b.key)).toEqual(['d', 'b', 'a', 'c', 'e']);
  });

  it('shows only the three where the server sends no more', () => {
    expect(badgesInOrder([earned('b')]).map((b) => b.key)).toEqual(['b']);
    expect(badgesInOrder()).toEqual([]);
  });

  it('shows the top three, the chosen badges first, and counts the rest', () => {
    const badges = ['a', 'b', 'c', 'd', 'e', 'f'].map(earned);
    const row = badgeRow({ league: 'cem', garden, badges });
    expect(row.shown.map((i) => i.kind)).toEqual(['badge', 'badge', 'badge']);
    expect(row.shown).toHaveLength(BADGE_ROW_MAX);
    expect(row.more).toBe(5);
  });

  it('fills the three with the league and the garden when there are few badges', () => {
    const row = badgeRow({ league: 'cem', garden, badges: [earned('a')] });
    expect(row.shown.map((i) => i.kind)).toEqual(['badge', 'league', 'garden']);
    expect(row.more).toBe(0);
  });

  it('leaves out a bare garden, and a league nobody is in', () => {
    const row = badgeRow({ league: null, garden: { level: 1, things: [] }, badges: [earned('a')] });
    expect(row).toEqual({ shown: [{ kind: 'badge', badge: earned('a') }], more: 0 });
  });
});

describe('the giver’s seal', () => {
  it('rises a level at 1, 3, 10, 25, 50 and 100 different people', () => {
    expect(GIVER_SEAL_THRESHOLDS).toEqual([1, 3, 10, 25, 50, 100]);
    const at = [0, 1, 2, 3, 9, 10, 24, 25, 49, 50, 99, 100, 5000].map((n) => [n, giverSealLevel(n)]);
    expect(at).toEqual([
      [0, 0],
      [1, 1],
      [2, 1],
      [3, 2],
      [9, 2],
      [10, 3],
      [24, 3],
      [25, 4],
      [49, 4],
      [50, 5],
      [99, 5],
      [100, 6],
      [5000, 6],
    ]);
  });

  it('is none for a count that is not a number', () => {
    expect(giverSealLevel(Number.NaN)).toBe(0);
    expect(giverSealLevel(-3)).toBe(0);
  });
});
