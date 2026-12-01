import { describe, expect, it } from 'vitest';
import { FAMILY_MONTHLY_STORE_ID, plusPlanForProduct, SUBSCRIPTION_ACCESS_STATES, zerPackForProduct } from './checkout.js';
import { PLUS_PLANS } from './plus.js';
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
