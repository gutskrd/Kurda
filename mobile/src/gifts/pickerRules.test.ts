import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));

import { PLUS_GIFT_CATEGORY, PLUS_GIFTS, type GiftCatalogItem, type PlusGiftOffer } from '@kurda/shared';
import { TRANSLATIONS, type TranslationKey } from '../i18n/translations';
import { confirmDetails, giftErrorText, plusHeld, plusItemOf, skippedText } from './pickerRules';
import { PLUS_GIFT_NAMES } from './plusGift';

const t = (key: TranslationKey, vars: Record<string, string | number> = {}): string => TRANSLATIONS.en[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));
const month = PLUS_GIFTS[0]!;

function offer(bag: PlusGiftOffer['bag']): PlusGiftOffer {
  return { hold: null, fits: PLUS_GIFTS.map((g) => g.id), leftToday: 1, bag };
}

describe('the gift picker’s rules', () => {
  it('counts the Hevalo+ gifts the bag holds, and none without an offer', () => {
    const held = offer([{ sku: month.sku, name: 'Hevalo+', assetUrl: null, count: 2 }]);
    expect(plusHeld(held, month)).toBe(2);
    expect(plusHeld(held, PLUS_GIFTS[1]!)).toBe(0);
    expect(plusHeld(null, month)).toBe(0);
  });

  it('holds a Hevalo+ gift like any other, by the bag’s name where it is there', () => {
    const item: GiftCatalogItem = plusItemOf(month, null);
    expect(item).toMatchObject({ sku: month.sku, name: PLUS_GIFT_NAMES[month.id], category: PLUS_GIFT_CATEGORY, price: 0, freeGiftEligible: false });
    const named = offer([{ sku: month.sku, name: 'Mehek', assetUrl: 'gifts/plus.png', count: 1 }]);
    expect(plusItemOf(month, named)).toMatchObject({ name: 'Mehek', assetUrl: 'gifts/plus.png' });
  });

  it('trusts a second look only with its token and total', () => {
    expect(confirmDetails({ confirmToken: 'tok', total: 5000 })).toEqual({ confirmToken: 'tok', total: 5000 });
    expect(confirmDetails({ confirmToken: 'tok' })).toBeNull();
    expect(confirmDetails({ total: 5000 })).toBeNull();
    expect(confirmDetails(null)).toBeNull();
  });

  it('says why each friend was left out, one line each, by name', () => {
    const friends = [
      { userId: 'a', name: 'Rojda' },
      { userId: 'b', name: 'Azad' },
    ];
    const lines = skippedText(
      [
        { userId: 'a', reason: 'already_owned' },
        { userId: 'b', reason: 'daily_limit' },
      ],
      friends,
      t,
    ).split('\n');
    expect(lines).toEqual([t('gift.skipped.alreadyOwned', { name: 'Rojda' }), t('gift.skipped.dailyLimit', { name: 'Azad' })]);
  });

  it('words a spending limit by whose limit it is', () => {
    const minor = giftErrorText({ kind: 'client', message: 'limit', status: 409, code: 'GIFT_SPEND_LIMIT', details: { left: 40, by: 'minor_month' } }, t);
    const own = giftErrorText({ kind: 'client', message: 'limit', status: 409, code: 'GIFT_SPEND_LIMIT', details: { left: 40 } }, t);
    expect(minor).toBe(t('gift.error.monthLimit', { zer: 40 }));
    expect(own).toBe(t('gift.error.ownLimit', { zer: 40 }));
  });
});
