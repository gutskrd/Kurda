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
import { DEFAULT_PAPER, POTION_CAP, POTION_GEWHER, ZER_PACKS, newGarden, noTileStock, thingView, type GardenAnswer, type LettersHome } from '@kurda/shared';
import { TRANSLATIONS } from '../i18n/translations';
import { KIND_LABEL, type ShopItem } from './format';
import { breaksAWord } from './ShopCard';
import { ShopScreen } from './ShopScreen';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED, type CheckoutState } from '../checkout/checkout';
import type { StoreProduct } from '../checkout/store';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { onSound, resetSounds } from '../feedback/sounds';
import type { HapticEvent } from '../feedback/hapticPacing';
import { watchDialogs } from '../testing/dialogs';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => vi.spyOn(Alert, 'alert').mockImplementation(() => undefined));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  for (const key of ['kurda_locale_v1', 'hevalo_shop_seen_v1', 'hevalo_shop_section_v1']) localStorage.removeItem(key);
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

/** The whole card a card's label is on: its picture, price and eye sit beside the press that carries the label. */
const cardOf = (button: HTMLElement): HTMLElement => button.closest('[data-testid="shop-card"]') as HTMLElement;

/** Types into the open section's search, which says what it searches. */
const search = (label: string, text: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: text } });
/** Opens one of the Shop's sections by its tab. */
const tab = (name: string) => fireEvent.click(screen.getByRole('tab', { name }));
const chosen = (name: string): boolean => screen.getByRole('tab', { name }).getAttribute('aria-selected') === 'true';
/** The Shop, settled on its first section: the backgrounds, with no offers in these tests unless they add some. */
const settled = () => screen.findByTestId('shop-kind-background');

describe('the Shop, in sections', () => {
  it('reads the catalogue and the purse again when pulled down', async () => {
    const client = open();
    await settled();
    const count = (path: string) => client.calls.filter((c) => c.method === 'GET' && c.path === path).length;
    const before = [count('/shop'), count('/me/wallet')];
    fireEvent.click(screen.getByTestId('pull-to-refresh'));
    await waitFor(() => expect([count('/shop'), count('/me/wallet')]).toEqual([before[0]! + 1, before[1]! + 1]));
  });

  it('has a tab for each kind on sale in the shared order, the gifts always, then the bird and garden, and opens on the first', async () => {
    open();
    await settled();
    const bar = screen.getByRole('tablist', { name: 'Shop sections' });
    expect(within(bar).getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual(['Backgrounds', 'Icons', 'Tags', 'Gifts', 'More', 'Bird & garden']);
    expect(chosen('Backgrounds')).toBe(true);
    expect(chosen('Icons')).toBe(false);
    // Under the tabs, the section's name and a line on what it is, then its own search, its count and its cards.
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual(['Shop', 'Backgrounds']);
    expect(screen.getByText('Fills the banner at the top of your profile, behind your picture.')).toBeTruthy();
    expect(screen.getByLabelText('Search backgrounds')).toBeTruthy();
    expect(screen.getByText('4 items')).toBeTruthy();
    expect(rowNames()).toEqual(['Hevalo', 'Şeva Zozanan', 'Gola Şîn', 'Berbang']);
    // The server's own words never reach the screen.
    for (const raw of ['BACKGROUND', 'background', 'ICON', 'TAG', 'freeze', 'SHOP.CATEGORY.MISC']) {
      expect(screen.queryByText(raw)).toBeNull();
    }
  });

  it('switches sections with the tabs, one chosen at a time, ticking once for a new one', async () => {
    const felt: HapticEvent[] = [];
    resetHaptics();
    const stop = onHaptic((e) => felt.push(e));
    open();
    await settled();
    tab('Icons');
    expect(chosen('Icons')).toBe(true);
    expect(chosen('Backgrounds')).toBe(false);
    expect(rowNames()).toEqual(['Roj', 'Îstîkan', 'Mohra Rojê']);
    expect(screen.getByText('A small picture on the corner of your profile picture.')).toBeTruthy();
    expect(screen.getByText('3 items')).toBeTruthy();
    expect(felt.filter((e) => e === 'select')).toHaveLength(1);
    // The tab already open changes nothing, and is not felt.
    tab('Icons');
    expect(felt.filter((e) => e === 'select')).toHaveLength(1);
    tab('More');
    expect(rowNames()).toEqual(['Streak freeze']);
    expect(screen.getByText('Everything else the shop sells.')).toBeTruthy();
    stop();
  });

  it('opens on the section chosen last on this phone, and on the first where that one has gone', async () => {
    open();
    await settled();
    tab('Tags');
    await waitFor(() => expect(localStorage.getItem('hevalo_shop_section_v1')).toBe('tag'));
    cleanup();
    open();
    expect(await screen.findByTestId('shop-kind-tag')).toBeTruthy();
    expect(chosen('Tags')).toBe(true);
    cleanup();
    localStorage.setItem('hevalo_shop_section_v1', 'frame');
    open();
    expect(await settled()).toBeTruthy();
  });

  it('shows each item’s picture, shaped by its kind, and a glyph for the tag that has none', async () => {
    open();
    const lake = cardOf(await screen.findByRole('button', { name: /^Gola Şîn/ }));
    // The picture is drawn once it starts loading, an effect after the row.
    await waitFor(() => expect(lake.querySelector('img')?.getAttribute('src')).toBe('https://hevalo.app/cosmetics/covers/made-06-gola-sin.webp'));
    // A free item says so, in words.
    expect(screen.getByRole('button', { name: 'Hevalo, Hevalo violet, Free' })).toBeTruthy();
    tab('Icons');
    const glass = cardOf(screen.getByRole('button', { name: /^Îstîkan, Tea glass, 900 Zêr · ≈ €9$/ }));
    await waitFor(() => expect(glass.querySelector('img')?.getAttribute('src')).toBe('https://hevalo.app/cosmetics/small/icons/made-08-caydan.webp'));
    tab('Tags');
    const tag = within(cardOf(screen.getByRole('button', { name: /^Kurdish Tag/ }))).getByTestId('shop-card-picture');
    expect(tag.querySelector('img')).toBeNull();
    expect(tag.querySelector('svg')).not.toBeNull();
  });

  it('never calls a purse it could not read empty', async () => {
    testAuth.client = fakeClient({
      'GET /shop': ok({ items: CATALOGUE }),
      'GET /me/wallet': fail({ kind: 'network' }),
      'GET /me/inventory': ok({ items: [], refreshedItems: [] }),
      'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
    });
    renderWithProviders(<ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />);
    await settled();
    expect(screen.getByTestId('shop-purse').getAttribute('aria-label')).toBe('Zêr');
    expect(screen.getByTestId('shop-purse').textContent).toBe('Zêr');
  });

  it('shows the one currency in the purse, and lays the items out as cards three to a row', async () => {
    open();
    expect(await screen.findByLabelText('550 Zêr')).toBeTruthy();
    expect(screen.queryByLabelText(/gems/i)).toBeNull();
    const card = cardOf(await screen.findByRole('button', { name: 'Hevalo, Hevalo violet, Free' }));
    expect(getComputedStyle(card.parentElement!).flexWrap).toBe('wrap');
    expect(card.style.width || getComputedStyle(card).width).toBe('31%');
  });

  /*
   * "Free" is a price like any other, on the pill a price the purse covers wears; a card's meaning keeps to one line,
   * and the item's sheet says it in full.
   */
  it('prints Free on the price pill as any price the purse covers, and gives the meaning two lines', async () => {
    open();
    const free = cardOf(await screen.findByRole('button', { name: 'Hevalo, Hevalo violet, Free' }));
    const pill = within(free).getByRole('button', { name: 'Get Hevalo free' });
    const covered = within(cardOf(screen.getByRole('button', { name: /^Berbang,/ }))).getByRole('button', { name: 'Buy Berbang for 50 Zêr' });
    expect(getComputedStyle(within(pill).getByText('Free')).color).toBe(getComputedStyle(within(covered).getByText('50')).color);
    expect(getComputedStyle(within(free).getByText('Hevalo violet')).webkitLineClamp).toBe('2');
  });

  it('keeps a one-word name whole on one line, and lets a longer name take two', async () => {
    open();
    const word = cardOf(await screen.findByRole('button', { name: /^Berbang,/ }));
    expect(getComputedStyle(within(word).getByText('Berbang')).whiteSpace).toBe('nowrap');
    const words = cardOf(screen.getByRole('button', { name: /^Gola Şîn,/ }));
    expect(getComputedStyle(within(words).getByText('Gola Şîn')).whiteSpace).not.toBe('nowrap');
  });

  it('sets a longer name smaller only where one of its words would break on a narrow card', () => {
    expect(breaksAWord('Zeytûnên Efrînê', 75)).toBe(true);
    expect(breaksAWord('Zeytûnên Efrînê', 86)).toBe(false);
    expect(breaksAWord('Gola Şîn', 75)).toBe(false);
    // before the grid is measured nothing is known, so nothing shrinks
    expect(breaksAWord('Zeytûnên Efrînê', null)).toBe(false);
  });

  it('buys from the price on a card’s picture through the item’s sheet, and says what is missing when the purse is short', async () => {
    open(CATALOGUE, { zer: 300 });
    const lake = cardOf(await screen.findByRole('button', { name: /^Gola Şîn,/ }));
    // Short: the pill is quieter and a press says how many more are needed, without opening anything.
    fireEvent.click(within(lake).getByRole('button', { name: 'Buy Gola Şîn for 400 Zêr' }));
    expect(await within(lake).findByText('You need 100 more Zêr.')).toBeTruthy();
    expect(screen.queryByText(/Every purchase is final/)).toBeNull();
    // Covered: the pill opens the sheet, where the purchase is final and said so.
    fireEvent.click(within(cardOf(screen.getByRole('button', { name: /^Berbang,/ }))).getByRole('button', { name: 'Buy Berbang for 50 Zêr' }));
    expect(await screen.findByText(/Every purchase is final/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Buy' })).toBeTruthy();
  });

  it('shows a frame the way it will be worn: round your own picture, in its row and in its sheet', async () => {
    open([...CATALOGUE, item({ sku: 'frame-made-lale', name: 'Xeleka Laleyan', description: 'Tulip wreath', category: 'frame', price: 1400, premiumOnly: false, assetUrl: '/cosmetics/frames/made-01-lale.png' })], { zer: 2000 });
    await settled();
    tab('Frames');
    const row = await screen.findByRole('button', { name: /^Xeleka Laleyan, Tulip wreath, 1.?400 Zêr · ≈ €14$/ });
    await waitFor(() => expect([...cardOf(row).querySelectorAll('img')].map((img) => img.getAttribute('src'))).toContain('https://hevalo.app/cosmetics/small/frames/made-01-lale.webp'));
    // Your own picture inside it (here with no photo, the default avatar).
    expect(cardOf(row).querySelector('[role="img"][aria-label*="rojda"]')).not.toBeNull();
    // And again, larger, in the sheet the row opens: the frame and your picture are each on screen twice.
    fireEvent.click(row);
    expect(await screen.findByRole('button', { name: 'Hold to buy' })).toBeTruthy();
    await waitFor(() => expect(document.querySelectorAll('img[src="https://hevalo.app/cosmetics/small/frames/made-01-lale.webp"]')).toHaveLength(2));
    expect(document.querySelectorAll('[role="img"][aria-label*="rojda"]')).toHaveLength(2);
  });

  it('finds an item of the open kind by its name with the Kurdish letters left out, and by what it means', async () => {
    open();
    await settled();
    tab('Icons');
    search('Search icons', 'istikan');
    expect(rowNames()).toEqual(['Îstîkan']);
    expect(screen.getByText('1 item')).toBeTruthy();
    search('Search icons', 'tea');
    expect(rowNames()).toEqual(['Îstîkan']);
    // A search looks in its own kind only.
    search('Search icons', 'BLUE');
    expect(rowNames()).toEqual([]);

    tab('Backgrounds');
    search('Search backgrounds', 'BLUE');
    expect(rowNames()).toEqual(['Gola Şîn']);
    search('Search backgrounds', 'sin');
    expect(rowNames()).toEqual(['Gola Şîn']);
  });

  it('keeps each section’s own search while another is open', async () => {
    open();
    await settled();
    search('Search backgrounds', 'lake');
    tab('Icons');
    expect((screen.getByLabelText('Search icons') as HTMLInputElement).value).toBe('');
    expect(rowNames()).toEqual(['Roj', 'Îstîkan', 'Mohra Rojê']);
    tab('Backgrounds');
    expect((screen.getByLabelText('Search backgrounds') as HTMLInputElement).value).toBe('lake');
    expect(rowNames()).toEqual(['Gola Şîn']);
  });

  it('describes what the shop ships with in the reader’s language, and finds it by those words', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    open();
    expect(await screen.findByText('شەو لە کوێستان')).toBeTruthy();
    expect(screen.queryByText('Night on the high pastures')).toBeNull();
    tab(TRANSLATIONS.ckb[KIND_LABEL.icon]);
    fireEvent.change(screen.getByLabelText(TRANSLATIONS.ckb['shop.search.icon']), { target: { value: 'خۆر' } });
    // the sun, and the sun seal
    expect(rowNames()).toEqual(['Roj', 'Mohra Rojê']);
  });

  it('puts a kind in price order, either way, or by name, and keeps the order in the next section', async () => {
    const dialogs = watchDialogs();
    open();
    await settled();
    fireEvent.click(screen.getByRole('button', { name: 'Sort: Featured' }));
    dialogs.press(0, 'Price: low to high');
    expect(screen.getByRole('button', { name: 'Sort: Price: low to high' })).toBeTruthy();
    expect(rowNames()).toEqual(['Hevalo', 'Berbang', 'Gola Şîn', 'Şeva Zozanan']);

    fireEvent.click(screen.getByRole('button', { name: 'Sort: Price: low to high' }));
    dialogs.press(1, 'Price: high to low');
    expect(rowNames()).toEqual(['Şeva Zozanan', 'Gola Şîn', 'Berbang', 'Hevalo']);

    fireEvent.click(screen.getByRole('button', { name: 'Sort: Price: high to low' }));
    dialogs.press(2, 'Name A–Z');
    expect(rowNames()).toEqual(['Berbang', 'Gola Şîn', 'Hevalo', 'Şeva Zozanan']);

    tab('Icons');
    expect(screen.getByRole('button', { name: 'Sort: Name A–Z' })).toBeTruthy();
  });

  it('keeps what the Zêr covers', async () => {
    open(CATALOGUE, { zer: 550 });
    await settled();
    tab('Icons');
    // The order and the switch wrap rather than scroll, so the switch is never cut off at the screen's edge.
    const afford = screen.getByRole('checkbox', { name: 'What I can afford' });
    expect(getComputedStyle(afford.parentElement!).flexWrap).toBe('wrap');
    fireEvent.click(afford);
    expect(screen.getByRole('checkbox', { name: 'What I can afford' }).getAttribute('aria-checked')).toBe('true');
    // Roj at 600 and Îstîkan at 900 are beyond 550.
    expect(rowNames()).toEqual(['Mohra Rojê']);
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
    await settled();
    tab('Icons');
    fireEvent.click(await screen.findByRole('button', { name: /^Îstîkan,/ }));
    expect(screen.queryByRole('button', { name: 'Buy' })).toBeNull();
    expect(screen.getByText('Every purchase is final: once it’s yours, it stays yours and can’t be returned. Take your time if you’re not sure.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Hold to buy' }));
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(client.calls.some((c) => c.path === '/shop/purchase')).toBe(false);
  });

  it('buys a dear item at once for a screen reader, whose double tap cannot hold', async () => {
    const reader = vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    resetSounds();
    const heard: string[] = [];
    const quiet = onSound((file) => heard.push(file));
    const client = open(CATALOGUE, { zer: 2000 });
    await settled();
    tab('Icons');
    fireEvent.click(await screen.findByRole('button', { name: /^Îstîkan,/ }));
    await act(async () => undefined);
    fireEvent.click(screen.getByRole('button', { name: 'Hold to buy' }));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/shop/purchase')?.body).toMatchObject({ expectedPrice: 900 }));
    // One coin, once the server says it is theirs.
    await waitFor(() => expect(heard).toEqual(['bought']));
    quiet();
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
    await settled();
    fireEvent.click(screen.getByRole('button', { name: 'Yours' }));
    expect((await screen.findAllByTestId('shop-owned')).map((c) => c.getAttribute('aria-label'))).toEqual(['Şev']);
    expect(screen.queryByRole('button', { name: /^Return/ })).toBeNull();
    expect(screen.queryByText('Return')).toBeNull();
    expect(screen.queryByText(/return them/)).toBeNull();
    expect(client.calls.some((c) => c.path.endsWith('/return'))).toBe(false);
  });

  it('clears every filter at once, and offers it when nothing matches', async () => {
    open();
    await settled();
    tab('Icons');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
    search('Search icons', 'glass');
    expect(rowNames()).toEqual(['Îstîkan']);
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(rowNames()).toEqual(['Roj', 'Îstîkan', 'Mohra Rojê']);
    expect((screen.getByLabelText('Search icons') as HTMLInputElement).value).toBe('');
    // Still in the same section.
    expect(chosen('Icons')).toBe(true);

    search('Search icons', 'xyzzy');
    expect(screen.getByText('Nothing found')).toBeTruthy();
    expect(rowNames()).toEqual([]);
    // One way back, in the empty state.
    const clears = screen.getAllByRole('button', { name: 'Clear filters' });
    expect(clears).toHaveLength(1);
    fireEvent.click(clears[0]!);
    expect(rowNames()).toEqual(['Roj', 'Îstîkan', 'Mohra Rojê']);
  });

  it('says the shop is empty when there is nothing on sale, with no filters for nothing', async () => {
    open([]);
    expect(await screen.findByText('The shop is empty right now')).toBeTruthy();
    expect(screen.getAllByRole('tab').map((t) => t.getAttribute('aria-label'))).toEqual(['Bird & garden']);
    expect(screen.queryByLabelText(/^Search/)).toBeNull();
  });
});

/**
 * Items new to this phone since its last visit: a dot on their section's tab and a word on their cards. A first visit
 * has nothing new, and every section shown is remembered as seen.
 */
describe('what is new in the Shop', () => {
  const seen = (): string[] => JSON.parse(localStorage.getItem('hevalo_shop_seen_v1') ?? 'null') as string[];

  it('marks nothing new on a first visit, and remembers everything on sale for the next', async () => {
    open();
    await settled();
    expect(screen.queryAllByTestId(/^shop-sections-.*-dot$/)).toHaveLength(0);
    expect(screen.queryAllByTestId('shop-card-new')).toHaveLength(0);
    await waitFor(() => expect(seen()).toEqual(expect.arrayContaining(CATALOGUE.map((i) => i.sku))));
  });

  it('puts a dot on a section with something new since the last visit, said in words, and marks its cards New', async () => {
    // Seen before: everything but the icons.
    localStorage.setItem('hevalo_shop_seen_v1', JSON.stringify(CATALOGUE.filter((i) => i.category !== 'icon').map((i) => i.sku)));
    open();
    await settled();
    expect(screen.getByRole('tab', { name: 'Icons, new items' })).toBeTruthy();
    expect(screen.getByTestId('shop-sections-icon-dot')).toBeTruthy();
    expect(screen.queryAllByTestId(/^shop-sections-.*-dot$/)).toHaveLength(1);
    expect(screen.queryAllByTestId('shop-card-new')).toHaveLength(0);

    tab('Icons, new items');
    // Open, its dot goes; its cards keep their word for this visit, and are remembered as seen.
    expect(chosen('Icons')).toBe(true);
    expect(screen.queryByTestId('shop-sections-icon-dot')).toBeNull();
    expect(screen.getAllByTestId('shop-card-new')).toHaveLength(3);
    expect(screen.getByRole('button', { name: /^Roj, Sun, .*, New$/ })).toBeTruthy();
    await waitFor(() => expect(seen()).toEqual(expect.arrayContaining(['icon-made-roj', 'icon-made-caydan', 'icon-gem-sterk'])));
    // Left for another section, it has no dot to come back to.
    tab('Tags');
    expect(screen.getByRole('tab', { name: 'Icons' })).toBeTruthy();
    expect(screen.queryAllByTestId(/^shop-sections-.*-dot$/)).toHaveLength(0);
  });

  it('puts New where the Rare word goes on a card that is both', async () => {
    localStorage.setItem('hevalo_shop_seen_v1', JSON.stringify(CATALOGUE.filter((i) => i.sku !== 'bg-made-gola-sin').map((i) => i.sku)));
    open();
    // Both rare at their price; only the lake is new.
    const lake = cardOf(await screen.findByRole('button', { name: /^Gola Şîn,/ }));
    expect(within(lake).getByTestId('shop-card-new')).toBeTruthy();
    expect(within(lake).queryByText('Rare')).toBeNull();
    const night = cardOf(screen.getByRole('button', { name: /^Şeva Zozanan,/ }));
    expect(within(night).getByText('Rare')).toBeTruthy();
    expect(within(night).queryByTestId('shop-card-new')).toBeNull();
  });
});

describe('what is yours, beside the Shop', () => {
  const owned = (sku: string, name: string, category: string, quantity = 1) => ({ sku, name, category, quantity, premiumOnly: false, assetUrl: null });

  it('shows what is yours of the open kind beside it, with the way to wear it, and keeps the tabs', async () => {
    testAuth.client = fakeClient({
      'GET /shop': ok({ items: CATALOGUE }),
      'GET /me/wallet': ok({ balances: { zer: 550 } }),
      'GET /me/inventory': ok({
        items: [owned('bg-made-gola-sin', 'Gola Şîn', 'background'), owned('icon-made-roj', 'Roj', 'icon'), owned('tag_kurdish', 'Kurdish Tag', 'tag')],
        refreshedItems: [],
      }),
      'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
    });
    renderWithProviders(<ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />);
    await settled();
    fireEvent.click(screen.getByRole('button', { name: 'Yours' }));
    expect(await screen.findByTestId('shop-yours-background')).toBeTruthy();
    expect(screen.getByRole('tablist', { name: 'Shop sections' })).toBeTruthy();
    expect(screen.getAllByTestId('shop-owned').map((c) => c.getAttribute('aria-label'))).toEqual(['Gola Şîn']);
    // Another kind's tab shows what is yours of that kind.
    tab('Icons');
    expect(screen.getAllByTestId('shop-owned').map((c) => c.getAttribute('aria-label'))).toEqual(['Roj']);
    tab('Tags');
    expect(screen.getAllByTestId('shop-owned').map((c) => c.getAttribute('aria-label'))).toEqual(['Kurdish Tag']);
    fireEvent.click(screen.getByRole('button', { name: 'Wear on your profile' }));
    expect(navigation.navigate).toHaveBeenCalledWith('EditProfile');
    // The offers have no Yours side, so no switch.
    expect(screen.getByRole('button', { name: 'Shop' })).toBeTruthy();
    tab('Bird & garden');
    expect(screen.queryByRole('button', { name: 'Yours' })).toBeNull();
  });

  it('keeps the gifts sent to you on the Gifts tab’s Yours side, above your gift items, with the waiting ones counted', async () => {
    const SEEN = '2026-11-30T10:00:00Z';
    testAuth.client = fakeClient({
      'GET /shop': ok({ items: [...CATALOGUE, item({ sku: 'gift-gul', name: 'Gul', description: 'Rose', category: 'gift', price: 30, premiumOnly: false })] }),
      'GET /me/wallet': ok({ balances: { zer: 550 } }),
      'GET /me/inventory': ok({ items: [owned('bg-made-gola-sin', 'Gola Şîn', 'background'), owned('gift-gul', 'Gul', 'gift', 3)], refreshedItems: [] }),
      'GET /me/gifts': ok({
        gifts: [{ id: 'g1', sku: 'gift-cay', name: 'Çay', category: 'gift', assetUrl: null, quantity: 6, from: { id: 'u2', username: 'hamo' }, seenAt: SEEN, createdAt: SEEN }],
        unseen: 0,
      }),
      'GET /me/gifts/unseen': ok({ unseen: 2 }),
    });
    renderWithProviders(<ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />);
    await settled();
    // Gifts waiting to be opened are a dot on the Gifts tab, said in words.
    tab('Gifts, new items');
    expect(chosen('Gifts')).toBe(true);
    expect(screen.queryByTestId('shop-sections-sticker-dot')).toBeNull();
    // On that tab the switch counts them.
    fireEvent.click(await screen.findByRole('button', { name: 'Yours, 2' }));
    const yours = await screen.findByTestId('shop-yours-sticker');
    expect(await within(yours).findByText('6 × Çay')).toBeTruthy();
    expect(within(yours).getAllByTestId('shop-owned').map((c) => c.getAttribute('aria-label'))).toEqual(['3 × Gul']);
    // Gifts are not worn.
    expect(within(yours).queryByRole('button', { name: 'Wear on your profile' })).toBeNull();
    // What was sent comes before what you own.
    const sent = within(yours).getByText('6 × Çay');
    expect(sent.compareDocumentPosition(within(yours).getByTestId('shop-owned')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the Gifts tab as its Yours side alone while no gift is on sale', async () => {
    testAuth.client = fakeClient({
      'GET /shop': ok({ items: CATALOGUE }),
      'GET /me/wallet': ok({ balances: { zer: 550 } }),
      'GET /me/inventory': ok({ items: [owned('gift-gul', 'Gul', 'gift', 3)], refreshedItems: [] }),
      'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
    });
    renderWithProviders(<ShopScreen onExit={() => undefined} onEarnMore={() => undefined} />);
    await settled();
    tab('Gifts');
    expect(await screen.findByTestId('shop-yours-sticker')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Yours' })).toBeNull();
    expect(screen.queryByLabelText('Search gifts')).toBeNull();
    expect((await screen.findAllByTestId('shop-owned')).map((c) => c.getAttribute('aria-label'))).toEqual(['3 × Gul']);
  });

  it('says there is nothing yet, and leads back to the Shop', async () => {
    open();
    await settled();
    fireEvent.click(screen.getByRole('button', { name: 'Yours' }));
    expect(await screen.findByText('Nothing here yet')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Wear on your profile' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Browse the shop' }));
    expect(await settled()).toBeTruthy();
    expect(chosen('Backgrounds')).toBe(true);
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
        well: { id: 't3', drops: 4, rest: 240, readyIn: 0 },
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
  /** The bird and garden's section, once the Shop has settled. */
  const birdGarden = async () => fireEvent.click(await screen.findByRole('tab', { name: 'Bird & garden' }));

  describe('the bird', () => {
    it('shows yours in a row, and in its sheet the birds as one group, yours ticked and said to be yours', async () => {
      openOwn({ 'GET /letters?landings=1': ok(letters()) });
      await birdGarden();
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      const group = await screen.findByRole('radiogroup', { name: 'Choose a new bird' });
      const radios = within(group).getAllByRole('radio');
      expect(radios).toHaveLength(9);
      // The members' golden bird leads.
      expect(radios[0]!.getAttribute('aria-label')).toBe('Golden pigeon');
      expect(within(group).getByRole('radio', { name: 'Pink bird, your bird now' }).getAttribute('aria-checked')).toBe('true');
      expect(within(group).getByRole('radio', { name: 'Brown bird' }).getAttribute('aria-checked')).toBe('false');
      expect(screen.getByText('A new bird costs 125 Zêr. You have 550 Zêr.')).toBeTruthy();
      // The bird that is yours already cannot be bought again.
      expect(disabled('shop-bird-get')).toBe(true);
    });

    it('locks the golden bird for anyone but a member, with nothing to buy it with', async () => {
      const client = openOwn({ 'GET /letters?landings=1': ok(letters({ birdMember: false })) });
      await birdGarden();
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
      await birdGarden();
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
      await birdGarden();
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Choose your bird' }));
      expect(screen.getByText('It carries your letters. The first one is free.')).toBeTruthy();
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
      await birdGarden();
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      expect(disabled('shop-bird-get')).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'Get this bird · 125 Zêr' }));
      expect(Alert.alert).toHaveBeenCalledWith(
        'Confirm purchase',
        'Spend 125 Zêr on Brown bird? ≈ €1.25\nYou have 550 Zêr.\n\nEvery purchase is final: once it’s yours, it stays yours and can’t be returned. Take your time if you’re not sure.',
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
      await birdGarden();
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      expect(screen.getByText('You need 25 more Zêr.')).toBeTruthy();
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
      await birdGarden();
      fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' }));
      fireEvent.click(screen.getByRole('radio', { name: 'Brown bird' }));
      fireEvent.click(screen.getByRole('button', { name: 'Get this bird · 125 Zêr' }));
      (vi.mocked(Alert.alert).mock.calls[0]![2] as Array<{ onPress?: () => void }>)[1]!.onPress!();
      expect(await screen.findByText('You need 25 more Zêr.')).toBeTruthy();
      expect(disabled('shop-bird-get')).toBe(true);
    });

    it('offers a new bird for gems too, asked first, and shows the gems left at the top', async () => {
      const client = openOwn(
        { 'GET /letters?landings=1': ok(letters({ zer: 100, gewher: 3000 })), 'POST /letters/bird': ok(letters({ bird: 4, zer: 100, gewher: 500 })) },
        { zer: 100, gewher: 3000 },
      );
      await birdGarden();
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
      await birdGarden();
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
      await birdGarden();
      fireEvent.click(await screen.findByRole('button', { name: 'Your garden, Seeds and more · Gems: 40' }));
      expect(navigation.navigate).toHaveBeenCalledWith('Garden', { seeds: true });
    });
  });

  it('sells a potion for gems beside them, and shows the gems left', async () => {
    const client = openOwn({
      'GET /me/wallet': ok({ balances: { zer: 550, gewher: 100 } }),
      'GET /me/potions': ok({ potions: 1 }),
      'POST /me/potions/buy': ok({ potions: 2, gewher: 100 - POTION_GEWHER }),
    });
    await birdGarden();
    const row = await screen.findByTestId('shop-potion');
    expect(within(row).getByText('Fills your hearts again')).toBeTruthy();
    expect((await within(row).findByTestId('shop-potion-held')).getAttribute('aria-label')).toBe(`You have 1 of ${POTION_CAP}`);
    fireEvent.click(within(row).getByRole('button', { name: `Buy a potion for ${POTION_GEWHER} gems` }));
    expect(await within(row).findByText('Bought.')).toBeTruthy();
    expect(within(row).getByTestId('shop-potion-held').textContent).toBe(`2/${POTION_CAP}`);
    expect(screen.getByTestId('shop-gems').getAttribute('aria-label')).toContain(String(100 - POTION_GEWHER));
    expect(client.calls.find((c) => c.path === '/me/potions/buy')?.body).toEqual({ requestId: expect.any(String) });
  });

  it('shows neither row on a server that has no letters or gardens', async () => {
    const client = openOwn({});
    await birdGarden();
    expect(screen.getByText('The bird that carries your letters, seeds for your garden and potions for your hearts.')).toBeTruthy();
    await waitFor(() => expect(client.calls.map((c) => c.path)).toEqual(expect.arrayContaining(['/letters?landings=1', '/me/garden'])));
    expect(screen.queryByRole('button', { name: /^Your pen pal bird/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Your garden/ })).toBeNull();
  });

  it('offers to read the bird again, calmly, when it could not be read', async () => {
    const client = openOwn({ 'GET /letters?landings=1': inTurn(fail({ kind: 'server', status: 500, message: 'down' }), ok(letters())) });
    await birdGarden();
    fireEvent.click(await screen.findByRole('button', { name: 'Your pen pal bird, Try again' }));
    expect(await screen.findByRole('button', { name: 'Your pen pal bird, Pink bird' })).toBeTruthy();
    expect(client.calls.filter((c) => c.path === '/letters?landings=1')).toHaveLength(2);
  });
});

describe('a member’s box in the Shop', () => {
  const before = testAuth.user;
  afterEach(() => {
    testAuth.user = before;
  });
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
    testAuth.user = { ...before, premiumUntil: '2099-01-01T00:00:00Z' };
    const client = shop({ box: { month: '2026-11', zer: 1000, freeGifts: 3, item, grantedAt: '2026-11-01T08:00:00Z', seen: false }, freeGifts: 3 });
    // A member's Shop opens on its offers, where the box is.
    expect(await screen.findByText('Your members’ box')).toBeTruthy();
    expect(chosen('Offers')).toBe(true);
    const box = within(screen.getByTestId('members-box'));
    expect(box.getByText('1,000 Zêr')).toBeTruthy();
    expect(box.getByText('≈ €10')).toBeTruthy();
    expect(box.getByText('Bouquets of roses to give: 3 · Lale to wear')).toBeTruthy();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/me/members-box/seen')).toBe(true));
  });

  it('shows nothing about a box to anyone who is not a member', async () => {
    shop({ box: null, freeGifts: 0 });
    await settled();
    expect(screen.queryByRole('tab', { name: 'Offers' })).toBeNull();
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
    // One pill fits a card: the Zêr on the picture's edge, above the name; the gems a line at the card's foot, under it.
    const tile = cardOf(card);
    const name = within(tile).getByText('Berbang');
    const zer = within(tile).getByRole('button', { name: 'Buy Berbang for 50 Zêr' });
    const gems = within(tile).getByRole('button', { name: 'Buy Berbang for 500 gems' });
    expect(zer.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(name.compareDocumentPosition(gems) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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
    await settled();
    tab('Icons');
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
  function shopWith(api: CheckoutApi, getZer = false): void {
    testAuth.client = fakeClient({
      'GET /shop': ok({ items: CATALOGUE }),
      'GET /me/wallet': ok({ balances: { zer: 550 } }),
      'GET /me/inventory': ok({ items: [], refreshedItems: [] }),
      'GET /me/gifts': ok({ gifts: [], unseen: 0 }),
    });
    renderWithProviders(
      <CheckoutContextProvider value={api}>
        <ShopScreen onExit={() => undefined} onEarnMore={() => undefined} getZer={getZer} />
      </CheckoutContextProvider>,
    );
  }

  it('opens the Zêr packs where they can be bought here', async () => {
    shopWith(checkout({}));
    await screen.findByTestId('shop-sections');
    // Where packs are sold the Shop has offers, and opens on them.
    expect(chosen('Offers')).toBe(true);
    expect(screen.queryByTestId('zer-packs-sheet')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '550 Zêr' }));
    expect(await screen.findByTestId('zer-packs-sheet')).toBeTruthy();
  });

  it('is only a balance where no pack is offered', async () => {
    shopWith(checkout({ availability: 'off' }));
    await settled();
    expect(screen.queryByRole('button', { name: '550 Zêr' })).toBeNull();
    expect(screen.getByTestId('shop-purse')).toBeTruthy();
  });

  it('opens on the offers with the packs up when sent to get Zêr', async () => {
    localStorage.setItem('hevalo_shop_section_v1', 'icon');
    shopWith(checkout({}), true);
    expect(await screen.findByTestId('zer-packs-sheet')).toBeTruthy();
    await screen.findByTestId('shop-sections');
    expect(chosen('Offers')).toBe(true);
  });
});
