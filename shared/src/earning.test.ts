import { describe, expect, it } from 'vitest';
import {
  DAILY_EARNED_ZER_CAP,
  PAID_PODIUMS_PER_DAY,
  PAID_WINS_PER_DAY,
  QUIZ_PODIUM_MIN_ACCOUNTS,
  STREAK_MILESTONES,
  STREAK_MILESTONE_REPEAT_DAYS,
  nextStreakMilestone,
  onlineWinZer,
  quizPodiumZer,
  streakMilestonesBetween,
} from './earning.js';
import { drawnGiftArtKey, giftOfSku } from './gift-catalogue.js';
import {
  FREE_GIFT_SKU,
  MEMBERS_BOX_FREE_GIFTS,
  MEMBERS_BOX_ITEMS,
  MEMBERS_BOX_ZER,
  PLUS_ON_SALE,
  isFreeGiftSku,
  memberPay,
  membersBoxItem,
  membersBoxMonth,
} from './plus.js';
import { TREE_HARVEST_ZER } from './tree.js';

describe('earning Zêr', () => {
  it('pays only members, and never takes anything from anyone else', () => {
    expect(memberPay(40, true)).toBe(40);
    expect(memberPay(40, false)).toBe(0);
  });

  it('pays a member the streak milestones the money model lists', () => {
    expect(STREAK_MILESTONES.map((m) => [m.days, m.zer])).toEqual([
      [7, 10],
      [14, 15],
      [30, 25],
      [60, 40],
      [100, 60],
      [200, 100],
      [365, 200],
    ]);
    expect(STREAK_MILESTONE_REPEAT_DAYS).toBe(60);
  });

  it('finds the milestones a streak passes, even several at once after a restore', () => {
    expect(streakMilestonesBetween(6, 7).map((m) => m.days)).toEqual([7]);
    expect(streakMilestonesBetween(7, 8)).toEqual([]);
    expect(streakMilestonesBetween(3, 31).map((m) => m.days)).toEqual([7, 14, 30]);
    expect(nextStreakMilestone(14)).toEqual({ days: 30, zer: 25 });
    expect(nextStreakMilestone(365)).toBeNull();
  });

  it('pays a member’s win against other people, three a day', () => {
    expect(onlineWinZer(true)).toBe(2);
    expect(onlineWinZer(false)).toBe(0);
    expect(PAID_WINS_PER_DAY).toBe(3);
  });

  it('pays a quiz night’s podium only to members, in a room of four accounts or more', () => {
    expect([1, 2, 3, 4].map((place) => quizPodiumZer(place, 4, true))).toEqual([5, 3, 2, 0]);
    expect([1, 2, 3].map((place) => quizPodiumZer(place, 12, false))).toEqual([0, 0, 0]);
    expect(quizPodiumZer(1, QUIZ_PODIUM_MIN_ACCOUNTS - 1, true)).toBe(0);
    expect(quizPodiumZer(0, 8, true)).toBe(0);
    expect(quizPodiumZer(1.5, 8, true)).toBe(0);
  });

  it('caps a day just above an honest member’s best day', () => {
    // the 365-day milestone, the cycle’s day 7, a full day’s three chests, a harvest, three wins, the podiums and a festival’s end
    const chests = 2 + 4 + 6;
    const best = 200 + 5 + chests + TREE_HARVEST_ZER + PAID_WINS_PER_DAY * onlineWinZer(true) + PAID_PODIUMS_PER_DAY * quizPodiumZer(1, 4, true) + 35 + 50;
    expect(DAILY_EARNED_ZER_CAP).toBeGreaterThanOrEqual(best);
    expect(DAILY_EARNED_ZER_CAP).toBeLessThanOrEqual(400);
  });
});

describe('the members’ box', () => {
  it('holds what the money model promises', () => {
    expect(MEMBERS_BOX_ZER).toBe(100);
    expect(MEMBERS_BOX_FREE_GIFTS).toBe(1);
  });

  it('gives bouquets of roses to give, a drawn gift sold all year that anyone may be given', () => {
    const bouquet = giftOfSku(FREE_GIFT_SKU);
    expect(bouquet).toMatchObject({ id: 'deste-gul', name: 'Desteya gulan', limited: false, adultsOnly: false });
    expect(drawnGiftArtKey(FREE_GIFT_SKU)).not.toBeNull();
    expect(isFreeGiftSku(FREE_GIFT_SKU)).toBe(true);
    expect(isFreeGiftSku('gift-gul')).toBe(false);
  });

  it('has a different members-only item each month of the year, icons and backgrounds in turn', () => {
    expect(MEMBERS_BOX_ITEMS).toHaveLength(12);
    expect(new Set(MEMBERS_BOX_ITEMS).size).toBe(12);
    MEMBERS_BOX_ITEMS.forEach((sku, i) => expect(sku.startsWith(i % 2 === 0 ? 'bg-made-' : 'icon-made-')).toBe(true));
    expect(membersBoxItem('2027-03')).toBe('bg-made-agire-newroze');
    expect(membersBoxItem('2026-12')).toBe('icon-made-heyv');
  });

  it('counts months by the calendar', () => {
    expect(membersBoxMonth('2026-11-30')).toBe('2026-11');
    expect(membersBoxMonth(new Date('2027-01-01T00:00:00Z'))).toBe('2027-01');
  });

  it('is on sale, so the apps may offer it to a known adult', () => {
    expect(PLUS_ON_SALE).toBe(true);
  });
});
