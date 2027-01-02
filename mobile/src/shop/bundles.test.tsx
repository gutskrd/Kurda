// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('../net/usePullRefresh', () => import('../net/testing/pullRefresh'));
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Alert } from 'react-native';
import type { BundleView, BundlesView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, fail, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED } from '../checkout/checkout';
import { onNotice } from '../theme/notice';
import type { ShopItem } from './format';
import { BundleRow } from './Bundles';
import { ShopScreen } from './ShopScreen';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => vi.spyOn(Alert, 'alert').mockImplementation(() => undefined));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  for (const key of ['hevalo_shop_seen_v1', 'hevalo_shop_section_v1']) localStorage.removeItem(key);
});

/** The tea house as `GET /shop/bundles` sends it to someone who owns none of it. */
function teaHouse(over: Partial<BundleView> = {}): BundleView {
  return {
    id: 'cayxane',
    name: 'Çayxane',
    listPrice: 500,
    parts: [
      { sku: 'bg-made-kilima-sor', name: 'Kilîma Sor', description: 'Red kilim', category: 'background', price: 100, assetUrl: '/cosmetics/backgrounds/made-21-kilima-sor.webp', owned: false },
      { sku: 'frame-made-kilim', name: 'Xeleka Kilîmê', description: 'Kilim band', category: 'frame', price: 200, assetUrl: '/cosmetics/frames/made-03-kilim.png', owned: false },
      { sku: 'icon-made-caydan', name: 'Piyan', description: 'Tea glass', category: 'icon', price: 150, assetUrl: '/cosmetics/icons/made-08-caydan.png', owned: false },
      { sku: 'tag-mevanperwer', name: 'Mêvanperwer', description: 'Hospitable', category: 'tag', price: 75, assetUrl: null, owned: false },
    ],
    gifts: [
      { sku: 'gift-cay', name: 'Çay', count: 5, price: 1, assetUrl: '/cosmetics/gifts/cay.png' },
      { sku: 'gift-qehwe', name: 'Qehwe', count: 2, price: 2, assetUrl: '/cosmetics/gifts/qehwe.png' },
    ],
    quote: { price: 500, worth: 962, saving: 462, savingPercent: 48, owned: 0, complete: false },
    onSale: true,
    bagFull: false,
    ...over,
  };
}
const village: BundleView = { ...teaHouse(), id: 'gund', name: 'Gund', listPrice: 375, quote: { price: 375, worth: 718, saving: 343, savingPercent: 47, owned: 0, complete: false } };

const CATALOGUE: ShopItem[] = [
  { sku: 'tag-heval', name: 'Heval', description: 'Friend', category: 'tag', currency: 'zer', price: 100, isUnique: true, inStock: true, assetUrl: null, premiumOnly: false },
  { sku: 'frame-made-rojgirtin', name: 'Rojgirtin', description: 'Eclipse', category: 'frame', currency: 'zer', price: 600, isUnique: true, inStock: true, assetUrl: '/cosmetics/frames/made-30-rojgirtin.png', premiumOnly: false },
];

function open(bundles: BundlesView, { zer = 1000, purchase = ok({ purchased: true, duplicate: false, bundle: 'cayxane', price: 500, balance: 500, granted: [], gifts: [] }) as unknown } = {}) {
  const client = fakeClient({
    'GET /shop': ok({ items: CATALOGUE }),
    'GET /shop/bundles': ok(bundles),
    'GET /me/wallet': ok({ balances: { zer } }),
    'GET /me/inventory': ok({ items: [], refreshedItems: [] }),
    'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
    'POST /shop/bundles/purchase': purchase as never,
    'PUT /me/cosmetics/background': ok({}),
    'PUT /me/cosmetics/icon': ok({}),
    'PUT /me/cosmetics/frame': ok({}),
    'PUT /me/cosmetics/tag': ok({}),
  });
  testAuth.client = client;
  renderWithProviders(<ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />);
  return client;
}

describe('bundles in the phone’s shop', () => {
  it('lead the shop, telling an adult what each saves and which saves most', async () => {
    open({ bundles: [teaHouse(), village], nudges: true });
    const row = await screen.findByTestId('bundle-row');
    expect(screen.getByRole('heading', { name: 'Offers' })).toBeTruthy();
    const tea = within(row).getByTestId('bundle-cayxane');
    expect(within(tea).getByText('The tea house')).toBeTruthy();
    // Said plainly, never as a price struck through.
    expect(within(tea).getByText('Bought one by one: 962 Zêr')).toBeTruthy();
    expect(within(tea).getByText(/You save 462 Zêr/)).toBeTruthy();
    expect(within(tea).getByText('Best value')).toBeTruthy();
    expect(within(within(row).getByTestId('bundle-gund')).queryByText('Best value')).toBeNull();
  });

  it('stand in a row over the packs, and across the whole page where they are all it has', () => {
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 390, configurable: true });
    fireEvent(window, new Event('resize'));
    const wide = (stacked: boolean): number => {
      const { unmount } = renderWithProviders(<BundleRow view={{ bundles: [teaHouse(), village], nudges: true }} stacked={stacked} onOpen={() => undefined} />);
      const width = parseFloat(screen.getByTestId('bundle-cayxane').style.width);
      unmount();
      return width;
    };
    expect([wide(false), wide(true)]).toEqual([308, 358]);
    Reflect.deleteProperty(document.documentElement, 'clientWidth');
  });

  it('fetch the pictures of the sets further down only as the page is moved', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ ...teaHouse(), id }));
    const row = (moved: boolean): React.JSX.Element => <BundleRow view={{ bundles: many, nudges: true }} stacked moved={moved} onOpen={() => undefined} />;
    const { rerender } = renderWithProviders(row(false));
    const pictured = (): string[] => many.filter((b) => screen.getByTestId(`bundle-${b.id}`).querySelector('img') !== null).map((b) => b.id);
    expect(pictured()).toEqual(['a', 'b', 'c']);
    rerender(row(true));
    expect(pictured()).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('shows someone under eighteen the same bundles and prices without a saving or a best value', async () => {
    open({ bundles: [teaHouse(), village], nudges: false });
    const tea = await screen.findByTestId('bundle-cayxane');
    expect(within(tea).getByText('500 Zêr')).toBeTruthy();
    expect(within(tea).queryByText(/one by one/)).toBeNull();
    expect(within(tea).queryByText(/You save/)).toBeNull();
    expect(screen.queryByText('Best value')).toBeNull();
  });

  it('opens a bundle, buys it at the price shown, and puts the whole set on from its moment', async () => {
    const client = open({ bundles: [teaHouse()], nudges: true });
    fireEvent.click(await screen.findByTestId('bundle-cayxane'));
    expect(await screen.findByText('Kilim band')).toBeTruthy();
    expect(screen.getByText('200 Zêr on its own')).toBeTruthy();
    expect(screen.getByText('5 × Çay')).toBeTruthy();
    expect(screen.getAllByText('Fine')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Buy for 500 Zêr' }));
    const moment = await screen.findByTestId('bundle-moment');
    expect(client.calls.find((c) => c.path === '/shop/bundles/purchase')?.body).toMatchObject({ bundle: 'cayxane', expectedPrice: 500 });
    expect(within(moment).getByText('The gifts are waiting in your bag.')).toBeTruthy();
    fireEvent.click(within(moment).getByRole('button', { name: 'Wear the set' }));
    await within(moment).findByText('You’re wearing it');
    const worn = client.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, (c.body as { sku: string }).sku]);
    expect(worn.sort()).toEqual([
      ['/me/cosmetics/background', 'bg-made-kilima-sor'],
      ['/me/cosmetics/frame', 'frame-made-kilim'],
      ['/me/cosmetics/icon', 'icon-made-caydan'],
      ['/me/cosmetics/tag', 'tag-mevanperwer'],
    ]);
  });

  it('says why a purchase did not go through, in the bundle’s own sheet', async () => {
    open({ bundles: [teaHouse()], nudges: true }, { purchase: fail({ code: 'BAG_FULL', status: 409 }) });
    fireEvent.click(await screen.findByTestId('bundle-cayxane'));
    fireEvent.click(await screen.findByRole('button', { name: 'Buy for 500 Zêr' }));
    expect(await screen.findByText('Your bag has no room for this bundle’s gifts. Give a few away first.')).toBeTruthy();
  });

  it('offers a way to earn more instead of Buy when the purse is short', async () => {
    open({ bundles: [teaHouse()], nudges: true }, { zer: 300 });
    fireEvent.click(await screen.findByTestId('bundle-cayxane'));
    await screen.findByText('Kilim band');
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Buy for 500 Zêr' })).toBeNull());
  });

  it('lets a bundle be tried on your own profile first', async () => {
    open({ bundles: [teaHouse()], nudges: true });
    fireEvent.click(await screen.findByTestId('bundle-cayxane'));
    fireEvent.click(await screen.findByRole('button', { name: 'Try it on your profile' }));
    const preview = await screen.findByTestId('profile-preview');
    expect(within(preview).getByText('Only you can see this. Nothing changes until you buy it and put it on.')).toBeTruthy();
    expect(within(preview).getByLabelText('Mêvanperwer: Hospitable')).toBeTruthy();
  });
});

describe('a word tag in the phone’s shop', () => {
  /** The whole card a card's label is on, with its picture beside the press that carries the label. */
  const cardOf = (button: HTMLElement): HTMLElement => button.closest('[data-testid="shop-card"]') as HTMLElement;

  it('is shown as the pill it is worn as, marked only when dear, and can be tried on', async () => {
    open({ bundles: [], nudges: true });
    // With no offers the Shop opens on its first kind, the frames; a masterwork is marked on its picture.
    const eclipse = cardOf(await screen.findByRole('button', { name: /^Rojgirtin, Eclipse/ }));
    expect(within(eclipse).getByText('Masterwork')).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Tags' }));
    const card = await screen.findByRole('button', { name: /^Heval, Friend/ });
    // A classic tag carries no mark.
    expect(within(cardOf(card)).queryByText('Classic')).toBeNull();
    expect(within(cardOf(card)).getByLabelText('Heval')).toBeTruthy();
    fireEvent.click(card);
    fireEvent.click(await screen.findByRole('button', { name: 'Try it on your profile' }));
    expect(await screen.findByTestId('profile-preview')).toBeTruthy();
  });

  it('can be tried on straight from the eye on its card', async () => {
    open({ bundles: [], nudges: true });
    fireEvent.click(await screen.findByRole('tab', { name: 'Tags' }));
    const card = cardOf(await screen.findByRole('button', { name: /^Heval, Friend/ }));
    fireEvent.click(within(card).getByRole('button', { name: 'Try Heval on your profile' }));
    expect(await screen.findByTestId('profile-preview')).toBeTruthy();
  });
});

describe('the Hevalo+ royal set at the start of the phone’s bundles', () => {
  /** Hevalo+'s royal set as `GET /shop` lists it under `members`. */
  const ROYAL: ShopItem[] = [
    { sku: 'frame-plus-tac', name: 'Xeleka Tacê', description: 'Crown ring', category: 'frame', currency: 'zer', price: 0, isUnique: true, inStock: true, assetUrl: '/cosmetics/frames/plus-tac.png', premiumOnly: true },
    { sku: 'bg-plus-qedife', name: 'Qedîfeya Şahane', description: 'Royal velvet', category: 'background', currency: 'zer', price: 0, isUnique: true, inStock: true, assetUrl: '/cosmetics/backgrounds/plus-qedife.webp', premiumOnly: true },
  ];
  const WEARING_ROYAL = { background: { sku: 'bg-plus-qedife' }, frameSku: 'frame-plus-tac' };
  const AHEAD = '2099-01-01T00:00:00Z';
  const before = testAuth.user;
  afterEach(() => {
    testAuth.user = before;
    navigation.navigate.mockReset();
  });

  /** A known adult's open checkout, the one way the phone shows Hevalo+ to someone. */
  const openCheckout = (): CheckoutApi => {
    const none = () => undefined;
    return {
      state: { ...CLOSED, availability: 'open', products: {}, membership: { member: false, until: null, via: null, subscription: null }, platform: 'apple' },
      buy: none, restore: none, manage: none, redeemCode: none, retry: none, wake: none, dismiss: none, refreshMembership: none, giftsTold: none,
    };
  };

  function openRoyal(who: Partial<typeof testAuth.user>, { members = ROYAL, worn = {}, equip = ok({}) as unknown, checkout = false, bundles = [teaHouse()] } = {}) {
    testAuth.user = { ...before, ...who };
    const client = fakeClient({
      'GET /shop': ok({ items: CATALOGUE, members }),
      'GET /shop/bundles': ok({ bundles, nudges: who.knownAdult === true }),
      'GET /me/wallet': ok({ balances: { zer: 1000 } }),
      'GET /me/inventory': ok({ items: [], refreshedItems: [] }),
      'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
      'GET /users/me': ok({ userId: 'me', username: 'rojda', tag: null, ...worn }),
      'PUT /me/cosmetics/background': equip as never,
      'PUT /me/cosmetics/icon': equip as never,
      'PUT /me/cosmetics/frame': equip as never,
      'PUT /me/cosmetics/tag': equip as never,
    });
    testAuth.client = client;
    const shop = <ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />;
    renderWithProviders(checkout ? <CheckoutContextProvider value={openCheckout()}>{shop}</CheckoutContextProvider> : shop);
    return client;
  }
  /** Whether anything tried to buy: the set is never sold, as a bundle or piece by piece. */
  const bought = (client: ReturnType<typeof fakeClient>) => client.calls.some((c) => /\/shop\/(bundles\/)?purchase/.test(c.path));

  it('comes first in the row with no price, and a member wears all of it at once', async () => {
    const client = openRoyal({ knownAdult: true, premiumUntil: AHEAD });
    const row = await screen.findByTestId('bundle-row');
    const royal = await within(row).findByTestId('bundle-plus');
    expect(row.querySelector('[data-testid^="bundle-"]')).toBe(royal);
    expect(within(royal).queryByText(/Zêr/)).toBeNull();
    expect(within(royal).getByText('Part of your membership')).toBeTruthy();
    expect(within(royal).getByText('A crown ring, velvet and a golden pigeon')).toBeTruthy();

    fireEvent.click(royal);
    const words = [
      'The royal set', 'Qedîfeya Şahane', 'Xeleka Tacê',
      'Deep purple velvet with two winged gold stags under the stars',
      'A gold ring around your picture, with a crown on top, rubies and emeralds',
      'Golden pigeon', 'A golden pigeon with an emerald eye, to carry your letters',
    ];
    for (const word of words) {
      expect((await screen.findAllByText(word)).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText(/on its own|Buy for/)).toBeNull();
    expect(screen.queryByTestId('bundle-plus-see')).toBeNull();
    fireEvent.click(screen.getByTestId('bundle-plus-wear'));
    expect((await screen.findAllByText('You’re wearing it')).length).toBeGreaterThan(0);
    const worn = client.calls.filter((c) => c.method === 'PUT').map((c) => [c.path, (c.body as { sku: string }).sku]);
    expect(worn.sort()).toEqual([
      ['/me/cosmetics/background', 'bg-plus-qedife'],
      ['/me/cosmetics/frame', 'frame-plus-tac'],
    ]);
    expect(bought(client)).toBe(false);
  });

  it('tells a member already wearing all of it so, and puts nothing on by itself', async () => {
    const client = openRoyal({ knownAdult: true, premiumUntil: AHEAD }, { worn: WEARING_ROYAL });
    const royal = await screen.findByTestId('bundle-plus');
    expect(await within(royal).findByText('You’re wearing it')).toBeTruthy();
    expect(client.calls.some((c) => c.method === 'PUT')).toBe(false);
    expect(bought(client)).toBe(false);
  });

  it('takes the set back off and says it was not saved when the server refuses', async () => {
    const said: string[] = [];
    const stop = onNotice((text) => said.push(text));
    const client = openRoyal({ knownAdult: true, premiumUntil: AHEAD }, { equip: fail({ code: 'PREMIUM_REQUIRED', status: 403 }) });
    fireEvent.click(await screen.findByTestId('bundle-plus'));
    fireEvent.click(await screen.findByTestId('bundle-plus-wear'));
    await waitFor(() => expect(said).toHaveLength(1));
    expect(await screen.findByTestId('bundle-plus-wear')).toBeTruthy();
    expect(screen.queryByText('You’re wearing it')).toBeNull();
    expect(bought(client)).toBe(false);
    stop();
  });

  it('shows an adult who is not a member the set locked, with the way to Hevalo+ while their checkout is open', async () => {
    const client = openRoyal({ knownAdult: true, premiumUntil: null }, { checkout: true });
    const royal = await screen.findByTestId('bundle-plus');
    expect(within(royal).getByText('Only for Hevalo+ members')).toBeTruthy();
    fireEvent.click(royal);
    fireEvent.click(await screen.findByTestId('bundle-plus-see'));
    expect(navigation.navigate).toHaveBeenCalledWith('Plus', { from: 'looks' });
    expect(screen.queryByTestId('bundle-plus-wear')).toBeNull();
    expect(client.calls.some((c) => c.method === 'PUT' || c.path.startsWith('/users/'))).toBe(false);
    expect(bought(client)).toBe(false);
  });

  it('gives an adult no way to Hevalo+ while their checkout is closed', async () => {
    openRoyal({ knownAdult: true, premiumUntil: null });
    fireEvent.click(await screen.findByTestId('bundle-plus'));
    expect((await screen.findAllByText('Only for Hevalo+ members')).length).toBeGreaterThan(1);
    expect(screen.queryByTestId('bundle-plus-see')).toBeNull();
  });

  it('shows a child’s profile the set locked, with no way to Hevalo+ even where a checkout reads open', async () => {
    const client = openRoyal({ kind: 'child', knownAdult: false, premiumUntil: null }, { checkout: true });
    const royal = await screen.findByTestId('bundle-plus');
    expect(within(royal).getByText('Only for Hevalo+ members')).toBeTruthy();
    fireEvent.click(royal);
    expect((await screen.findAllByText('Only for Hevalo+ members')).length).toBeGreaterThan(1);
    expect(screen.queryByTestId('bundle-plus-see')).toBeNull();
    expect(screen.queryByTestId('bundle-plus-wear')).toBeNull();
    expect(bought(client)).toBe(false);
  });

  it('shows someone of unknown age the set locked, with no way to Hevalo+', async () => {
    openRoyal({ premiumUntil: null }, { checkout: true });
    fireEvent.click(await screen.findByTestId('bundle-plus'));
    expect((await screen.findAllByText('Only for Hevalo+ members')).length).toBeGreaterThan(1);
    expect(screen.queryByTestId('bundle-plus-see')).toBeNull();
  });

  it('still leads the row with no other bundles, and is left out when the server lists no set', async () => {
    openRoyal({ knownAdult: true, premiumUntil: AHEAD }, { bundles: [] });
    expect(await within(await screen.findByTestId('bundle-row')).findByTestId('bundle-plus')).toBeTruthy();
    cleanup();
    openRoyal({ knownAdult: true, premiumUntil: AHEAD }, { members: [] });
    await screen.findByTestId('bundle-cayxane');
    expect(screen.queryByTestId('bundle-plus')).toBeNull();
  });
});
