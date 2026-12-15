// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import type { VaultItem, VaultSellResult, VaultView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { forgetReach } from '../testing/reach';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED } from '../checkout/checkout';
import { VaultScreen } from './VaultScreen';
import { VaultEntry } from './VaultEntry';

/*
 * Xezîne, the gift vault, on the phone: a member sells gifts back to Hevalo from the meter to the coins, felt at each
 * step; a month's allowance spent, a gift still in its hold and gifts that can never go each say so; an adult who could
 * join finds the door locked with the way to Hevalo+; a paused account reads one neutral line; and nobody under 18, of
 * unknown age or on a child's profile is shown a way in or a word about selling.
 */

patchReactNativeWeb({ reduceMotion: true });

const DAY = 86_400_000;
const past = new Date(Date.now() - 10 * DAY).toISOString();
const soon = new Date(Date.now() + 3 * DAY).toISOString();
const RESETS = '2027-01-01T00:00:00.000Z';
const ahead = new Date(Date.now() + 30 * DAY).toISOString();

const item = (sku: string, over: Partial<VaultItem>): VaultItem => ({
  sku,
  name: sku,
  category: 'gift',
  assetUrl: null,
  tier: 'common',
  price: 10,
  units: 1,
  sellableNow: 0,
  nextSellableAt: null,
  zerEach: null,
  lots: [],
  onHold: 0,
  sellable: false,
  keep: null,
  lastAt: past,
  ...over,
});
const GUL = item('gift-gul', {
  name: 'Gul',
  price: 25,
  units: 4,
  sellableNow: 3,
  nextSellableAt: soon,
  zerEach: 18,
  lots: [
    { units: 1, zerEach: 18, sellableAt: past },
    { units: 2, zerEach: 17, sellableAt: past },
    { units: 1, zerEach: 17, sellableAt: soon },
  ],
  sellable: true,
});
const HEYV = item('gift-heyv', { name: 'Heyv', tier: 'grand', price: 2000, nextSellableAt: soon, zerEach: 1400, lots: [{ units: 1, zerEach: 1400, sellableAt: soon }], sellable: true });
const KEPT: VaultItem[] = [
  item('plus-gift-month', { name: 'Hevalo+ · Mehek', plus: 'month', tier: 'legendary', keep: 'plus' }),
  item('icon-ster', { name: 'Stêrk', category: 'icon', keep: 'wearable' }),
  item('gift-cay', { name: 'Çay', price: 1, units: 6, keep: 'too_small' }),
  item('gift-pet', { name: 'Pet', keep: 'from_bag' }),
  item('gift-text', { name: 'Text', price: 9000, keep: 'over_allowance' }),
];
const view = (over: Partial<VaultView> = {}): VaultView => ({
  open: true,
  closed: null,
  rate: 0.7,
  holdDays: 7,
  allowance: { cap: 3000, paid: 1760, left: 1240, resetsAt: RESETS },
  items: [HEYV, GUL, ...KEPT],
  ...over,
});

/** An open checkout, so an adult without Hevalo+ could join it here. */
function openCheckout(): CheckoutApi {
  const none = () => undefined;
  return {
    state: { ...CLOSED, availability: 'open', products: {}, membership: { member: false, until: null, via: null, subscription: null }, platform: 'apple' },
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

/** The vault's server: the vault in turn, the wallet, the sales, and each sale answered in turn. */
function serve(views: VaultView[], sells: Array<ReturnType<typeof ok> | ReturnType<typeof fail>> = []) {
  let v = 0;
  let s = 0;
  const client = fakeClient({
    'GET /me/vault': () => ok(views[Math.min(v++, views.length - 1)]),
    'GET /me/wallet': ok({ balances: { zer: 4860 } }),
    'GET /me/vault/sales': ok({ sales: [{ id: 's1', sku: 'gift-kevok', name: 'Kevok', category: 'gift', assetUrl: null, units: 1, zer: 210, rate: 0.7, at: past }], next: null }),
    'POST /me/vault/sell': () => sells[Math.min(s++, sells.length - 1)]!,
  });
  testAuth.client = client;
  return client;
}

const member = (): void => {
  testAuth.user = { ...testAuth.user, kind: 'person', knownAdult: true, premiumUntil: ahead, guest: false };
};

beforeEach(() => {
  navigation.navigate.mockReset();
  member();
});
afterEach(() => {
  cleanup();
  forgetReach();
  testAuth.user = { ...testAuth.user, kind: undefined, knownAdult: undefined, premiumUntil: undefined, guest: false };
});

const rows = () => screen.getAllByTestId(/^vault-row-/);
/** What a row says, its facts kept whole by no-break spaces read as plain ones. */
const said = (el: HTMLElement): string => (el.textContent ?? '').replace(/\u00a0/g, ' ');

describe('a member’s vault on the phone', () => {
  it('opens on the month’s allowance and the gifts that can go, rarest first, each with its numbers', async () => {
    serve([view()]);
    renderWithProviders(<VaultScreen onExit={vi.fn()} />);
    expect(await screen.findByText('Your gift vault')).toBeTruthy();
    expect(screen.getByText('Gifts you sell go back to Hevalo, never to anyone else. Each brings 70% of what your friend paid, once you’ve had it for 7 days.')).toBeTruthy();
    const meter = screen.getByTestId('vault-meter');
    expect(meter.getAttribute('aria-valuenow')).toBe('1240');
    expect(meter.getAttribute('aria-valuemax')).toBe('3000');
    expect(screen.getByText('1,240 of 3,000 Zêr left this month')).toBeTruthy();
    const resets = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(RESETS));
    expect(screen.getByText(`Resets ${resets}`)).toBeTruthy();
    expect(rows().map((r) => r.getAttribute('data-testid'))).toEqual(['vault-row-gift-heyv', 'vault-row-gift-gul']);
    const day = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' }).format(new Date(soon));
    expect(said(rows()[1]!)).toContain(`You have 4 · 3 can be sold now · More from ${day}`);
    expect(rows()[1]!.textContent).toContain('18 Zêr each');
    expect(within(rows()[1]!).getByRole('button', { name: 'Sell Gul' })).toBeTruthy();
  });

  it('sells three Gul end to end, felt at each step: how many, what goes and what comes, and the vault read again', async () => {
    const sold: VaultSellResult = { saleId: 's2', sku: 'gift-gul', units: 3, zer: 52, duplicate: false, balance: { zer: 4912 }, allowance: { cap: 3000, paid: 1812, left: 1188, resetsAt: RESETS } };
    const after = view({ allowance: sold.allowance, items: [HEYV, { ...GUL, units: 1, sellableNow: 0, zerEach: 17, lots: [GUL.lots[2]!] }, ...KEPT] });
    const client = serve([view(), after], [ok(sold)]);
    resetHaptics();
    const felt: string[] = [];
    // What each step means; the soft press every button gives is tested with the buttons (theme/Pressable).
    const off = onHaptic((e) => e !== 'press' && felt.push(e));
    try {
      renderWithProviders(<VaultScreen onExit={vi.fn()} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Sell Gul' }));
      const sheet = await screen.findByTestId('vault-sell');
      expect(within(sheet).getByText('You can sell up to 3 now.')).toBeTruthy();
      expect(within(sheet).getByText('You get 18 Zêr')).toBeTruthy();
      fireEvent.click(within(sheet).getByRole('button', { name: 'One more' }));
      await new Promise((r) => setTimeout(r, 80));
      fireEvent.click(within(sheet).getByRole('button', { name: 'One more' }));
      expect(within(sheet).getByTestId('vault-sell-count').textContent).toBe('3');
      expect(within(sheet).getByText('You get 52 Zêr')).toBeTruthy();
      expect(felt).toEqual(['select', 'select']);
      fireEvent.click(within(sheet).getByTestId('vault-sell-review'));

      expect(await within(sheet).findByText('Sell 3 × Gul for 52 Zêr?')).toBeTruthy();
      expect(within(sheet).getByText('They leave your gift wall. A sale to Hevalo can’t be undone.')).toBeTruthy();
      expect(within(sheet).getByRole('button', { name: 'Keep them' })).toBeTruthy();
      fireEvent.click(within(sheet).getByTestId('vault-sell-confirm'));

      expect(await screen.findByText('+52 Zêr')).toBeTruthy();
      expect(screen.getByText('3 × Gul sold to Hevalo')).toBeTruthy();
      await waitFor(() => expect(screen.getByTestId('vault-sold-balance').textContent).toBe('4,912'));
      const sale = client.calls.find((c) => c.method === 'POST' && c.path === '/me/vault/sell');
      expect(sale?.body).toMatchObject({ sku: 'gift-gul', units: 3 });
      expect(String((sale?.body as { idempotencyKey: string }).idempotencyKey)).toMatch(/^vault-/);
      await waitFor(() => expect(client.calls.filter((c) => c.path === '/me/vault')).toHaveLength(2));
      fireEvent.click(screen.getByTestId('vault-sold-done'));
      expect(await screen.findByText('1,188 of 3,000 Zêr left this month')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Sell Gul' })).toBeNull();
    } finally {
      off();
    }
  });

  it('says a refusal plainly, reads the numbers again, and keeps the count within them', async () => {
    const fewer = view({ items: [HEYV, { ...GUL, sellableNow: 1, lots: [GUL.lots[0]!, { ...GUL.lots[1]!, sellableAt: soon }] }, ...KEPT] });
    const client = serve([view(), fewer], [fail({ code: 'VAULT_OVER_ALLOWANCE', status: 409 })]);
    renderWithProviders(<VaultScreen onExit={vi.fn()} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Sell Gul' }));
    const sheet = await screen.findByTestId('vault-sell');
    fireEvent.click(within(sheet).getByRole('button', { name: 'One more' }));
    fireEvent.click(within(sheet).getByTestId('vault-sell-review'));
    fireEvent.click(await within(sheet).findByTestId('vault-sell-confirm'));
    expect(await within(sheet).findByText('That’s more than this month’s allowance has left. The numbers are updated.')).toBeTruthy();
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/me/vault')).toHaveLength(2));
    expect(await within(sheet).findByText('You can sell 1 now.')).toBeTruthy();
  });

  it('says when the month’s allowance is spent, and offers nothing to sell until it starts again', async () => {
    serve([view({ allowance: { cap: 3000, paid: 3000, left: 0, resetsAt: RESETS } })]);
    renderWithProviders(<VaultScreen onExit={vi.fn()} />);
    expect(await screen.findByText('You’ve sold all you can this month.')).toBeTruthy();
    expect(screen.getByTestId('vault-meter').getAttribute('aria-valuenow')).toBe('0');
    expect(screen.queryByRole('button', { name: /^Sell / })).toBeNull();
  });

  it('shows a gift still in its hold with the day it can go, and no way to sell it yet', async () => {
    serve([view()]);
    renderWithProviders(<VaultScreen onExit={vi.fn()} />);
    const heyv = await screen.findByTestId('vault-row-gift-heyv');
    const day = new Intl.DateTimeFormat('en', { day: 'numeric', month: 'short' }).format(new Date(soon));
    expect(said(heyv)).toContain(`You have 1 · Can be sold from ${day}`);
    expect(heyv.textContent).toContain('1,400 Zêr each');
    expect(within(heyv).queryByRole('button')).toBeNull();
  });

  it('lists the gifts that can never go, each with why in one short line', async () => {
    serve([view()]);
    renderWithProviders(<VaultScreen onExit={vi.fn()} />);
    await screen.findByText('Yours to keep');
    const lines = KEPT.map((k) => screen.getByTestId(`vault-keep-${k.sku}`).textContent);
    expect(lines).toEqual([
      'Hevalo+ for a monthHevalo+ given as a gift can’t be sold.',
      'StêrkThings to wear can’t be sold.',
      'ÇayWorth less than 1 Zêr back.',
      'PetGiven from a gift bag, so it can’t be sold.',
      'TextWorth more than a month’s allowance.',
    ]);
  });
});

describe('the vault on the phone for anyone else', () => {
  it('shows an adult who could join the locked door, what it would let them do, and the way to Hevalo+', async () => {
    testAuth.user = { ...testAuth.user, premiumUntil: null };
    serve([view({ open: false, closed: 'members_only' })]);
    renderWithProviders(
      <CheckoutContextProvider value={openCheckout()}>
        <VaultScreen onExit={vi.fn()} />
      </CheckoutContextProvider>,
    );
    expect(await screen.findByText('Open Xezîne with Hevalo+')).toBeTruthy();
    expect(screen.getByText('Up to 3,000 Zêr a month')).toBeTruthy();
    expect(screen.getByText('70% of what your friend paid')).toBeTruthy();
    expect(screen.getByText('Once a gift has been yours for 7 days')).toBeTruthy();
    expect(screen.getByTestId('vault-door-locked')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /See Hevalo\+/ }));
    expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'vault' });
    expect(document.body.textContent).not.toMatch(/Zêr each|Gul/);
  });

  it('tells a paused account so in one neutral line, and nothing more', async () => {
    serve([view({ open: false, closed: 'paused' })]);
    renderWithProviders(<VaultScreen onExit={vi.fn()} />);
    expect(await screen.findByText('Selling gifts is paused on your account for now.')).toBeTruthy();
    expect(screen.queryByTestId('vault-meter')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Sell/ })).toBeNull();
  });

  it('leaves at once for anyone under 18, of unknown age or on a child’s profile, without asking for the vault', async () => {
    for (const who of [{ knownAdult: false }, { knownAdult: undefined }, { kind: 'child' as const }, { guest: true }]) {
      testAuth.user = { ...testAuth.user, knownAdult: true, premiumUntil: ahead, ...who };
      const client = serve([view()]);
      const onExit = vi.fn();
      const { unmount } = renderWithProviders(<VaultScreen onExit={onExit} />);
      await waitFor(() => expect(onExit).toHaveBeenCalled());
      expect(client.calls.filter((c) => c.path === '/me/vault')).toHaveLength(0);
      expect(document.body.textContent).not.toMatch(/Xezîne|sell/i);
      unmount();
      member();
    }
  });
});

describe('the way into the vault on the phone', () => {
  it('leads a member to their vault', () => {
    renderWithProviders(<VaultEntry />);
    const entry = screen.getByTestId('vault-entry');
    expect(entry.textContent).toContain('Sell gifts back to Hevalo for Zêr');
    fireEvent.click(entry);
    expect(navigation.navigate).toHaveBeenCalledWith('Vault');
  });

  it('shows an adult who could join the locked way in, only while Hevalo+ can be bought here', () => {
    testAuth.user = { ...testAuth.user, premiumUntil: null };
    const { unmount } = renderWithProviders(<VaultEntry />);
    expect(screen.queryByTestId('vault-entry')).toBeNull();
    unmount();
    renderWithProviders(
      <CheckoutContextProvider value={openCheckout()}>
        <VaultEntry />
      </CheckoutContextProvider>,
    );
    expect(screen.getByTestId('vault-entry').textContent).toContain('With Hevalo+, sell gifts back for Zêr');
  });

  it('shows nothing at all to anyone under 18, of unknown age or on a child’s profile', () => {
    for (const who of [{ knownAdult: false }, { knownAdult: undefined }, { kind: 'child' as const }]) {
      testAuth.user = { ...testAuth.user, knownAdult: true, premiumUntil: ahead, ...who };
      const { unmount } = renderWithProviders(
        <CheckoutContextProvider value={openCheckout()}>
          <VaultEntry />
        </CheckoutContextProvider>,
      );
      expect(screen.queryByTestId('vault-entry')).toBeNull();
      expect(document.body.textContent).not.toMatch(/Xezîne|sell/i);
      unmount();
      member();
    }
  });
});
