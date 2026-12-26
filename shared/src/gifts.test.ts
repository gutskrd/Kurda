import { describe, expect, it } from 'vitest';
import {
  MAX_GIFT_QUANTITY,
  giftQuantity,
  giftQuantityMax,
  typedGiftQuantity,
  GIFT_TIERS,
  GIFT_UNWRAP_MS,
  GIFT_DAY_CAPS,
  GIFT_DAY_FEW,
  giftDayFull,
  giftDayLine,
  giftsPerFriendCap,
  giftsReceivedCap,
  giftsSentCap,
  GRAND_GIFT_PRICE,
  MAX_GIFT_RECIPIENTS,
  giftLockFor,
  giftTierFor,
  isGiftOnly,
  needsBigGiftConfirm,
} from './gifts.js';
import { GIFTS } from './gift-catalogue.js';
import { PRICE_LADDER } from './shop-prices.js';

describe('gift tiers', () => {
  it('makes a limited item legendary whatever it costs', () => {
    expect(giftTierFor({ price: 100, limited: true })).toBe('legendary');
  });

  it('makes dear items rare', () => {
    expect(giftTierFor({ price: 120, limited: false })).toBe('rare');
    expect(giftTierFor({ price: 300, limited: false })).toBe('rare');
  });

  it('leaves the rest common', () => {
    expect(giftTierFor({ price: 100, limited: false })).toBe('common');
  });

  it('makes the moon, the castle, the sun and the galaxy grand, and nothing the shop sells to wear', () => {
    expect(GIFTS.filter((g) => giftTierFor(g) === 'grand').map((g) => g.id)).toEqual(['heyv', 'keleh', 'roj', 'kadiz']);
    expect(giftTierFor({ price: GRAND_GIFT_PRICE, limited: true })).toBe('grand');
    expect(giftTierFor({ price: PRICE_LADDER.frame.masterwork!, limited: false })).toBe('rare');
  });

  it('plays a bigger moment for a bigger gift, and never long', () => {
    const times = GIFT_TIERS.map((t) => GIFT_UNWRAP_MS[t]);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(Math.max(...times)).toBeLessThanOrEqual(3500);
  });

  it('caps a day’s gifts above what one send can use, for anyone', () => {
    for (const caps of Object.values(GIFT_DAY_CAPS)) {
      expect(caps.sent).toBeGreaterThanOrEqual(MAX_GIFT_RECIPIENTS);
      expect(caps.perFriend).toBeLessThan(caps.sent);
    }
  });

  it('caps what one person can be given in a day, whoever sends it', () => {
    for (const caps of Object.values(GIFT_DAY_CAPS)) {
      // more than one friend’s share, so a few friends can still all give on a birthday
      expect(caps.received).toBeGreaterThan(caps.perFriend);
    }
    // between adults, more can be given to one person than any one person gives
    expect(GIFT_DAY_CAPS.adult.received).toBeGreaterThan(GIFT_DAY_CAPS.adult.sent);
    // wherever someone young is involved, many senders cannot multiply it
    expect(GIFT_DAY_CAPS.young.received).toBeLessThanOrEqual(GIFT_DAY_CAPS.young.sent);
  });

  it('opens the caps only between two known adults, and keeps them narrow wherever a child is involved', () => {
    const { adult, young } = GIFT_DAY_CAPS;
    expect(adult.perFriend).toBeGreaterThan(young.perFriend);
    expect(giftsPerFriendCap(true, true)).toBe(adult.perFriend);
    expect(giftsPerFriendCap(true, false)).toBe(young.perFriend);
    expect(giftsPerFriendCap(false, true)).toBe(young.perFriend);
    expect(giftsPerFriendCap(false, false)).toBe(young.perFriend);
    expect(giftsSentCap(false)).toBe(young.sent);
    expect(giftsReceivedCap(false)).toBe(young.received);
    expect(giftsSentCap(true)).toBe(adult.sent);
    expect(giftsReceivedCap(true)).toBe(adult.received);
  });
});

describe('gifts on the shelf', () => {
  it('are told apart from what is worn by their category, the retired stickers too', () => {
    expect(isGiftOnly('gift')).toBe(true);
    expect(isGiftOnly('sticker')).toBe(true);
    expect(isGiftOnly('icon')).toBe(false);
  });

  it('locks what is dearer than the send may cost, or more than is left to spend', () => {
    const limits = { maxPrice: 500, left: 1_000, confirmFrom: 2_000 };
    expect(giftLockFor({ price: 500 }, 1, limits)).toBeNull();
    expect(giftLockFor({ price: 501 }, 1, limits)).toBe('over_limit');
    expect(giftLockFor({ price: 400 }, 3, limits)).toBe('spend_limit');
    expect(giftLockFor({ price: 100_000 }, 1, { maxPrice: null, left: null, confirmFrom: 2_000 })).toBeNull();
    expect(giftLockFor({ price: 100_000 }, 1, undefined)).toBeNull();
  });

  it('asks a second time from the confirmation amount up', () => {
    expect(needsBigGiftConfirm(1_999, { confirmFrom: 2_000 })).toBe(false);
    expect(needsBigGiftConfirm(2_000, { confirmFrom: 2_000 })).toBe(true);
    expect(needsBigGiftConfirm(5_000, null)).toBe(false);
  });
});

describe('the gift sheet’s line on the day’s caps', () => {
  const day = (userId: string, left: number, moreAt: string | null = null) => ({ userId, left, moreAt });

  it('says how many are left for one friend only when few are, and from when once none are', () => {
    expect(giftDayLine([day('a', GIFT_DAY_FEW + 1)])).toBeNull();
    expect(giftDayLine([day('a', GIFT_DAY_FEW)])).toEqual({ kind: 'few', userId: 'a', left: GIFT_DAY_FEW });
    expect(giftDayLine([day('a', 0, '2026-11-28T09:00:00Z')])).toEqual({ kind: 'none', userId: 'a', moreAt: '2026-11-28T09:00:00Z' });
    expect(giftDayLine([day('a', 0)])).toEqual({ kind: 'none', userId: 'a', moreAt: null });
    expect(giftDayLine([])).toBeNull();
  });

  it('names who in a group can be given nothing more, and holds the send only when that is everyone', () => {
    const days = [day('a', 0, '2026-11-28T09:00:00Z'), day('b', 5), day('c', 0)];
    expect(giftDayLine(days)).toEqual({ kind: 'someFull', userIds: ['a', 'c'] });
    expect(giftDayLine([day('a', 1), day('b', 5)])).toBeNull();
    expect(giftDayFull(days, ['a', 'c'])).toBe(true);
    expect(giftDayFull(days, ['a', 'b'])).toBe(false);
    // nobody known to be full, or nobody to send to, holds nothing
    expect(giftDayFull([], ['a'])).toBe(false);
    expect(giftDayFull(days, [])).toBe(false);
  });
});

describe('several of one gift at once', () => {
  it('lets a send hold no more than the day’s caps, what pays for it and the spending limit leave', () => {
    // nothing narrower than the cap on a single send
    expect(giftQuantityMax({ price: 1, recipients: 1, dayLeft: [MAX_GIFT_QUANTITY + 1], units: null })).toBe(MAX_GIFT_QUANTITY);
    // the friend with the fewest left today decides it for a group
    expect(giftQuantityMax({ price: 1, recipients: 2, dayLeft: [5, 2], units: null })).toBe(2);
    // 230 Zêr of 25-Zêr flowers is 9 for one friend, 4 each for two
    expect(giftQuantityMax({ price: 25, recipients: 1, dayLeft: [20], units: Math.floor(230 / 25) })).toBe(9);
    expect(giftQuantityMax({ price: 25, recipients: 2, dayLeft: [20, 20], units: Math.floor(230 / 25) })).toBe(4);
    // what is left under a spending limit
    expect(giftQuantityMax({ price: 100, recipients: 1, dayLeft: [20], units: null, limits: { left: 350 } })).toBe(3);
    // never under one: a gift that cannot go at all is held back by its own lines
    expect(giftQuantityMax({ price: 100, recipients: 1, dayLeft: [0], units: 0 })).toBe(1);
  });

  it('reads a typed count as its digits alone, capped at the most a send holds, and no count while empty or nought', () => {
    expect(typedGiftQuantity('6', 20)).toEqual({ value: 6, digits: '6', capped: false });
    expect(typedGiftQuantity(' 1a2-', 20)).toEqual({ value: 12, digits: '12', capped: false });
    expect(typedGiftQuantity('007', 20)).toEqual({ value: 7, digits: '7', capped: false });
    expect(typedGiftQuantity('50', 20)).toEqual({ value: 20, digits: '', capped: true });
    expect(typedGiftQuantity('', 20)).toEqual({ value: null, digits: '', capped: false });
    expect(typedGiftQuantity('00', 20)).toEqual({ value: null, digits: '0', capped: false });
    expect(typedGiftQuantity('e+', 20).value).toBeNull();
    // an Arabic or Soranî keyboard’s own digits
    expect(typedGiftQuantity('\u0661\u0662', 20)).toMatchObject({ value: 12, digits: '\u0661\u0662' });
    expect(typedGiftQuantity('\u06F6', 20).value).toBe(6);
  });

  it('reads one from a card that says nothing of how many', () => {
    expect(giftQuantity({})).toBe(1);
    expect(giftQuantity({ quantity: 1 })).toBe(1);
    expect(giftQuantity({ quantity: 5 })).toBe(5);
  });
});
