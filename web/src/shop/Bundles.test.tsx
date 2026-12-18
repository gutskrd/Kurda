import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { BundleView, BundlesView } from '@kurda/shared';
import { Shop } from '../pages/Shop';
import { renderApp, jsonResponse } from '../test/utils';
import { onNotice } from '../lib/notice';
import type { ShopItem } from '../lib/types';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

/** The tea house as `GET /shop/bundles` sends it to someone who owns none of it. */
function teaHouse(over: Partial<BundleView> = {}): BundleView {
  return {
    id: 'cayxane',
    name: 'Çayxane',
    listPrice: 500,
    parts: [
      { sku: 'bg-made-kilima-sor', name: 'Kilîma Sor', description: 'Red kilim', category: 'background', price: 200, assetUrl: '/cosmetics/backgrounds/made-21-kilima-sor.webp', owned: false },
      { sku: 'frame-made-kilim', name: 'Xeleka Kilîmê', description: 'Kilim band', category: 'frame', price: 350, assetUrl: '/cosmetics/frames/made-03-kilim.png', owned: false },
      { sku: 'icon-made-caydan', name: 'Piyan', description: 'Tea glass', category: 'icon', price: 250, assetUrl: '/cosmetics/icons/made-08-caydan.png', owned: false },
      { sku: 'tag-mevanperwer', name: 'Mêvanperwer', description: 'Hospitable', category: 'tag', price: 150, assetUrl: null, owned: false },
    ],
    gifts: [
      { sku: 'gift-cay', name: 'Çay', count: 5, price: 1, assetUrl: '/cosmetics/gifts/cay.png' },
      { sku: 'gift-qehwe', name: 'Qehwe', count: 2, price: 2, assetUrl: '/cosmetics/gifts/qehwe.png' },
      { sku: 'gift-sev', name: 'Sêv', count: 1, price: 3, assetUrl: '/cosmetics/gifts/sev.png' },
    ],
    quote: { price: 500, worth: 962, saving: 462, savingPercent: 48, owned: 0, complete: false },
    onSale: true,
    bagFull: false,
    ...over,
  };
}

const village: BundleView = {
  ...teaHouse(),
  id: 'gund',
  name: 'Gund',
  listPrice: 375,
  quote: { price: 375, worth: 718, saving: 343, savingPercent: 47, owned: 0, complete: false },
};

const CATALOGUE: ShopItem[] = [
  { sku: 'bg-1', name: 'Sunset', description: 'Evening sky', category: 'background', currency: 'zer', price: 150, isUnique: true, premiumOnly: true, assetUrl: '/cosmetics/backgrounds/bg-1.webp' },
  { sku: 'frame-made-rojgirtin', name: 'Rojgirtin', description: 'Eclipse', category: 'frame', currency: 'zer', price: 600, isUnique: true, premiumOnly: false, assetUrl: '/cosmetics/frames/made-30-rojgirtin.png' },
  { sku: 'tag-heval', name: 'Heval', description: 'Friend', category: 'tag', currency: 'zer', price: 100, isUnique: true, premiumOnly: false, assetUrl: null },
];

/** Hevalo+'s royal set as `GET /shop` lists it under `members`. */
const ROYAL: ShopItem[] = [
  { sku: 'icon-plus-tac', name: 'Tac', description: 'Crown', category: 'icon', currency: 'zer', price: 0, isUnique: true, premiumOnly: true, assetUrl: '/cosmetics/icons/plus-tac.png' },
  { sku: 'frame-plus-tac', name: 'Xeleka Zimrûtê', description: 'Emerald ring', category: 'frame', currency: 'zer', price: 0, isUnique: true, premiumOnly: true, assetUrl: '/cosmetics/frames/plus-tac.png' },
  { sku: 'bg-plus-qedife', name: 'Qedîfeya Şahane', description: 'Royal velvet', category: 'background', currency: 'zer', price: 0, isUnique: true, premiumOnly: true, assetUrl: '/cosmetics/backgrounds/plus-qedife.webp' },
  { sku: 'tag-plus', name: 'Hevalo+', description: 'Member', category: 'tag', currency: 'zer', price: 0, isUnique: true, premiumOnly: true, assetUrl: null },
];

/** A profile wearing the whole royal set, as `GET /users/:id` describes it. */
const WEARING_ROYAL = {
  background: { sku: 'bg-plus-qedife', assetKey: 'backgrounds/plus-qedife.webp', type: 'image', url: '/cosmetics/backgrounds/plus-qedife.webp' },
  icon: { sku: 'icon-plus-tac', assetKey: 'icons/plus-tac.png', url: '/cosmetics/icons/plus-tac.png' },
  frameSku: 'frame-plus-tac',
  tag: { sku: 'tag-plus', label: 'Hevalo+', meaning: 'Member' },
};

interface Call {
  url: string;
  method: string;
  body: unknown;
}

interface ShopOptions {
  zer?: number;
  purchase?: number | { code: string };
  /** who `/me` says is signed in; nobody when absent */
  me?: Record<string, unknown>;
  members?: ShopItem[];
  /** what your own profile wears */
  worn?: Record<string, unknown>;
  /** the status every equip call answers with */
  equip?: number;
}

function shopFetch(calls: Call[], bundles: BundlesView, { zer = 1000, purchase = 200, me, members = [], worn = {}, equip = 200 }: ShopOptions = {}) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(init.body as string) : null;
    calls.push({ url, method: init?.method ?? 'GET', body });
    if (me && url.replace(/^https?:\/\/[^/]+/, '') === '/me') return jsonResponse(200, { user: me });
    if (url.includes('/shop/bundles/purchase')) {
      if (typeof purchase !== 'number') return jsonResponse(409, { code: purchase.code, message: 'no' });
      return jsonResponse(200, {
        purchased: true,
        duplicate: false,
        bundle: 'cayxane',
        price: 500,
        balance: zer - 500,
        granted: teaHouse().parts.map((p) => p.sku),
        gifts: [{ sku: 'gift-cay', count: 5 }],
      });
    }
    if (url.includes('/shop/bundles')) return jsonResponse(200, bundles);
    if (url.includes('/me/cosmetics/')) return equip === 200 ? jsonResponse(200, {}) : jsonResponse(equip, { code: 'PREMIUM_REQUIRED', message: 'no' });
    if (url.includes('/me/inventory')) return jsonResponse(200, { items: [], refreshedItems: [] });
    if (url.includes('/me/wallet')) return jsonResponse(200, { balances: { zer } });
    if (url.includes('/me/gifts')) return jsonResponse(200, { gifts: [], unseen: 0 });
    if (url.includes('/users/')) return jsonResponse(200, { userId: 'me', username: 'rojda', displayName: 'Rojda', friendStatus: 'self', private: false, tag: null, ...worn });
    if (url.includes('/shop')) return jsonResponse(200, { items: CATALOGUE, members });
    return jsonResponse(200, {});
  });
}

describe('bundles in the shop', () => {
  it('lead the shop, telling an adult what a bundle saves and which saves most', async () => {
    vi.stubGlobal('fetch', shopFetch([], { bundles: [teaHouse(), village], nudges: true }));
    renderApp(<Shop />, ['/app/shop']);
    const row = (await screen.findByRole('heading', { name: 'Bundles' })).closest('section')!;
    const tea = within(row).getByRole('article', { name: 'Çayxane' });
    expect(within(tea).getByText('The tea house')).toBeInTheDocument();
    // what the parts cost one by one is said in plain words, never as a crossed-out price
    expect(within(tea).getByText('Bought one by one: 962 Zêr')).toBeInTheDocument();
    expect(tea.querySelector('s, del')).toBeNull();
    expect(within(tea).getByText(/500 Zêr/)).toBeInTheDocument();
    expect(within(tea).getByText(/You save 462 Zêr/)).toBeInTheDocument();
    // the larger share saved, worked out: the tea house's 48 against the village's 47
    expect(within(tea).getByText('Best value')).toBeInTheDocument();
    expect(within(row).getByRole('article', { name: 'Gund' })).not.toHaveTextContent('Best value');
    // the offers are the first section and the one the Shop opens on; the catalogue is a tab away
    const sections = within(screen.getByRole('tablist', { name: 'Shop sections' })).getAllByRole('tab');
    expect(sections[0]).toHaveAccessibleName('Offers');
    expect(sections[0]).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByText('Sunset')).toBeNull();
    await userEvent.click(screen.getByRole('tab', { name: 'Backgrounds' }));
    expect(screen.getByText('Sunset')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Bundles' })).toBeNull();
  });

  it('shows someone under eighteen the same bundles and prices, with no saving and no best value', async () => {
    vi.stubGlobal('fetch', shopFetch([], { bundles: [teaHouse(), village], nudges: false }));
    renderApp(<Shop />, ['/app/shop']);
    const tea = await screen.findByRole('article', { name: 'Çayxane' });
    expect(within(tea).getByText(/500 Zêr/)).toBeInTheDocument();
    expect(within(tea).queryByText(/Bought one by one/)).toBeNull();
    expect(within(tea).queryByText(/You save/)).toBeNull();
    expect(screen.queryByText('Best value')).toBeNull();
  });

  it('says what is owned already, and that only the rest is paid for', async () => {
    const owned = teaHouse({
      parts: teaHouse().parts.map((p) => (p.category === 'frame' ? { ...p, owned: true } : p)),
      quote: { price: 320, worth: 612, saving: 292, savingPercent: 47, owned: 1, complete: false },
    });
    vi.stubGlobal('fetch', shopFetch([], { bundles: [owned], nudges: true }));
    renderApp(<Shop />, ['/app/shop']);
    const tea = await screen.findByRole('article', { name: 'Çayxane' });
    expect(within(tea).getByText('You already own 1 of the 4, so you only pay for the rest.')).toBeInTheDocument();
    expect(within(tea).getByText(/320 Zêr/)).toBeInTheDocument();
  });

  it('opens a bundle, buys it at the price shown, unwraps it, and wears the whole set', async () => {
    const calls: Call[] = [];
    vi.stubGlobal('fetch', shopFetch(calls, { bundles: [teaHouse()], nudges: true }));
    renderApp(<Shop />, ['/app/shop']);
    await userEvent.click(await screen.findByRole('button', { name: 'See what’s inside Çayxane' }));
    const sheet = await screen.findByRole('dialog', { name: 'Çayxane' });
    expect(within(sheet).getByText('Kilim band')).toBeInTheDocument();
    expect(within(sheet).getByText('350 Zêr on its own')).toBeInTheDocument();
    expect(within(sheet).getByText('5 × Çay')).toBeInTheDocument();
    expect(within(sheet).getByText(/Every purchase is final/)).toBeInTheDocument();
    // rarity from the ladder: the 350 frame and the 150 tag are fine, the 200 background and the 250 icon rare
    expect(within(sheet).getAllByText('Fine')).toHaveLength(2);
    expect(within(sheet).getAllByText('Rare')).toHaveLength(2);

    await userEvent.click(within(sheet).getByRole('button', { name: /Buy for 500 Zêr/ }));
    const moment = await screen.findByRole('dialog', { name: 'Çayxane is yours!' });
    expect(calls.find((c) => c.url.includes('/shop/bundles/purchase'))?.body).toMatchObject({ bundle: 'cayxane', expectedPrice: 500 });
    expect(within(moment).getByText('The gifts are waiting in your bag.')).toBeInTheDocument();

    await userEvent.click(within(moment).getByRole('button', { name: 'Wear the set' }));
    await within(moment).findByText('You’re wearing it');
    const worn = calls.filter((c) => c.method === 'PUT' && c.url.includes('/me/cosmetics/'));
    expect(worn.map((c) => [c.url.split('/').pop(), (c.body as { sku: string }).sku]).sort()).toEqual([
      ['background', 'bg-made-kilima-sor'],
      ['frame', 'frame-made-kilim'],
      ['icon', 'icon-made-caydan'],
      ['tag', 'tag-mevanperwer'],
    ]);
  });

  it('says why a purchase did not go through, without leaving the bundle', async () => {
    vi.stubGlobal('fetch', shopFetch([], { bundles: [teaHouse()], nudges: true }, { purchase: { code: 'BAG_FULL' } }));
    renderApp(<Shop />, ['/app/shop']);
    await userEvent.click(await screen.findByRole('button', { name: 'See what’s inside Çayxane' }));
    const sheet = await screen.findByRole('dialog', { name: 'Çayxane' });
    await userEvent.click(within(sheet).getByRole('button', { name: /Buy for 500 Zêr/ }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Your bag has no room for this bundle’s gifts.');
  });

  it('does not offer to buy what you cannot pay for, and says how much is missing', async () => {
    vi.stubGlobal('fetch', shopFetch([], { bundles: [teaHouse()], nudges: true }, { zer: 300 }));
    renderApp(<Shop />, ['/app/shop']);
    await userEvent.click(await screen.findByRole('button', { name: 'See what’s inside Çayxane' }));
    const sheet = await screen.findByRole('dialog', { name: 'Çayxane' });
    await waitFor(() => expect(within(sheet).getByRole('button', { name: /Buy for 500 Zêr/ })).toBeDisabled());
    expect(within(sheet).getByText(/200 more/)).toBeInTheDocument();
  });
});

describe('trying a look on', () => {
  it('lays an item over your own profile card, which only you see', async () => {
    vi.stubGlobal('fetch', shopFetch([], { bundles: [], nudges: true }));
    renderApp(<Shop />, ['/app/shop?section=tag']);
    await userEvent.click(await screen.findByRole('button', { name: 'Try Heval on your profile' }));
    const preview = await screen.findByRole('dialog', { name: 'On your profile' });
    expect(within(preview).getByText('Heval')).toBeInTheDocument();
    expect(within(preview).getByText('Only you can see this. Nothing changes until you buy it and put it on.')).toBeInTheDocument();
  });

  it('shows a word tag as the pill it is worn as, marking only the dear steps of the price ladder', async () => {
    vi.stubGlobal('fetch', shopFetch([], { bundles: [], nudges: true }));
    renderApp(<Shop />, ['/app/shop?section=tag']);
    const tile = (await screen.findAllByText('Heval')).map((el) => el.closest('figure')).find(Boolean)!;
    expect(tile.querySelector('.tag-pill')).not.toBeNull();
    // a classic tag carries no mark, so the tile’s words stay one line each
    expect(within(tile).queryByText('Classic')).toBeNull();
    // the showpiece frame is a masterwork
    await userEvent.click(screen.getByRole('tab', { name: 'Frames' }));
    const eclipse = (await screen.findByText('Rojgirtin')).closest('figure')!;
    expect(within(eclipse).getByText('Masterwork')).toBeInTheDocument();
  });
});

describe('the Hevalo+ royal set at the start of the bundles', () => {
  const MEMBER = { id: 'me-1', username: 'rojda', displayName: 'Rojda', emailVerified: true, knownAdult: true, premiumUntil: '2099-01-01T00:00:00Z' };
  const ADULT = { ...MEMBER, premiumUntil: null };
  const UNKNOWN_AGE = { ...ADULT, knownAdult: false };

  beforeEach(() => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
  });

  /** Whether anything tried to buy: the set is never sold, as a bundle or piece by piece. */
  const bought = (calls: Call[]): boolean => calls.some((c) => /\/shop\/(bundles\/)?purchase/.test(c.url));

  it('comes first in the row with no price, and a member wears all of it at once', async () => {
    const calls: Call[] = [];
    vi.stubGlobal('fetch', shopFetch(calls, { bundles: [teaHouse()], nudges: true }, { me: MEMBER, members: ROYAL }));
    renderApp(<Shop />, ['/app/shop']);
    const royal = await screen.findByRole('article', { name: 'The royal set' });
    expect(within(royal.closest('section')!).getAllByRole('article')[0]).toBe(royal);
    expect(royal.querySelectorAll('.is-plus')).toHaveLength(1);
    expect(royal).not.toHaveTextContent(/Zêr/);
    expect(await within(royal).findByText('Part of your membership')).toBeInTheDocument();
    expect(within(royal).getByText('A crown, an emerald ring, velvet, a gold tag and a golden pigeon')).toBeInTheDocument();

    await userEvent.click(within(royal).getByRole('button', { name: 'See what’s inside The royal set' }));
    const sheet = await screen.findByRole('dialog', { name: 'The royal set' });
    const words = [
      'Qedîfeya Şahane', 'Xeleka Zimrûtê', 'Tac',
      'Deep purple velvet with two winged gold stags under the stars',
      'A gold ring around your picture, set with emeralds, rubies and a pearl',
      'A gold crown with pearls, a ruby, an emerald and the sun',
      'The gold Hevalo+ tag beside your name',
      'Golden pigeon', 'A golden pigeon with an emerald eye, to carry your letters',
    ];
    for (const word of words) {
      expect(within(sheet).getByText(word)).toBeInTheDocument();
    }
    expect(sheet).not.toHaveTextContent(/on its own|Buy for|Every purchase is final/);
    expect(within(sheet).queryByRole('link')).toBeNull();

    await userEvent.click(within(sheet).getByRole('button', { name: 'Wear the set' }));
    expect(await within(sheet).findByText('You’re wearing it')).toBeInTheDocument();
    const put = calls.filter((c) => c.method === 'PUT' && c.url.includes('/me/cosmetics/'));
    expect(put.map((c) => `${c.url.split('/').pop()}=${(c.body as { sku: string }).sku}`).sort()).toEqual([
      'background=bg-plus-qedife',
      'frame=frame-plus-tac',
      'icon=icon-plus-tac',
      'tag=tag-plus',
    ]);
    expect(bought(calls)).toBe(false);
  });

  it('tells a member already wearing all of it so, and puts nothing on by itself', async () => {
    const calls: Call[] = [];
    vi.stubGlobal('fetch', shopFetch(calls, { bundles: [], nudges: true }, { me: MEMBER, members: ROYAL, worn: WEARING_ROYAL }));
    renderApp(<Shop />, ['/app/shop']);
    const royal = await screen.findByRole('article', { name: 'The royal set' });
    expect(await within(royal).findByText('You’re wearing it')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    expect(bought(calls)).toBe(false);
  });

  it('takes the set back off and says it was not saved when the server refuses', async () => {
    const said: string[] = [];
    const stop = onNotice((text) => said.push(text));
    const calls: Call[] = [];
    vi.stubGlobal('fetch', shopFetch(calls, { bundles: [], nudges: true }, { me: MEMBER, members: ROYAL, equip: 403 }));
    renderApp(<Shop />, ['/app/shop']);
    const royal = await screen.findByRole('article', { name: 'The royal set' });
    await userEvent.click(within(royal).getByRole('button', { name: 'See what’s inside The royal set' }));
    const sheet = await screen.findByRole('dialog', { name: 'The royal set' });
    await userEvent.click(within(sheet).getByRole('button', { name: 'Wear the set' }));
    await waitFor(() => expect(said).toHaveLength(1));
    expect(await within(sheet).findByRole('button', { name: 'Wear the set' })).toBeInTheDocument();
    expect(within(royal).queryByText('You’re wearing it')).toBeNull();
    expect(bought(calls)).toBe(false);
    stop();
  });

  it('shows an adult who is not a member the set locked, with the way to Hevalo+', async () => {
    const calls: Call[] = [];
    vi.stubGlobal('fetch', shopFetch(calls, { bundles: [teaHouse()], nudges: true }, { me: ADULT, members: ROYAL }));
    renderApp(<Shop />, ['/app/shop']);
    const royal = await screen.findByRole('article', { name: 'The royal set' });
    expect(within(royal).getByText('Only for Hevalo+ members')).toBeInTheDocument();
    await userEvent.click(within(royal).getByRole('button', { name: 'See what’s inside The royal set' }));
    const sheet = await screen.findByRole('dialog', { name: 'The royal set' });
    expect(within(sheet).getByRole('link', { name: 'See Hevalo+' })).toHaveAttribute('href', '/app/plus?from=looks');
    expect(within(sheet).queryByRole('button', { name: 'Wear the set' })).toBeNull();
    expect(calls.some((c) => c.method === 'PUT')).toBe(false);
    expect(bought(calls)).toBe(false);
  });

  it('shows a child or someone of unknown age the set locked, with no way to Hevalo+', async () => {
    const calls: Call[] = [];
    vi.stubGlobal('fetch', shopFetch(calls, { bundles: [teaHouse()], nudges: false }, { me: UNKNOWN_AGE, members: ROYAL }));
    renderApp(<Shop />, ['/app/shop']);
    const royal = await screen.findByRole('article', { name: 'The royal set' });
    expect(within(royal).getByText('Only for Hevalo+ members')).toBeInTheDocument();
    await userEvent.click(within(royal).getByRole('button', { name: 'See what’s inside The royal set' }));
    const sheet = await screen.findByRole('dialog', { name: 'The royal set' });
    expect(within(sheet).getByText('Only for Hevalo+ members')).toBeInTheDocument();
    expect(within(sheet).queryByRole('link')).toBeNull();
    expect(within(sheet).queryByRole('button', { name: 'Wear the set' })).toBeNull();
    expect(bought(calls)).toBe(false);
  });

  it('still leads the row when there are no other bundles, and is left out when the server lists no set', async () => {
    vi.stubGlobal('fetch', shopFetch([], { bundles: [], nudges: true }, { me: MEMBER, members: ROYAL }));
    const first = renderApp(<Shop />, ['/app/shop']);
    expect(await screen.findByRole('heading', { name: 'Bundles' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'The royal set' })).toBeInTheDocument();
    first.unmount();

    vi.stubGlobal('fetch', shopFetch([], { bundles: [teaHouse()], nudges: true }, { me: MEMBER, members: [] }));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByRole('article', { name: 'Çayxane' });
    expect(screen.queryByRole('article', { name: 'The royal set' })).toBeNull();
  });
});
