import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'web' }, Linking: { openURL: vi.fn() } }));
import type * as Iap from 'expo-iap';
import { isoPeriod, newestOf, phoneStore, productOf, purchaseOf, subscriptionsUrl } from './store';

/** A Play pricing phase as the store lists it. */
const phase = (formattedPrice: string, billingPeriod: string, recurrenceMode: number, billingCycleCount = 0): Iap.PricingPhaseAndroid => ({
  formattedPrice,
  billingPeriod,
  recurrenceMode,
  billingCycleCount,
  priceAmountMicros: formattedPrice === 'Free' ? '0' : '990000',
  priceCurrencyCode: 'EUR',
});

/** A Play plan with its base offer and, where given, the cheaper start offered beside it. */
function playPlan(start?: Iap.PricingPhaseAndroid): Iap.ProductSubscriptionAndroid {
  const base: Iap.SubscriptionOffer = {
    id: 'monthly',
    basePlanIdAndroid: 'monthly',
    displayPrice: '3,99 €',
    price: 3.99,
    currency: 'EUR',
    offerTokenAndroid: 'base-token',
    type: 'introductory',
    pricingPhasesAndroid: { pricingPhaseList: [phase('3,99 €', 'P1M', 1)] },
  };
  const offers = start
    ? [base, { ...base, id: 'first', displayPrice: start.formattedPrice, offerTokenAndroid: 'start-token', pricingPhasesAndroid: { pricingPhaseList: [start, phase('3,99 €', 'P1M', 1)] } }]
    : [base];
  return { id: 'app.hevalo.plus.monthly', platform: 'android', type: 'subs', title: '', description: '', displayPrice: start?.formattedPrice ?? '3,99 €', currency: 'EUR', price: 3.99, nameAndroid: '', subscriptionOffers: offers };
}

/** An App Store plan with its introductory offer in the store's own fields. */
function applePlan(mode: Iap.PaymentModeIOS, price: string | null, unit: Iap.SubscriptionPeriodIOS, periods: string): Iap.ProductSubscriptionIOS {
  return {
    id: 'app.hevalo.plus.yearly',
    platform: 'ios',
    type: 'subs',
    typeIOS: 'auto-renewable-subscription',
    title: '',
    description: '',
    displayName: '',
    displayNameIOS: '',
    displayPrice: '29,99 €',
    price: 29.99,
    currency: 'EUR',
    isFamilyShareableIOS: false,
    jsonRepresentationIOS: '',
    introductoryPricePaymentModeIOS: mode,
    introductoryPriceIOS: price,
    introductoryPriceSubscriptionPeriodIOS: unit,
    introductoryPriceNumberOfPeriodsIOS: periods,
  };
}

describe('the store’s periods', () => {
  it('reads the billing periods Play writes, and nothing it cannot say plainly', () => {
    expect(isoPeriod('P1M')).toEqual({ unit: 'month', count: 1 });
    expect(isoPeriod('P1Y')).toEqual({ unit: 'year', count: 1 });
    expect(isoPeriod('P7D')).toEqual({ unit: 'day', count: 7 });
    expect(isoPeriod('P2W')).toEqual({ unit: 'week', count: 2 });
    expect(isoPeriod('P1Y6M')).toBeNull();
    expect(isoPeriod('monthly')).toBeNull();
  });
});

describe('a plan’s prices from Play', () => {
  it('bills its base offer’s price, with no cheaper start where Play offers none', () => {
    expect(productOf(playPlan(), 'plan', false)).toMatchObject({ price: '3,99 €', amount: 3.99, currency: 'EUR', intro: null, offerToken: 'base-token' });
  });

  it('shows a cheaper first month and buys through its offer, so the price shown is the price paid', () => {
    expect(productOf(playPlan(phase('0,99 €', 'P1M', 2, 1)), 'plan', false)).toMatchObject({
      price: '3,99 €',
      intro: { price: '0,99 €', lasts: { unit: 'month', count: 1 }, per: null },
      offerToken: 'start-token',
    });
  });

  it('counts a start paid month by month for its whole length, and a free trial as free', () => {
    expect(productOf(playPlan(phase('0,99 €', 'P1M', 2, 3)), 'plan', false).intro).toEqual({ price: '0,99 €', lasts: { unit: 'month', count: 3 }, per: 'month' });
    expect(productOf(playPlan(phase('Free', 'P1W', 2, 1)), 'plan', false).intro).toEqual({ price: null, lasts: { unit: 'week', count: 1 }, per: null });
  });
});

describe('a plan’s prices from the App Store', () => {
  it('shows the introductory offer only to an account that may still have it', () => {
    expect(productOf(applePlan('free-trial', null, 'week', '1'), 'plan', true).intro).toEqual({ price: null, lasts: { unit: 'week', count: 1 }, per: null });
    expect(productOf(applePlan('free-trial', null, 'week', '1'), 'plan', false).intro).toBeNull();
  });

  it('reads a start paid each month and one paid once up front', () => {
    expect(productOf(applePlan('pay-as-you-go', '0,99 €', 'month', '3'), 'plan', true).intro).toEqual({ price: '0,99 €', lasts: { unit: 'month', count: 3 }, per: 'month' });
    expect(productOf(applePlan('pay-up-front', '9,99 €', 'month', '6'), 'plan', true).intro).toEqual({ price: '9,99 €', lasts: { unit: 'month', count: 6 }, per: null });
    expect(productOf(applePlan('empty', null, 'empty', '0'), 'plan', true).intro).toBeNull();
  });
});

describe('Hevalo+ for a friend in the store', () => {
  it('reads a gift as the one-off purchase it is, at the storefront’s own price, with no plan’s offer', () => {
    const gift = {
      id: 'app.hevalo.gift.plus.year',
      platform: 'android',
      type: 'in-app',
      title: '',
      description: '',
      displayPrice: '29,99 €',
      price: 29.99,
      currency: 'EUR',
      nameAndroid: '',
    } as unknown as Iap.Product;
    expect(productOf(gift, 'gift', false)).toEqual({ id: 'app.hevalo.gift.plus.year', price: '29,99 €', amount: 29.99, currency: 'EUR', kind: 'gift', intro: null, offerToken: null });
  });
});

describe('the store’s purchases', () => {
  it('takes the newest transaction of each App Store subscription, and everything else as it is', () => {
    const tx = (id: string, original: string | null, date: number) => ({ id, productId: 'p', originalTransactionIdentifierIOS: original, transactionDate: date }) as unknown as Iap.Purchase;
    const kept = newestOf([tx('a', 'sub', 1), tx('b', 'sub', 3), tx('c', 'sub', 2), tx('pack', null, 5)]);
    expect(kept.map((p) => p.id)).toEqual(['b', 'pack']);
  });

  it('counts a Play purchase acknowledged before as settled, and a pending one as pending', () => {
    const play = (extra: Record<string, unknown>) => ({ id: 'x', productId: 'app.hevalo.plus.yearly', purchaseToken: 'token', purchaseState: 'purchased', ...extra }) as unknown as Iap.Purchase;
    expect(purchaseOf(play({ isAcknowledgedAndroid: true }))).toMatchObject({ token: 'token', settled: true, pending: false });
    expect(purchaseOf(play({ isAcknowledgedAndroid: false, purchaseState: 'pending' }))).toMatchObject({ settled: false, pending: true });
  });

  it('is no store at all on the web', () => {
    expect(phoneStore()).toBeNull();
  });

  it('opens each store’s own subscriptions page on the web as the fallback', () => {
    expect(subscriptionsUrl('apple', null)).toBe('https://apps.apple.com/account/subscriptions');
    expect(subscriptionsUrl('google', 'app.hevalo.plus.yearly')).toBe('https://play.google.com/store/account/subscriptions?package=app.hevalo.mobile&sku=app.hevalo.plus.yearly');
  });
});
