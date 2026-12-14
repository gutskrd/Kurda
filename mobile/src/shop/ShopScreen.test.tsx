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
// The pull to refresh as a button: the web's control has nothing to pull.
vi.mock('../net/usePullRefresh', () => import('../net/testing/pullRefresh'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AccessibilityInfo, Alert } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { navigation } from '../play/testing/navigation';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, fail, ok, testAuth } from '../reports/testing/auth';
import { DEFAULT_PAPER, ZER_PACKS, newGarden, noTileStock, thingView, type GardenAnswer, type LettersHome } from '@kurda/shared';
import { TRANSLATIONS } from '../i18n/translations';
import type { ShopItem } from './format';
import { ShopScreen } from './ShopScreen';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED, type CheckoutState } from '../checkout/checkout';
import type { StoreProduct } from '../checkout/store';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { watchDialogs } from '../testing/dialogs';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => vi.spyOn(Alert, 'alert').mockImplementation(() => undefined));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  localStorage.removeItem('kurda_locale_v1');
});

const item = (over: Partial<ShopItem> & Pick<ShopItem, 'sku' | 'name' | 'category'>): ShopItem => ({
  description: null,
  currency: 'zer',
  price: 500,
  isUnique: true,
  inStock: true,
  assetUrl: null,
  premiumOnly: true,
  ...over,
});

/**
 * A slice of the real catalogue (api/content/cosmetics.json) in the order GET /shop sends it, with items that were
 * once priced in another currency and now cost Zêr like the rest.
 */
const CATALOGUE: ShopItem[] = [
  item({ sku: 'bg-made-hevalo', name: 'Hevalo', description: 'Hevalo violet', category: 'background', price: 0, premiumOnly: false, assetUrl: '/cosmetics/backgrounds/made-01-hevalo.webp' }),
  item({ sku: 'bg-made-seva-zozanan', name: 'Şeva Zozanan', description: 'Night on the high pastures', category: 'background', assetUrl: '/cosmetics/backgrounds/made-02-seva-zozanan.webp' }),
  item({ sku: 'bg-made-gola-sin', name: 'Gola Şîn', description: 'Blue lake', category: 'background', price: 400, assetUrl: '/cosmetics/backgrounds/made-06-gola-sin.webp' }),
  item({ sku: 'bg-gem-dawn', name: 'Berbang', description: 'Daybreak', category: 'background', price: 50, assetUrl: '/cosmetics/backgrounds/made-09-berbang.webp' }),
  item({ sku: 'icon-made-roj', name: 'Roj', description: 'Sun', category: 'icon', price: 600, assetUrl: '/cosmetics/icons/made-02-roj.png' }),
  item({ sku: 'icon-made-caydan', name: 'Îstîkan', description: 'Tea glass', category: 'icon', price: 900, assetUrl: '/cosmetics/icons/made-08-caydan.png' }),
  item({ sku: 'icon-gem-sterk', name: 'Mohra Rojê', description: 'Sun seal', category: 'icon', price: 100, assetUrl: '/cosmetics/icons/made-07-sterk.png' }),
  item({ sku: 'tag_kurdish', name: 'Kurdish Tag', description: 'A Kurdish identity tag for your profile.', category: 'tag', premiumOnly: false }),
  item({ sku: 'streak_freeze', name: 'Streak freeze', category: 'freeze', price: 50, premiumOnly: false }),
];

function open(items: ShopItem[] = CATALOGUE, balances = { zer: 550 }) {
  // The purse after a purchase: what the purchase says is left, and what the wallet then says too.
  let spent = false;
  const client = fakeClient({
    'GET /shop': ok({ items }),
    'GET /me/wallet': () => ok({ balances: spent ? { ...balances, zer: 150 } : balances }),
    'GET /me/inventory': ok({ items: [], refreshedItems: [] }),
    'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
    'POST /shop/purchase': () => {
      spent = true;
      return ok({ purchased: true, balance: 150 });
    },
  });
  testAuth.client = client;
  renderWithProviders(<ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />);
  return client;
}

/** The names of the rows on screen, in order. */
const rowNames = (): string[] =>
  screen
    .getAllByRole('button')
    .map((b) => b.getAttribute('aria-label') ?? '')
    .filter((label) => CATALOGUE.some((i) => label.startsWith(`${i.name},`) || label === i.name))
    .map((label) => label.split(',')[0]!);

const search = (text: string) => fireEvent.change(screen.getByLabelText('Search the shop'), { target: { value: text } });

describe('the Shop, by kind', () => {
  it('reads the catalogue and the purse again when pulled down', async () => {
    const client = open();
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    const count = (path: string) => client.calls.filter((c) => c.method === 'GET' && c.path === path).length;
    const before = [count('/shop'), count('/me/wallet')];
    fireEvent.click(screen.getByTestId('pull-to-refresh'));
    await waitFor(() => expect([count('/shop'), count('/me/wallet')]).toEqual([before[0]! + 1, before[1]! + 1]));
  });

  it('files every item under its kind, in the shared order, with a translated title and a count', async () => {
    open();
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    // The screen's own title first, then a heading for each kind.
    const headings = screen.getAllByRole('heading').map((h) => h.getAttribute('aria-label') ?? h.textContent);
    expect(headings).toEqual(['Shop', 'Backgrounds, 4 items', 'Icons, 3 items', 'Tags, 1 item', 'More, 1 item']);
    // The server's own words never reach the screen.
    for (const raw of ['BACKGROUND', 'background', 'ICON', 'TAG', 'freeze', 'SHOP.CATEGORY.MISC']) {
      expect(screen.queryByText(raw)).toBeNull();
    }
    expect(screen.getByText('9 items')).toBeTruthy();
  });

  it('shows each item’s picture, shaped by its kind, and a glyph for the tag that has none', async () => {
    open();
    const glass = await screen.findByRole('button', { name: /^Îstîkan, Tea glass, 900 Zêr · ≈ €9$/ });
    // The picture is drawn once it starts loading, an effect after the row.
    await waitFor(() => expect(glass.querySelector('img')?.getAttribute('src')).toBe('https://hevalo.app/cosmetics/icons/made-08-caydan.png'));
    const lake = screen.getByRole('button', { name: /^Gola Şîn/ });
    await waitFor(() => expect(lake.querySelector('img')?.getAttribute('src')).toBe('https://hevalo.app/cosmetics/backgrounds/made-06-gola-sin.webp'));
    const tag = screen.getByRole('button', { name: /^Kurdish Tag/ });
    expect(tag.querySelector('img')).toBeNull();
    expect(tag.querySelector('svg')).not.toBeNull();
    // A free item says so, in words.
    expect(screen.getByRole('button', { name: 'Hevalo, Hevalo violet, Free' })).toBeTruthy();
  });

  /*
   * Green is for a right answer, so "Free" is a price like any other, and a card's name and meaning may take a second
   * line.
   */
  it('shows the one currency in the purse, and lays the items out as cards two to a row', async () => {
    open();
    expect(await screen.findByLabelText('550 Zêr')).toBeTruthy();
    expect(screen.queryByLabelText(/gems/i)).toBeNull();
    const card = await screen.findByRole('button', { name: 'Hevalo, Hevalo violet, Free' });
    expect(getComputedStyle(card.parentElement!).flexWrap).toBe('wrap');
    expect(card.style.width || getComputedStyle(card).width).toBe('48.5%');
  });

  it('prints Free as a price, not in green, and keeps a name and its meaning to one line each', async () => {
    open();
    // The card's label still reads them in full, as its sheet shows them.
    const free = await screen.findByRole('button', { name: 'Hevalo, Hevalo violet, Free' });
    const price = within(free).getByText('Free');
    const name = within(free).getByText('Hevalo');
    // In the ink the name is in, as an affordable price is.
    expect(getComputedStyle(price).color).toBe(getComputedStyle(name).color);
    expect(getComputedStyle(name).whiteSpace).toBe('nowrap');
    expect(getComputedStyle(within(free).getByText('Hevalo violet')).whiteSpace).toBe('nowrap');
  });

  it('shows a frame the way it will be worn: round your own picture, in its row and in its sheet', async () => {
    open([...CATALOGUE, item({ sku: 'frame-made-lale', name: 'Xeleka Laleyan', description: 'Tulip wreath', category: 'frame', price: 1400, premiumOnly: false, assetUrl: '/cosmetics/frames/made-01-lale.png' })], { zer: 2000 });
    const row = await screen.findByRole('button', { name: /^Xeleka Laleyan, Tulip wreath, 1.?400 Zêr · ≈ €14$/ });
    await waitFor(() => expect([...row.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toContain('https://hevalo.app/cosmetics/frames/made-01-lale.png'));
    // Your own picture inside it (here with no photo, the default avatar).
    expect(row.querySelector('[role="img"][aria-label*="rojda"]')).not.toBeNull();
    // And again, larger, in the sheet the row opens: the frame and your picture are each on screen twice.
    fireEvent.click(row);
    expect(await screen.findByRole('button', { name: 'Hold to buy' })).toBeTruthy();
    await waitFor(() => expect(document.querySelectorAll('img[src="https://hevalo.app/cosmetics/frames/made-01-lale.png"]')).toHaveLength(2));
    expect(document.querySelectorAll('[role="img"][aria-label*="rojda"]')).toHaveLength(2);
  });

  it('narrows to one kind with the kind control, which says how many of each there are', async () => {
    open();
    const kinds = await screen.findByRole('radiogroup', { name: 'Kinds of item' });
    const options = within(kinds).getAllByRole('radio').map((r) => r.getAttribute('aria-label'));
    expect(options).toEqual(['All, 9 items', 'Backgrounds, 4 items', 'Icons, 3 items', 'Tags, 1 item', 'More, 1 item']);

    fireEvent.click(within(kinds).getByRole('radio', { name: 'Icons, 3 items' }));
    expect(within(kinds).getByRole('radio', { name: 'Icons, 3 items' }).getAttribute('aria-checked')).toBe('true');
    expect(rowNames()).toEqual(['Roj', 'Îstîkan', 'Mohra Rojê']);
    expect(screen.getByText('3 items')).toBeTruthy();
  });

  it('finds an item by its name with the Kurdish letters left out, and by what it means', async () => {
    open();
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    search('istikan');
    expect(rowNames()).toEqual(['Îstîkan']);
    expect(screen.getByText('1 item')).toBeTruthy();
    // The counts on the kinds follow the search.
    expect(screen.getByRole('radio', { name: 'Backgrounds, 0 items' })).toBeTruthy();

    search('tea');
    expect(rowNames()).toEqual(['Îstîkan']);
    search('BLUE');
    expect(rowNames()).toEqual(['Gola Şîn']);
    search('sin');
    expect(rowNames()).toEqual(['Gola Şîn']);
  });

  it('describes what the shop ships with in the reader’s language, and finds it by those words', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    open();
    expect(await screen.findByText('شەو لە کوێستان')).toBeTruthy();
    expect(screen.queryByText('Night on the high pastures')).toBeNull();
    fireEvent.change(screen.getByLabelText(TRANSLATIONS.ckb['shop.search.label']), { target: { value: 'خۆر' } });
    // the sun, and the sun seal
    expect(rowNames()).toEqual(['Roj', 'Mohra Rojê']);
  });

  it('puts each kind in price order, either way, or by name', async () => {
    const dialogs = watchDialogs();
    open();
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    fireEvent.click(screen.getByRole('button', { name: 'Sort: Featured' }));
    dialogs.press(0, 'Price: low to high');
    expect(screen.getByRole('button', { name: 'Sort: Price: low to high' })).toBeTruthy();
    expect(rowNames()).toEqual(['Hevalo', 'Berbang', 'Gola Şîn', 'Şeva Zozanan', 'Mohra Rojê', 'Roj', 'Îstîkan', 'Kurdish Tag', 'Streak freeze']);

    fireEvent.click(screen.getByRole('button', { name: 'Sort: Price: low to high' }));
    dialogs.press(1, 'Price: high to low');
    expect(rowNames().slice(0, 4)).toEqual(['Şeva Zozanan', 'Gola Şîn', 'Berbang', 'Hevalo']);

    fireEvent.click(screen.getByRole('button', { name: 'Sort: Price: high to low' }));
    dialogs.press(2, 'Name A–Z');
    expect(rowNames().slice(0, 4)).toEqual(['Berbang', 'Gola Şîn', 'Hevalo', 'Şeva Zozanan']);
  });

  it('keeps what the Zêr covers', async () => {
    open(CATALOGUE, { zer: 550 });
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    fireEvent.click(screen.getByRole('checkbox', { name: 'What I can afford' }));
    expect(screen.getByRole('checkbox', { name: 'What I can afford' }).getAttribute('aria-checked')).toBe('true');
    // Roj at 600 and Îstîkan at 900 are beyond 550.
    expect(rowNames()).toEqual(['Hevalo', 'Şeva Zozanan', 'Gola Şîn', 'Berbang', 'Mohra Rojê', 'Kurdish Tag', 'Streak freeze']);
  });

  it('says what each price is worth in money, on the card and in its sheet', async () => {
    open();
    expect(await screen.findByRole('button', { name: /^Gola Şîn, Blue lake, 400 Zêr · ≈ €4\b/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Gola Şîn,/ }));
    expect(screen.getByText('400 Zêr · ≈ €4')).toBeTruthy();
  });

  it('offers no gift for something free, and keeps Buy and the gift for the rest', async () => {
    const client = open();
    fireEvent.click(await screen.findByRole('button', { name: /^Hevalo,/ }));
    expect(screen.getByRole('button', { name: 'Get it free' })).toBeTruthy();
    expect(screen.queryByText('Send as a gift')).toBeNull();
    // The sheet's ✕, after the dimmed page behind it.
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' }).at(-1)!);

    fireEvent.click(screen.getByRole('button', { name: /^Gola Şîn,/ }));
    expect(screen.getByText('Send as a gift')).toBeTruthy();
    expect(screen.getByText('400 Zêr · ≈ €4')).toBeTruthy();
    // Beside Buy, before anything is spent: a purchase is final.
    expect(screen.getByText('Every purchase is final: once it’s yours, it stays yours and can’t be returned. Take your time if you’re not sure.')).toBeTruthy();
    const felt: HapticEvent[] = [];
    resetHaptics();
    const stop = onHaptic((e) => felt.push(e));
    fireEvent.click(screen.getByRole('button', { name: 'Buy' }));
    await waitFor(() => expect(client.calls.some((c) => c.path === '/shop/purchase')).toBe(true));
    expect(client.calls.find((c) => c.path === '/shop/purchase')?.body).toMatchObject({ sku: 'bg-made-gola-sin', expectedPrice: 400 });
    // Buy's soft press, then the purchase felt as it lands, as one that failed would be.
    await waitFor(() => expect(felt).toEqual(['press', 'tap']));
    stop();
    // Said in the sheet it was bought from, with what is left in the purse, and no system box to dismiss.
    expect(await screen.findByTestId('shop-bought')).toBeTruthy();
    expect(screen.getByText('Gola Şîn is yours!')).toBeTruthy();
    expect(Alert.alert).not.toHaveBeenCalled();
    // The server's new balance, in the purse at the top and in the sheet.
    expect(screen.getAllByText('150').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByRole('button', { name: 'Buy' })).toBeNull();
    // One button, which closes the sheet.
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    await waitFor(() => expect(screen.queryByTestId('shop-bought')).toBeNull());
  });

  it('says why in a clear message when a purchase fails, and leaves the item to be tried again', async () => {
    const client = open();
    (client.post as unknown as { mockImplementation: (f: unknown) => void }).mockImplementation(async (path: string) =>
      path === '/shop/purchase' ? { ok: false, error: { kind: 'client', message: 'Not enough Zêr.', status: 402, code: 'INSUFFICIENT_FUNDS' } } : { ok: true, data: {} },
    );
    fireEvent.click(await screen.findByRole('button', { name: /^Gola Şîn,/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Buy' }));
    await waitFor(() => expect(Alert.alert).toHaveBeenCalledWith('The purchase didn’t go through', expect.any(String)));
    expect(screen.queryByTestId('shop-bought')).toBeNull();
    expect(screen.getByRole('button', { name: 'Buy' })).toBeTruthy();
  });

  it('tries a purchase whose answer was lost again under the same key, so it is paid once, and a new one after a refusal', async () => {
    const client = open();
    const keys: string[] = [];
    (client.post as unknown as { mockImplementation: (f: unknown) => void }).mockImplementation(async (path: string, body: { idempotencyKey: string }) => {
      if (path !== '/shop/purchase') return { ok: true, data: {} };
      keys.push(body.idempotencyKey);
      return keys.length === 1
        ? { ok: false, error: { kind: 'network', message: 'network request failed' } }
        : { ok: false, error: { kind: 'client', message: 'Not enough Zêr.', status: 402, code: 'INSUFFICIENT_FUNDS' } };
    });
    fireEvent.click(await screen.findByRole('button', { name: /^Gola Şîn,/ }));
    for (const n of [1, 2, 3]) {
      fireEvent.click(screen.getByRole('button', { name: 'Buy' }));
      await waitFor(() => expect(keys).toHaveLength(n));
    }
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it('still asks first before a dear purchase: it is held to buy, and a tap only says so', async () => {
    const client = open(CATALOGUE, { zer: 2000 });
    fireEvent.click(await screen.findByRole('button', { name: /^Îstîkan,/ }));
    expect(screen.queryByRole('button', { name: 'Buy' })).toBeNull();
    expect(screen.getByText('Every purchase is final: once it’s yours, it stays yours and can’t be returned. Take your time if you’re not sure.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hold to buy' }));
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(client.calls.some((c) => c.path === '/shop/purchase')).toBe(false);
  });

  it('buys a dear item at once for a screen reader, whose double tap cannot hold', async () => {
    const reader = vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    const client = open(CATALOGUE, { zer: 2000 });
    fireEvent.click(await screen.findByRole('button', { name: /^Îstîkan,/ }));
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Hold to buy' }));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/shop/purchase')?.body).toMatchObject({ expectedPrice: 900 }));
    reader.mockRestore();
  });

  it('says nothing about finality for a free item, which costs nothing', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: /^Hevalo,/ }));
    expect(screen.getByRole('button', { name: 'Get it free' })).toBeTruthy();
    expect(screen.queryByText(/Every purchase is final/)).toBeNull();
  });

  it('has no Return control: not for refreshed items, not for anything', async () => {
    const client = fakeClient({
      'GET /shop': ok({ items: CATALOGUE }),
      'GET /me/wallet': ok({ balances: { zer: 550 } }),
      'GET /me/inventory': ok({
        items: [{ sku: 'bg-background-01', name: 'Şev', category: 'background', quantity: 1, premiumOnly: false, assetUrl: null }],
        refreshedItems: ['bg-background-01'],
      }),
      'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
    });
    testAuth.client = client;
    renderWithProviders(<ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />);
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    expect(screen.queryByRole('button', { name: /^Return/ })).toBeNull();
    expect(screen.queryByText('Return')).toBeNull();
    expect(screen.queryByText(/return them/)).toBeNull();
    expect(client.calls.some((c) => c.path.endsWith('/return'))).toBe(false);
  });

  it('clears every filter at once, and offers it when nothing matches', async () => {
    open();
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();

    fireEvent.click(screen.getByRole('radio', { name: 'Icons, 3 items' }));
    search('glass');
    expect(rowNames()).toEqual(['Îstîkan']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(rowNames()).toHaveLength(CATALOGUE.length);
    expect((screen.getByLabelText('Search the shop') as HTMLInputElement).value).toBe('');
    expect(screen.getByRole('radio', { name: 'All, 9 items' }).getAttribute('aria-checked')).toBe('true');

    search('xyzzy');
    expect(screen.getByText('Nothing matches that')).toBeTruthy();
    expect(rowNames()).toEqual([]);
    // One way back, in the empty state.
    const clears = screen.getAllByRole('button', { name: 'Clear filters' });
    expect(clears).toHaveLength(1);
    fireEvent.click(clears[0]!);
    expect(rowNames()).toHaveLength(CATALOGUE.length);
  });

  it('says the shop is empty when there is nothing on sale, with no filters for nothing', async () => {
    open([]);
    expect(await screen.findByText('The shop is empty right now. Check back soon.')).toBeTruthy();
    expect(screen.queryByLabelText('Search the shop')).toBeNull();
  });
});

/**
 * What of yours the Shop can change, over the search: your pen pal bird and your garden, each a row opening its own place.
 */
describe('your bird and your garden, in the Shop', () => {
  /** GET /letters: a pen pal page with this bird, chosen or not, and this much Zêr. */
  const letters = (over: Partial<LettersHome> = {}): LettersHome => ({
    refusal: null,
    bird: 2,
    birdChosen: true,
    zer: 550,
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
    const now = Date.now();
    return {
      garden: {
        level: state.level,
        water: state.water,
        poured: 0,
        things: state.things.map((x) => thingView(state, x, now)),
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
  const missing = fail({ kind: 'client', status: 404, code: 'NOT_FOUND', message: 'no route' });
  /** One answer per call, the last one again after that. */
  const inTurn = (...answers: unknown[]) => {
    let n = 0;
    return () => answers[Math.min(n++, answers.length - 1)] as ReturnType<typeof ok>;
  };

  /** The Shop, with these answers for the bird and the garden (a server without either, unless given). */
  function openOwn(routes: Parameters<typeof fakeClient>[0], balances: { zer: number; gewher?: number } = { zer: 550 }) {
    const client = fakeClient({
      'GET /shop': ok({ items: CATALOGUE }),
      'GET /me/wallet': ok({ balances }),
      'GET /me/inventory': ok({ items: [], refreshedItems: [] }),
      'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
      'GET /letters?landings=1': missing,
      'GET /me/garden': missing,
      ...routes,
    });
    testAuth.client = client;
    renderWithProviders(<ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />);
    return client;
  }
  const disabled = (testID: string): boolean => screen.getByTestId(testID).getAttribute('aria-disabled') === 'true';

  describe('the bird', () => {
    it('shows yours in a row, and in its sheet the birds as one group, yours ticked and said to be yours', async () => {
      openOwn({ 'GET /letters?landings=1': ok(letters()) });
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      const group = await screen.findByRole('radiogroup', { name: 'Choose a new bird' });
      const radios = within(group).getAllByRole('radio');
      expect(radios).toHaveLength(9);
      // The members' golden bird leads.
      expect(radios[0]!.getAttribute('aria-label')).toBe('Golden pigeon');
      expect(within(group).getByRole('radio', { name: 'Pink bird, your bird now' }).getAttribute('aria-checked')).toBe('true');
      expect(within(group).getByRole('radio', { name: 'Brown bird' }).getAttribute('aria-checked')).toBe('false');
      expect(screen.getByText('A new bird costs 250 Zêr. You have 550 Zêr.')).toBeTruthy();
      // The bird that is yours already cannot be bought again.
      expect(disabled('shop-bird-get')).toBe(true);
    });

    it('locks the golden bird for anyone but a member, with nothing to buy it with', async () => {
      const client = openOwn({ 'GET /letters?landings=1': ok(letters({ birdMember: false })) });
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Golden pigeon' }));
      expect(screen.getByText('Only for Hevalo+ members')).toBeTruthy();
      expect(screen.queryByTestId('shop-bird-get')).toBeNull();
      expect(screen.queryByTestId('shop-bird-see-plus')).toBeNull();
      expect(client.calls.some((c) => c.method === 'POST' && c.path === '/letters/bird')).toBe(false);
    });

    it('gives a member the golden bird for nothing, with no question', async () => {
      const client = openOwn({
        'GET /letters?landings=1': ok(letters({ birdMember: true, birdBefore: null })),
        'POST /letters/bird': ok(letters({ bird: 8, birdBefore: 2, birdMember: true })),
      });
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Golden pigeon' }));
      expect(screen.getByText('Free for Hevalo+ members')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'This is my bird' }));
      await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path === '/letters/bird')?.body).toEqual({ bird: 8 }));
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(await screen.findByText('Golden pigeon, your bird now')).toBeTruthy();
    });

    it('takes the first bird for free, with no question, and posts the bird picked', async () => {
      const client = openOwn({ 'GET /letters?landings=1': ok(letters({ birdChosen: false, bird: 1 })), 'POST /letters/bird': ok(letters({ bird: 4 })) });
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Choose your bird' }));
      expect(screen.getByText('Your bird carries your letters. Your first one is free; a new one later costs 250 Zêr.')).toBeTruthy();
      fireEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      fireEvent.click(screen.getByRole('button', { name: 'This is my bird' }));
      await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path === '/letters/bird')?.body).toEqual({ bird: 4 }));
      // Free, so nothing was asked.
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(await screen.findByText('Brown bird, your bird now')).toBeTruthy();
      fireEvent.click(screen.getByTestId('shop-bird-done'));
      expect(await screen.findByRole('button', { name: 'Your pen pal bird, Brown bird' })).toBeTruthy();
    });

    it('asks first before a new bird, as the Shop asks before a purchase, with its price and the balance', async () => {
      const client = openOwn({ 'GET /letters?landings=1': ok(letters()), 'POST /letters/bird': ok(letters({ bird: 4, zer: 50 })) });
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      expect(disabled('shop-bird-get')).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'Get this bird · 250 Zêr' }));
      expect(Alert.alert).toHaveBeenCalledWith(
        'Confirm purchase',
        'Spend 250 Zêr on Brown bird? ≈ €2.50\nYou have 550 Zêr.\n\nEvery purchase is final: once it’s yours, it stays yours and can’t be returned. Take your time if you’re not sure.',
        expect.any(Array),
      );
      expect(client.calls.some((c) => c.path === '/letters/bird')).toBe(false);
      // Yes: it is bought, and the purse at the top is what is left.
      const buttons = vi.mocked(Alert.alert).mock.calls[0]![2] as Array<{ text: string; onPress?: () => void }>;
      expect(buttons.map((b) => b.text)).toEqual(['Cancel', 'Buy']);
      buttons[1]!.onPress!();
      await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path === '/letters/bird')?.body).toEqual({ bird: 4 }));
      expect(await screen.findByText('Brown bird, your bird now')).toBeTruthy();
      expect(screen.getAllByText('50').length).toBeGreaterThanOrEqual(1);
    });

    it('says how many Zêr are missing when the balance is short, and does not offer the buy', async () => {
      const client = openOwn({ 'GET /letters?landings=1': ok(letters({ zer: 100 })) }, { zer: 100 });
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      expect(screen.getByText('You need 150 more Zêr.')).toBeTruthy();
      expect(disabled('shop-bird-get')).toBe(true);
      fireEvent.click(screen.getByTestId('shop-bird-get'));
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(client.calls.some((c) => c.path === '/letters/bird')).toBe(false);
    });

    it('reads the balance again when the Zêr were spent meanwhile, and says what is now missing', async () => {
      // Spent on something else, elsewhere, between the Shop opening and the bird being bought.
      let spent = false;
      openOwn({
        'GET /letters?landings=1': () => ok(letters(spent ? { zer: 100 } : {})),
        'POST /letters/bird': () => {
          spent = true;
          return fail({ kind: 'client', status: 402, code: 'INSUFFICIENT_FUNDS', message: 'not enough' });
        },
      });
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      fireEvent.click(screen.getByRole('button', { name: 'Get this bird · 250 Zêr' }));
      (vi.mocked(Alert.alert).mock.calls[0]![2] as Array<{ onPress?: () => void }>)[1]!.onPress!();
      expect(await screen.findByText('You need 150 more Zêr.')).toBeTruthy();
      expect(disabled('shop-bird-get')).toBe(true);
    });

    it('offers a new bird for gems too, asked first, and shows the gems left at the top', async () => {
      const client = openOwn(
        { 'GET /letters?landings=1': ok(letters({ zer: 100, gewher: 3000 })), 'POST /letters/bird': ok(letters({ bird: 4, zer: 100, gewher: 500 })) },
        { zer: 100, gewher: 3000 },
      );
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      expect(screen.getByTestId('shop-bird-gems-lead').textContent).toBe('Or pay 2,500 gems. You have 3,000 gems.');
      fireEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      fireEvent.click(screen.getByRole('button', { name: 'Get this bird · 2,500 gems' }));
      expect(Alert.alert).toHaveBeenCalledWith(
        'Confirm purchase',
        'Spend 2,500 gems on Brown bird?\nYou have 3,000 gems.\n\nEvery purchase is final: once it’s yours, it stays yours and can’t be returned. Take your time if you’re not sure.',
        expect.any(Array),
      );
      (vi.mocked(Alert.alert).mock.calls[0]![2] as Array<{ onPress?: () => void }>)[1]!.onPress!();
      await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path === '/letters/bird')?.body).toEqual({ bird: 4, currency: 'gewher' }));
      expect(await screen.findByText('Brown bird, your bird now')).toBeTruthy();
      expect(screen.getByTestId('shop-gems').getAttribute('aria-label')).toBe('Gems: 500');
    });

    it('says how many more gems a bird needs and that learning earns them, and asks nothing', async () => {
      const client = openOwn({ 'GET /letters?landings=1': ok(letters({ zer: 100, gewher: 1000 })) }, { zer: 100 });
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      fireEvent.click(screen.getByTestId('shop-bird-gems'));
      expect(await screen.findByText('You need 1,500 more gems. Learning earns them.')).toBeTruthy();
      expect(Alert.alert).not.toHaveBeenCalled();
      expect(client.calls.some((c) => c.path === '/letters/bird')).toBe(false);
    });
  });

  describe('the garden', () => {
    it('shows the garden’s gems in a row that opens its seed shop', async () => {
      openOwn({ 'GET /me/garden': ok(garden(40)) });
      fireEvent.click(await screen.findByRole('button', { name: 'Your garden, Seeds and more · Gems: 40' }));
      expect(navigation.navigate).toHaveBeenCalledWith('Garden', { seeds: true });
    });
  });

  it('shows neither row on a server that has no letters or gardens', async () => {
    openOwn({});
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    expect(screen.queryByRole('button', { name: /^Your pen pal bird/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Your garden/ })).toBeNull();
  });

  it('offers to read the bird again, calmly, when it could not be read', async () => {
    const client = openOwn({ 'GET /letters?landings=1': inTurn(fail({ kind: 'server', status: 500, message: 'down' }), ok(letters())) });
    fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Try again' }));
    expect(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' })).toBeTruthy();
    expect(client.calls.filter((c) => c.path === '/letters?landings=1')).toHaveLength(2);
  });
});

describe('a member’s box in the Shop', () => {
  const shop = (box: unknown) => {
    const client = fakeClient({
      'GET /shop': ok({ items: CATALOGUE }),
      'GET /me/wallet': ok({ balances: { zer: 550 } }),
      'GET /me/inventory': ok({ items: [], refreshedItems: [] }),
      'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
      'GET /me/members-box': ok(box),
      'POST /me/members-box/seen': ok({ ok: true }),
    });
    testAuth.client = client;
    renderWithProviders(<ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />);
    return client;
  };

  it('shows this month’s box with what its Zêr are worth, its bouquets of roses and its item, and marks it seen', async () => {
    const item = { sku: 'icon-made-lale', name: 'Lale', category: 'icon', assetUrl: '/cosmetics/icons/made-05-lale.png' };
    const client = shop({ box: { month: '2026-11', zer: 1000, freeGifts: 3, item, grantedAt: '2026-11-01T08:00:00Z', seen: false }, freeGifts: 3 });
    expect(await screen.findByText('Your members’ box')).toBeTruthy();
    const box = within(screen.getByTestId('members-box'));
    expect(box.getByText('1,000 Zêr')).toBeTruthy();
    expect(box.getByText('≈ €10')).toBeTruthy();
    expect(box.getByText('Bouquets of roses to give: 3 · Lale to wear')).toBeTruthy();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/me/members-box/seen')).toBe(true));
  });

  it('shows nothing about a box to anyone who is not a member', async () => {
    shop({ box: null, freeGifts: 0 });
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    expect(screen.queryByTestId('members-box')).toBeNull();
    expect(screen.queryByText(/Hevalo\+/)).toBeNull();
  });
});

describe('gems in the Shop', () => {
  /** Everyday items also sold for gems, as GET /shop prices them, and a purse with a few Zêr and more gems. */
  const EVERYDAY = [
    item({ sku: 'bg-gem-dawn', name: 'Berbang', description: 'Daybreak', category: 'background', price: 50, premiumOnly: false, gewherPrice: 500 }),
    item({ sku: 'icon-gem-sterk', name: 'Mohra Rojê', description: 'Sun seal', category: 'icon', price: 100, premiumOnly: false, gewherPrice: 1000 }),
  ];
  function openWithGems() {
    let gems = 800;
    const client = fakeClient({
      'GET /shop': ok({ items: EVERYDAY }),
      'GET /me/wallet': () => ok({ balances: { zer: 20, gewher: gems } }),
      'GET /me/inventory': ok({ items: [], refreshedItems: [] }),
      'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
      'POST /shop/purchase': () => {
        gems = 300;
        return ok({ purchased: true, balance: 300 });
      },
    });
    testAuth.client = client;
    renderWithProviders(<ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />);
    return client;
  }

  it('shows the gems beside the Zêr and an everyday item’s gem price, and buys it with gems', async () => {
    const client = openWithGems();
    expect((await screen.findByTestId('shop-gems')).getAttribute('aria-label')).toBe('Gems: 800');
    const card = await screen.findByRole('button', { name: /^Berbang,/ });
    expect(card.getAttribute('aria-label')).toMatch(/, or 500 gems$/);
    fireEvent.click(card);
    expect(screen.getByTestId('shop-gem-price').textContent).toBe('or 500 gems');
    fireEvent.click(screen.getByRole('button', { name: 'Buy for 500 gems' }));
    expect(await screen.findByTestId('shop-bought')).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/shop/purchase')?.body).toEqual({ sku: 'bg-gem-dawn', idempotencyKey: expect.any(String), expectedPrice: 500, currency: 'gewher' });
    // The gems paid for it; the Zêr are as they were.
    await waitFor(() => expect(screen.getByTestId('shop-gems').getAttribute('aria-label')).toBe('Gems: 300'));
    expect(screen.getByTestId('shop-purse').getAttribute('aria-label')).toBe('20 Zêr');
  });

  it('says how many more gems an item needs and that learning earns them, and buys nothing', async () => {
    const client = openWithGems();
    fireEvent.click(await screen.findByRole('button', { name: /^Mohra Rojê,/ }));
    fireEvent.click(screen.getByTestId('shop-buy-gems'));
    expect(await screen.findByText('You need 200 more gems. Learning earns them.')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/shop/purchase')).toBe(false);
  });
});

describe('the purse in the Shop', () => {
  const packs: Record<string, StoreProduct> = Object.fromEntries(
    ZER_PACKS.map((pack) => [pack.productId, { id: pack.productId, price: '1,09 $', amount: null, currency: 'USD', kind: 'pack', intro: null, offerToken: null } satisfies StoreProduct]),
  );
  const checkout = (state: Partial<CheckoutState>): CheckoutApi => ({
    state: { ...CLOSED, availability: 'open', products: packs, ...state },
    buy: vi.fn(),
    restore: vi.fn(),
    manage: vi.fn(),
    redeemCode: vi.fn(),
    retry: vi.fn(),
    wake: vi.fn(),
    dismiss: vi.fn(),
    refreshMembership: vi.fn(),
    giftsTold: vi.fn(),
  });
  function shopWith(api: CheckoutApi): void {
    testAuth.client = fakeClient({
      'GET /shop': ok({ items: CATALOGUE }),
      'GET /me/wallet': ok({ balances: { zer: 550 } }),
      'GET /me/inventory': ok({ items: [], refreshedItems: [] }),
      'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
    });
    renderWithProviders(
      <CheckoutContextProvider value={api}>
        <ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />
      </CheckoutContextProvider>,
    );
  }

  it('opens the Zêr packs where they can be bought here', async () => {
    shopWith(checkout({}));
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    expect(screen.queryByTestId('zer-packs-sheet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '550 Zêr' }));
    expect(await screen.findByTestId('zer-packs-sheet')).toBeTruthy();
  });

  it('is only a balance where no pack is offered', async () => {
    shopWith(checkout({ availability: 'off' }));
    await screen.findByRole('heading', { name: 'Backgrounds, 4 items' });
    expect(screen.queryByRole('button', { name: '550 Zêr' })).toBeNull();
    expect(screen.getByTestId('shop-purse')).toBeTruthy();
  });
});
