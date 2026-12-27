// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
const nav = vi.hoisted(() => ({ navigate: vi.fn(), popTo: vi.fn(), goBack: vi.fn(), dispatch: vi.fn(), isFocused: () => true, addListener: () => () => undefined }));
vi.mock('@react-navigation/native', () => ({
  useNavigation: () => nav,
  StackActions: { popTo: (name: string, params?: object) => ({ type: 'POP_TO', payload: { name, params } }) },
}));
// The gift banner listens on the user's channel; here the test is the channel.
const userEvents = vi.hoisted(() => ({ handler: null as ((e: unknown) => void) | null }));
vi.mock('../realtime/useUserEvents', () => ({
  useUserEvents: (h: (e: unknown) => void) => {
    userEvents.handler = h;
  },
}));
import { useState, type ReactNode } from 'react';
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo, Animated } from 'react-native';
import {
  PLUS_UNWRAP_PARTS,
  plusGiftSvg,
  type BagEntry,
  type GiftCard,
  type GiftCatalogItem,
  type GiftUserEvent,
  type PlusGiftId,
  type PlusGiftOffer,
  type PlusMembershipView,
} from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { sameIds } from '../reports/testing/sameIds';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { onSound, resetSounds } from '../feedback/sounds';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { noteCurrentRoute } from '../navigation/currentRoute';
import { LOCALES, TRANSLATIONS, type TranslationKey } from '../i18n/translations';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED, type CheckoutState } from '../checkout/checkout';
import type { StoreProduct } from '../checkout/store';
import { BagNews } from './BagNews';
import { GiftArrivals } from './GiftArrivals';
import { GiftBubble } from './GiftBubble';
import { GiftPickerSheet, giftErrorText } from './GiftPickerSheet';
import { GiftSendAnimation, sendCaption } from './GiftSendAnimation';
import { GiftUnwrap } from './GiftUnwrap';
import { plusTimeLine } from './plusGift';

/*
 * Hevalo+ given as a gift on the phone: bought in the app store from the gift sheet by whoever may buy, given from the
 * bag to one friend in a chat, refused in plain words, sent off with the gift's moment, opened in gold, and told of in
 * the chat, the banner and the bag's news.
 */

patchReactNativeWeb();
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/**
 * The phone's Reduce Motion setting, read before a moment starts, as the app has read it long before anything is sent
 * or opened: a moment drawn before it is known would start its play and be felt.
 */
async function reduceMotion(on: boolean): Promise<void> {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(on);
  function Probe(): React.JSX.Element {
    return <span data-testid="reduce-motion">{String(useReducedMotion())}</span>;
  }
  const probe = renderWithProviders(<Probe />);
  await waitFor(() => expect(screen.getByTestId('reduce-motion').textContent).toBe(String(on)));
  probe.unmount();
}

/** The English catalogue, as the app reads it. */
const t = (key: TranslationKey, vars: Record<string, string | number> = {}): string => TRANSLATIONS.en[key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k]));

const AZAD = { userId: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null };
const GUL: GiftCatalogItem = { sku: 'gift-gul', name: 'Gul', category: 'gift', assetUrl: '/cosmetics/gifts/gul.png', price: 25, tier: 'common', alreadyOwnedBy: [], freeGiftEligible: false };
const MONTH: BagEntry = { sku: 'plus-gift-month', name: 'Hevalo+ · Mehek', assetUrl: null, count: 1 };
const YEAR: BagEntry = { sku: 'plus-gift-year', name: 'Hevalo+ · Salek', assetUrl: null, count: 1 };
const STORE_ID: Readonly<Record<PlusGiftId, string>> = { month: 'app.hevalo.gift.plus.month', year: 'app.hevalo.gift.plus.year' };

const offer = (over: Partial<PlusGiftOffer> = {}): PlusGiftOffer => ({ bag: [MONTH], hold: null, fits: ['month', 'year'], leftToday: 5, ...over });

/** The gift sheet's catalogue, with Hevalo+ in the bag where `plus` says so. */
const catalogOf = (more: { plus?: PlusGiftOffer; nudges?: boolean } = {}) =>
  ok({
    items: [GUL],
    bag: [],
    balance: { zer: 500 },
    freeGifts: 0,
    hold: null,
    limits: { maxPrice: null, left: null, confirmFrom: 2_000 },
    dayLeft: [],
    nudges: more.nudges ?? true,
    ...(more.plus ? { plus: more.plus } : {}),
  });

const SENT = ok({ batchId: 'b9', sent: ['u2'], skipped: [], balance: { zer: 500 }, freeGifts: 0, message: null, bag: [] });
const dm = (onSent = vi.fn()) => <GiftPickerSheet visible chat={{ kind: 'dm', userId: 'u2' }} friends={[{ userId: 'u2', name: 'Rojda' }]} onClose={() => undefined} onSent={onSent} />;
const sheetText = (): string => document.body.textContent ?? '';

/**
 * An open checkout for an account that may buy, the app store listing both Hevalo+ gifts, which the test moves on as the
 * store and the server would: `buy` opens the store's sheet, `land` is a gift paid for and in the bag.
 */
function storeOpen(initial: Partial<CheckoutState> = {}) {
  const product = (id: string, price: string): StoreProduct => ({ id, price, amount: null, currency: 'EUR', kind: 'gift', intro: null, offerToken: null });
  const products = { [STORE_ID.month]: product(STORE_ID.month, '€3.99'), [STORE_ID.year]: product(STORE_ID.year, '€29.99') };
  let move: (next: Partial<CheckoutState>) => void = () => undefined;
  const actions: Omit<CheckoutApi, 'state'> = {
    buy: vi.fn((id: string) => move({ status: { phase: 'buying', productId: id } })),
    restore: vi.fn(),
    manage: vi.fn(),
    dismiss: vi.fn(() => move({ status: { phase: 'idle' } })),
    refreshMembership: vi.fn(),
    retry: vi.fn(),
    redeemCode: vi.fn(),
    wake: vi.fn(),
    giftsTold: vi.fn(() => move({ giftsLanded: [] })),
  };
  function Checkout({ children }: { children: ReactNode }): React.JSX.Element {
    const [state, setState] = useState<CheckoutState>({ ...CLOSED, availability: 'open', products, ...initial });
    move = (next) => setState((now) => ({ ...now, ...next }));
    return <CheckoutContextProvider value={{ ...actions, state }}>{children}</CheckoutContextProvider>;
  }
  const go = (next: Partial<CheckoutState>): void => act(() => move(next));
  const land = (gift: PlusGiftId, bag: BagEntry[]): void =>
    go({ status: { phase: 'done', productId: STORE_ID[gift], answer: { kind: 'plus_gift', gift, duplicate: false, bag } }, giftsLanded: [gift] });
  return { actions, Checkout, go, land };
}

describe('Hevalo+ in the gift sheet', () => {
  it('comes first, from the bag, to one friend, saying how long it is and that it starts now or after their own plan', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': catalogOf({ plus: offer() }), 'POST /gifts': SENT });
    testAuth.client = client;
    const onSent = vi.fn();
    renderWithProviders(dm(onSent));
    const month = await screen.findByRole('radio', { name: 'Hevalo+ · Mehek, Hevalo+ for a month, 1 in your bag' });
    const headings = screen.getAllByRole('heading').map((h) => h.textContent);
    expect(headings.indexOf('Hevalo+')).toBeGreaterThan(-1);
    expect(headings.indexOf('Hevalo+')).toBeLessThan(headings.indexOf('Your bag'));
    // its picture is drawn until the server sends one
    expect(screen.getByTestId('gift-plus-month').querySelector('svg')?.getAttribute('data-markup')).toBe(sameIds(plusGiftSvg({ term: 'month', size: 68, title: '' })));
    // a year is not in the bag, and nothing here sells one
    expect(screen.queryByTestId('gift-plus-year')).toBeNull();
    expect(sheetText()).not.toMatch(/Buy for|€3\.99|€29\.99/);

    fireEvent.click(month);
    expect(screen.getByTestId('gift-chosen').textContent).toBe('Hevalo+ · Mehek for Rojda');
    expect(screen.getByTestId('gift-plus-foot').textContent).toBe('A month of Hevalo+. It starts now, or when their own plan stops.');
    expect(screen.queryByTestId('gift-quantity')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Send Hevalo+ · Mehek' }));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    const body = client.calls.find((c) => c.path === '/gifts')?.body as Record<string, unknown>;
    expect(body).toMatchObject({ sku: 'plus-gift-month', fromBag: true, toUserIds: ['u2'], chat: { kind: 'dm', userId: 'u2' } });
    // paid for in the app store, so no price in Zêr holds it, and one at a time
    expect(body.expectedPrice).toBeUndefined();
    expect(body.quantity).toBeUndefined();
    expect(onSent.mock.calls[0]![1]).toMatchObject({ sku: 'plus-gift-month', tier: 'legendary' });
  });

  it('lets a buyer buy one there at the app store’s price, then has it ready in the bag, sent only with one more tap', async () => {
    let catalogs = 0;
    const client = fakeClient({
      'GET /gifts/catalog?to=u2': () => (++catalogs === 1 ? catalogOf() : catalogOf({ plus: offer({ bag: [YEAR] }) })),
      'POST /gifts': SENT,
    });
    testAuth.client = client;
    const store = storeOpen();
    const onSent = vi.fn();
    renderWithProviders(<store.Checkout>{dm(onSent)}</store.Checkout>);
    const year = await screen.findByRole('radio', { name: 'Hevalo+ · Salek, Hevalo+ for a year, €29.99' });
    expect(screen.getByRole('radio', { name: 'Hevalo+ · Mehek, Hevalo+ for a month, €3.99' })).toBeTruthy();
    fireEvent.click(year);
    expect(screen.getByTestId('gift-plus-foot').textContent).toBe('A year of Hevalo+. It starts now, or when their own plan stops.');

    // Send buys it, the app store's own sheet over this one
    fireEvent.click(screen.getByRole('button', { name: 'Buy for €29.99' }));
    expect(store.actions.buy).toHaveBeenCalledWith(STORE_ID.year);
    store.go({ status: { phase: 'confirming', productId: STORE_ID.year } });
    expect(await screen.findByText('Checking your purchase…')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/gifts')).toBe(false);

    store.land('year', [YEAR]);
    expect(await screen.findByText('Hevalo+ · Salek is in your gift bag')).toBeTruthy();
    expect(store.actions.dismiss).toHaveBeenCalled();
    expect(store.actions.giftsTold).toHaveBeenCalled();
    const send = await screen.findByRole('button', { name: 'Send Hevalo+ · Salek' });
    expect(send.getAttribute('aria-disabled')).not.toBe('true');
    await waitFor(() => expect(catalogs).toBe(2));
    expect(screen.getByRole('radio', { name: 'Hevalo+ · Salek, Hevalo+ for a year, 1 in your bag' })).toBeTruthy();
    // never sent by itself
    expect(client.calls.some((c) => c.path === '/gifts')).toBe(false);
    fireEvent.click(send);
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(client.calls.find((c) => c.path === '/gifts')?.body).toMatchObject({ sku: 'plus-gift-year', fromBag: true, toUserIds: ['u2'] });
  });

  it('lets the purchase go when the store’s sheet is closed, and says what went wrong with the way to try again', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': catalogOf() });
    const store = storeOpen();
    renderWithProviders(<store.Checkout>{dm()}</store.Checkout>);
    fireEvent.click(await screen.findByRole('radio', { name: /^Hevalo\+ · Mehek/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Buy for €3.99' }));
    store.go({ status: { phase: 'idle' } });
    expect(screen.queryByTestId('checkout-note')).toBeNull();
    expect(screen.getByRole('button', { name: 'Buy for €3.99' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Buy for €3.99' }));
    store.go({ status: { phase: 'failed', productId: STORE_ID.month, why: 'store' } });
    expect(await screen.findByText('The purchase didn’t go through. Please try again in a moment.')).toBeTruthy();
    fireEvent.click(screen.getByTestId('checkout-retry'));
    expect(store.actions.retry).toHaveBeenCalled();
  });

  it('shows nothing to buy to anyone else: no checkout, or a server that does not call them a known adult', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': catalogOf() });
    const first = renderWithProviders(dm());
    expect(await screen.findByRole('radio', { name: /^Gul/ })).toBeTruthy();
    expect(screen.queryByTestId('gift-plus')).toBeNull();
    expect(sheetText()).not.toMatch(/Hevalo\+|Buy for/);
    first.unmount();

    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': catalogOf({ nudges: false }) });
    const store = storeOpen();
    renderWithProviders(<store.Checkout>{dm()}</store.Checkout>);
    expect(await screen.findByRole('radio', { name: /^Gul/ })).toBeTruthy();
    expect(screen.queryByTestId('gift-plus')).toBeNull();
    expect(sheetText()).not.toMatch(/Hevalo\+|Buy for|€3\.99|€29\.99/);
  });

  it.each([
    ['not_allowed', 'Hevalo+ can’t be given to Rojda.'],
    ['full', 'Rojda already has as much Hevalo+ waiting as can be given.'],
    ['day_limit', 'That’s all the Hevalo+ that can be given today. More can go tomorrow.'],
  ] as const)('says calmly why it cannot go when the server holds it (%s), and it cannot be chosen', async (hold, words) => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': catalogOf({ plus: offer({ hold, fits: [] }) }) });
    renderWithProviders(dm());
    const month = await screen.findByRole('radio', { name: `Hevalo+ · Mehek, Hevalo+ for a month, 1 in your bag, ${words}` });
    expect(month.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText(words)).toBeTruthy();
    // blaming nobody, and never saying how old a friend is
    expect(sheetText()).not.toMatch(/\bage\b|\b18\b|child|minor|young|parent/i);
  });

  it('holds a length that does not fit while a shorter one still can go', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': catalogOf({ plus: offer({ bag: [MONTH, YEAR], fits: ['month'] }) }) });
    renderWithProviders(dm());
    expect(await screen.findByText('This is more Hevalo+ than Rojda can be given right now.')).toBeTruthy();
    expect(screen.getByTestId('gift-plus-year').getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByTestId('gift-plus-month').getAttribute('aria-disabled')).not.toBe('true');
  });

  it('goes to one friend at a time, which it says in a group of several and never offers onto a post', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2,u3': catalogOf({ plus: offer({ hold: 'one_person', fits: [] }) }) });
    const first = renderWithProviders(
      <GiftPickerSheet visible chat={{ kind: 'group', groupId: 'g1' }} friends={[{ userId: 'u2', name: 'Rojda' }, { userId: 'u3', name: 'Azad' }]} onClose={() => undefined} onSent={() => undefined} />,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'All my friends here' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('Hevalo+ goes to one friend at a time, in a chat.')).toBeTruthy();
    first.unmount();

    testAuth.client = fakeClient({ 'GET /gifts/catalog?post=library%3Ap1': catalogOf({ plus: offer({ hold: 'one_person', fits: [] }) }) });
    localStorage.setItem('hevalo_gift_hello_v1', '1');
    renderWithProviders(<GiftPickerSheet visible post={{ type: 'library', id: 'p1' }} friends={[{ userId: 'u2', name: 'Rojda' }]} onClose={() => undefined} onSent={() => undefined} />);
    expect(await screen.findByRole('radio', { name: /^Gul/ })).toBeTruthy();
    expect(screen.queryByTestId('gift-plus')).toBeNull();
  });

  it('says why a send was refused in the same plain words, and reads the sheet again', async () => {
    let catalogs = 0;
    testAuth.client = fakeClient({
      'GET /gifts/catalog?to=u2': () => {
        catalogs += 1;
        return catalogOf({ plus: offer() });
      },
      'POST /gifts': fail({ code: 'PLUS_GIFT_DAY_LIMIT', status: 429, details: { max: 5 } }),
    });
    renderWithProviders(dm());
    fireEvent.click(await screen.findByRole('radio', { name: /^Hevalo\+ · Mehek/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Send Hevalo+ · Mehek' }));
    expect(await screen.findByText('That’s all the Hevalo+ that can be given today. More can go tomorrow.')).toBeTruthy();
    await waitFor(() => expect(catalogs).toBe(2));
  });

  it.each([
    ['PLUS_GIFT_NOT_ALLOWED', 'Hevalo+ can’t be given to Rojda.'],
    ['PLUS_GIFT_FULL', 'Rojda already has as much Hevalo+ waiting as can be given.'],
    ['PLUS_GIFT_DAY_LIMIT', 'That’s all the Hevalo+ that can be given today. More can go tomorrow.'],
    ['PLUS_GIFT_FROM_BAG', 'Hevalo+ is given from your gift bag.'],
  ])('words the refusal %s without blaming anyone or saying how old they are', (code, words) => {
    expect(giftErrorText({ kind: 'client', message: 'refused', status: 409, code }, t, 'Rojda')).toBe(words);
    expect(words).not.toMatch(/\bage\b|\b18\b|child|minor|young|parent|you can’t/i);
  });
});

describe('the send moment', () => {
  // React-native-web plays every animation out at once here, so the moment's own clock is what ends it.
  beforeEach(() => reduceMotion(false));

  it('drops the box over the gift, ties it and sends it off with its trail under “On its way to Rojda”, felt as it lands and as it goes', async () => {
    resetHaptics();
    const felt: string[] = [];
    const heard: string[] = [];
    const quiet = [onHaptic((e) => felt.push(e)), onSound((file) => heard.push(file))];
    const onDone = vi.fn();
    try {
      renderWithProviders(<GiftSendAnimation tier="rare" item={{ sku: 'gift-gul', assetUrl: '/cosmetics/gifts/gul.png' }} caption="On its way to Rojda" onDone={onDone} />);
      expect(screen.getByTestId('gift-send-caption').textContent).toBe('On its way to Rojda');
      expect(screen.getByTestId('gift-send-box-send')).toBeTruthy();
      expect(screen.getAllByTestId('gift-send-trail')).toHaveLength(6);
      expect(onDone).not.toHaveBeenCalled();
      await waitFor(() => expect(felt).toEqual(['tap', 'select']), { timeout: 2000 });
      await waitFor(() => expect(onDone).toHaveBeenCalledOnce(), { timeout: 2000 });
      expect(heard).toEqual(['gift-away']);
    } finally {
      quiet.forEach((stop) => stop());
    }
  });

  it('ends at once on a tap', async () => {
    const onDone = vi.fn();
    renderWithProviders(<GiftSendAnimation tier="common" item={{ sku: 'gift-gul', assetUrl: '/cosmetics/gifts/gul.png' }} caption="On its way to Rojda" onDone={onDone} />);
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('gift-sent-skip'));
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('shows Hevalo+ as its medallion while the server sends no picture of it', async () => {
    renderWithProviders(<GiftSendAnimation tier="legendary" item={{ sku: 'plus-gift-year', assetUrl: null }} caption="On its way to Rojda" onDone={() => undefined} />);
    const drawn = () => [...screen.getByTestId('gift-sent').querySelectorAll('svg')].map((s) => s.getAttribute('data-markup'));
    await waitFor(() => expect(drawn()).toContain(sameIds(plusGiftSvg({ term: 'year', size: 96, title: '' }))));
  });

  it('shows the box tied and still with its line under Reduce Motion, and fades', async () => {
    await reduceMotion(true);
    resetHaptics();
    const felt: string[] = [];
    const off = onHaptic((e) => felt.push(e));
    const onDone = vi.fn();
    try {
      renderWithProviders(<GiftSendAnimation tier="common" item={{ sku: 'gift-gul', assetUrl: '/cosmetics/gifts/gul.png' }} caption="On its way to Rojda" onDone={onDone} />);
      await waitFor(() => expect(screen.queryByTestId('gift-send-box-send')).toBeNull());
      expect(screen.getByTestId('gift-send-box')).toBeTruthy();
      expect(screen.queryAllByTestId('gift-send-trail')).toHaveLength(0);
      expect(screen.getByText('On its way to Rojda')).toBeTruthy();
      await waitFor(() => expect(onDone).toHaveBeenCalledOnce(), { timeout: 2000 });
      expect(felt).toEqual(['tap']);
    } finally {
      off();
    }
  });


  it('says where it is going in every language, the Kurdish ones as written, and names two or three friends', () => {
    expect(TRANSLATIONS.en['gift.onItsWay']).toBe('On its way to {name}');
    expect(TRANSLATIONS.ku['gift.onItsWay']).toBe('Ber bi {name} ve diçe');
    expect(TRANSLATIONS.ckb['gift.onItsWay']).toBe('بەڕێوەیە بۆ {name}');
    for (const locale of LOCALES) expect(TRANSLATIONS[locale]['gift.onItsWay']).toContain('{name}');
    expect(sendCaption(['Rojda'], t, 'en')).toBe('On its way to Rojda');
    expect(sendCaption(['Rojda', 'Azad'], t, 'en')).toBe('On its way to Rojda and Azad');
    expect(sendCaption(['Rojda', 'Azad', 'Berfîn', 'Zana'], t, 'en')).toBe('Gift sent to 4 friends');
  });
});

describe('Hevalo+ opened', () => {
  const plusCard = (over: Partial<GiftCard> = {}): GiftCard => ({
    batchId: 'b1',
    sku: 'plus-gift-month',
    name: 'Hevalo+ · Mehek',
    category: 'plus_gift',
    assetUrl: null,
    tier: 'legendary',
    recipients: [{ name: null, avatarUrl: null, isMe: true, opened: false }],
    from: AZAD,
    myGiftId: 'g1',
    myOpened: false,
    equippable: null,
    plus: 'month',
    ...over,
  });
  const mine = (state: 'banked' | 'waiting' | 'running'): PlusMembershipView => ({
    member: true,
    until: '2027-06-01T00:00:00.000Z',
    via: 'store',
    subscription: null,
    gifts: {
      bankedDays: state === 'banked' ? 30 : 0,
      runningUntil: state === 'banked' ? null : '2027-07-01T00:00:00.000Z',
      gifts: [{ giftId: 'g1', gift: 'month', days: 30, from: AZAD, givenAt: '2026-12-02T10:00:00.000Z', state, startsAt: null, endsAt: null, daysLeft: 30 }],
    },
  });
  const unwrap = (onThanks = vi.fn(async () => null)) =>
    renderWithProviders(<GiftUnwrap target={{ giftId: 'g1', card: plusCard(), fromName: 'Azad' }} onClose={() => undefined} onOpened={() => undefined} onThanks={onThanks} />);

  beforeEach(async () => {
    await reduceMotion(false);
    // the light's turn and the words' fade are held where they start; the gold play runs on its own clock
    vi.spyOn(Animated, 'timing').mockImplementation(() => ({ start: () => undefined, stop: () => undefined, reset: () => undefined }) as unknown as Animated.CompositeAnimation);
    testAuth.client = fakeClient({ 'POST /gifts/g1/open': ok({ card: plusCard({ myOpened: true }), equippable: null }), 'GET /me/plus': ok(mine('banked')) });
  });

  it('opens in gold, felt as the seal is pressed, as the light breaks and as it lands beside your name, then says how long and when', async () => {
    resetHaptics();
    const felt: string[] = [];
    const off = onHaptic((e) => felt.push(e));
    const onThanks = vi.fn(async () => null);
    try {
      unwrap(onThanks);
      expect(screen.getByText('Gift from Azad')).toBeTruthy();
      expect(screen.getByTestId('plus-unwrap-month')).toBeTruthy();
      for (const part of PLUS_UNWRAP_PARTS) expect(screen.getByTestId(`plus-unwrap-${part}`)).toBeTruthy();
      expect(screen.queryByTestId('gift-box')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Say thanks' })).toBeNull();
      await waitFor(() => expect(felt).toEqual(['tap', 'correct', 'celebrate']), { timeout: 3000 });
      expect(screen.getByTestId('plus-unwrap-name').textContent).toBe('rojda');
      expect(screen.getByText('Hevalo+ for a month')).toBeTruthy();
      expect(await screen.findByText('It starts when your own plan stops.')).toBeTruthy();
      // their own membership moved, so what the app knows of it is read again
      expect(testAuth.refreshUser).toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Say thanks' }));
      expect(onThanks).toHaveBeenCalled();
    } finally {
      off();
    }
  });

  it('puts the seal beside the name at once on a tap, celebrated then and only then', async () => {
    resetHaptics();
    resetSounds();
    const felt: string[] = [];
    const heard: string[] = [];
    const off = onHaptic((e) => felt.push(e));
    const offSound = onSound((f) => heard.push(f));
    try {
      unwrap();
      fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
      expect(screen.getByRole('button', { name: 'Say thanks' })).toBeTruthy();
      expect(screen.getByTestId('plus-unwrap-name').textContent).toBe('rojda');
      // Skip's soft press, then the seal, once.
      expect(felt).toEqual(['press', 'celebrate']);
      expect(heard).toEqual(['reward']);
      await new Promise((r) => setTimeout(r, 2_100));
      expect(felt).toEqual(['press', 'celebrate']);
      expect(heard).toEqual(['reward']);
    } finally {
      off();
      offSound();
    }
  });

  it('shows the open card and the settled seal under Reduce Motion, still felt and heard as it settles', async () => {
    await reduceMotion(true);
    resetHaptics();
    resetSounds();
    const felt: string[] = [];
    const heard: string[] = [];
    const off = onHaptic((e) => felt.push(e));
    const offSound = onSound((f) => heard.push(f));
    try {
      unwrap();
      expect(await screen.findByRole('button', { name: 'Say thanks' }, { timeout: 2_000 })).toBeTruthy();
      expect(felt).toEqual(['celebrate']);
      expect(heard).toEqual(['reward']);
    } finally {
      off();
      offSound();
    }
  });

  it('says when gifted time runs: now until a day, after the Hevalo+ you have, or once your own plan stops', () => {
    expect(plusTimeLine({ state: 'banked', endsAt: null }, t, 'en')).toBe('It starts when your own plan stops.');
    expect(plusTimeLine({ state: 'waiting', endsAt: '2027-07-01T00:00:00.000Z' }, t, 'en')).toBe('It starts when your current Hevalo+ ends.');
    expect(plusTimeLine({ state: 'running', endsAt: '2027-07-01T12:00:00.000Z' }, t, 'en')).toMatch(/^It’s yours now, until .*July.*\.$/);
    expect(plusTimeLine({ state: 'running', endsAt: null }, t, 'en')).toBe('It has started.');
  });
});

describe('Hevalo+ told of', () => {
  const plusCard = (over: Partial<GiftCard> = {}): GiftCard => ({
    batchId: 'b1',
    sku: 'plus-gift-year',
    name: 'Hevalo+ · Salek',
    category: 'plus_gift',
    assetUrl: null,
    tier: 'legendary',
    recipients: [{ name: 'Rojda', avatarUrl: null, isMe: false, opened: false }],
    from: AZAD,
    myGiftId: null,
    myOpened: false,
    equippable: null,
    plus: 'year',
    ...over,
  });

  it('shows its medallion and its length in the chat, to its recipient and its giver', () => {
    const { rerender } = renderWithProviders(
      <GiftBubble card={plusCard({ myGiftId: 'g1', myOpened: true, recipients: [{ name: null, avatarUrl: null, isMe: true, opened: true }] })} mine={false} senderName="azad" onOpen={() => undefined} />,
    );
    expect(screen.getByText('Hevalo+ for a year')).toBeTruthy();
    expect(screen.getByText('Gift from Azad')).toBeTruthy();
    expect(screen.getByTestId('gift-thumb').querySelector('svg')?.getAttribute('data-markup')).toBe(sameIds(plusGiftSvg({ term: 'year', size: 60, title: '' })));
    rerender(<GiftBubble card={plusCard()} mine senderName="me" onOpen={() => undefined} />);
    expect(screen.getByText('Hevalo+ for a year')).toBeTruthy();
    expect(screen.getByText('For Rojda')).toBeTruthy();
    expect(screen.queryByText(/€|Zêr/)).toBeNull();
  });

  it('says in its banner who gave it and how long it is, with its medallion', () => {
    testAuth.client = fakeClient({ 'GET /me/gifts/unseen': ok({ unseen: 1 }) });
    renderWithProviders(<GiftArrivals />);
    const event: GiftUserEvent = {
      type: 'gift_received',
      giftId: 'g7',
      batchId: 'b7',
      from: { name: 'Azad', avatarUrl: null },
      card: plusCard({ sku: 'plus-gift-month', plus: 'month', myGiftId: 'g7' }),
      chat: { kind: 'dm', userId: 'u-azad' },
      plus: { gift: 'month', days: 30, state: 'running', startsAt: '2026-12-02T10:00:00.000Z', endsAt: '2027-01-01T10:00:00.000Z' },
    };
    act(() => userEvents.handler?.(event));
    expect(screen.getByText('Azad gave you a month of Hevalo+')).toBeTruthy();
    expect(screen.getByTestId('gift-banner-plus')).toBeTruthy();
  });

  describe('in the bag’s news', () => {
    beforeEach(() => {
      nav.dispatch.mockClear();
      noteCurrentRoute({ name: 'Learn' });
      vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
      vi.spyOn(Animated, 'timing').mockImplementation(
        () => ({ start: (done?: Animated.EndCallback) => done?.({ finished: true }), stop: () => undefined, reset: () => undefined }) as unknown as Animated.CompositeAnimation,
      );
    });
    afterEach(() => noteCurrentRoute(undefined));

    it('says a bought one is in the bag, asks to give it to a friend, and goes to choose one', async () => {
      testAuth.client = fakeClient({ 'GET /gifts/bag': ok({ items: [], arrivals: [] }) });
      const store = storeOpen({ giftsLanded: ['year'] });
      renderWithProviders(
        <store.Checkout>
          <BagNews />
        </store.Checkout>,
      );
      expect(await screen.findByText((_, el) => el?.textContent === 'Hevalo+ · Salek is in your gift bag' && el.children.length > 0)).toBeTruthy();
      expect(screen.getByText('Give it to a friend')).toBeTruthy();
      expect(screen.getByTestId('bag-news-plus')).toBeTruthy();
      expect(screen.queryByText(/€|Zêr/)).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Give' }));
      expect(store.actions.giftsTold).toHaveBeenCalled();
      expect(nav.dispatch).toHaveBeenCalledWith({ type: 'POP_TO', payload: { name: 'Tabs', params: { screen: 'Messages' } } });
      await waitFor(() => expect(screen.queryByTestId('bag-news')).toBeNull());
    });
  });
});
