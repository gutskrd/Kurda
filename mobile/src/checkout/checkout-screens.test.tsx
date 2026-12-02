// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
// what is on sale is the switches' to say; these screens are tried with both on
vi.mock('@kurda/shared', async (original) => ({ ...(await original<typeof import('@kurda/shared')>()), ZER_ON_SALE: true, PLUS_ON_SALE: true }));
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { PLUS_PLANS, ZER_PACKS, type PlusMembershipView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { testAuth } from '../reports/testing/auth';
import { forgetReach } from '../testing/reach';
import { navigation } from '../play/testing/navigation';
import { PlusScreen } from '../plus/PlusScreen';
import { CheckoutContextProvider, type CheckoutApi } from './CheckoutProvider';
import { CLOSED, type CheckoutState, type CheckoutStatus } from './checkout';
import { NotEnoughZer } from './NotEnoughZer';
import { PlusRow } from './PlusRow';
import type { StoreProduct } from './store';
import { ZerPacks } from './ZerPacks';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  forgetReach();
  vi.clearAllMocks();
  testAuth.user.knownAdult = undefined;
  testAuth.user.kind = undefined;
});

const PRICES: Record<string, string> = {
  'app.hevalo.zer.100': '1,09 $',
  'app.hevalo.zer.500': '5,49 $',
  'app.hevalo.zer.1100': '10,99 $',
  'app.hevalo.zer.2400': '21,99 $',
  'app.hevalo.zer.6500': '54,99 $',
  'app.hevalo.plus.yearly': '$32.99',
  'app.hevalo.plus.monthly': '$4.49',
  'app.hevalo.family.yearly': '$64.99',
};
const products: Record<string, StoreProduct> = Object.fromEntries(
  Object.entries(PRICES).map(([id, price]) => [
    id,
    { id, price, amount: null, currency: 'USD', kind: id.includes('.zer.') ? 'pack' : 'plan', introPrice: id.endsWith('monthly') ? '$0.99' : null, offerToken: null },
  ]),
);
const NOT_MEMBER: PlusMembershipView = { member: false, until: null, via: null, subscription: null };

/** A checkout in the given state, recording what the screen asks of it. */
function checkoutOf(state: Partial<CheckoutState> = {}): CheckoutApi {
  return {
    state: { ...CLOSED, availability: 'open', products, membership: NOT_MEMBER, ...state },
    buy: vi.fn(),
    restore: vi.fn(),
    manage: vi.fn(),
    dismiss: vi.fn(),
    refreshMembership: vi.fn(),
  };
}

const show = (ui: React.ReactElement, api: CheckoutApi) => renderWithProviders(<CheckoutContextProvider value={api}>{ui}</CheckoutContextProvider>);

describe('the Zêr packs', () => {
  it('list every pack at the store’s price, the bonus apart, and say how paying works and where Zêr stays', () => {
    show(<ZerPacks />, checkoutOf());
    for (const pack of ZER_PACKS) expect(screen.getByTestId(`zer-pack-${pack.productId}`).textContent).toContain(PRICES[pack.productId]);
    expect(screen.getByTestId('zer-pack-app.hevalo.zer.6500').textContent).toContain('+1,500 bonus');
    expect(screen.getByTestId('zer-pack-app.hevalo.zer.100').textContent).not.toContain('bonus');
    expect(screen.getByText('You pay through your phone’s app store. Hevalo never sees or stores your card details.')).toBeTruthy();
    expect(screen.getByText('Zêr is only for use in Hevalo. It can’t be cashed out or moved outside Hevalo.')).toBeTruthy();
  });

  it('open the store’s own sheet for the pack tapped', () => {
    const api = checkoutOf();
    show(<ZerPacks />, api);
    fireEvent.click(screen.getByRole('button', { name: '2,400 Zêr for 21,99 $, +400 bonus' }));
    expect(api.buy).toHaveBeenCalledWith('app.hevalo.zer.2400');
  });

  it('say how many more Zêr a gift needs, and mark the smallest pack that covers them, none when even the biggest falls short', () => {
    const marked = () => ZER_PACKS.filter((pack) => screen.getByTestId(`zer-pack-${pack.productId}`).textContent?.includes('Enough for this gift')).map((p) => p.productId);
    show(<ZerPacks need={450} />, checkoutOf());
    expect(screen.getByText('This gift needs 450 more Zêr.')).toBeTruthy();
    expect(screen.queryByText('Zêr for gifts and looks. The bigger packs come with bonus Zêr.')).toBeNull();
    expect(marked()).toEqual(['app.hevalo.zer.500']);
    cleanup();
    // a pack the store does not list is never the one marked
    const listed = Object.fromEntries(Object.entries(products).filter(([id]) => id !== 'app.hevalo.zer.500'));
    show(<ZerPacks need={450} />, checkoutOf({ products: listed }));
    expect(screen.getByTestId('zer-pack-app.hevalo.zer.1100').textContent).toContain('Enough for this gift');
    cleanup();
    show(<ZerPacks need={9_000} />, checkoutOf());
    expect(screen.getByText('This gift needs 9,000 more Zêr.')).toBeTruthy();
    expect(marked()).toEqual([]);
  });

  it('show nothing while the checkout is shut, and no pack the store does not list', () => {
    show(<ZerPacks />, checkoutOf({ availability: 'age' }));
    expect(screen.queryByTestId('zer-packs')).toBeNull();
    cleanup();
    show(<ZerPacks />, checkoutOf({ products: { 'app.hevalo.zer.100': products['app.hevalo.zer.100']! } }));
    expect(screen.getByTestId('zer-pack-app.hevalo.zer.100')).toBeTruthy();
    expect(screen.queryByTestId('zer-pack-app.hevalo.zer.500')).toBeNull();
  });

  const said: Array<[CheckoutStatus, string]> = [
    [{ phase: 'confirming', productId: 'app.hevalo.zer.500' }, 'Checking your purchase…'],
    [{ phase: 'done', productId: 'app.hevalo.zer.1100', answer: { kind: 'zer', granted: true, duplicate: false, held: false, zer: 1100, balance: 1100 } }, '1,100 Zêr are yours now.'],
    [{ phase: 'pending', productId: 'app.hevalo.zer.500' }, 'Your app store is still waiting for this payment. What you bought arrives as soon as it goes through.'],
    [{ phase: 'cancelled', productId: 'app.hevalo.zer.500' }, 'Nothing was bought.'],
    [{ phase: 'kept', productId: 'app.hevalo.zer.500' }, 'Your purchase is safe, but Hevalo couldn’t be reached just now. It will arrive the next time you open the app.'],
    [{ phase: 'failed', productId: 'app.hevalo.zer.500', why: 'store' }, 'The purchase didn’t go through. Please try again in a moment.'],
    [{ phase: 'failed', productId: 'app.hevalo.zer.500', why: 'otherAccount' }, 'This was bought while another Hevalo account was signed in. Sign in with that account to receive it.'],
  ];
  it.each(said)('say calmly what came of a purchase (%o)', (status, words) => {
    show(<ZerPacks />, checkoutOf({ status }));
    expect(screen.getByTestId('checkout-note').textContent).toContain(words);
  });

  it('leave a plan’s news to the Hevalo+ page', () => {
    show(<ZerPacks />, checkoutOf({ status: { phase: 'cancelled', productId: 'app.hevalo.plus.yearly' } }));
    expect(screen.queryByTestId('checkout-note')).toBeNull();
  });
});

describe('not enough Zêr', () => {
  it('offers a known adult Zêr to buy, with what members earn', () => {
    testAuth.user.knownAdult = true;
    const onGetZer = vi.fn();
    show(<NotEnoughZer onEarnMore={() => undefined} onGetZer={onGetZer} />, checkoutOf());
    expect(screen.getByTestId('not-enough-zer').textContent).toContain('Hevalo+ members earn Zêr');
    fireEvent.click(screen.getByRole('button', { name: 'Get Zêr' }));
    expect(onGetZer).toHaveBeenCalled();
  });

  it('suggests nothing to buy to anyone not known to be an adult', () => {
    show(<NotEnoughZer onEarnMore={() => undefined} onGetZer={() => undefined} />, checkoutOf({ availability: 'age' }));
    expect(screen.queryByRole('button', { name: 'Get Zêr' })).toBeNull();
    expect(screen.getByTestId('not-enough-zer').textContent).not.toContain('Hevalo+');
    expect(screen.getByRole('button', { name: 'Earn Zêr' })).toBeTruthy();
  });
});

describe('Hevalo+ in the shop', () => {
  it('shows a known adult what members get each month, with the way to the plans', () => {
    show(<PlusRow />, checkoutOf());
    expect(screen.getByTestId('shop-plus-offer').textContent).toContain('Members get 250 Zêr and 3 gifts every month');
    fireEvent.click(screen.getByRole('button', { name: 'See Hevalo+' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Plus');
  });

  it('takes a member to where their membership stands instead', () => {
    show(<PlusRow />, checkoutOf({ membership: { ...NOT_MEMBER, member: true, via: 'store', until: '2027-01-01T00:00:00.000Z' } }));
    expect(screen.queryByTestId('shop-plus-offer')).toBeNull();
    expect(screen.getByTestId('shop-plus-member')).toBeTruthy();
  });
});

describe('the Hevalo+ page’s checkout', () => {
  it('prices the plans as the store does and opens the store’s sheet for the plan chosen', () => {
    testAuth.user.knownAdult = true;
    const api = checkoutOf();
    show(<PlusScreen onClose={() => undefined} />, api);
    expect(screen.getByTestId('plus-plan-yearly').textContent).toContain('$32.99 a year');
    fireEvent.click(screen.getByTestId('plus-plan-monthly'));
    expect(screen.getByTestId('plus-plan-monthly').textContent).toContain('First month $0.99');
    fireEvent.click(screen.getByRole('button', { name: 'Get Hevalo+' }));
    expect(api.buy).toHaveBeenCalledWith(PLUS_PLANS.find((p) => p.id === 'monthly')!.storeId);
    expect(screen.getByText('You pay through your phone’s app store. Hevalo never sees or stores your card details.')).toBeTruthy();
  });

  it('opens on the family plan when asked, and restores purchases', () => {
    testAuth.user.knownAdult = true;
    const api = checkoutOf();
    show(<PlusScreen onClose={() => undefined} plan="family" />, api);
    expect(screen.getByTestId('plus-plan-family').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('link', { name: 'Restore purchases' }));
    expect(api.restore).toHaveBeenCalled();
  });

  it('shows a member when it renews and the way to the store’s subscription page, with no plans to buy', () => {
    testAuth.user.knownAdult = true;
    const api = checkoutOf({
      membership: {
        member: true,
        until: '2027-03-04T12:00:00.000Z',
        via: 'store',
        subscription: { plan: 'yearly', productId: 'app.hevalo.plus.yearly', platform: 'google', state: 'active', autoRenews: true, expiresAt: '2027-03-04T12:00:00.000Z' },
      },
    });
    show(<PlusScreen onClose={() => undefined} />, api);
    const card = screen.getByTestId('plus-membership').textContent ?? '';
    expect(card).toContain('You’re a Hevalo+ member');
    expect(card).toMatch(/It renews on .*(4 March|March 4)/);
    expect(screen.queryByRole('button', { name: 'Get Hevalo+' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Manage subscription' }));
    expect(api.manage).toHaveBeenCalled();
  });

  it('tells a member whose plan will not renew when it ends, and one whose family covers them', () => {
    testAuth.user.knownAdult = true;
    show(
      <PlusScreen onClose={() => undefined} />,
      checkoutOf({
        membership: { member: true, until: '2027-03-04T12:00:00.000Z', via: 'store', subscription: { plan: 'monthly', productId: 'app.hevalo.plus.monthly', platform: 'google', state: 'canceled', autoRenews: false, expiresAt: '2027-03-04T12:00:00.000Z' } },
      }),
    );
    expect(screen.getByTestId('plus-membership').textContent).toMatch(/It ends on .*(4 March|March 4).* and won’t renew/);
    cleanup();
    show(<PlusScreen onClose={() => undefined} />, checkoutOf({ membership: { member: true, until: '2027-03-04T12:00:00.000Z', via: 'family', subscription: null } }));
    expect(screen.getByTestId('plus-membership').textContent).toMatch(/Your family’s plan makes you a member until .*(4 March|March 4)/);
    expect(screen.queryByRole('button', { name: 'Manage subscription' })).toBeNull();
  });

  it('says plainly when the store cannot be reached, and offers nothing to press', () => {
    testAuth.user.knownAdult = true;
    show(<PlusScreen onClose={() => undefined} />, checkoutOf({ availability: 'store', products: {} }));
    expect(screen.getByText('Your phone’s app store can’t be reached right now, so nothing can be bought. Please try again later.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Get Hevalo+' })).toBeNull();
  });

  it('never shows itself to anyone not known to be an adult', () => {
    const onClose = vi.fn();
    show(<PlusScreen onClose={onClose} />, checkoutOf());
    expect(screen.queryByText('Get Hevalo+')).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });
});
