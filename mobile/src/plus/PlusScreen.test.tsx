// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { beforeEach } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { forgetReach } from '../testing/reach';
import { PlusScreen } from './PlusScreen';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED } from '../checkout/checkout';
import type { StoreProduct } from '../checkout/store';

/** An open checkout whose store prices the plans in euros, with a cheaper first month on the monthly plan. */
function euroCheckout(): CheckoutApi {
  const plan = (id: string, price: string, amount: number, intro: StoreProduct['intro'] = null): StoreProduct => ({ id, price, amount, currency: 'EUR', kind: 'plan', intro, offerToken: null });
  const products = Object.fromEntries(
    [
      plan('app.hevalo.plus.yearly', '€29.99', 29.99),
      plan('app.hevalo.plus.monthly', '€3.99', 3.99, { price: '€0.99', lasts: { unit: 'month', count: 1 }, per: null }),
      plan('app.hevalo.family.yearly', '€59.99', 59.99),
    ].map((p) => [p.id, p]),
  );
  const none = () => undefined;
  return {
    state: { ...CLOSED, availability: 'open', products, membership: { member: false, until: null, via: null, subscription: null }, platform: 'apple' },
    buy: vi.fn(),
    restore: none,
    manage: none,
    redeemCode: none,
    retry: none,
    wake: none,
    dismiss: none,
    refreshMembership: none,
  };
}

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  testAuth.user.knownAdult = true;
});
afterEach(() => {
  cleanup();
  forgetReach();
  testAuth.user.kind = undefined;
  testAuth.user.knownAdult = undefined;
});

describe('the Hevalo+ page on the phone', () => {
  it('names only what members get in this build, the most valuable first', () => {
    renderWithProviders(<PlusScreen onClose={() => undefined} />);
    const text = document.body.textContent ?? '';
    const order = [
      '250 Zêr and 3 gifts in a box every month',
      'Earn Zêr from lessons, quests and streaks',
      'Two streak freezes and a free restore each month',
      'Icons and backgrounds only members wear',
      'One family plan for up to 6 people',
    ].map((perk) => text.indexOf(perk));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).not.toMatch(/offline|quiz room|no ads|ad-free/i);
  });

  it('chooses the yearly plan first, with the price it bills largest, and lets the monthly be chosen', () => {
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout()}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    const yearly = screen.getByTestId('plus-plan-yearly');
    expect(yearly.getAttribute('aria-checked')).toBe('true');
    expect(yearly.textContent).toContain('€29.99 a year');
    expect(yearly.textContent).toContain('€2.50 a month');
    expect(yearly.textContent).toContain('Best value');
    expect(yearly.textContent).toContain('Save 37%');
    fireEvent.click(screen.getByTestId('plus-plan-monthly'));
    expect(screen.getByTestId('plus-plan-monthly').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('plus-plan-monthly').textContent).toMatch(/€0\.99 until .+, then €3\.99 a month/);
    expect(screen.getByTestId('plus-plan-family').textContent).toContain('Up to 6 people');
  });

  it('keeps the renewal terms and the legal links under the plans', () => {
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout()}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    expect(screen.getByTestId('plus-terms').textContent).toContain('Renews automatically at €29.99 a year until you cancel.');
    expect(screen.getByRole('link', { name: 'Terms of Use' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toBeTruthy();
  });

  it('offers no plan and nothing to buy without a checkout of its own, keeps the legal links, and closes', () => {
    const onClose = vi.fn();
    renderWithProviders(<PlusScreen onClose={onClose} />);
    expect(screen.queryByTestId('plus-plan-yearly')).toBeNull();
    expect(screen.queryByTestId('plus-terms')).toBeNull();
    expect(screen.getByRole('link', { name: 'Terms of Use' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy Policy' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Get Hevalo+' })).toBeNull();
    fireEvent.click(screen.getByTestId('plus-close'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('never shows itself to anyone under 18 or of unknown age', () => {
    testAuth.user.knownAdult = false;
    const onClose = vi.fn();
    renderWithProviders(<PlusScreen onClose={onClose} />);
    expect(screen.queryByText('Get Hevalo+')).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });

  it('never shows itself to a child’s profile', () => {
    testAuth.user.kind = 'child';
    const onClose = vi.fn();
    renderWithProviders(<PlusScreen onClose={onClose} />);
    expect(screen.queryByText('Get Hevalo+')).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });
});
