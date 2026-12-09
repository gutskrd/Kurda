// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import type { PlusMembershipView } from '@kurda/shared';
import { beforeEach } from 'vitest';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { forgetReach } from '../testing/reach';
import { PlusScreen } from './PlusScreen';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED } from '../checkout/checkout';
import type { StoreProduct } from '../checkout/store';

/** An open checkout whose store prices the plans in euros, with a free first week on each plan for one person unless told otherwise. */
function euroCheckout(intro: StoreProduct['intro'] = { price: null, lasts: { unit: 'day', count: 7 }, per: null }): CheckoutApi {
  const plan = (id: string, price: string, amount: number, start: StoreProduct['intro'] = null): StoreProduct => ({ id, price, amount, currency: 'EUR', kind: 'plan', intro: start, offerToken: null });
  const products = Object.fromEntries(
    [
      plan('app.hevalo.plus.monthly', '€12.49', 12.49, intro),
      plan('app.hevalo.plus.yearly', '€77.99', 77.99, intro),
      plan('app.hevalo.plus.halfyear', '€46.99', 46.99, intro),
      plan('app.hevalo.family.yearly', '€179.99', 179.99),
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
    giftsTold: none,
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
      'A box every month: 1,000 Zêr and 3 bouquets of roses to give',
      'Earn Zêr from lessons, quests and streaks',
      'Two streak freezes and a free restore each month',
      'A crown, a royal frame, a gold Hevalo+ tag and a golden pigeon, only for members',
      'Every game, as often as you like',
      'One family plan for up to 6 people',
    ].map((perk) => text.indexOf(perk));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(text).not.toMatch(/offline|quiz room|no ads|ad-free/i);
  });

  it('lists one month, twelve and six with the year chosen first, its price strongest and the monthly total struck beside it', () => {
    const checkout = euroCheckout();
    renderWithProviders(
      <CheckoutContextProvider value={checkout}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    const radios = screen.getAllByRole('radio').map((r) => r.getAttribute('data-testid'));
    expect(radios).toEqual(['plus-plan-monthly', 'plus-plan-yearly', 'plus-plan-halfyear', 'plus-plan-family']);
    const yearly = screen.getByTestId('plus-plan-yearly');
    expect(yearly.getAttribute('aria-checked')).toBe('true');
    expect(yearly.textContent).toBe('Popular12 months€149.88€77.99€6.50/mo');
    expect(screen.getByTestId('plus-plan-monthly').textContent).toBe('1 month€12.49/mo');
    expect(screen.getByTestId('plus-plan-halfyear').textContent).toBe('6 months€46.99€7.83/mo');
    expect(screen.getByTestId('plus-plan-family').textContent).toContain('Up to 6 people');
    expect(screen.getByRole('radio', { name: '12 months, €77.99 a year, €6.50 a month, €149.88 at the monthly price, Popular' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: '6 months, €46.99 every 6 months, €7.83 a month' })).toBeTruthy();
    fireEvent.click(screen.getByTestId('plus-plan-halfyear'));
    expect(screen.getByTestId('plus-plan-halfyear').getAttribute('aria-checked')).toBe('true');
    expect(screen.getByTestId('plus-plan-yearly').textContent).toBe('12 monthsPopular€149.88€77.99€6.50/mo');
    fireEvent.click(screen.getByRole('button', { name: 'Start my free week' }));
    expect(checkout.buy).toHaveBeenCalledWith('app.hevalo.plus.halfyear');
  });

  it('promises the free week only where the store gives this account one, and says what follows it', () => {
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout()}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    expect(screen.getByText('Choose a plan for after your free week')).toBeTruthy();
    expect(screen.getByTestId('plus-terms').textContent).toMatch(/^Free until .+, then €77\.99 a year\. Renews automatically until you cancel\.$/);
    expect(screen.getByText('Cancel anytime in your app store')).toBeTruthy();
    cleanup();
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout(null)}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    expect(screen.getByText('Choose a plan')).toBeTruthy();
    expect(screen.queryByText(/free week/)).toBeNull();
    expect(screen.getByTestId('plus-terms').textContent).toBe('Renews automatically at €77.99 a year until you cancel.');
    expect(screen.getByRole('button', { name: 'Get Hevalo+' })).toBeTruthy();
  });

  it('keeps the renewal terms over the button and the legal links on the page', () => {
    renderWithProviders(
      <CheckoutContextProvider value={euroCheckout(null)}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    fireEvent.click(screen.getByTestId('plus-plan-family'));
    expect(screen.getByTestId('plus-terms').textContent).toBe('Renews automatically at €179.99 a year until you cancel.');
    expect(screen.getByRole('link', { name: 'Terms of use' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toBeTruthy();
  });

  it('offers no plan and nothing to buy without a checkout of its own, keeps the legal links, and closes', () => {
    const onClose = vi.fn();
    renderWithProviders(<PlusScreen onClose={onClose} />);
    expect(screen.queryByTestId('plus-plan-yearly')).toBeNull();
    expect(screen.queryByTestId('plus-terms')).toBeNull();
    expect(screen.getByRole('link', { name: 'Terms of use' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toBeTruthy();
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

  it('shows the Hevalo+ friends gave, from whom and when each runs, as GET /me/plus says it', () => {
    const base = euroCheckout();
    const azad = { userId: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null };
    const membership: PlusMembershipView = {
      member: true,
      until: '2027-02-01T00:00:00.000Z',
      via: 'gift',
      subscription: null,
      gifts: {
        bankedDays: 365,
        runningUntil: '2027-02-01T00:00:00.000Z',
        gifts: [
          { giftId: 'g1', gift: 'month', days: 30, from: azad, givenAt: '2026-12-02T10:00:00.000Z', state: 'running', startsAt: '2026-12-02T10:00:00.000Z', endsAt: '2027-01-01T10:00:00.000Z', daysLeft: 30 },
          { giftId: 'g2', gift: 'month', days: 30, from: azad, givenAt: '2026-12-02T11:00:00.000Z', state: 'waiting', startsAt: '2027-01-01T10:00:00.000Z', endsAt: '2027-02-01T10:00:00.000Z', daysLeft: 30 },
          { giftId: 'g3', gift: 'year', days: 365, from: null, givenAt: '2026-12-02T12:00:00.000Z', state: 'banked', startsAt: null, endsAt: null, daysLeft: 365 },
        ],
      },
    };
    renderWithProviders(
      <CheckoutContextProvider value={{ ...base, state: { ...base.state, membership } }}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    const gifted = screen.getByTestId('plus-gifted');
    expect(within(gifted).getByRole('heading', { name: 'Gifted to you' })).toBeTruthy();
    const rows = within(gifted)
      .getAllByLabelText(/^1 (month|year) from/)
      .map((row) => row.getAttribute('aria-label'));
    expect(rows).toHaveLength(3);
    expect(rows[0]).toMatch(/^1 month from @azad\. Running until .*January/);
    expect(rows[1]).toMatch(/^1 month from @azad\. Starts on .*January/);
    expect(rows[2]).toBe('1 year from a Hevalo learner. Starts when your subscription stops');
    // a member by gifted time is offered no plan
    expect(screen.queryByTestId('plus-plan-yearly')).toBeNull();
  });

  it('says nothing of gifted time to a member with none, or to an older server', () => {
    const base = euroCheckout();
    renderWithProviders(
      <CheckoutContextProvider value={{ ...base, state: { ...base.state, membership: { member: true, until: '2027-02-01T00:00:00.000Z', via: 'store', subscription: null } } }}>
        <PlusScreen onClose={() => undefined} />
      </CheckoutContextProvider>,
    );
    expect(screen.queryByTestId('plus-gifted')).toBeNull();
  });

  it('never shows itself to a child’s profile', () => {
    testAuth.user.kind = 'child';
    const onClose = vi.fn();
    renderWithProviders(<PlusScreen onClose={onClose} />);
    expect(screen.queryByText('Get Hevalo+')).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });
});
