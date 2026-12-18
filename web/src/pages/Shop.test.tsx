import { describe, it, expect, vi, afterEach } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useLocation } from 'react-router-dom';
import { Shop } from './Shop';
import { renderApp, jsonResponse } from '../test/utils';
import { RailProvider } from '../social/RailProvider';
import type { ShopItem } from '../lib/types';
import { DEFAULT_PAPER, newGarden, noTileStock, thingView, type GardenAnswer, type LettersHome } from '@kurda/shared';

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  sessionStorage.clear();
});

/** What `GET /shop` sends: two backgrounds, an icon with a Kurdish name, and the Kurdish tag, which has no art. */
const CATALOGUE: ShopItem[] = [
  { sku: 'bg-1', name: 'Sunset', description: 'Evening sky', category: 'background', currency: 'zer', price: 500, isUnique: true, premiumOnly: true, assetUrl: '/cosmetics/backgrounds/bg-1.webp' },
  { sku: 'bg-2', name: 'Pricey', description: null, category: 'background', currency: 'zer', price: 5000, isUnique: true, premiumOnly: true, assetUrl: '/cosmetics/backgrounds/bg-2.webp' },
  { sku: 'icon-made-caydan', name: 'Îstîkan', description: 'Tea glass', category: 'icon', currency: 'zer', price: 900, isUnique: true, premiumOnly: true, assetUrl: '/cosmetics/icons/made-08-caydan.png' },
  { sku: 'tag_kurdish', name: 'Kurdish Tag', description: 'A Kurdish identity tag for your profile.', category: 'tag', currency: 'zer', price: 500, isUnique: true, premiumOnly: false, assetUrl: null },
];

function makeFetch(
  calls: Array<{ url: string; body: unknown }>,
  owned: string[] = [],
  { items = CATALOGUE, balances = { zer: 1000 } }: { items?: ShopItem[]; balances?: { zer: number } } = {},
) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    if (url.includes('/shop/purchase')) {
      calls.push({ url, body: init?.body ? JSON.parse(init.body as string) : null });
      return jsonResponse(200, { purchased: true, duplicate: false, sku: 'bg-1', balance: 500 });
    }
    if (url.includes('/me/inventory')) {
      return jsonResponse(200, {
        items: [
          { sku: 'ic-own', name: 'Owned Icon', category: 'icon', quantity: 1, premiumOnly: true, assetUrl: '/cosmetics/icons/o.png' },
          ...owned.map((sku) => ({ sku, name: sku, category: 'background', quantity: 1, premiumOnly: true, assetUrl: null })),
        ],
      });
    }
    if (url.includes('/me/wallet')) return jsonResponse(200, { balances });
    if (url.includes('/shop')) return jsonResponse(200, { items });
    return jsonResponse(200, {});
  });
}

/** Where the router is, so a test can read the address the Shop keeps its view in. */
function Where(): React.JSX.Element {
  const loc = useLocation();
  return <span data-testid="where">{loc.pathname + loc.search}</span>;
}

/** The names on the tiles, in the order they are drawn. */
const tileNames = (root: HTMLElement = document.body): string[] =>
  [...root.querySelectorAll('.shop-tile .shop-name')].map((el) => el.textContent ?? '');

/** The bar of sections over what is for sale. */
const sectionBar = (): HTMLElement => screen.getByRole('tablist', { name: 'Shop sections' });

/** One section's tab, by the name it is read out with. */
const sectionTab = (name: string | RegExp): HTMLElement => within(sectionBar()).getByRole('tab', { name });

/** The sections' names, in the order the bar shows them; a tab is its glyph, named in words. */
const sectionNames = (): string[] => within(sectionBar()).getAllByRole('tab').map((tab) => tab.getAttribute('aria-label') ?? '');

describe('Shop', () => {
  it('lists backgrounds/icons with prices and buys an affordable one', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', makeFetch(calls));
    renderApp(<Shop />, ['/app/shop']);

    // Affordable background shows its price on the pill that buys it, with the expected-price guard.
    const sunset = (await screen.findByText('Sunset')).closest('figure')!;
    const pill = within(sunset).getByRole('button', { name: 'Buy Sunset for 500 Zêr' });
    expect(pill).toHaveTextContent('500');
    await userEvent.click(pill);
    // It asks first, and says that the purchase is final.
    const confirm = await screen.findByRole('dialog', { name: 'Buy Sunset?' });
    expect(calls.some((c) => c.url.includes('/shop/purchase'))).toBe(false);
    // A quick press is not enough: it says to hold, and buys nothing.
    await userEvent.click(within(confirm).getByRole('button', { name: 'Hold to buy' }));
    expect(calls.some((c) => c.url.includes('/shop/purchase'))).toBe(false);
    // A screen reader’s activation cannot hold, so it confirms at once.
    fireEvent.click(within(confirm).getByRole('button', { name: 'Hold to buy' }));
    expect(await screen.findByText(/Sunset is yours/)).toBeInTheDocument();
    const buy = calls.find((c) => c.url.includes('/shop/purchase'));
    expect(buy?.body).toMatchObject({ sku: 'bg-1', expectedPrice: 500 });
    // After buying it flips to Owned.
    expect(within(sunset).getByText('Owned')).toBeInTheDocument();
  });

  it('buys again under the same key when the first answer was lost, so it is paid once', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const shop = makeFetch(calls);
    let lost = true;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/shop/purchase') && lost) {
          lost = false;
          calls.push({ url, body: JSON.parse(init!.body as string) });
          throw new TypeError('Failed to fetch');
        }
        return shop(url, init);
      }),
    );
    renderApp(<Shop />, ['/app/shop']);
    const sunset = (await screen.findByText('Sunset')).closest('figure')!;
    const buy = async (): Promise<void> => {
      await userEvent.click(within(sunset).getByRole('button', { name: 'Buy Sunset for 500 Zêr' }));
      const confirm = await screen.findByRole('dialog', { name: 'Buy Sunset?' });
      fireEvent.click(within(confirm).getByRole('button', { name: 'Hold to buy' }));
    };
    await buy();
    await waitFor(() => expect(calls).toHaveLength(1));
    await buy();
    expect(await screen.findByText(/Sunset is yours/)).toBeInTheDocument();
    const [first, again] = calls.map((c) => (c.body as { idempotencyKey: string }).idempotencyKey);
    expect(again).toBe(first);
  });

  it('lists the gifts you were given with how many of each came, one included', async () => {
    const shop = makeFetch([]);
    const at = '2026-11-30T10:00:00Z';
    const HAMO = { id: 'u2', username: 'hamo' };
    const given = [
      { id: 'g1', sku: 'gift-cay', name: 'Çay', category: 'gift', assetUrl: null, quantity: 6, from: HAMO, createdAt: at, seenAt: null },
      { id: 'g2', sku: 'gift-gul', name: 'Gul', category: 'gift', assetUrl: null, quantity: 1, from: null, createdAt: at, seenAt: at },
    ];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => (url.endsWith('/me/gifts') ? jsonResponse(200, { gifts: given, unseen: 0 }) : shop(url, init))),
    );
    renderApp(<Shop />, ['/app/shop?section=sticker&view=yours']);
    const tea = (await screen.findByText('Gift from hamo')).closest('figure')!;
    expect(tea).toHaveTextContent('6 × Çay');
    expect(within(tea).getByText('Çay')).toHaveAttribute('lang', 'ku');
    expect(screen.getByText('Gift from a Hevalo learner').closest('figure')).toHaveTextContent('1 × Gul');
  });

  it('says kindly that a purchase is final, and buys nothing when you step back', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', makeFetch(calls));
    renderApp(<Shop />, ['/app/shop']);
    const sunset = (await screen.findByText('Sunset')).closest('figure')!;
    await userEvent.click(within(sunset).getByRole('button', { name: 'Buy Sunset for 500 Zêr' }));

    const confirm = await screen.findByRole('dialog', { name: 'Buy Sunset?' });
    expect(within(confirm).getByText('500 Zêr')).toBeInTheDocument();
    expect(within(confirm).getByText(/Every purchase is final: once it’s yours, it stays yours and can’t be returned/)).toBeInTheDocument();
    await userEvent.click(within(confirm).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls.some((c) => c.url.includes('/shop/purchase'))).toBe(false);
    expect(within(sunset).queryByText('Owned')).toBeNull();
  });

  it('still shows the price of something you cannot afford, and the shortfall', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop']);
    const pricey = (await screen.findByText('Pricey')).closest('figure')!;

    // The number you are saving towards stays on its pill, which turns quiet; a press says the gap, 5000 wanted, 1000 held.
    const pill = within(pricey).getByRole('button', { name: 'Buy Pricey for 5,000 Zêr' });
    expect(pill).toHaveTextContent('5K');
    expect(pill).toHaveAttribute('aria-disabled', 'true');
    expect(pill).toHaveAccessibleDescription('4,000 more Zêr needed');
    await userEvent.click(pill);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(pricey).queryByRole('button', { name: 'Gift Pricey to a friend' })).toBeNull();
  });

  /** The shop with gems in the wallet and the Sunset priced in gems too; a purchase with gems leaves `left`. */
  function gemShop(calls: Array<{ url: string; body: unknown }>, gewher: number, left = 30) {
    const shop = makeFetch(calls, [], { items: CATALOGUE.map((i) => (i.sku === 'bg-1' ? { ...i, gewherPrice: 50 } : i)) });
    return vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/me/wallet')) return jsonResponse(200, { balances: { zer: 1000, gewher } });
      if (url.includes('/shop/purchase')) {
        calls.push({ url, body: init?.body ? JSON.parse(init.body as string) : null });
        return jsonResponse(200, { purchased: true, duplicate: false, sku: 'bg-1', balance: left });
      }
      return shop(url, init);
    });
  }

  it('sells the cheaper things for gems as well, asking first, and leaves the Zêr as they were', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', gemShop(calls, 80));
    renderApp(<Shop />, ['/app/shop']);
    const sunset = (await screen.findByText('Sunset')).closest('figure')!;
    await waitFor(() => expect(document.querySelector('.shop-gems')).toHaveTextContent('80 gems'));
    // Only what has a price in gems offers them.
    expect(screen.getAllByRole('button', { name: /^Buy .+ for \d+ gems$/ })).toHaveLength(1);
    await userEvent.click(within(sunset).getByRole('button', { name: 'Buy Sunset for 50 gems' }));

    const confirm = await screen.findByRole('dialog', { name: 'Buy Sunset?' });
    expect(within(confirm).getByText('50 gems')).toBeInTheDocument();
    expect(within(confirm).getByText('You have 80 gems.')).toBeInTheDocument();
    expect(within(confirm).queryByText(/Zêr/)).toBeNull();
    fireEvent.click(within(confirm).getByRole('button', { name: 'Hold to buy' }));
    expect(await screen.findByText(/Sunset is yours/)).toBeInTheDocument();
    expect(calls.find((c) => c.url.includes('/shop/purchase'))?.body).toMatchObject({ sku: 'bg-1', expectedPrice: 50, currency: 'gewher' });
    // The answer’s balance is the gems left; the Zêr are untouched.
    expect(document.querySelector('.shop-gems')).toHaveTextContent('30 gems');
    expect(document.querySelector('.shop-zer')).toHaveTextContent('You have 1,000 Zêr.');
  });

  it('heads the page with its name and what you hold, and says where Zêr can be had at its foot', async () => {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    const shop = gemShop([], 1600);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'ada', knownAdult: true } });
        return shop(url, init);
      }),
    );
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');
    const zer = document.querySelector('.shop-zer') as HTMLElement;
    const gems = document.querySelector('.shop-gems') as HTMLElement;
    // A short count to see, the whole sum to hear.
    expect(zer).toHaveAttribute('title', 'You have 1,000 Zêr.');
    expect(within(gems).getByText('1.6K')).toHaveAttribute('aria-hidden', 'true');
    expect(within(gems).getByText('You have 1,600 gems.')).toBeInTheDocument();
    // Each section says what it sells, so the page says nothing of its own over the sections.
    expect(screen.queryByText(/Buy profile backgrounds/)).toBeNull();
    const where = await screen.findByText('Zêr can also be bought in the Hevalo app on your phone.');
    const panel = document.querySelector('.shop-section-panel')!;
    expect(panel.compareDocumentPosition(where) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('never stacks two prices: the Zêr pill on the picture, the gem price at the card’s foot, the gift on the picture', async () => {
    vi.stubGlobal('fetch', gemShop([], 80));
    renderApp(<Shop />, ['/app/shop']);
    const sunset = (await screen.findByText('Sunset')).closest('figure')!;
    const edge = sunset.querySelector<HTMLElement>('.price-edge')!;
    expect(within(edge).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Buy Sunset for 500 Zêr']);
    const foot = sunset.querySelector<HTMLElement>('.card-foot')!;
    expect(within(foot).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual(['Buy Sunset for 50 gems']);
    expect(within(sunset.querySelector<HTMLElement>('.shop-pic')!).getByRole('button', { name: 'Gift Sunset to a friend' })).toBeInTheDocument();
    // A card with one price has no foot.
    expect(screen.getByText('Pricey').closest('figure')!.querySelector('.card-foot')).toBeNull();
  });

  it('points to lessons, not to a purchase, when the gems are short', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', gemShop(calls, 20));
    renderApp(<Shop />, ['/app/shop']);
    const sunset = (await screen.findByText('Sunset')).closest('figure')!;
    const gems = await within(sunset).findByRole('button', { name: 'Buy Sunset for 50 gems' });
    // Marked rather than switched off, so the reason stays in reach; a press only says it.
    await waitFor(() => expect(gems).toHaveAttribute('aria-disabled', 'true'));
    expect(gems).toHaveAccessibleDescription('30 more gems needed. Lessons earn them.');
    await userEvent.click(gems);
    expect(screen.queryByRole('dialog')).toBeNull();
    // The Zêr price is still there to be paid.
    expect(within(sunset).getByRole('button', { name: 'Buy Sunset for 500 Zêr' })).toBeEnabled();
    expect(calls).toHaveLength(0);
  });

  it('files everything on sale in a section of its kind — the Kurdish tag too — before your bird and garden', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');

    // Only the kinds on sale, in the shared order, with no empty "Frames", then the gifts; no offers, as there are none.
    expect(sectionNames()).toEqual(['Backgrounds', 'Icons', 'Tags', 'Gifts', 'Bird & garden']);
    expect(sectionTab('Backgrounds')).toHaveAttribute('aria-selected', 'true');
    // A section opens with its name and a line saying what its things are, and shows only them.
    expect(screen.getByRole('heading', { level: 2, name: 'Backgrounds' })).toBeInTheDocument();
    expect(screen.getByText('Fills the banner at the top of your profile, behind your picture.')).toBeInTheDocument();
    expect(tileNames()).toEqual(['Sunset', 'Pricey']);

    // The tag the Tags card sends people here to buy is on sale, priced, and drawn as a tag.
    await userEvent.click(sectionTab('Tags'));
    expect(screen.getByRole('heading', { level: 2, name: 'Tags' })).toBeInTheDocument();
    const tag = screen.getByText('Kurdish Tag').closest('figure')!;
    expect(within(tag).getByRole('button', { name: 'Buy Kurdish Tag for 500 Zêr' })).toBeEnabled();
    expect(tag.querySelector('.item-glyph svg')).not.toBeNull();
    // And every item says what it is under its Kurdish name.
    await userEvent.click(sectionTab('Icons'));
    expect(within(screen.getByText('Îstîkan').closest('figure')!).getByText('Tea glass')).toBeInTheDocument();
  });

  /** Pictures can be uploaded for every kind of item. */
  it('draws an item’s own picture whatever its kind, its glyph where it has none, and a video background as a video', async () => {
    const items: ShopItem[] = [
      { sku: 'freeze', name: 'Cemed', description: 'Streak freeze', category: 'streak_freeze', currency: 'zer', price: 200, isUnique: false, premiumOnly: false, assetUrl: 'https://cdn.test/art/freeze.png' },
      { sku: 'double', name: 'Du qat', description: 'Double XP', category: 'powerup', currency: 'zer', price: 300, isUnique: false, premiumOnly: false, assetUrl: null },
      { sku: 'tag_kurdish', name: 'Kurdish Tag', description: null, category: 'tag', currency: 'zer', price: 500, isUnique: true, premiumOnly: false, assetUrl: 'https://cdn.test/art/tag.png' },
      { sku: 'bg-night', name: 'Şev', description: null, category: 'background', currency: 'zer', price: 500, isUnique: true, premiumOnly: false, assetUrl: '/cosmetics/backgrounds/night.mp4' },
    ];
    vi.stubGlobal('fetch', makeFetch([], [], { items }));
    renderApp(<Shop />, ['/app/shop?section=other']);

    const freeze = (await screen.findByText('Cemed')).closest('figure')!;
    expect(freeze.querySelector('.shop-thumb-other img')).toHaveAttribute('src', 'https://cdn.test/art/freeze.png');
    expect(freeze.querySelector('.item-glyph')).toBeNull();
    const double = screen.getByText('Du qat').closest('figure')!;
    expect(double.querySelector('img')).toBeNull();
    expect(double.querySelector('.item-glyph svg')).not.toBeNull();
    await userEvent.click(sectionTab('Tags'));
    const tag = screen.getByText('Kurdish Tag').closest('figure')!;
    expect(tag.querySelector('.shop-thumb-tag img')).toHaveAttribute('src', 'https://cdn.test/art/tag.png');
    await userEvent.click(sectionTab('Backgrounds'));
    const night = screen.getByText('Şev').closest('figure')!;
    expect(night.querySelector('.shop-thumb-background video')).toHaveAttribute('src', '/cosmetics/backgrounds/night.mp4');
    expect(night.querySelector('img')).toBeNull();
  });

  it('shows a frame the way it will be worn: round a face, at a frame’s own size', async () => {
    const items: ShopItem[] = [
      { sku: 'frame-made-lale', name: 'Xeleka Laleyan', description: 'Tulip wreath', category: 'frame', currency: 'zer', price: 1400, isUnique: true, premiumOnly: false, assetUrl: '/cosmetics/frames/made-01-lale.png' },
      { sku: 'ic-1', name: 'Roj', description: 'Sun', category: 'icon', currency: 'zer', price: 600, isUnique: true, premiumOnly: false, assetUrl: '/cosmetics/icons/made-02-roj.png' },
    ];
    vi.stubGlobal('fetch', makeFetch([], [], { items, balances: { zer: 2000 } }));
    renderApp(<Shop />, ['/app/shop?section=frame']);

    const frame = (await screen.findByText('Xeleka Laleyan')).closest('figure')!;
    const worn = frame.querySelector('.shop-thumb-frame .art-frame.is-made') as HTMLElement;
    expect(worn.querySelector('img.art-frame-ring')).toHaveAttribute('src', '/cosmetics/frames/made-01-lale.png');
    // The face in the middle two thirds of it, whoever is looking.
    expect((worn.querySelector('.art-frame-face') as HTMLElement).style.width).toBe(`${Math.round((104 * 2) / 3)}px`);
    expect(within(frame).getByRole('button', { name: 'Buy Xeleka Laleyan for 1,400 Zêr' })).toBeEnabled();
    // An icon is still its own picture, with nothing round it.
    await userEvent.click(sectionTab('Icons'));
    const icon = screen.getByText('Roj').closest('figure')!;
    expect(icon.querySelector('.art-frame')).toBeNull();
    expect(icon.querySelector('.shop-thumb-icon img')).toHaveAttribute('src', '/cosmetics/icons/made-02-roj.png');
  });

  it('shows one section at a time, chosen by its tab', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(
      <>
        <Shop />
        <Where />
      </>,
      ['/app/shop'],
    );
    await screen.findByText('Sunset');

    await userEvent.click(sectionTab('Icons'));

    expect(sectionTab('Icons')).toHaveAttribute('aria-selected', 'true');
    expect(sectionTab('Backgrounds')).toHaveAttribute('aria-selected', 'false');
    const panel = document.getElementById(sectionTab('Icons').getAttribute('aria-controls')!)!;
    expect(panel).toHaveAttribute('role', 'tabpanel');
    expect(panel).toHaveAccessibleName('Icons');
    // Just that kind's grid, its own line, and its own search.
    expect(tileNames()).toEqual(['Îstîkan']);
    expect(within(panel).getByText('A small picture on the corner of your profile picture.')).toBeInTheDocument();
    expect(within(panel).getByRole('searchbox', { name: 'Search icons' })).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent('/app/shop?section=icon');
  });

  it('moves between the sections with the arrow keys, as tabs do', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');

    // One stop in the Tab order: the chosen tab.
    expect(sectionTab('Backgrounds')).toHaveAttribute('tabindex', '0');
    expect(sectionTab('Icons')).toHaveAttribute('tabindex', '-1');

    sectionTab('Backgrounds').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(sectionTab('Icons')).toHaveAttribute('aria-selected', 'true');
    expect(sectionTab('Icons')).toHaveFocus();
    expect(tileNames()).toEqual(['Îstîkan']);
    await userEvent.keyboard('{End}');
    expect(sectionTab('Bird & garden')).toHaveAttribute('aria-selected', 'true');
    expect(sectionTab('Bird & garden')).toHaveFocus();
    // Past the end wraps round to the start, and before the start to the end.
    await userEvent.keyboard('{ArrowRight}');
    expect(sectionTab('Backgrounds')).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{ArrowLeft}');
    expect(sectionTab('Bird & garden')).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Home}');
    expect(sectionTab('Backgrounds')).toHaveFocus();
    expect(tileNames()).toEqual(['Sunset', 'Pricey']);
  });

  it('narrows by name so a big catalogue does not have to be scrolled', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');

    await userEvent.type(screen.getByLabelText('Search backgrounds'), 'pric');

    expect(screen.getByText('Pricey')).toBeInTheDocument();
    expect(screen.queryByText('Sunset')).not.toBeInTheDocument();
  });

  it('finds a Kurdish name typed without its Kurdish letters, and an item by what it is', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop?section=icon']);
    await screen.findByText('Îstîkan');
    const search = screen.getByLabelText('Search icons');

    await userEvent.type(search, 'istikan');
    expect(tileNames()).toEqual(['Îstîkan']);
    await userEvent.clear(search);
    await userEvent.type(search, 'tea glass');
    expect(tileNames()).toEqual(['Îstîkan']);
    // It searches its own kind alone: a background’s name finds nothing here.
    await userEvent.clear(search);
    await userEvent.type(search, 'sunset');
    expect(screen.getByText(/Nothing matches that/)).toBeInTheDocument();
  });

  it('keeps each section’s own search and order while moving between them', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');

    await userEvent.type(screen.getByLabelText('Search backgrounds'), 'sun');
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'price-desc');
    await userEvent.click(sectionTab('Icons'));
    expect(screen.getByLabelText('Search icons')).toHaveValue('');
    expect(screen.getByLabelText('Sort')).toHaveValue('featured');
    expect(tileNames()).toEqual(['Îstîkan']);

    await userEvent.click(sectionTab('Backgrounds'));
    expect(screen.getByLabelText('Search backgrounds')).toHaveValue('sun');
    expect(screen.getByLabelText('Sort')).toHaveValue('price-desc');
    expect(tileNames()).toEqual(['Sunset']);
  });

  it('describes what the shop ships with in the reader’s language, and finds it by those words', async () => {
    localStorage.setItem('hevalo_locale', 'de');
    const night: ShopItem = { ...CATALOGUE[0]!, sku: 'bg-made-seva-zozanan', name: 'Şeva Zozanan', description: 'Night on the high pastures' };
    const sun: ShopItem = { ...CATALOGUE[2]!, sku: 'icon-made-roj', name: 'Roj', description: 'Sun' };
    const tea: ShopItem = { ...CATALOGUE[2]!, sku: 'icon-made-caydan', name: 'Îstîkan', description: 'Tea glass' };
    vi.stubGlobal('fetch', makeFetch([], [], { items: [night, sun, tea] }));
    renderApp(<Shop />, ['/app/shop']);
    expect(await screen.findByText('Nacht auf den Hochweiden')).toBeInTheDocument();
    expect(screen.queryByText('Night on the high pastures')).toBeNull();

    // The page's own words come with the German catalogue, which may land after the first render, so either name will do.
    await userEvent.click(screen.getByRole('tab', { name: /^(Icons|Symbole)$/ }));
    await userEvent.type(screen.getByRole('searchbox'), 'sonne');
    // The search reaches the list through the address, a render behind the last key.
    await waitFor(() => expect(tileNames()).toEqual(['Roj']));
  });

  it('sorts by price, either way', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop?kind=background']);
    await screen.findByText('Sunset');
    expect(tileNames()).toEqual(['Sunset', 'Pricey']);

    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'price-desc');
    expect(tileNames()).toEqual(['Pricey', 'Sunset']);
    await userEvent.selectOptions(screen.getByLabelText('Sort'), 'price-asc');
    expect(tileNames()).toEqual(['Sunset', 'Pricey']);
  });

  it('keeps the view in the address, so it survives a reload and Back', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    // A reload of a narrowed Shop: the address is all there is.
    renderApp(
      <>
        <Shop />
        <Where />
      </>,
      ['/app/shop?section=icon&q=tea&sort=price-desc&afford=1'],
    );
    await screen.findByText('Îstîkan');
    expect(sectionTab('Icons')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Search icons')).toHaveValue('tea');
    expect(screen.getByLabelText('Sort')).toHaveValue('price-desc');
    expect(screen.getByRole('checkbox', { name: 'What I can afford' })).toBeChecked();

    // And what is chosen goes back into it: another section starts its own search afresh, keeping what can be afforded.
    await userEvent.click(sectionTab('Tags'));
    expect(screen.getByTestId('where').textContent).toBe('/app/shop?section=tag&afford=1');
    await userEvent.click(sectionTab('Icons'));
    expect(screen.getByTestId('where').textContent).toBe('/app/shop?section=icon&q=tea&sort=price-desc&afford=1');
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    // Clearing keeps the section it was cleared in.
    expect(screen.getByTestId('where').textContent).toBe('/app/shop?section=icon');
  });

  it('writes the search into the address as it is typed', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(
      <>
        <Shop />
        <Where />
      </>,
      ['/app/shop'],
    );
    await screen.findByText('Sunset');
    await userEvent.type(screen.getByLabelText('Search backgrounds'), 'kurd');
    expect(screen.getByTestId('where')).toHaveTextContent('/app/shop?section=background&q=kurd');
    expect(screen.getByLabelText('Search backgrounds')).toHaveValue('kurd');
  });

  it('hides what the wallet cannot reach', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');

    await userEvent.click(screen.getByLabelText('What I can afford'));

    expect(screen.getByText('Sunset')).toBeInTheDocument(); // 500, held 1000.
    expect(screen.queryByText('Pricey')).not.toBeInTheDocument(); // 5000
  });

  it('says what each price is worth in money, beside it', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop?section=icon']);
    const tile = (await screen.findByText('Îstîkan')).closest('figure')!;
    expect(within(tile).getByRole('button', { name: 'Buy Îstîkan for 900 Zêr' })).toHaveTextContent('900');
    expect(within(tile).getByText('≈ €9')).toBeInTheDocument();
    await userEvent.click(sectionTab('Backgrounds'));
    const pricey = screen.getByText('Pricey').closest('figure')!;
    expect(within(pricey).getByText('≈ €50')).toBeInTheDocument();
    // Short on the small card, whole to a screen reader.
    expect(within(pricey).getByRole('button', { name: 'Buy Pricey for 5,000 Zêr' })).toHaveTextContent('5K');
  });

  it('keeps something you already own, however dear it was', async () => {
    // 'Pricey' costs 5000 against 1000, but it is owned, and nobody is told they cannot afford what they have.
    vi.stubGlobal('fetch', makeFetch([], ['bg-2']));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');

    await userEvent.click(screen.getByLabelText('What I can afford'));

    const pricey = screen.getByText('Pricey').closest('figure')!;
    expect(within(pricey).getByText('Owned')).toBeInTheDocument();
  });

  it('narrows to what is free', async () => {
    const plain: ShopItem = { sku: 'bg-free', name: 'Plain', description: null, category: 'background', currency: 'zer', price: 0, isUnique: true, premiumOnly: false, assetUrl: null };
    vi.stubGlobal('fetch', makeFetch([], [], { items: [plain, ...CATALOGUE] }));
    renderApp(<Shop />, ['/app/shop']);
    const tile = (await screen.findByText('Plain')).closest('figure')!;
    // What the filter calls it, rather than "0 Zêr".
    expect(within(tile).getByText('Free')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('checkbox', { name: 'Free' }));
    expect(tileNames()).toEqual(['Plain']);
  });

  it('says how many it is showing, politely, and clears back to everything', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');

    const count = screen.getByRole('status');
    expect(count).toHaveAttribute('aria-live', 'polite');
    expect(count).toHaveTextContent('2 items');
    // Nothing is narrowed yet, so there is nothing to clear.
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText('Search backgrounds'), 'sun');
    expect(count).toHaveTextContent('1 item');

    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(count).toHaveTextContent('2 items');
    expect(sectionTab('Backgrounds')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Search backgrounds')).toHaveValue('');
  });

  // `GET /friends` sends `userId`, not `id`, so the gift must post that.
  it('gifts to the friend picked — by their userId — and points to the chat it went to', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    const shop = makeFetch(calls);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/friends')) {
          return jsonResponse(200, { total: 1, friends: [{ userId: 'u-rojda', username: 'rojda', avatarUrl: null, online: false }] });
        }
        if (url.includes('/shop/gift')) {
          calls.push({ url, body: JSON.parse(init!.body as string) });
          return jsonResponse(200, { gifted: true, duplicate: false, sku: 'bg-1', balance: 500 });
        }
        return shop(url, init);
      }),
    );
    renderApp(<Shop />, ['/app/shop']);

    await userEvent.click(await screen.findByRole('button', { name: 'Gift Sunset to a friend' }));
    await userEvent.click(await screen.findByRole('button', { name: /rojda/ }));

    expect(await screen.findByText(/Sunset is on its way to rojda/)).toBeInTheDocument();
    const sent = calls.find((c) => c.url.includes('/shop/gift'));
    expect(sent?.body).toMatchObject({ sku: 'bg-1', toUserId: 'u-rojda', expectedPrice: 500 });
    expect(screen.getByRole('link', { name: 'See it in your chat' })).toHaveAttribute('href', '/app/messages?to=u-rojda&name=rojda');
  });

  /** Stubs the Shop with one friend, and `/shop/gift` answering `status`/`body`. */
  function giftRefusedWith(status: number, body: unknown): void {
    const shop = makeFetch([]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/friends')) {
          return jsonResponse(200, { total: 1, friends: [{ userId: 'u-rojda', username: 'rojda', avatarUrl: null, online: false }] });
        }
        if (url.includes('/shop/gift')) return jsonResponse(status, body);
        return shop(url, init);
      }),
    );
  }

  it('says a refused gift in the words the chat picker uses — today’s limit is not "too many requests"', async () => {
    giftRefusedWith(429, { code: 'GIFT_DAILY_LIMIT', message: 'that is all the gifts for today' });
    renderApp(<Shop />, ['/app/shop']);
    await userEvent.click(await screen.findByRole('button', { name: 'Gift Sunset to a friend' }));
    await userEvent.click(await screen.findByRole('button', { name: /rojda/ }));
    expect(await screen.findByText('You’ve reached today’s gift limit for rojda.')).toBeInTheDocument();
  });

  it('says what a chat mute stops, and until when, with the way to Account standing', async () => {
    giftRefusedWith(403, { code: 'MUTED', message: 'no', details: { scope: 'chat', until: null } });
    renderApp(<Shop />, ['/app/shop']);
    await userEvent.click(await screen.findByRole('button', { name: 'Gift Sunset to a friend' }));
    await userEvent.click(await screen.findByRole('button', { name: /rojda/ }));
    expect(await screen.findByText('You can’t send messages right now.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See your account standing' })).toHaveAttribute('href', '/app/settings/standing');
  });

  it('says where a bought tag is to be found', async () => {
    const calls: Array<{ url: string; body: unknown }> = [];
    vi.stubGlobal('fetch', makeFetch(calls));
    renderApp(<Shop />, ['/app/shop?kind=tag']);
    const tag = (await screen.findByText('Kurdish Tag')).closest('figure')!;
    await userEvent.click(within(tag).getByRole('button', { name: 'Buy Kurdish Tag for 500 Zêr' }));
    fireEvent.click(within(await screen.findByRole('dialog', { name: 'Buy Kurdish Tag?' })).getByRole('button', { name: 'Hold to buy' }));
    expect(await screen.findByText('Kurdish Tag is yours. You’ll find it under Tags in Edit profile.')).toBeInTheDocument();
    expect(calls.find((c) => c.url.includes('/shop/purchase'))?.body).toMatchObject({ sku: 'tag_kurdish', expectedPrice: 500 });
  });

  it('offers no gift for a free item, which cannot be given', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.includes('/me/inventory')) return jsonResponse(200, { items: [] });
        if (url.includes('/me/wallet')) return jsonResponse(200, { balances: { zer: 1000 } });
        if (url.includes('/shop')) {
          return jsonResponse(200, {
            items: [
              { sku: 'bg-free', name: 'Plain', description: null, category: 'background', currency: 'zer', price: 0, isUnique: true, premiumOnly: false, assetUrl: null },
              { sku: 'bg-1', name: 'Sunset', description: null, category: 'background', currency: 'zer', price: 500, isUnique: true, premiumOnly: true, assetUrl: null },
            ],
          });
        }
        return jsonResponse(200, {});
      }),
    );
    renderApp(<Shop />, ['/app/shop']);
    const plain = (await screen.findByText('Plain')).closest('figure')!;
    // A free item is had, not bought, and says so with no coin beside it.
    expect(within(plain).getByRole('button', { name: 'Get it free' })).toBeInTheDocument();
    expect(within(plain).getByText('Free')).toBeInTheDocument();
    expect(within(plain).queryByRole('button', { name: 'Gift Plain to a friend' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gift Sunset to a friend' })).toBeInTheDocument();
    // Nothing is spent on it, so it is simply taken: no confirmation to get through.
    await userEvent.click(within(plain).getByRole('button', { name: 'Get it free' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('has no Return control anywhere: what is bought stays bought', async () => {
    vi.stubGlobal('fetch', makeFetch([], ['bg-old']));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');
    expect(screen.queryByRole('button', { name: /return/i })).toBeNull();
    expect(screen.queryByText(/return/i)).toBeNull();
  });

  it('says so when nothing matches, rather than showing empty shelves — and offers the way back', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');

    await userEvent.type(screen.getByLabelText('Search backgrounds'), 'zzzz');

    expect(screen.getByText(/Nothing matches that/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('0 items');
    // One way out, in the empty state itself.
    const clear = screen.getAllByRole('button', { name: 'Clear filters' });
    expect(clear).toHaveLength(1);
    await userEvent.click(clear[0]!);
    expect(screen.getByText('Sunset')).toBeInTheDocument();
    expect(screen.queryByText(/Nothing matches that/)).not.toBeInTheDocument();
  });
});

/** What of yours the Shop shows: your letters' bird and your garden, fetched only for someone signed in. */
describe('Shop: your bird and your garden', () => {
  /** GET /letters: a pen pal page with this bird, chosen or not, and this much Zêr. */
  const letters = (over: Partial<LettersHome> = {}): LettersHome => ({
    refusal: null,
    bird: 2,
    birdChosen: true,
    zer: 1200,
    out: null,
    visitor: null,
    birdsOut: 0,
    sky: [],
    callsLeft: 5,
    homecoming: null,
    arrival: null,
    penPals: [],
    roomForMore: true,
    paper: DEFAULT_PAPER,
    ...over,
  });
  /** GET /me/garden: a new garden, with this many gems. */
  const garden = (gewher: number): GardenAnswer => {
    const state = newGarden('t1', 't2', 't3');
    return {
      garden: {
        level: state.level,
        water: state.water,
        poured: 0,
        things: state.things.map((x) => thingView(state, x, 0)),
        well: { id: 't3', drops: 4, rest: 240, readyIn: 0, hurry: 0 },
        next: null,
        gewher,
        zer: 0,
        zerBuys: false,
        tiles: [],
        tileStock: noTileStock(),
      },
      grew: [],
      ready: [],
      poured: 0,
      gewher: 0,
      zer: 0,
      placed: null,
      arrived: [],
      bagGift: null,
      water: 0,
    };
  };

  /**
   * A server for a signed-in Shop: the catalogue, plus routes by "METHOD /path" (a function gets the body, an array
   * answers one entry per call); anything else is a 404, as a server without that part answers.
   */
  function signedInShop(routes: Record<string, unknown>, { zer = 1200 }: { zer?: number } = {}) {
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
    const calls: Array<{ method: string; path: string; search: string; body: unknown }> = [];
    const asked: Record<string, number> = {};
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        const { pathname: path, search } = new URL(url, 'http://x');
        const method = init?.method ?? 'GET';
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        calls.push({ method, path, search, body });
        const key = `${method} ${path}`;
        if (key === 'GET /me') return jsonResponse(200, { user: { id: 'u1', username: 'rojda', displayName: 'Rojda', locale: 'en' } });
        if (key === 'GET /shop') return jsonResponse(200, { items: CATALOGUE });
        if (key === 'GET /me/inventory') return jsonResponse(200, { items: [] });
        if (key === 'GET /me/wallet') return jsonResponse(200, { balances: { zer } });
        if (key === 'GET /me/gifts') return jsonResponse(200, { gifts: [], unseen: 0 });
        if (!(key in routes)) return jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });
        let answer = routes[key];
        if (Array.isArray(answer)) {
          const n = asked[key] ?? 0;
          asked[key] = n + 1;
          answer = answer[Math.min(n, answer.length - 1)];
        }
        if (typeof answer === 'function') answer = (answer as (b: unknown) => unknown)(body);
        const { status = 200, json } = answer as { status?: number; json: unknown };
        return jsonResponse(status, json);
      }),
    );
    return calls;
  }
  const ok = (json: unknown) => ({ json });
  const BIRD_GARDEN = '/app/shop?section=birdGarden';

  /** The Zêr the Shop says there are, in the chip by its title, as a screen reader hears it. */
  const balance = (): string => document.querySelector('.shop-zer .sr-only')?.textContent ?? '';

  describe('the bird', () => {
    it('shows the birds as one group of radio buttons, the one that is yours ticked and said to be yours', async () => {
      const calls = signedInShop({ 'GET /letters': ok(letters()) });
      renderApp(<Shop />, [BIRD_GARDEN]);
      expect(await screen.findByRole('heading', { name: 'Your pen pal bird' })).toBeInTheDocument();
      // Read as the window reads it, so looking at the shop never lands a letter the window has not shown.
      expect(calls.filter((c) => c.path === '/letters').map((c) => c.search)).toEqual(['?landings=1']);
      const group = screen.getByRole('radiogroup', { name: 'Choose a new bird' });
      const radios = within(group).getAllByRole('radio');
      expect(radios).toHaveLength(9);
      // The members' golden bird leads, said to be theirs alone.
      expect(radios[0]).toHaveAccessibleName('Golden pigeon');
      expect(radios[0]).toHaveAccessibleDescription('Only for Hevalo+ members');
      expect(within(group).getByRole('radio', { name: 'Pink bird, your bird now' })).toBeChecked();
      expect(within(group).getByRole('radio', { name: 'Brown bird' })).not.toBeChecked();
      // What a new one costs, against what there is, before anything is picked.
      expect(screen.getByText('A new bird costs 250 Zêr. You have 1,200 Zêr.')).toBeInTheDocument();
      expect(screen.getByText('Pink bird, your bird now', { selector: '.yours-picked span' })).toBeInTheDocument();
      // Nothing to buy until another bird is picked.
      expect(screen.queryByRole('button', { name: /Get this bird/ })).toBeNull();
      // And the way to the letters themselves.
      expect(screen.getByRole('link', { name: 'Letters' })).toHaveAttribute('href', '/app/letters');
    });

    it('locks the golden bird for anyone but a member, with nothing to buy it with', async () => {
      const calls = signedInShop({ 'GET /letters': ok(letters({ birdMember: false })) });
      renderApp(<Shop />, [BIRD_GARDEN]);
      const group = await screen.findByRole('radiogroup', { name: 'Choose a new bird' });
      await userEvent.click(within(group).getByRole('radio', { name: 'Golden pigeon' }));
      expect(screen.queryByRole('button', { name: /Get this bird|This is my bird/ })).toBeNull();
      // Not a known adult, so not shown the way to Hevalo+ either.
      expect(screen.queryByRole('link', { name: 'See Hevalo+' })).toBeNull();
      expect(calls.some((c) => c.method === 'POST' && c.path === '/letters/bird')).toBe(false);
    });

    it('gives a member the golden bird for nothing, with no question', async () => {
      const calls = signedInShop({
        'GET /letters': ok(letters({ birdMember: true, birdBefore: null })),
        'POST /letters/bird': ok(letters({ bird: 8, birdBefore: 2, birdMember: true })),
      });
      renderApp(<Shop />, [BIRD_GARDEN]);
      const group = await screen.findByRole('radiogroup', { name: 'Choose a new bird' });
      expect(within(group).getByRole('radio', { name: 'Golden pigeon' })).toHaveAccessibleDescription('Free for Hevalo+ members');
      await userEvent.click(within(group).getByRole('radio', { name: 'Golden pigeon' }));
      await userEvent.click(screen.getByRole('button', { name: 'This is my bird' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path === '/letters/bird')?.body).toEqual({ bird: 8 }));
      expect(await screen.findByRole('radio', { name: 'Golden pigeon, your bird now' })).toBeChecked();
      expect(balance()).toBe('You have 1,200 Zêr.');
    });

    it('takes the first bird for free, with no question, and posts the bird picked', async () => {
      const calls = signedInShop({
        'GET /letters': ok(letters({ birdChosen: false, bird: 1 })),
        'POST /letters/bird': ok(letters({ birdChosen: true, bird: 4 })),
      });
      renderApp(<Shop />, [BIRD_GARDEN]);
      const group = await screen.findByRole('radiogroup', { name: 'Choose your bird' });
      expect(screen.getByText('Your bird carries your letters. Your first one is free; a new one later costs 250 Zêr.')).toBeInTheDocument();
      await userEvent.click(within(group).getByRole('radio', { name: 'Brown bird' }));
      await userEvent.click(screen.getByRole('button', { name: 'This is my bird' }));
      // Free, so simply taken: no dialog, nothing spent.
      expect(screen.queryByRole('dialog')).toBeNull();
      await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path === '/letters/bird')?.body).toEqual({ bird: 4 }));
      expect(await screen.findByRole('radio', { name: 'Brown bird, your bird now' })).toBeChecked();
      expect(balance()).toBe('You have 1,200 Zêr.');
    });

    it('asks before a new bird, saying its price and the balance, and buys it only when told to', async () => {
      const calls = signedInShop({
        'GET /letters': ok(letters()),
        'POST /letters/bird': ok(letters({ bird: 4, zer: 950 })),
      });
      renderApp(<Shop />, [BIRD_GARDEN]);
      await userEvent.click(await screen.findByRole('radio', { name: 'Brown bird' }));
      await userEvent.click(screen.getByRole('button', { name: 'Get this bird · 250 Zêr' }));

      const ask = await screen.findByRole('dialog', { name: 'Buy Brown bird?' });
      expect(within(ask).getByText('250 Zêr')).toBeInTheDocument();
      expect(within(ask).getByText('You have 1,200 Zêr.')).toBeInTheDocument();
      expect(within(ask).getByText(/Every purchase is final/)).toBeInTheDocument();
      expect(calls.some((c) => c.path === '/letters/bird')).toBe(false);

      // Keeping the bird asks nothing more and buys nothing.
      await userEvent.click(within(ask).getByRole('button', { name: 'Keep my bird' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(calls.some((c) => c.path === '/letters/bird')).toBe(false);
      expect(screen.getByRole('radio', { name: 'Pink bird, your bird now' })).toBeChecked();

      await userEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      await userEvent.click(screen.getByRole('button', { name: 'Get this bird · 250 Zêr' }));
      await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Get this bird · 250 Zêr' }));
      await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path === '/letters/bird')?.body).toEqual({ bird: 4 }));
      expect(await screen.findByRole('radio', { name: 'Brown bird, your bird now' })).toBeChecked();
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      // What is left, at the top of the Shop and under the birds.
      expect(balance()).toBe('You have 950 Zêr.');
      expect(screen.getByText('A new bird costs 250 Zêr. You have 950 Zêr.')).toBeInTheDocument();
    });

    it('offers gems instead of Zêr where the server sends them, asks first, and posts the bird with the gems', async () => {
      const calls = signedInShop({
        'GET /letters': ok(letters({ gewher: 3000 })),
        'POST /letters/bird': ok(letters({ bird: 4, gewher: 500 })),
      });
      renderApp(<Shop />, [BIRD_GARDEN]);
      expect(await screen.findByText('Or 2,500 gems instead. You have 3,000 gems.')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      await userEvent.click(screen.getByRole('button', { name: 'Get this bird · 2,500 gems' }));

      const ask = await screen.findByRole('dialog', { name: 'Buy Brown bird?' });
      expect(within(ask).getByText('2,500 gems')).toBeInTheDocument();
      expect(within(ask).getByText('You have 3,000 gems.')).toBeInTheDocument();
      await userEvent.click(within(ask).getByRole('button', { name: 'Get this bird · 2,500 gems' }));
      await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path === '/letters/bird')?.body).toEqual({ bird: 4, currency: 'gewher' }));
      expect(await screen.findByRole('radio', { name: 'Brown bird, your bird now' })).toBeChecked();
      // The gems left show at the top; the Zêr are as they were.
      expect(document.querySelector('.shop-gems')).toHaveTextContent('500 gems');
      expect(balance()).toBe('You have 1,200 Zêr.');
    });

    it('says how many gems are missing, and that lessons earn them, when they are short', async () => {
      signedInShop({ 'GET /letters': ok(letters({ gewher: 100 })) });
      renderApp(<Shop />, [BIRD_GARDEN]);
      await userEvent.click(await screen.findByRole('radio', { name: 'Brown bird' }));
      const gems = screen.getByRole('button', { name: 'Get this bird · 2,500 gems' });
      expect(gems).toHaveAttribute('aria-disabled', 'true');
      expect(gems).toHaveAccessibleDescription('You need 2,400 more gems. Lessons earn them.');
      await userEvent.click(gems);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('button', { name: 'Get this bird · 250 Zêr' })).toBeEnabled();
    });

    it('says how many Zêr are missing when the balance is short, and does not offer the buy', async () => {
      const calls = signedInShop({ 'GET /letters': ok(letters({ zer: 100 })) }, { zer: 100 });
      renderApp(<Shop />, [BIRD_GARDEN]);
      await userEvent.click(await screen.findByRole('radio', { name: 'Brown bird' }));
      expect(screen.getByText('You need 150 more Zêr.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Get this bird · 250 Zêr' })).toBeDisabled();
      expect(calls.some((c) => c.path === '/letters/bird')).toBe(false);
    });

    it('reads the balance again when the Zêr were spent meanwhile, and says what is now missing', async () => {
      signedInShop({
        'GET /letters': [ok(letters()), ok(letters({ zer: 100 }))],
        'POST /letters/bird': { status: 402, json: { code: 'INSUFFICIENT_FUNDS', message: 'not enough' } },
      });
      renderApp(<Shop />, [BIRD_GARDEN]);
      await userEvent.click(await screen.findByRole('radio', { name: 'Brown bird' }));
      await userEvent.click(screen.getByRole('button', { name: 'Get this bird · 250 Zêr' }));
      const ask = await screen.findByRole('dialog', { name: 'Buy Brown bird?' });
      await userEvent.click(within(ask).getByRole('button', { name: 'Get this bird · 250 Zêr' }));
      // The dialog stays, with the balance as it now is and the gap to close.
      expect(await within(ask).findByText('You need 150 more Zêr.')).toBeInTheDocument();
      expect(within(ask).getByText('You have 100 Zêr.')).toBeInTheDocument();
      expect(within(ask).getByRole('button', { name: 'Get this bird · 250 Zêr' })).toBeDisabled();
      expect(balance()).toBe('You have 100 Zêr.');
    });

    it('has nothing to do when the bird asked for is already yours', async () => {
      signedInShop({
        'GET /letters': [ok(letters()), ok(letters({ bird: 4, zer: 700 }))],
        'POST /letters/bird': { status: 409, json: { code: 'LETTER_BIRD_SAME', message: 'this bird is already yours' } },
      });
      renderApp(<Shop />, [BIRD_GARDEN]);
      await userEvent.click(await screen.findByRole('radio', { name: 'Brown bird' }));
      await userEvent.click(screen.getByRole('button', { name: 'Get this bird · 250 Zêr' }));
      await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Get this bird · 250 Zêr' }));
      // No error to read: the dialog goes, and the bird is the one the server says is yours.
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(screen.queryByRole('alert')).toBeNull();
      expect(await screen.findByRole('radio', { name: 'Brown bird, your bird now' })).toBeChecked();
    });
  });

  describe('the garden', () => {
    it('shows the garden’s gems and the way to its seed shop', async () => {
      signedInShop({ 'GET /me/garden': ok(garden(40)) });
      renderApp(<Shop />, [BIRD_GARDEN]);
      expect(await screen.findByRole('heading', { name: 'Your garden' })).toBeInTheDocument();
      expect(await screen.findByText('Gems: 40')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Seeds' })).toHaveAttribute('href', '/app/garden?seeds=1');
      expect(screen.getByRole('link', { name: 'Garden' })).toHaveAttribute('href', '/app/garden');
    });
  });

  it('shows neither on a server that has no letters or gardens, and the catalogue as ever', async () => {
    signedInShop({});
    renderApp(<Shop />, [BIRD_GARDEN]);
    expect(await screen.findByText('Choose the bird that carries your letters, or get seeds and more for your garden.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Your pen pal bird' })).toBeNull());
    await waitFor(() => expect(screen.queryByRole('heading', { name: 'Your garden' })).toBeNull());
    expect(screen.queryByRole('alert')).toBeNull();
    await userEvent.click(await screen.findByRole('tab', { name: 'Backgrounds' }));
    expect(screen.getByText('Sunset')).toBeInTheDocument();
  });

  it('shows the bird and the garden in their place while the catalogue is still on its way', async () => {
    signedInShop({ 'GET /letters': ok(letters()) });
    const fetching = vi.mocked(fetch);
    const real = fetching.getMockImplementation()!;
    let release = (): void => undefined;
    const held = new Promise<void>((resolve) => (release = resolve));
    fetching.mockImplementation(async (url, init) => {
      if (new URL(String(url), 'http://x').pathname === '/shop') await held;
      return real(url, init);
    });
    renderApp(<Shop />, [BIRD_GARDEN]);
    expect(await screen.findByRole('radiogroup', { name: 'Choose a new bird' })).toBeInTheDocument();
    expect(screen.queryByRole('tablist', { name: 'Shop sections' })).toBeNull();
    release();
    expect(await screen.findByRole('tab', { name: 'Bird & garden' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('radiogroup', { name: 'Choose a new bird' })).toBeInTheDocument();
  });

  it('says calmly when the bird could not be read, with the way to try again', async () => {
    const calls = signedInShop({ 'GET /letters': [{ status: 500, json: { code: 'INTERNAL', message: 'down' } }, ok(letters())] });
    renderApp(<Shop />, [BIRD_GARDEN]);
    expect(await screen.findByRole('heading', { name: 'Your pen pal bird' })).toBeInTheDocument();
    await userEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('radiogroup', { name: 'Choose a new bird' })).toBeInTheDocument();
    expect(calls.filter((c) => c.path === '/letters')).toHaveLength(2);
  });
});

/** Which section opens, what is new in it, and the half of the Shop that holds what is yours. */
describe('Shop: sections, what is new, and what is yours', () => {
  const ALL_SKUS = CATALOGUE.map((item) => item.sku);
  const seenList = (): string[] => JSON.parse(localStorage.getItem('hevalo_shop_seen_v1') ?? 'null') as string[];

  it('opens the section a link names, and an old link’s kind as its section', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    const first = renderApp(<Shop />, ['/app/shop?section=tag']);
    expect(await screen.findByText('Kurdish Tag')).toBeInTheDocument();
    expect(sectionTab('Tags')).toHaveAttribute('aria-selected', 'true');
    expect(tileNames()).toEqual(['Kurdish Tag']);
    first.unmount();

    const old = renderApp(<Shop />, ['/app/shop?kind=icon&q=tea']);
    expect(await screen.findByText('Îstîkan')).toBeInTheDocument();
    expect(sectionTab('Icons')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByLabelText('Search icons')).toHaveValue('tea');
    old.unmount();

    // A section the Shop does not have opens the first one it does.
    renderApp(<Shop />, ['/app/shop?section=frame']);
    expect(await screen.findByText('Sunset')).toBeInTheDocument();
    expect(sectionTab('Backgrounds')).toHaveAttribute('aria-selected', 'true');
  });

  it('remembers the section last chosen on this device, and a link still wins over it', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    const first = renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');
    await userEvent.click(sectionTab('Tags'));
    expect(localStorage.getItem('hevalo_shop_section')).toBe('tag');
    first.unmount();

    const again = renderApp(<Shop />, ['/app/shop']);
    expect(await screen.findByText('Kurdish Tag')).toBeInTheDocument();
    expect(sectionTab('Tags')).toHaveAttribute('aria-selected', 'true');
    again.unmount();

    renderApp(<Shop />, ['/app/shop?section=icon']);
    expect(await screen.findByText('Îstîkan')).toBeInTheDocument();
    expect(sectionTab('Icons')).toHaveAttribute('aria-selected', 'true');
  });

  it('marks nothing new on a first visit, and remembers everything it had on sale', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');
    expect(document.querySelector('.shop-section-dot')).toBeNull();
    expect(screen.queryByText('New')).toBeNull();
    await waitFor(() => expect([...seenList()].sort()).toEqual([...ALL_SKUS].sort()));
  });

  it('marks a section with something new since the last visit until it is opened, and the new things in it for the whole visit', async () => {
    localStorage.setItem('hevalo_shop_seen_v1', JSON.stringify(['bg-1', 'bg-2', 'tag_kurdish']));
    vi.stubGlobal('fetch', makeFetch([]));
    const first = renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Sunset');

    // A dot on the section, said in its name; none where nothing is new.
    const icons = sectionTab('Icons, new items');
    expect(icons.querySelector('.shop-section-dot')).not.toBeNull();
    expect(sectionTab('Backgrounds').querySelector('.shop-section-dot')).toBeNull();
    expect(sectionTab('Tags').querySelector('.shop-section-dot')).toBeNull();
    expect(screen.queryByText('New')).toBeNull();

    // Inside, the new thing says so where its rarity would be for the whole visit; the section's own dot goes once opened.
    await userEvent.click(icons);
    const tea = screen.getByText('Îstîkan').closest('figure')!;
    expect(within(tea).getByText('New')).toBeInTheDocument();
    expect(sectionTab('Icons')).toHaveAttribute('aria-selected', 'true');
    expect(sectionTab('Icons').querySelector('.shop-section-dot')).toBeNull();
    await userEvent.click(sectionTab('Tags'));
    expect(sectionTab('Icons').querySelector('.shop-section-dot')).toBeNull();
    await userEvent.click(sectionTab('Icons'));
    await waitFor(() => expect(seenList()).toContain('icon-made-caydan'));
    first.unmount();

    // Seen now, so the next visit has nothing new; it opens on the section chosen last.
    renderApp(<Shop />, ['/app/shop']);
    await screen.findByText('Îstîkan');
    expect(document.querySelector('.shop-section-dot')).toBeNull();
  });

  it('shows what of a section’s kind is yours, with how many, and the way to wear it', async () => {
    const shop = makeFetch([]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.includes('/me/inventory')) {
          return jsonResponse(200, {
            items: [
              { sku: 'bg-1', name: 'Sunset', category: 'background', quantity: 1, premiumOnly: true, assetUrl: '/cosmetics/backgrounds/bg-1.webp' },
              { sku: 'ic-own', name: 'Owned Icon', category: 'icon', quantity: 1, premiumOnly: true, assetUrl: '/cosmetics/icons/o.png' },
              { sku: 'freeze', name: 'Cemed', category: 'streak_freeze', quantity: 3, premiumOnly: false, assetUrl: null },
              { sku: 'used-up', name: 'Gone', category: 'powerup', quantity: 0, premiumOnly: false, assetUrl: null },
            ],
          });
        }
        return shop(url, init);
      }),
    );
    renderApp(
      <>
        <Shop />
        <Where />
      </>,
      ['/app/shop'],
    );
    await screen.findByText('Pricey');
    // A kind nothing is on sale of is still a section while something of it is yours.
    await waitFor(() => expect(sectionNames()).toEqual(['Backgrounds', 'Icons', 'Tags', 'Gifts', 'More', 'Bird & garden']));
    // Shop | Yours sits under the section's name, and Yours is that section's.
    const sides = screen.getByRole('tablist', { name: 'Shop' });
    expect(sectionBar().compareDocumentPosition(sides) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await userEvent.click(within(sides).getByRole('tab', { name: 'Yours' }));
    expect(within(sides).getByRole('tab', { name: 'Yours' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByTestId('where').textContent).toBe('/app/shop?section=background&view=yours');
    expect(sectionTab('Backgrounds')).toHaveAttribute('aria-selected', 'true');
    const mine = screen.getByRole('tabpanel', { name: 'Yours' });
    expect(within(mine).getByText('Sunset')).toBeInTheDocument();
    expect(within(mine).queryByText('Owned Icon')).toBeNull();
    expect(within(mine).getByRole('link', { name: 'Wear on your profile' })).toHaveAttribute('href', '/app/profile/edit');

    // Another kind opens on the same side.
    await userEvent.click(sectionTab('Icons'));
    expect(screen.getByTestId('where').textContent).toBe('/app/shop?section=icon&view=yours');
    expect(within(screen.getByRole('tabpanel', { name: 'Yours' })).getByText('Owned Icon')).toBeInTheDocument();

    // Several of a thing say how many; one says nothing; none is not listed; what is not worn has no way to wear it.
    await userEvent.click(sectionTab('More'));
    const more = screen.getByRole('tabpanel', { name: 'Yours' });
    expect(within(within(more).getByText('Cemed').closest('li')!).getByText('You have 3')).toBeInTheDocument();
    expect(within(more).queryByText('Gone')).toBeNull();
    expect(within(more).queryByRole('link', { name: 'Wear on your profile' })).toBeNull();
    await userEvent.click(within(screen.getByRole('tablist', { name: 'Shop' })).getByRole('tab', { name: 'Shop' }));
    expect(screen.getByText('Nothing here yet. Check back soon.')).toBeInTheDocument();

    // The bird and garden have no side for what is yours.
    await userEvent.click(sectionTab('Bird & garden'));
    expect(screen.queryByRole('tablist', { name: 'Shop' })).toBeNull();
  });

  it('says kindly when nothing of a kind is yours yet, with the way back to the Shop', async () => {
    const shop = makeFetch([]);
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => (url.includes('/me/inventory') ? jsonResponse(200, { items: [] }) : shop(url, init))),
    );
    renderApp(
      <>
        <Shop />
        <Where />
      </>,
      ['/app/shop?section=icon&view=yours'],
    );
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
    expect(screen.getByText('What you buy, and gifts from friends, will show up here.')).toBeInTheDocument();
    expect(sectionTab('Icons')).toHaveAttribute('aria-selected', 'true');

    await userEvent.click(screen.getByRole('button', { name: 'Browse the shop' }));
    expect(screen.getByRole('tab', { name: 'Shop' })).toHaveAttribute('aria-selected', 'true');
    expect(await screen.findByText('Îstîkan')).toBeInTheDocument();
    expect(screen.getByTestId('where').textContent).toBe('/app/shop?section=icon');

    // The two sides answer the arrow keys too.
    screen.getByRole('tab', { name: 'Shop' }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Yours' })).toHaveFocus();
    expect(await screen.findByText('Nothing here yet')).toBeInTheDocument();
  });

  it('opens what is yours on the gifts when a link names no section and gifts wait, counting them on the tab and on Yours', async () => {
    const shop = makeFetch([]);
    const given = [{ id: 'g1', sku: 'gift-cay', name: 'Çay', category: 'gift', assetUrl: null, quantity: 2, from: { id: 'u2', username: 'hamo' }, createdAt: '2026-11-30T10:00:00Z', seenAt: null }];
    // Signed in, so the rail reads how many gifts are waiting.
    localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'ada' } });
        if (url.includes('/me/social')) {
          return jsonResponse(200, { you: null, friends: [], requests: [], challenges: [], groups: [], notifications: [], unread: { notifications: 0, groups: 0, requests: 0, challenges: 0, gifts: 2 } });
        }
        if (url.endsWith('/me/gifts')) return jsonResponse(200, { gifts: given, unseen: 2 });
        if (url.endsWith('/me/gifts/seen')) return jsonResponse(200, {});
        return shop(url, init);
      }),
    );
    renderApp(
      <RailProvider>
        <Shop />
        <Where />
      </RailProvider>,
      ['/app/shop?view=yours'],
    );
    expect(await screen.findByText('Gift from hamo')).toBeInTheDocument();
    expect(sectionTab('Gifts, new items')).toHaveAttribute('aria-selected', 'true');
    expect(sectionTab('Gifts, new items').querySelector('.shop-section-dot')).not.toBeNull();
    expect(screen.getByTestId('where').textContent).toBe('/app/shop?section=sticker&view=yours');
    expect(within(screen.getByRole('tab', { name: /^Yours/ })).getByText('2')).toBeInTheDocument();

    // The count belongs to the gifts: another kind’s Yours does not carry it.
    await userEvent.click(sectionTab('Icons'));
    expect(within(screen.getByRole('tab', { name: 'Yours' })).queryByText('2')).toBeNull();
    expect(screen.getByText('Owned Icon')).toBeInTheDocument();
  });

  it('points to the chats from the gifts’ side for sale when none is on sale here, where gifts are chosen', async () => {
    vi.stubGlobal('fetch', makeFetch([]));
    renderApp(<Shop />, ['/app/shop?section=sticker']);
    expect(await screen.findByRole('heading', { level: 2, name: 'Gifts' })).toBeInTheDocument();
    expect(screen.getByText('Gifts for your friends. Each one arrives in your chat with them.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Send a gift' })).toHaveAttribute('href', '/app/messages');
  });
});
