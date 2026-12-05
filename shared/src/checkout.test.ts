import { describe, expect, it } from 'vitest';
import { FAMILY_MONTHLY_STORE_ID, plusGiftForProduct, plusPlanForProduct, SUBSCRIPTION_ACCESS_STATES, zerPackForProduct } from './checkout.js';
import { isGiftOnly } from './gifts.js';
import { PLUS_GIFT_CATEGORY, PLUS_GIFT_MAX_DAYS, PLUS_GIFTS, PLUS_PLANS, plusGiftForSku } from './plus.js';
import { packZer, ZER_PACKS } from './zer.js';

describe('the checkout’s products', () => {
  it('knows every plan by its store id, and the family plan by the month too', () => {
    for (const plan of PLUS_PLANS) expect(plusPlanForProduct(plan.storeId)).toBe(plan.id);
    expect(plusPlanForProduct(FAMILY_MONTHLY_STORE_ID)).toBe('family');
    expect(plusPlanForProduct('app.hevalo.zer.100')).toBeNull();
  });

  it('knows every pack by its store id, and the Zêr it lands', () => {
    for (const pack of ZER_PACKS) expect(zerPackForProduct(pack.productId)).toBe(pack);
    expect(packZer(zerPackForProduct('app.hevalo.zer.2400')!)).toBe(2400);
    expect(zerPackForProduct('app.hevalo.plus.yearly')).toBeNull();
  });

  it('gives Hevalo+ only while a subscription is paid for or in its grace', () => {
    expect([...SUBSCRIPTION_ACCESS_STATES].sort()).toEqual(['active', 'canceled', 'grace']);
  });
});

describe('Hevalo+ as a gift', () => {
  it('is two store products of its own, priced as the plans of the same length', () => {
    const plan = (id: string) => PLUS_PLANS.find((p) => p.id === id)!;
    expect(PLUS_GIFTS.map((g) => [g.id, g.storeId, g.priceCents, g.months, g.days])).toEqual([
      ['month', 'app.hevalo.gift.plus.month', plan('monthly').priceCents, 1, 30],
      ['year', 'app.hevalo.gift.plus.year', plan('yearly').priceCents, 12, 365],
    ]);
    expect(PLUS_GIFTS.map((g) => g.priceCents)).toEqual([1249, 7799]);
  });

  it('is known by its store id and its catalogue sku, and is neither a plan nor a pack', () => {
    for (const gift of PLUS_GIFTS) {
      expect(plusGiftForProduct(gift.storeId)).toBe(gift);
      expect(plusGiftForSku(gift.sku)).toBe(gift);
      expect(plusPlanForProduct(gift.storeId)).toBeNull();
      expect(zerPackForProduct(gift.storeId)).toBeNull();
    }
    expect(plusGiftForProduct('app.hevalo.plus.monthly')).toBeNull();
    expect(plusGiftForSku('gift-cay')).toBeNull();
  });

  it('is given, never bought for oneself in the shop', () => {
    expect(isGiftOnly(PLUS_GIFT_CATEGORY)).toBe(true);
  });

  it('lets two years of gifted time wait for one person, so twenty-four months fit and a twenty-fifth does not', () => {
    const [month, year] = PLUS_GIFTS;
    expect(24 * month!.days).toBeLessThanOrEqual(PLUS_GIFT_MAX_DAYS);
    expect(25 * month!.days).toBeGreaterThan(PLUS_GIFT_MAX_DAYS);
    expect(2 * year!.days).toBe(PLUS_GIFT_MAX_DAYS);
  });
});
