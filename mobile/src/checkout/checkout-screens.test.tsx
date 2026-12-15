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
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { PLUS_PLANS, ZER_PACKS, type PlusMembershipView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { forgetReach } from '../testing/reach';
import { navigation } from '../play/testing/navigation';
import { PlusScreen } from '../plus/PlusScreen';
import { CheckoutContextProvider, type CheckoutApi } from './CheckoutProvider';
import { CLOSED, type CheckoutState, type CheckoutStatus } from './checkout';
import { NotEnoughZer } from './NotEnoughZer';
import { PlusRow } from './PlusRow';
import { PurchaseHistory } from './PurchaseHistory';
import type { StoreProduct } from './store';
import { ZerPacks } from './ZerPacks';

patchReactNativeWeb({ reduceMotion: true });
const signedInClient = testAuth.client;
afterEach(() => {
  cleanup();
  forgetReach();
  vi.clearAllMocks();
  testAuth.user.knownAdult = undefined;
  testAuth.user.kind = undefined;
  testAuth.client = signedInClient;
});

const PRICES: Record<string, string> = {
  'app.hevalo.zer.100': '1,09 $',
  'app.hevalo.zer.500': '5,49 $',
  'app.hevalo.zer.1100': '10,99 $',
  'app.hevalo.zer.2400': '21,99 $',
  'app.hevalo.zer.6500': '54,99 $',
  'app.hevalo.plus.yearly': '$77.99',
  'app.hevalo.plus.halfyear': '$46.99',
  'app.hevalo.plus.monthly': '$12.49',
  'app.hevalo.family.yearly': '$179.99',
};
const products: Record<string, StoreProduct> = Object.fromEntries(
  Object.entries(PRICES).map(([id, price]) => [
    id,
    {
      id,
      price,
      amount: null,
      currency: 'USD',
      kind: id.includes('.zer.') ? 'pack' : 'plan',
      intro: id.endsWith('monthly') ? { price: '$0.99', lasts: { unit: 'month', count: 1 }, per: null } : null,
      offerToken: null,
    } satisfies StoreProduct,
  ]),
);
const NOT_MEMBER: PlusMembershipView = { member: false, until: null, via: null, subscription: null };

/** A checkout in the given state, recording what the screen asks of it. */
function checkoutOf(state: Partial<CheckoutState> = {}): CheckoutApi {
  return {
    state: { ...CLOSED, availability: 'open', products, membership: NOT_MEMBER, codes: true, platform: 'google', ...state },
    buy: vi.fn(),
    restore: vi.fn(),
    manage: vi.fn(),
    redeemCode: vi.fn(),
    retry: vi.fn(),
    wake: vi.fn(),
    dismiss: vi.fn(),
    refreshMembership: vi.fn(),
    giftsTold: vi.fn(),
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
    show(<ZerPacks />, checkoutOf({ availability: 'off' }));
    expect(screen.queryByTestId('zer-packs')).toBeNull();
    cleanup();
    show(<ZerPacks />, checkoutOf({ products: { 'app.hevalo.zer.100': products['app.hevalo.zer.100']! } }));
    expect(screen.getByTestId('zer-pack-app.hevalo.zer.100')).toBeTruthy();
    expect(screen.queryByTestId('zer-pack-app.hevalo.zer.500')).toBeNull();
  });

  const said: Array<[CheckoutStatus, string]> = [
    [{ phase: 'confirming', productId: 'app.hevalo.zer.500' }, 'Checking your purchase…'],
    [{ phase: 'pending', productId: 'app.hevalo.zer.500' }, 'Your app store is waiting for the payment to go through or to be approved. What you bought arrives here as soon as it does.'],
    [{ phase: 'kept', productId: 'app.hevalo.zer.500' }, 'Your purchase is safe, but Hevalo couldn’t be reached just now. It arrives as soon as Hevalo can be reached again.'],
    [{ phase: 'failed', productId: 'app.hevalo.zer.500', why: 'store' }, 'The purchase didn’t go through. Please try again in a moment.'],
    [{ phase: 'failed', productId: 'app.hevalo.zer.500', why: 'network' }, 'Your app store couldn’t be reached. Check your connection, then try again.'],
    [{ phase: 'failed', productId: 'app.hevalo.zer.500', why: 'otherAccount' }, 'This was bought while another Hevalo account was signed in. Sign in with that account to receive it.'],
    [
      { phase: 'done', productId: 'app.hevalo.zer.500', answer: { kind: 'zer', granted: false, duplicate: false, held: true, zer: 500, balance: 0 } },
      'Thank you. This purchase is being checked, and your Zêr arrive as soon as it’s confirmed.',
    ],
  ];
  it.each(said)('say calmly what came of a purchase (%o)', (status, words) => {
    show(<ZerPacks />, checkoutOf({ status }));
    expect(screen.getByTestId('checkout-note').textContent).toContain(words);
  });

  it('say nothing at all when the store’s sheet was closed', () => {
    show(<ZerPacks />, checkoutOf({ status: { phase: 'idle' } }));
    expect(screen.queryByTestId('checkout-note')).toBeNull();
  });

  it('offer to try again where it can help, and the way to us where a charge went wrong', () => {
    const api = checkoutOf({ status: { phase: 'failed', productId: 'app.hevalo.zer.500', why: 'network' } });
    show(<ZerPacks />, api);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(api.retry).toHaveBeenCalled();
    cleanup();
    show(<ZerPacks />, checkoutOf({ status: { phase: 'kept', productId: 'app.hevalo.zer.500' } }));
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
    cleanup();
    show(<ZerPacks />, checkoutOf({ status: { phase: 'failed', productId: 'app.hevalo.zer.500', why: 'invalid' } }));
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Contact support' })).toBeTruthy();
  });

  it('feel a purchase that fails as it fails, and not again when the note is drawn anew', () => {
    resetHaptics();
    const felt: string[] = [];
    const stop = onHaptic((e) => felt.push(e));
    try {
      const failed: CheckoutStatus = { phase: 'failed', productId: 'app.hevalo.zer.500', why: 'store' };
      const view = show(<ZerPacks />, checkoutOf({ status: { phase: 'buying', productId: 'app.hevalo.zer.500' } }));
      expect(felt).toEqual([]);
      view.rerender(
        <CheckoutContextProvider value={checkoutOf({ status: failed })}>
          <ZerPacks />
        </CheckoutContextProvider>,
      );
      expect(felt).toEqual(['error']);
      cleanup();
      resetHaptics();
      show(<ZerPacks />, checkoutOf({ status: failed }));
      expect(screen.getByTestId('checkout-note')).toBeTruthy();
      expect(felt).toEqual(['error']);
    } finally {
      stop();
    }
  });

  it('celebrate a pack that landed, with the purse at its new balance', () => {
    const api = checkoutOf({ status: { phase: 'done', productId: 'app.hevalo.zer.1100', answer: { kind: 'zer', granted: true, duplicate: false, held: false, zer: 1100, balance: 1250 } } });
    show(<ZerPacks />, api);
    const moment = screen.getByTestId('zer-landed');
    expect(moment.textContent).toContain('1,100 Zêr are yours now.');
    expect(screen.getByTestId('zer-landed-purse').textContent).toBe('You have 1,250 Zêr.');
    expect(screen.queryByTestId('checkout-note')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(api.dismiss).toHaveBeenCalled();
  });

  it('leave a plan’s news to the Hevalo+ page', () => {
    show(<ZerPacks />, checkoutOf({ status: { phase: 'pending', productId: 'app.hevalo.plus.yearly' } }));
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

  it('suggests nothing to buy to an adult while the server keeps buying shut', () => {
    testAuth.user.knownAdult = true;
    show(<NotEnoughZer onEarnMore={() => undefined} onGetZer={() => undefined} />, checkoutOf({ availability: 'off' }));
    expect(screen.queryByRole('button', { name: 'Get Zêr' })).toBeNull();
    expect(screen.getByTestId('not-enough-zer').textContent).not.toContain('Hevalo+');
  });
});

describe('Hevalo+ in the shop', () => {
  it('shows a known adult what members get each month, with the way to the plans', () => {
    show(<PlusRow />, checkoutOf());
    expect(screen.getByTestId('shop-plus-offer').textContent).toContain('Members get 1,000 Zêr and 3 bouquets of roses to give every month');
    fireEvent.click(screen.getByRole('button', { name: 'See Hevalo+' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'shop' });
  });

  it('takes a member to where their membership stands instead', () => {
    show(<PlusRow />, checkoutOf({ membership: { ...NOT_MEMBER, member: true, via: 'store', until: '2027-01-01T00:00:00.000Z' } }));
    expect(screen.queryByTestId('shop-plus-offer')).toBeNull();
    expect(screen.getByTestId('shop-plus-member')).toBeTruthy();
  });
});

describe('the Hevalo+ page’s checkout', () => {
  it('prices the plans as the store does, with a paid start and when it ends, and opens the store’s sheet for the plan chosen', () => {
    testAuth.user.knownAdult = true;
    const api = checkoutOf();
    show(<PlusScreen onClose={() => undefined} />, api);
    expect(screen.getByTestId('plus-plan-yearly').textContent).toContain('$77.99');
    expect(screen.getByTestId('plus-terms').textContent).toBe('Renews automatically at $77.99 a year until you cancel.');
    fireEvent.click(screen.getByTestId('plus-plan-monthly'));
    expect(screen.getByTestId('plus-plan-monthly').textContent).toContain('$12.49/mo');
    expect(screen.getByTestId('plus-terms').textContent).toMatch(/^\$0\.99 until .+, then \$12\.49 a month\. Renews automatically until you cancel\.$/);
    fireEvent.click(screen.getByRole('button', { name: 'Get Hevalo+' }));
    expect(api.buy).toHaveBeenCalledWith(PLUS_PLANS.find((p) => p.id === 'monthly')!.storeId, undefined);
    expect(screen.getByText(/You pay through your phone’s app store\. Hevalo never sees or stores your card details\./)).toBeTruthy();
  });

  it('tells a screen reader each plan’s name and what it bills', () => {
    testAuth.user.knownAdult = true;
    show(<PlusScreen onClose={() => undefined} />, checkoutOf());
    expect(screen.getByRole('radio', { name: '1 month, $12.49 a month' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Family, $179.99 a year, Up to 6 people' })).toBeTruthy();
  });

  it('opens on the family plan when asked, restores purchases, takes an offer code and shows the purchase history', () => {
    testAuth.user.knownAdult = true;
    const api = checkoutOf();
    const onHistory = vi.fn();
    show(<PlusScreen onClose={() => undefined} onHistory={onHistory} plan="family" />, api);
    expect(screen.getByTestId('plus-plan-family').getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('link', { name: 'Restore purchases' }));
    expect(api.restore).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Redeem a code' }));
    expect(api.redeemCode).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('link', { name: 'Purchase history' }));
    expect(onHistory).toHaveBeenCalled();
  });

  it('offers no code where the store takes none', () => {
    testAuth.user.knownAdult = true;
    show(<PlusScreen onClose={() => undefined} />, checkoutOf({ codes: false }));
    expect(screen.queryByRole('link', { name: 'Redeem a code' })).toBeNull();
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
    expect(screen.queryByTestId('plus-terms')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Manage subscription' }));
    expect(api.manage).toHaveBeenCalled();
  });

  it('keeps the way to manage a subscription even while buying is off on the server', () => {
    testAuth.user.knownAdult = true;
    show(
      <PlusScreen onClose={() => undefined} />,
      checkoutOf({
        availability: 'off',
        membership: { member: true, until: '2027-03-04T12:00:00.000Z', via: 'store', subscription: { plan: 'monthly', productId: 'app.hevalo.plus.monthly', platform: 'google', state: 'active', autoRenews: true, expiresAt: '2027-03-04T12:00:00.000Z' } },
      }),
    );
    expect(screen.getByRole('button', { name: 'Manage subscription' })).toBeTruthy();
    expect(screen.queryByTestId('plus-closed')).toBeNull();
  });

  it('says a subscription from the other store is managed there', () => {
    testAuth.user.knownAdult = true;
    show(
      <PlusScreen onClose={() => undefined} />,
      checkoutOf({
        membership: { member: true, until: '2027-03-04T12:00:00.000Z', via: 'store', subscription: { plan: 'monthly', productId: 'app.hevalo.plus.monthly', platform: 'apple', state: 'active', autoRenews: true, expiresAt: '2027-03-04T12:00:00.000Z' } },
      }),
    );
    expect(screen.queryByRole('button', { name: 'Manage subscription' })).toBeNull();
    expect(screen.getByTestId('plus-membership').textContent).toContain('You subscribed through another phone’s app store.');
  });

  it('tells a member whose plan will not renew when it ends, and one whose family covers them who manages it', async () => {
    testAuth.user.knownAdult = true;
    show(
      <PlusScreen onClose={() => undefined} />,
      checkoutOf({
        membership: { member: true, until: '2027-03-04T12:00:00.000Z', via: 'store', subscription: { plan: 'monthly', productId: 'app.hevalo.plus.monthly', platform: 'google', state: 'canceled', autoRenews: false, expiresAt: '2027-03-04T12:00:00.000Z' } },
      }),
    );
    expect(screen.getByTestId('plus-membership').textContent).toMatch(/It ends on .*(4 March|March 4).* and won’t renew/);
    cleanup();
    testAuth.client = fakeClient({
      'GET /me/family': ok({
        role: 'member',
        adult: true,
        family: { id: 'f', ownerId: 'owner', size: 2, max: 6, plusUntil: '2027-03-04T12:00:00.000Z', members: [{ userId: 'owner', name: 'Dilan', avatarUrl: null, role: 'owner', joinedAt: '2026-01-01T00:00:00.000Z' }], board: [], invite: null },
        children: [],
        teensToAdd: [],
        pinSet: false,
        asks: 0,
      }),
    });
    show(<PlusScreen onClose={() => undefined} />, checkoutOf({ membership: { member: true, until: '2027-03-04T12:00:00.000Z', via: 'family', subscription: null } }));
    expect(screen.getByTestId('plus-membership').textContent).toMatch(/Your family’s plan makes you a member until .*(4 March|March 4)/);
    await waitFor(() => expect(screen.getByTestId('plus-membership').textContent).toContain('Dilan looks after your family’s plan. Only they can change or cancel it.'));
    expect(screen.queryByRole('button', { name: 'Manage subscription' })).toBeNull();
  });

  it('welcomes a new member at the top of the page, and lets the moment go as the page closes', () => {
    testAuth.user.knownAdult = true;
    const MEMBER: PlusMembershipView = { member: true, until: '2027-03-04T12:00:00.000Z', via: 'store', subscription: null };
    const api = checkoutOf({ membership: MEMBER, status: { phase: 'done', productId: 'app.hevalo.plus.yearly', answer: { kind: 'plus', plan: 'yearly', duplicate: false, membership: MEMBER } } });
    const { unmount } = show(<PlusScreen onClose={() => undefined} />, api);
    expect(screen.getByTestId('plus-welcome').textContent).toContain('Welcome to Hevalo+. Everything it brings is yours now.');
    expect(screen.queryByTestId('checkout-note')).toBeNull();
    act(() => unmount());
    expect(api.dismiss).toHaveBeenCalled();
  });

  it('says plainly when the store cannot be reached, shows no price it has not given, and tries again on request', () => {
    testAuth.user.knownAdult = true;
    const api = checkoutOf({ availability: 'store', products: {} });
    show(<PlusScreen onClose={() => undefined} />, api);
    expect(screen.getByText('Your phone’s app store can’t be reached right now, so nothing can be bought. Please try again later.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Get Hevalo+' })).toBeNull();
    expect(screen.getByTestId('plus-plan-yearly').textContent).not.toMatch(/\$/);
    fireEvent.click(screen.getByTestId('plus-retry'));
    expect(api.retry).toHaveBeenCalled();
  });

  it('suggests nothing to buy while the server keeps buying shut', () => {
    testAuth.user.knownAdult = true;
    show(<PlusScreen onClose={() => undefined} />, checkoutOf({ availability: 'off', products: {} }));
    expect(screen.getByTestId('plus-closed').textContent).toBe('Nothing can be bought in Hevalo right now.');
    expect(screen.queryByTestId('plus-plan-yearly')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Restore purchases' })).toBeNull();
    expect(screen.queryByTestId('plus-retry')).toBeNull();
  });

  it('keeps each store price whole inside a right-to-left sentence', async () => {
    testAuth.user.knownAdult = true;
    localStorage.setItem('kurda_locale_v1', 'ckb');
    try {
      show(<PlusScreen onClose={() => undefined} />, checkoutOf());
      await waitFor(() => expect(screen.getByTestId('plus-plan-yearly').textContent).toContain('⁨$77.99⁩'));
      expect(screen.getByTestId('plus-terms').textContent).toContain('تا هەڵیدەوەشێنیتەوە، خۆکارانە بە ⁨$77.99⁩ بۆ ساڵێک نوێ دەبێتەوە.');
    } finally {
      localStorage.removeItem('kurda_locale_v1');
    }
  });

  it('never shows itself to anyone not known to be an adult', () => {
    const onClose = vi.fn();
    show(<PlusScreen onClose={onClose} />, checkoutOf());
    expect(screen.queryByText('Get Hevalo+')).toBeNull();
    expect(onClose).toHaveBeenCalled();
  });
});

describe('the purchase history', () => {
  it('lists the account’s subscriptions and packs with where each stands', async () => {
    testAuth.client = fakeClient({
      'GET /me/iap/receipts': ok({
        receipts: [
          { transactionId: 't2', productId: 'app.hevalo.zer.500', platform: 'apple', zer: 500, status: 'held', createdAt: '2026-11-20T10:00:00.000Z' },
          { transactionId: 't1', productId: 'app.hevalo.zer.100', platform: 'google', zer: 100, status: 'granted', createdAt: '2026-11-02T10:00:00.000Z' },
        ],
        subscriptions: [
          { plan: 'yearly', productId: 'app.hevalo.plus.yearly', platform: 'apple', state: 'active', autoRenews: true, expiresAt: '2027-11-20T10:00:00.000Z', startedAt: '2026-11-20T10:00:00.000Z' },
        ],
      }),
    });
    show(<PurchaseHistory />, checkoutOf());
    const plan = await screen.findByTestId('purchase-plan');
    expect(plan.textContent).toContain('12 months');
    expect(plan.textContent).toMatch(/It renews on .*(20 November|November 20)/);
    const packs = screen.getAllByTestId('purchase-pack').map((row) => row.textContent ?? '');
    expect(packs[0]).toContain('500 Zêr');
    expect(packs[0]).toContain('Being checked');
    expect(packs[1]).toContain('100 Zêr');
    expect(packs[1]).not.toContain('Being checked');
    expect(screen.getByText('For a receipt or a refund, look in the app store you paid through.')).toBeTruthy();
  });

  it('says so plainly when nothing was bought', async () => {
    testAuth.client = fakeClient({ 'GET /me/iap/receipts': ok({ receipts: [], subscriptions: [] }) });
    show(<PurchaseHistory />, checkoutOf());
    expect(await screen.findByText('Nothing has been bought on this account.')).toBeTruthy();
  });
});
