// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
const navigate = vi.fn();
const popTo = vi.fn();
// A screen's focus as a stack tells it: 'focus' and 'blur' listeners, and whether it is in front now.
const focus = vi.hoisted(() => ({ listeners: new Map<string, Set<() => void>>(), focused: true }));
const nav = { navigate, popTo, goBack: vi.fn(), isFocused: () => focus.focused, addListener: (type: string, cb: () => void) => {
  const set = focus.listeners.get(type) ?? new Set();
  set.add(cb);
  focus.listeners.set(type, set);
  return () => set.delete(cb);
} };
vi.mock('@react-navigation/native', () => ({ useNavigation: () => nav }));
// The gift banner listens on the user's channel; here the test is the channel.
const userEvents: { handler: ((e: unknown) => void) | null } = { handler: null };
vi.mock('../realtime/useUserEvents', () => ({
  useUserEvents: (h: (e: unknown) => void) => {
    userEvents.handler = h;
  },
}));
import { useState, type ReactNode } from 'react';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { AccessibilityInfo, Animated } from 'react-native';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import {
  GIFT_BOX_COLOURS,
  GIFT_BOX_EXIT_MS,
  GIFT_BOX_SHUT,
  GIFT_UNWRAP_MS,
  ZER_PACKS,
  type GiftCard,
  type GiftCatalogItem,
  type GiftChatRef,
  type GiftUserEvent,
} from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fadeOut } from '../testing/sheets';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { GiftBubble } from './GiftBubble';
import { GiftPickerSheet } from './GiftPickerSheet';
import { GiftUnwrap } from './GiftUnwrap';
import { GiftArrivals } from './GiftArrivals';
import { GiftBox } from './art';
import { useOpenChat } from '../chat/openChat';
import { CheckoutContextProvider, type CheckoutApi } from '../checkout/CheckoutProvider';
import { CLOSED, type CheckoutState } from '../checkout/checkout';
import type { StoreProduct } from '../checkout/store';

patchReactNativeWeb();

beforeEach(() => {
  localStorage.clear();
  navigate.mockReset();
  popTo.mockReset();
  focus.listeners.clear();
  focus.focused = true;
});
afterEach(cleanup);

const card = (over: Partial<GiftCard> = {}): GiftCard => ({
  batchId: 'b1',
  sku: 'bg_newroz',
  name: 'Newroz fire',
  category: 'background',
  assetUrl: null,
  tier: 'common',
  recipients: [{ name: 'Rojda', avatarUrl: null, isMe: false, opened: false }],
  from: null,
  myGiftId: null,
  myOpened: false,
  equippable: 'background',
  ...over,
});

const AZAD = { userId: 'u-azad', username: 'azad', displayName: 'Azad', avatarUrl: null };
const POST = { type: 'library' as const, id: 'p1' };
const forMe = [{ name: null, avatarUrl: null, isMe: true, opened: false }];

describe('GiftBubble', () => {
  it('is a wrapped present to its recipient that says who it is from, and opens on a tap', () => {
    const onOpen = vi.fn();
    renderWithProviders(<GiftBubble card={card({ myGiftId: 'g1', from: AZAD, recipients: forMe })} mine={false} senderName="azad" onOpen={onOpen} />);
    expect(screen.getByText('Gift from Azad')).toBeTruthy();
    expect(screen.getByText('Tap to open')).toBeTruthy();
    // What is inside stays a surprise until it is opened.
    expect(screen.queryByText('Newroz fire')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'A gift from Azad. Tap to open.' }));
    expect(onOpen).toHaveBeenCalledWith('g1');
  });

  it('shows its recipient what it was, and from whom, once opened', () => {
    renderWithProviders(
      <GiftBubble
        card={card({ myGiftId: 'g1', myOpened: true, from: AZAD, recipients: [{ name: null, avatarUrl: null, isMe: true, opened: true }] })}
        mine={false}
        senderName="azad"
        onOpen={() => undefined}
      />,
    );
    expect(screen.getByText('1 × Newroz fire')).toBeTruthy();
    expect(screen.getByText('Gift from Azad')).toBeTruthy();
    expect(screen.queryByText('Tap to open')).toBeNull();
  });

  it('says a Hevalo learner sent it when the server does not name the sender to this reader', () => {
    renderWithProviders(<GiftBubble card={card({ myGiftId: 'g1', from: null, recipients: forMe })} mine={false} senderName="azad" onOpen={() => undefined} />);
    expect(screen.getByText('Gift from a Hevalo learner')).toBeTruthy();
    expect(screen.queryByText(/azad/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'A gift from a Hevalo learner. Tap to open.' })).toBeTruthy();
  });

  it('names the giver to the rest of a group too', () => {
    const recipients = [{ name: 'Rojda', avatarUrl: null, isMe: false, opened: false }];
    renderWithProviders(<GiftBubble card={card({ from: AZAD, recipients })} mine={false} senderName="azad" onOpen={() => undefined} />);
    expect(screen.getByText('For Rojda')).toBeTruthy();
    expect(screen.getByText('Gift from Azad')).toBeTruthy();
  });

  it('tells the sender whether it has been opened, and never the price', () => {
    const { rerender } = renderWithProviders(<GiftBubble card={card()} mine senderName="me" onOpen={() => undefined} />);
    expect(screen.getByText('1 × Newroz fire')).toBeTruthy();
    expect(screen.getByText('For Rojda')).toBeTruthy();
    expect(screen.getByText('Not opened yet')).toBeTruthy();
    rerender(<GiftBubble card={card({ recipients: [{ name: 'Rojda', avatarUrl: null, isMe: false, opened: true }] })} mine senderName="me" onOpen={() => undefined} />);
    expect(screen.getByText('Opened')).toBeTruthy();
    expect(screen.queryByText(/300/)).toBeNull();
  });

  it('counts the opened ones in a group, and names only who may be named', () => {
    const recipients = [
      { name: 'Rojda', avatarUrl: null, isMe: false, opened: true },
      { name: null, avatarUrl: null, isMe: false, opened: false },
      { name: 'Azad', avatarUrl: null, isMe: false, opened: false },
    ];
    renderWithProviders(<GiftBubble card={card({ recipients })} mine senderName="me" onOpen={() => undefined} />);
    expect(screen.getByText('1 of 3 opened')).toBeTruthy();
    expect(screen.getByText('For Rojda, a group member and 1 more')).toBeTruthy();
  });

  it('says how many came when several did, in its words and at the corner of its picture', () => {
    const roses = (over: Partial<GiftCard> = {}) => card({ sku: 'gift-gul', name: 'Gul', category: 'gift', equippable: null, ...over });
    const { rerender } = renderWithProviders(<GiftBubble card={roses({ quantity: 3 })} mine senderName="me" onOpen={() => undefined} />);
    expect(screen.getByText('3 × Gul')).toBeTruthy();
    expect(screen.getByTestId('gift-count').textContent).toBe('×3');
    expect(screen.getByLabelText('3 × Gul. For Rojda. Not opened yet')).toBeTruthy();
    // opened by its recipient, it says the same to them
    rerender(<GiftBubble card={roses({ quantity: 3, myGiftId: 'g1', myOpened: true, from: AZAD, recipients: forMe })} mine={false} senderName="azad" onOpen={() => undefined} />);
    expect(screen.getByText('3 × Gul')).toBeTruthy();
    expect(screen.getByTestId('gift-count')).toBeTruthy();
    // still wrapped, how many stays part of the surprise
    rerender(<GiftBubble card={roses({ quantity: 3, myGiftId: 'g1', from: AZAD, recipients: forMe })} mine={false} senderName="azad" onOpen={() => undefined} />);
    expect(screen.queryByText(/3 ×/)).toBeNull();
    expect(screen.queryByTestId('gift-count')).toBeNull();
    // one gift, or a card from before several could go, says one in its words and nothing at its corner
    rerender(<GiftBubble card={roses({ quantity: 1 })} mine senderName="me" onOpen={() => undefined} />);
    expect(screen.getByText('1 × Gul')).toBeTruthy();
    expect(screen.queryByTestId('gift-count')).toBeNull();
    rerender(<GiftBubble card={roses()} mine senderName="me" onOpen={() => undefined} />);
    expect(screen.getByText('1 × Gul')).toBeTruthy();
    expect(screen.queryByTestId('gift-count')).toBeNull();
  });
});

/** A gift as the catalogue lists it. */
const gift = (id: string, name: string, price: number, over: Partial<GiftCatalogItem> = {}): GiftCatalogItem => ({
  sku: `gift-${id}`,
  name,
  category: 'gift',
  assetUrl: `/cosmetics/gifts/${id}.png`,
  price,
  tier: price >= 20_000 ? 'grand' : 'common',
  alreadyOwnedBy: [],
  freeGiftEligible: id === 'deste-gul',
  ...over,
});
const CAY = gift('cay', 'Çay', 1);
const GUL = gift('gul', 'Gul', 25);
const PISIK = gift('pisik', 'Pisîk', 150);
const BELEM = gift('belem', 'Belem', 2_000);
/** The black tent, dearer than the purse most of these start with. */
const KON = gift('kon', 'Reşmal', 220);
const HEYV = gift('heyv', 'Heyv', 20_000);
const SHELF = [CAY, GUL, PISIK, BELEM, HEYV];
/** The bouquet of roses, the one gift a member's box pays for. */
const DESTE = gift('deste-gul', 'Desteya gulan', 500);

/** The catalogue as GET /gifts/catalog answers it, with the bag and what the send may cost. */
const shelfOf = (
  items: GiftCatalogItem[] = SHELF,
  zer = 30_000,
  more: {
    bag?: Array<{ sku: string; name: string; assetUrl: string | null; count: number }>;
    freeGifts?: number;
    hold?: 'new_friend' | 'friends_only' | null;
    limits?: { maxPrice: number | null; left: number | null; confirmFrom: number };
    dayLeft?: Array<{ userId: string; left: number; moreAt: string | null }>;
    nudges?: boolean;
  } = {},
) =>
  ok({
    items,
    bag: more.bag ?? [],
    balance: { zer },
    freeGifts: more.freeGifts ?? 0,
    hold: more.hold ?? null,
    limits: more.limits ?? { maxPrice: null, left: null, confirmFrom: 2_000 },
    dayLeft: more.dayLeft ?? [],
    nudges: more.nudges ?? true,
  });

const SENT = ok({ batchId: 'b9', sent: ['u2'], skipped: [], balance: { zer: 700 }, freeGifts: 0, message: null });
/** The sheet's one wide button, which says what it sends ("Send 3 × Gul"). */
const sendButton = () => screen.getByRole('button', { name: /^Send (?!it\b)/ });
/** What the send costs and what is left after it, at the foot of the sheet. */
const sum = () => screen.getByTestId('gift-sum').textContent;
const chosen = () => screen.getByTestId('gift-chosen').textContent;
const countField = () => within(screen.getByTestId('gift-quantity')).getByLabelText('How many') as HTMLInputElement;
const dmSheet = (onSent = vi.fn(), onClose = vi.fn()) =>
  renderWithProviders(<GiftPickerSheet visible chat={{ kind: 'dm', userId: 'u2' }} friends={[{ userId: 'u2', name: 'Rojda' }]} onClose={onClose} onSent={onSent} />);

/**
 * An open checkout listing every pack, for an account that may buy, which the test moves on as the store and the
 * server would: `land` is a pack paid for and redeemed.
 */
function packsOnSale() {
  const products: Record<string, StoreProduct> = Object.fromEntries(
    ZER_PACKS.map((p) => [p.productId, { id: p.productId, price: `€${(p.priceCents / 100).toFixed(2)}`, amount: null, currency: 'EUR', kind: 'pack', introPrice: null, intro: null, offerToken: null }]),
  );
  let move: (next: Partial<CheckoutState>) => void = () => undefined;
  const actions: Omit<CheckoutApi, 'state'> = {
    buy: vi.fn(),
    restore: vi.fn(),
    manage: vi.fn(),
    dismiss: vi.fn(() => move({ status: { phase: 'idle' } })),
    refreshMembership: vi.fn(),
    retry: vi.fn(),
    redeemCode: vi.fn(),
    wake: vi.fn(),
    giftsTold: vi.fn(),
  };
  function Checkout({ children }: { children: ReactNode }): React.JSX.Element {
    const [state, setState] = useState<CheckoutState>({ ...CLOSED, availability: 'open', products });
    move = (next) => setState((now) => ({ ...now, ...next }));
    return <CheckoutContextProvider value={{ ...actions, state }}>{children}</CheckoutContextProvider>;
  }
  const land = (productId: string, balance: number): void => {
    const zer = ZER_PACKS.find((p) => p.productId === productId)!.zer;
    act(() => move({ balance, status: { phase: 'done', productId, answer: { kind: 'zer', granted: true, duplicate: false, held: false, zer, balance } } }));
  };
  return { actions, Checkout, land };
}

describe('GiftBox', () => {
  afterEach(() => vi.restoreAllMocks());

  it('draws the shut box in its parts, the same drawing as the website, each tier in its own wrapping', () => {
    renderWithProviders(
      <>
        <GiftBox size={64} tier="common" testID="card" />
        <GiftBox size={64} tier="rare" testID="kraft" />
      </>,
    );
    for (const part of GIFT_BOX_SHUT) expect(screen.getByTestId(`kraft-${part}`)).toBeTruthy();
    // the open box's light and the sparks are not drawn on a box standing still
    expect(screen.queryByTestId('kraft-light')).toBeNull();
    expect(screen.queryByTestId('kraft-sparks')).toBeNull();
    const body = (id: string): string => screen.getByTestId(`${id}-body`).querySelector('svg')!.getAttribute('data-markup')!;
    expect(body('kraft')).toContain(GIFT_BOX_COLOURS.kraft.face);
    expect(body('card')).toContain(GIFT_BOX_COLOURS.card.face);
  });

  it('hops while it waits and plays the unwrap, and stands still under Reduce Motion', async () => {
    const { unmount } = renderWithProviders(
      <>
        <GiftBox size={64} tier="grand" motion="idle" seed="b1" testID="waiting" />
        <GiftBox size={140} tier="grand" motion="unwrap" testID="opening" />
      </>,
    );
    expect(screen.getByTestId('waiting-idle')).toBeTruthy();
    expect(screen.getByTestId('opening-unwrap')).toBeTruthy();
    expect(screen.getByTestId('opening-light')).toBeTruthy();
    unmount();
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    renderWithProviders(<GiftBox size={140} tier="grand" motion="unwrap" testID="still" />);
    await waitFor(() => expect(screen.queryByTestId('still-unwrap')).toBeNull());
    expect(screen.getByTestId('still-body')).toBeTruthy();
  });
});

describe('GiftPickerSheet', () => {
  it('opens on the bag with its counts, then the gifts by shelf, each named in Kurmancî with its meaning and its worth', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 30_000, { bag: [{ sku: CAY.sku, name: 'Çay', assetUrl: null, count: 3 }] }) });
    dmSheet();
    expect(screen.getByText('A gift for Rojda')).toBeTruthy();
    // Short on its chip, whole to a screen reader.
    expect(await screen.findByText('30K')).toBeTruthy();
    expect(screen.getByLabelText('You have 30,000 Zêr')).toBeTruthy();
    const headings = screen.getAllByRole('heading').map((h) => h.textContent);
    expect(headings.slice(headings.indexOf('Your bag'))).toEqual(['Your bag', 'Tea and treats', 'Garden', 'Houses and boats', 'Legends']);
    expect(within(screen.getByTestId('gift-bag')).getByRole('radio', { name: 'Çay, A glass of tea, 3 in your bag, From your bag, free' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Gul, A red rose, 25 Zêr, ≈ €0.25' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: /^Heyv, The full moon, 20,000 Zêr, ≈ €200/ })).toBeTruthy();
    expect(screen.getByText('Masterwork')).toBeTruthy();
  });

  it.each([
    [300, '300', '300'],
    [3400, '3.4K', '3,400'],
    [5_600_000, '5.6M', '5,600,000'],
  ])('writes %i gifts in the bag and free ones as %s, and says them whole', async (n, shown, whole) => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 30_000, { bag: [{ sku: CAY.sku, name: 'Çay', assetUrl: null, count: n }], freeGifts: n }) });
    dmSheet();
    expect(await screen.findByText(`${shown} in your bag`)).toBeTruthy();
    expect(within(screen.getByTestId('gift-bag')).getByRole('radio', { name: `Çay, A glass of tea, ${whole} in your bag, From your bag, free` })).toBeTruthy();
    const free = screen.getByText(`Free bouquets: ${shown}`);
    expect(free.getAttribute('aria-label')).toBe(`Free bouquets: ${whole}`);
    expect(getComputedStyle(free).whiteSpace).toBe('nowrap');
  });

  it('says how many gifts are left for a friend today when few are, and holds the send once there are none', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 30_000, { dayLeft: [{ userId: 'u2', left: 2, moreAt: null }] }) });
    const first = dmSheet();
    expect(await screen.findByText('You can give Rojda 2 more today.')).toBeTruthy();
    first.unmount();

    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 30_000, { dayLeft: [{ userId: 'u2', left: 0, moreAt: null }] }) });
    testAuth.client = client;
    dmSheet();
    expect(await screen.findByText('Rojda can’t be given any more gifts today.')).toBeTruthy();
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    expect(sendButton().getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(sendButton());
    expect(client.calls.some((c) => c.path === '/gifts')).toBe(false);
  });

  it('says what fills an empty bag', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf() });
    dmSheet();
    expect(await screen.findByText(/Your bag is empty\. Daily lessons, streaks, wins/)).toBeTruthy();
  });

  it('gives from the bag for free', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 0, { bag: [{ sku: CAY.sku, name: 'Çay', assetUrl: null, count: 2 }] }), 'POST /gifts': SENT });
    testAuth.client = client;
    const onSent = vi.fn();
    dmSheet(onSent);
    fireEvent.click(await screen.findByRole('radio', { name: /^Çay, A glass of tea, 2 in your bag/ }));
    expect(sum()).toBe('From your bag, free');
    expect(sendButton().textContent).toBe('Send 1 × Çay');
    fireEvent.click(sendButton());
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(client.calls.find((c) => c.path === '/gifts')?.body).toMatchObject({ sku: CAY.sku, fromBag: true, toUserIds: ['u2'] });
  });

  it('sends a paid gift with its price and a key a retry reuses', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(), 'POST /gifts': SENT });
    testAuth.client = client;
    const onSent = vi.fn();
    dmSheet(onSent);
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.click(sendButton());
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    const body = client.calls.find((c) => c.path === '/gifts')?.body as Record<string, unknown>;
    expect(body).toMatchObject({ sku: GUL.sku, toUserIds: ['u2'], chat: { kind: 'dm', userId: 'u2' }, expectedPrice: 25 });
    expect(body.fromBag).toBeUndefined();
    expect(String(body.idempotencyKey)).toMatch(/^gift-/);
  });

  it('shows a gift beyond the purse like the rest, and at Send offers only the way to earn Zêr to whom cannot buy', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 100) });
    testAuth.client = client;
    const onClose = vi.fn();
    dmSheet(vi.fn(), onClose);
    const kitten = await screen.findByRole('radio', { name: 'Pisîk, A kitten curled up, 150 Zêr, ≈ €1.50' });
    expect(kitten.getAttribute('aria-disabled')).not.toBe('true');
    expect(screen.queryByText('Not enough Zêr')).toBeNull();
    fireEvent.click(kitten);
    expect(sendButton().getAttribute('aria-disabled')).not.toBe('true');
    fireEvent.click(sendButton());
    const earn = await screen.findByTestId('not-enough-zer');
    expect(earn.textContent).toContain('Not enough Zêr.');
    expect(screen.queryByTestId('zer-packs')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Get Zêr' })).toBeNull();
    expect(screen.getByTestId('gift-zer-sheet').textContent).not.toMatch(/€|\d/);
    expect(client.calls.some((c) => c.path === '/gifts')).toBe(false);
    fireEvent.click(within(earn).getByRole('button', { name: 'Earn Zêr' }));
    expect(onClose).toHaveBeenCalled();
    expect(popTo).toHaveBeenCalledWith('Tabs', { screen: 'Learn', params: { view: 'lessons' } });
  });

  it('opens the Zêr packs over the sheet at Send, marks the smallest that covers the gift, and has Send ready once one lands', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf([...SHELF, KON], 100), 'POST /gifts': SENT });
    testAuth.client = client;
    const onSent = vi.fn();
    const store = packsOnSale();
    renderWithProviders(
      <store.Checkout>
        <GiftPickerSheet visible chat={{ kind: 'dm', userId: 'u2' }} friends={[{ userId: 'u2', name: 'Rojda' }]} onClose={() => undefined} onSent={onSent} />
      </store.Checkout>,
    );
    const tent = await screen.findByRole('radio', { name: /^Reşmal, .*220 Zêr, ≈ €2.20$/ });
    expect(screen.queryByRole('button', { name: 'Get Zêr' })).toBeNull();
    fireEvent.click(tent);
    fireEvent.click(sendButton());

    const packs = await screen.findByTestId('zer-packs');
    expect(within(screen.getByTestId('gift-zer-sheet')).getByRole('heading', { name: 'Get Zêr' })).toBeTruthy();
    expect(within(packs).getByText('This gift needs 120 more Zêr.')).toBeTruthy();
    // 300 is the first pack to reach 120
    expect(screen.getByTestId('zer-pack-app.hevalo.zer.300').textContent).toContain('Enough for this gift');
    expect(screen.getByRole('button', { name: '300 Zêr for €2.99, Enough for this gift' })).toBeTruthy();
    for (const pack of ZER_PACKS.filter((p) => p.productId !== 'app.hevalo.zer.300')) {
      expect(screen.getByTestId(`zer-pack-${pack.productId}`).textContent).not.toContain('Enough for this gift');
    }
    expect(client.calls.some((c) => c.path === '/gifts')).toBe(false);

    fireEvent.click(screen.getByTestId('zer-pack-app.hevalo.zer.300'));
    expect(store.actions.buy).toHaveBeenCalledWith('app.hevalo.zer.300');
    store.land('app.hevalo.zer.300', 400);

    // the packs close, and the gift is back as chosen with the new purse, ready but not sent
    expect(await screen.findByText('300 Zêr are yours now.')).toBeTruthy();
    fadeOut('gift-zer-sheet');
    expect(screen.queryByTestId('gift-zer-sheet')).toBeNull();
    expect(store.actions.dismiss).toHaveBeenCalled();
    expect(screen.getByLabelText('You have 400 Zêr')).toBeTruthy();
    expect(chosen()).toBe('Reşmal for Rojda');
    expect(sendButton().getAttribute('aria-disabled')).not.toBe('true');
    expect(client.calls.some((c) => c.path === '/gifts')).toBe(false);
    fireEvent.click(sendButton());
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(client.calls.find((c) => c.path === '/gifts')?.body).toMatchObject({ sku: KON.sku, expectedPrice: 220 });
  });

  it('lets a bag gift with too few for everyone be chosen like the rest, and says so when it is sent', async () => {
    testAuth.client = fakeClient({
      'GET /gifts/catalog?to=u2,u3': shelfOf(SHELF, 30_000, { bag: [{ sku: CAY.sku, name: 'Çay', assetUrl: null, count: 1 }] }),
      'POST /gifts': fail({ code: 'BAG_EMPTY', status: 409, message: 'your gift bag does not hold enough of that gift' }),
    });
    renderWithProviders(
      <GiftPickerSheet visible chat={{ kind: 'group', groupId: 'g1' }} friends={[{ userId: 'u2', name: 'Rojda' }, { userId: 'u3', name: 'Azad' }]} onClose={() => undefined} onSent={() => undefined} />,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: 'All my friends here' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    const tea = within(await screen.findByTestId('gift-bag')).getByRole('radio', { name: /^Çay/ });
    expect(tea.getAttribute('aria-disabled')).not.toBe('true');
    expect(screen.queryByText('Not enough for everyone chosen')).toBeNull();
    fireEvent.click(tea);
    fireEvent.click(sendButton());
    expect(await screen.findByText('Your bag doesn’t have enough of that one now.')).toBeTruthy();
  });

  it('still says when Zêr spent elsewhere left too few, and reads the purse again', async () => {
    let catalogs = 0;
    testAuth.client = fakeClient({
      'GET /gifts/catalog?to=u2': () => {
        catalogs += 1;
        return shelfOf(SHELF, catalogs === 1 ? 30_000 : 10);
      },
      'POST /gifts': fail({ code: 'INSUFFICIENT_FUNDS', status: 402, message: 'not enough' }),
    });
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.click(sendButton());
    expect(await screen.findByText('Not enough to give this')).toBeTruthy();
    expect(await screen.findByLabelText('You have 10 Zêr')).toBeTruthy();
  });

  it('locks what the safeguards rule out for these recipients, and says how far is left to spend', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 30_000, { limits: { maxPrice: 500, left: 120, confirmFrom: 2_000 }, nudges: false }) });
    dmSheet();
    const boat = await screen.findByRole('radio', { name: /^Belem, A rowing boat, 2,000 Zêr, ≈ €20, Up to 500 Zêr here/ });
    expect(boat.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('radio', { name: /^Pisîk.*Over your gift limit/ }).getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByText('You can spend 120 more Zêr on gifts for now.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: /^Gul/ }).getAttribute('aria-disabled')).not.toBe('true');
  });

  it('asks a second time for a big gift, with the money amount, and sends it with the server’s token', async () => {
    let sends = 0;
    const client = fakeClient({
      'GET /gifts/catalog?to=u2': shelfOf(),
      'POST /gifts': () => {
        sends += 1;
        return sends === 1
          ? fail({ code: 'GIFT_NEEDS_CONFIRM', status: 409, message: 'confirm', details: { confirmToken: 'tok-1', total: 20_000, recipients: 1, expiresAt: '2030-01-01T00:00:00Z' } })
          : SENT;
      },
    });
    testAuth.client = client;
    const onSent = vi.fn();
    dmSheet(onSent);
    fireEvent.click(await screen.findByRole('radio', { name: /^Heyv/ }));
    // With a screen reader on, whose double tap cannot hold.
    const reader = vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    fireEvent.click(sendButton());
    const check = await screen.findByTestId('gift-confirm');
    expect(within(check).getByText('One more look before it goes')).toBeTruthy();
    expect(within(check).getByText('≈ €200')).toBeTruthy();
    expect(within(check).getByText('20,000 Zêr')).toBeTruthy();
    expect(onSent).not.toHaveBeenCalled();
    // Held to send; a screen reader’s double tap, which cannot hold, sends at once.
    fireEvent.click(within(check).getByRole('button', { name: 'Hold to send' }));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    const [first, second] = client.calls.filter((c) => c.path === '/gifts').map((c) => c.body as Record<string, unknown>);
    expect(first!.confirmToken).toBeUndefined();
    expect(second).toMatchObject({ sku: HEYV.sku, confirmToken: 'tok-1', idempotencyKey: first!.idempotencyKey });
    reader.mockRestore();
  });

  it('goes back from the second look without sending', async () => {
    const client = fakeClient({
      'GET /gifts/catalog?to=u2': shelfOf(),
      'POST /gifts': fail({ code: 'GIFT_NEEDS_CONFIRM', status: 409, message: 'confirm', details: { confirmToken: 'tok-2', total: 2_000, recipients: 1, expiresAt: '2030-01-01T00:00:00Z' } }),
    });
    testAuth.client = client;
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Belem/ }));
    fireEvent.click(sendButton());
    fireEvent.click(within(await screen.findByTestId('gift-confirm')).getByRole('button', { name: 'Go back' }));
    expect(screen.queryByTestId('gift-confirm')).toBeNull();
    expect(client.calls.filter((c) => c.path === '/gifts')).toHaveLength(1);
  });

  it('says calmly what a safeguard refused', async () => {
    testAuth.client = fakeClient({
      'GET /gifts/catalog?to=u2': shelfOf(),
      'POST /gifts': fail({ code: 'GIFT_SPEND_LIMIT', status: 409, message: 'no', details: { left: 40, by: 'own_limit' } }),
    });
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.click(sendButton());
    expect(await screen.findByText('That’s more than is left of your gift spending limit: 40 Zêr.')).toBeTruthy();
  });

  it('chooses friends in a group first, all at once if you like', async () => {
    const client = fakeClient({
      'GET /gifts/catalog?to=u2,u3': shelfOf(),
      'POST /gifts': ok({ batchId: 'b9', sent: [], skipped: [{ userId: 'u3', reason: 'daily_limit' }, { userId: 'u2', reason: 'not_allowed' }], balance: { zer: 1000 }, freeGifts: 0, message: null }),
    });
    testAuth.client = client;
    const onSent = vi.fn();
    renderWithProviders(
      <GiftPickerSheet visible chat={{ kind: 'group', groupId: 'g1' }} friends={[{ userId: 'u2', name: 'Rojda' }, { userId: 'u3', name: 'Azad' }]} onClose={() => undefined} onSent={onSent} />,
    );
    expect(screen.getByText('Who is it for?')).toBeTruthy();
    fireEvent.click(screen.getByRole('checkbox', { name: 'All my friends here' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    expect(chosen()).toBe('Gul for Rojda, Azad');
    expect(sum()).toContain('50 Zêr≈ €0.50');
    fireEvent.click(screen.getByRole('button', { name: 'Send 1 × Gul' }));
    expect(await screen.findByText(/That’s today’s limit for Azad\.\s+You can’t send Rojda a gift yet\./)).toBeTruthy();
    expect(onSent).not.toHaveBeenCalled();
  });

  it('opens on what to give when sending one back to a friend in a group', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u3': shelfOf() });
    renderWithProviders(
      <GiftPickerSheet visible chat={{ kind: 'group', groupId: 'g1' }} friends={[{ userId: 'u2', name: 'Rojda' }, { userId: 'u3', name: 'Azad' }]} initialChosen={['u3']} onClose={() => undefined} onSent={() => undefined} />,
    );
    expect(await screen.findByRole('radio', { name: /^Gul/ })).toBeTruthy();
    expect(screen.queryByText('Who is it for?')).toBeNull();
  });

  it('rises at once in a group while the friends here are still being read, then opens on the one being thanked', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u3': shelfOf() });
    const sheet = (friends: { userId: string; name: string }[] | null) => (
      <GiftPickerSheet visible chat={{ kind: 'group', groupId: 'g1' }} friends={friends} initialChosen={['u3']} onClose={() => undefined} onSent={() => undefined} />
    );
    const { rerender } = renderWithProviders(sheet(null));
    expect(screen.getByTestId('gift-who-loading')).toBeTruthy();
    rerender(sheet([{ userId: 'u2', name: 'Rojda' }, { userId: 'u3', name: 'Azad' }]));
    expect(await screen.findByRole('radio', { name: /^Gul/ })).toBeTruthy();
    expect(screen.queryByTestId('gift-who-loading')).toBeNull();
  });

  it('says so when friends cannot be given anything here', () => {
    testAuth.client = fakeClient();
    renderWithProviders(<GiftPickerSheet visible chat={{ kind: 'group', groupId: 'g1' }} friends={[]} onClose={() => undefined} onSent={() => undefined} />);
    expect(screen.getByText('None of your friends are in this group yet')).toBeTruthy();
  });

  it('says what a chat mute stops, with the way to Account standing — closing itself first', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(), 'POST /gifts': fail({ code: 'MUTED', details: { scope: 'chat', until: null } }) });
    const onClose = vi.fn();
    dmSheet(vi.fn(), onClose);
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.click(sendButton());
    expect(await screen.findByText('You can’t send messages right now.')).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'See your account standing' }));
    expect(onClose).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('AccountStanding');
  });

  it('asks for the catalog once, however often the chat behind it redraws', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf() });
    testAuth.client = client;
    const sheet = () => <GiftPickerSheet visible chat={{ kind: 'dm', userId: 'u2' }} friends={[{ userId: 'u2', name: 'Rojda' }]} onClose={() => undefined} onSent={() => undefined} />;
    const { rerender } = renderWithProviders(sheet());
    await screen.findByRole('radio', { name: /^Gul/ });
    rerender(sheet());
    rerender(sheet());
    await waitFor(() => expect(screen.getByRole('radio', { name: /^Gul/ })).toBeTruthy());
    expect(client.calls.filter((c) => c.path.startsWith('/gifts/catalog'))).toHaveLength(1);
  });

  it('says in the reader’s words why the catalog or a gift was refused, never the server’s English', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': fail({ code: 'NOT_FRIENDS', message: 'you can only send gifts to friends' }) });
    const first = dmSheet();
    expect(await screen.findByText('Gifts go to friends only.')).toBeTruthy();
    expect(screen.queryByText('you can only send gifts to friends')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    first.unmount();

    let catalogs = 0;
    testAuth.client = fakeClient({
      'GET /gifts/catalog?to=u2': () => {
        catalogs += 1;
        return shelfOf();
      },
      'POST /gifts': fail({ code: 'ITEM_UNAVAILABLE', status: 409, message: 'item is not available' }),
    });
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.click(sendButton());
    expect(await screen.findByText('That gift isn’t available any more. Pick another one.')).toBeTruthy();
    await waitFor(() => expect(catalogs).toBe(2));
    expect(screen.queryByText('item is not available')).toBeNull();
  });

  it('says in one calm line when a new friendship is too young for a gift, with nothing to pick', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 1000, { hold: 'new_friend' }) });
    dmSheet();
    expect(await screen.findByText('You can give Rojda a gift once you’ve been friends for a day.')).toBeTruthy();
    expect(screen.queryByRole('radio', { name: /^Gul/ })).toBeNull();
  });

  it('lets a member give a bouquet of roses from their box, and nothing else, for free', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf([...SHELF, DESTE], 100, { freeGifts: 2 }), 'POST /gifts': SENT });
    testAuth.client = client;
    const onSent = vi.fn();
    dmSheet(onSent);
    expect(await screen.findByText('Free bouquets: 2')).toBeTruthy();
    // a free one pays for no other gift
    fireEvent.click(screen.getByRole('radio', { name: /^Pisîk/ }));
    expect(screen.queryByRole('checkbox', { name: 'Use a free bouquet' })).toBeNull();
    fireEvent.click(screen.getByRole('radio', { name: /^Desteya gulan/ }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Use a free bouquet' }));
    expect(sum()).toBe('From your free bouquets: 1');
    fireEvent.click(screen.getByRole('button', { name: 'Send 1 × Desteya gulan' }));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(client.calls.find((c) => c.path === '/gifts')?.body).toMatchObject({ sku: DESTE.sku, useFreeGift: true });
  });

  it('says to somebody not known to be an adult that only friends see their name', async () => {
    testAuth.user = { ...testAuth.user, knownAdult: false };
    testAuth.client = fakeClient({ 'GET /gifts/catalog?post=library%3Ap1': shelfOf() });
    renderWithProviders(<GiftPickerSheet visible post={POST} friends={[{ userId: 'u2', name: 'Rojda' }]} onClose={() => undefined} onSent={() => undefined} />);
    expect(await screen.findByText('Everyone sees the gift. Only friends see your name')).toBeTruthy();
    expect(screen.queryByText('Everyone sees it on the post, with your name')).toBeNull();
  });

  it('says once what a gift on a post is, before the first one', async () => {
    testAuth.user = { ...testAuth.user, knownAdult: true };
    testAuth.client = fakeClient({ 'GET /gifts/catalog?post=library%3Ap1': shelfOf() });
    const sheet = () => <GiftPickerSheet visible post={POST} friends={[{ userId: 'u2', name: 'Rojda' }]} onClose={() => undefined} onSent={() => undefined} />;
    renderWithProviders(sheet());
    const hello = within(await screen.findByTestId('gift-hello'));
    for (const said of ['For a post you love', 'Everyone sees it on the post, with your name', 'Paid with Zêr, or free from your bag']) expect(hello.getByText(said)).toBeTruthy();
    expect(screen.getByText('Rojda gets the gift, not money.')).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Pick a gift' }));
    expect(await screen.findByRole('radio', { name: /^Gul/ })).toBeTruthy();
    cleanup();
    renderWithProviders(sheet());
    expect(await screen.findByRole('radio', { name: /^Gul/ })).toBeTruthy();
    expect(screen.queryByTestId('gift-hello')).toBeNull();
  });

  it('gives onto a post, asking for its catalogue by the post and sending to it', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?post=library%3Ap1': shelfOf(), 'POST /gifts': SENT });
    testAuth.client = client;
    const onSent = vi.fn();
    localStorage.setItem('hevalo_gift_hello_v1', '1');
    renderWithProviders(<GiftPickerSheet visible post={POST} friends={[{ userId: 'u2', name: 'Rojda' }]} onClose={() => undefined} onSent={onSent} />);
    expect(screen.getByText('A gift on Rojda’s post')).toBeTruthy();
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.click(sendButton());
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    const body = client.calls.find((c) => c.path === '/gifts')?.body as Record<string, unknown>;
    expect(body).toMatchObject({ sku: GUL.sku, post: { type: 'library', id: 'p1' } });
    expect(body.toUserIds).toBeUndefined();
  });

  it('says calmly that friends only may give onto this post', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?post=library%3Ap1': shelfOf(SHELF, 1000, { hold: 'friends_only' }) });
    renderWithProviders(<GiftPickerSheet visible post={POST} friends={[{ userId: 'u2', name: 'Rojda' }]} onClose={() => undefined} onSent={() => undefined} />);
    expect(await screen.findByText('Gifts on this post come from Rojda’s friends.')).toBeTruthy();
  });

  it('sends several of a gift, with the total on the button and the count in the request', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 100, { dayLeft: [{ userId: 'u2', left: 20, moreAt: null }] }), 'POST /gifts': SENT });
    testAuth.client = client;
    const onSent = vi.fn();
    dmSheet(onSent);
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    const stepper = screen.getByTestId('gift-quantity');
    expect(chosen()).toBe('Gul for Rojda');
    expect(countField().value).toBe('1');
    expect(within(stepper).getByRole('button', { name: 'One fewer' }).getAttribute('aria-disabled')).toBe('true');
    expect(sum()).toBe('25 Zêr≈ €0.25You’ll have 75 Zêr left');
    for (let i = 0; i < 3; i += 1) fireEvent.click(within(stepper).getByRole('button', { name: 'One more' }));
    expect(countField().value).toBe('4');
    expect(sum()).toBe('100 Zêr≈ €1You’ll have 0 Zêr left');
    fireEvent.click(screen.getByRole('button', { name: 'Send 4 × Gul' }));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    expect(client.calls.find((c) => c.path === '/gifts')?.body).toMatchObject({ sku: GUL.sku, quantity: 4, expectedPrice: 25, toUserIds: ['u2'] });
  });

  it('counts past the purse, and at Send opens the Zêr packs for what that many still needs, sending nothing', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 100), 'POST /gifts': SENT });
    testAuth.client = client;
    const store = packsOnSale();
    renderWithProviders(
      <store.Checkout>
        <GiftPickerSheet visible chat={{ kind: 'dm', userId: 'u2' }} friends={[{ userId: 'u2', name: 'Rojda' }]} onClose={() => undefined} onSent={() => undefined} />
      </store.Checkout>,
    );
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.change(countField(), { target: { value: '12' } });
    expect(countField().value).toBe('12');
    expect(screen.queryByTestId('gift-quantity-most')).toBeNull();
    expect(screen.getByRole('button', { name: 'One more' }).getAttribute('aria-disabled')).not.toBe('true');
    expect(sum()).toBe('300 Zêr≈ €3You have 100 Zêr');
    fireEvent.click(screen.getByRole('button', { name: 'Send 12 × Gul' }));
    const packs = await screen.findByTestId('zer-packs');
    expect(within(packs).getByText('This gift needs 200 more Zêr.')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/gifts')).toBe(false);
  });

  it('holds the count to what the day leaves the friend, and to what is in the bag', async () => {
    const client = fakeClient({
      'GET /gifts/catalog?to=u2': shelfOf(SHELF, 30_000, { dayLeft: [{ userId: 'u2', left: 2, moreAt: null }], bag: [{ sku: CAY.sku, name: 'Çay', assetUrl: null, count: 3 }] }),
      'POST /gifts': SENT,
    });
    testAuth.client = client;
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    expect(screen.getByRole('button', { name: 'One more' }).getAttribute('aria-disabled')).toBe('true');
    expect(sendButton().textContent).toBe('Send 2 × Gul');
    // from the bag, its three glasses would be more than today leaves too
    fireEvent.click(within(screen.getByTestId('gift-bag')).getByRole('radio', { name: /^Çay/ }));
    expect(chosen()).toBe('Çay for Rojda');
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    expect(screen.getByRole('button', { name: 'One more' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 × Çay' }));
    await waitFor(() => expect(client.calls.some((c) => c.path === '/gifts')).toBe(true));
    expect(client.calls.find((c) => c.path === '/gifts')?.body).toMatchObject({ sku: CAY.sku, fromBag: true, quantity: 2 });
  });

  it('starts from one again when another gift is picked, and shows no count where the day leaves only one', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 30_000), 'POST /gifts': SENT });
    testAuth.client = client;
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    expect(sendButton().textContent).toBe('Send 3 × Gul');
    fireEvent.click(screen.getByRole('radio', { name: /^Çay/ }));
    expect(chosen()).toBe('Çay for Rojda');
    expect(countField().value).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'Send 1 × Çay' }));
    await waitFor(() => expect(client.calls.some((c) => c.path === '/gifts')).toBe(true));
    expect((client.calls.find((c) => c.path === '/gifts')?.body as Record<string, unknown>).quantity).toBeUndefined();
    cleanup();

    // the day leaves her one more, so it goes alone, however little the purse holds
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 10, { dayLeft: [{ userId: 'u2', left: 1, moreAt: null }] }) });
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Heyv/ }));
    expect(screen.queryByTestId('gift-quantity')).toBeNull();
    expect(screen.getByRole('button', { name: 'Send 1 × Heyv' })).toBeTruthy();
  });

  it('lets free bouquets pay for no more than there are of them', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf([...SHELF, DESTE], 30_000, { freeGifts: 2 }), 'POST /gifts': SENT });
    testAuth.client = client;
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Desteya gulan/ }));
    for (let i = 0; i < 4; i += 1) fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    expect(sendButton().textContent).toBe('Send 5 × Desteya gulan');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Use a free bouquet' }));
    expect(sendButton().textContent).toBe('Send 2 × Desteya gulan');
    expect(sum()).toBe('From your free bouquets: 2');
    expect(screen.getByRole('button', { name: 'One more' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 × Desteya gulan' }));
    await waitFor(() => expect(client.calls.some((c) => c.path === '/gifts')).toBe(true));
    expect(client.calls.find((c) => c.path === '/gifts')?.body).toMatchObject({ sku: DESTE.sku, useFreeGift: true, quantity: 2 });
  });

  it('asks a second time for a big send of several, and sends it again with the same count and key', async () => {
    let sends = 0;
    const client = fakeClient({
      'GET /gifts/catalog?to=u2': shelfOf(),
      'POST /gifts': () => {
        sends += 1;
        if (sends === 1) return fail({ kind: 'network', message: 'offline' });
        if (sends === 2) return fail({ code: 'GIFT_NEEDS_CONFIRM', status: 409, message: 'confirm', details: { confirmToken: 'tok-3', total: 4_000, recipients: 1, expiresAt: '2030-01-01T00:00:00Z' } });
        return SENT;
      },
    });
    testAuth.client = client;
    const onSent = vi.fn();
    dmSheet(onSent);
    fireEvent.click(await screen.findByRole('radio', { name: /^Belem/ }));
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    expect(sum()).toContain('4,000 Zêr≈ €40');
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 × Belem' }));
    // the retry after a dropped connection is the same send
    await waitFor(() => expect(sends).toBe(1));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Send 2 × Belem' }).getAttribute('aria-disabled')).not.toBe('true'));
    const reader = vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Send 2 × Belem' }));
    const check = await screen.findByTestId('gift-confirm');
    expect(within(check).getByText('2 × Belem · for Rojda')).toBeTruthy();
    expect(within(check).getByText('≈ €40')).toBeTruthy();
    fireEvent.click(within(check).getByRole('button', { name: 'Hold to send' }));
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    const bodies = client.calls.filter((c) => c.path === '/gifts').map((c) => c.body as Record<string, unknown>);
    expect(bodies).toHaveLength(3);
    for (const body of bodies) expect(body).toMatchObject({ sku: BELEM.sku, quantity: 2, idempotencyKey: bodies[0]!.idempotencyKey });
    reader.mockRestore();
    expect(bodies[2]!.confirmToken).toBe('tok-3');
  });

  it('takes a typed number from a number pad, selecting what was there, and sends that many', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 214, { dayLeft: [{ userId: 'u2', left: 20, moreAt: null }] }), 'POST /gifts': SENT });
    testAuth.client = client;
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Çay/ }));
    const field = countField();
    expect(field.getAttribute('inputmode')).toBe('numeric');
    fireEvent.focus(field);
    fireEvent.change(field, { target: { value: '6' } });
    expect(countField().value).toBe('6');
    expect(sendButton().textContent).toBe('Send 6 × Çay');
    expect(sum()).toBe('6 Zêr≈ €0.06You’ll have 208 Zêr left');
    // only digits are taken
    fireEvent.change(countField(), { target: { value: '1a2-' } });
    expect(countField().value).toBe('12');
    fireEvent.click(sendButton());
    await waitFor(() => expect(client.calls.some((c) => c.path === '/gifts')).toBe(true));
    expect(client.calls.find((c) => c.path === '/gifts')?.body).toMatchObject({ sku: CAY.sku, quantity: 12 });
  });

  it('turns a typed number over what the send allows into the most, and says so', async () => {
    testAuth.client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(SHELF, 100, { dayLeft: [{ userId: 'u2', left: 20, moreAt: null }] }) });
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.change(countField(), { target: { value: '50' } });
    // the day leaves her twenty, whatever the purse holds
    expect(countField().value).toBe('20');
    expect(screen.getByTestId('gift-quantity-most').textContent).toBe('You can send up to 20 now.');
    expect(screen.getByRole('button', { name: 'One more' }).getAttribute('aria-disabled')).toBe('true');
    expect(sendButton().textContent).toBe('Send 20 × Gul');
  });

  it('holds the send while the number is empty or nought, and settles on one when the field is left', async () => {
    const client = fakeClient({ 'GET /gifts/catalog?to=u2': shelfOf(), 'POST /gifts': SENT });
    testAuth.client = client;
    dmSheet();
    fireEvent.click(await screen.findByRole('radio', { name: /^Gul/ }));
    fireEvent.click(screen.getByRole('button', { name: 'One more' }));
    fireEvent.change(countField(), { target: { value: '' } });
    expect(countField().value).toBe('');
    expect(countField().getAttribute('aria-invalid')).toBe('true');
    expect(sendButton().textContent).toBe('Send gift');
    expect(sendButton().getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('button', { name: 'One fewer' }).getAttribute('aria-disabled')).toBe('true');
    fireEvent.change(countField(), { target: { value: '0' } });
    expect(countField().value).toBe('0');
    fireEvent.click(sendButton());
    expect(client.calls.some((c) => c.path === '/gifts')).toBe(false);
    fireEvent.blur(countField());
    expect(countField().value).toBe('1');
    expect(sendButton().textContent).toBe('Send 1 × Gul');
    expect(sendButton().getAttribute('aria-disabled')).not.toBe('true');
  });
});

describe('GiftUnwrap', () => {
  /*
   * React-native-web has no native driver, so a native-driven animation ends as it starts; the moment's timings are held
   * open instead, so the light's loops and the words' fade never run here.
   */
  beforeEach(() => {
    vi.spyOn(Animated, 'timing').mockImplementation(
      () =>
        ({
          start: () => undefined,
          stop: () => undefined,
          reset: () => undefined,
        }) as unknown as Animated.CompositeAnimation,
    );
  });
  afterEach(() => vi.restoreAllMocks());

  it('opens the gift on the server, can be skipped, and then offers Wear it and Say thanks', async () => {
    const opened = card({ myGiftId: 'g1', myOpened: true, recipients: [{ name: null, avatarUrl: null, isMe: true, opened: true }] });
    const client = fakeClient({
      'POST /gifts/g1/open': ok({ card: opened, equippable: 'background' }),
      'PUT /me/cosmetics/background': ok({ backgroundSku: 'bg_newroz' }),
    });
    testAuth.client = client;
    const onOpened = vi.fn();
    const onThanks = vi.fn(async (_card: GiftCard) => null);
    renderWithProviders(
      <GiftUnwrap target={{ giftId: 'g1', card: card({ myGiftId: 'g1' }), fromName: 'Azad' }} onClose={() => undefined} onOpened={onOpened} onThanks={onThanks} />,
    );
    await waitFor(() => expect(onOpened).toHaveBeenCalledWith(opened));
    // Skip the moment.
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(await screen.findByText('Gift from Azad')).toBeTruthy();
    expect(screen.getByText('Newroz fire')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Wear it' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'You’re wearing it' })).toBeTruthy());
    expect(client.calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/me/cosmetics/background', body: { sku: 'bg_newroz' } });

    fireEvent.click(screen.getByRole('button', { name: 'Say thanks' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Thanks sent' })).toBeTruthy());
    // the thanks names the gift it answers
    expect(onThanks).toHaveBeenCalledTimes(1);
    expect(onThanks.mock.calls[0]).toEqual([expect.objectContaining({ batchId: card().batchId })]);
  });

  it('says how many came under the gift and on it once it is out, and one gift as before', async () => {
    const roses = card({ sku: 'gift-gul', name: 'Gul', category: 'gift', equippable: null, assetUrl: '/cosmetics/gifts/gul.png', myGiftId: 'g1', quantity: 3 });
    testAuth.client = fakeClient({ 'POST /gifts/g1/open': ok({ card: { ...roses, myOpened: true }, equippable: null }) });
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility');
    const { unmount } = renderWithProviders(<GiftUnwrap target={{ giftId: 'g1', card: roses, fromName: 'Azad' }} onClose={() => undefined} onOpened={() => undefined} onThanks={async () => null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    const name = await screen.findByText('3 ×', { exact: false });
    expect(name.textContent).toBe('3 × Gul');
    expect(screen.getByTestId('gift-count').textContent).toBe('×3');
    expect(announce).toHaveBeenCalledWith('3 × Gul, from Azad');
    unmount();

    const one = { ...roses, quantity: undefined };
    testAuth.client = fakeClient({ 'POST /gifts/g1/open': ok({ card: { ...one, myOpened: true }, equippable: null }) });
    renderWithProviders(<GiftUnwrap target={{ giftId: 'g1', card: one, fromName: 'Azad' }} onClose={() => undefined} onOpened={() => undefined} onThanks={async () => null} />);
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(await screen.findByText('Gul')).toBeTruthy();
    expect(screen.queryByText(/3 ×/)).toBeNull();
    expect(screen.queryByTestId('gift-count')).toBeNull();
  });

  it('offers no second thanks for a gift already thanked for', async () => {
    renderWithProviders(
      <GiftUnwrap
        target={{ giftId: 'g1', card: card({ myGiftId: 'g1', myOpened: true, myThanked: true }), fromName: 'Azad' }}
        onClose={() => undefined}
        onOpened={() => undefined}
        onThanks={async () => null}
      />,
    );
    expect(await screen.findByRole('button', { name: 'Thanks sent' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Say thanks' })).toBeNull();
  });

  it('wears the gift before the server answers, and takes it off again with the reason when refused', async () => {
    let answer: (r: unknown) => void = () => undefined;
    const opened = card({ myGiftId: 'g1', myOpened: true, recipients: [{ name: null, avatarUrl: null, isMe: true, opened: true }] });
    testAuth.client = fakeClient({
      'POST /gifts/g1/open': ok({ card: opened, equippable: 'background' }),
      'PUT /me/cosmetics/background': () => new Promise((resolve) => (answer = resolve)),
    } as never);
    renderWithProviders(
      <GiftUnwrap
        target={{ giftId: 'g1', card: card({ myGiftId: 'g1' }), fromName: 'Azad' }}
        onClose={() => undefined}
        onOpened={() => undefined}
        onThanks={async () => null}
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Skip' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Wear it' }));
    expect(screen.getByRole('button', { name: 'You’re wearing it' })).toBeTruthy();
    await act(async () => answer({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(screen.getByRole('button', { name: 'Wear it' })).toBeTruthy();
    expect(screen.getByText('Can’t reach Hevalo right now. Check your connection and try again.')).toBeTruthy();
  });

  it('is felt once, as the gift lands, whether the box waited its time or was skipped', async () => {
    vi.useFakeTimers();
    resetHaptics();
    const felt: string[] = [];
    const off = onHaptic((e) => felt.push(e));
    try {
      testAuth.client = fakeClient({ 'POST /gifts/g1/open': ok({ card: card({ myGiftId: 'g1', myOpened: true }), equippable: null }) });
      const first = renderWithProviders(
        <GiftUnwrap target={{ giftId: 'g1', card: card({ myGiftId: 'g1' }), fromName: 'Azad' }} onClose={() => undefined} onOpened={() => undefined} onThanks={async () => null} />,
      );
      // still in its box
      act(() => {
        vi.advanceTimersByTime(GIFT_UNWRAP_MS.common - 100);
      });
      expect(felt).toEqual([]);
      // out of the box, then landing
      act(() => {
        vi.advanceTimersByTime(200);
      });
      act(() => {
        vi.advanceTimersByTime(400);
      });
      expect(felt).toEqual(['celebrate']);
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      // Once for the gift, not again as it finishes.
      expect(felt).toEqual(['celebrate']);
      first.unmount();

      felt.length = 0;
      resetHaptics();
      renderWithProviders(
        <GiftUnwrap target={{ giftId: 'g1', card: card({ myGiftId: 'g1' }), fromName: 'Azad' }} onClose={() => undefined} onOpened={() => undefined} onThanks={async () => null} />,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
      act(() => {
        vi.advanceTimersByTime(400);
      });
      // Skip's soft press, then the gift landing, once.
      expect(felt).toEqual(['press', 'celebrate']);
      act(() => {
        vi.advanceTimersByTime(3000);
      });
      expect(felt).toEqual(['press', 'celebrate']);
    } finally {
      off();
      vi.useRealTimers();
    }
  });

  it('shows the gift by itself once the box has waited its time', () => {
    vi.useFakeTimers();
    try {
      testAuth.client = fakeClient({ 'POST /gifts/g1/open': ok({ card: card({ myGiftId: 'g1', myOpened: true }), equippable: null }) });
      renderWithProviders(
        <GiftUnwrap target={{ giftId: 'g1', card: card({ myGiftId: 'g1' }), fromName: 'Azad' }} onClose={() => undefined} onOpened={() => undefined} onThanks={async () => null} />,
      );
      expect(screen.getByRole('button', { name: 'Skip' })).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(GIFT_UNWRAP_MS.common);
      });
      expect(screen.queryByRole('button', { name: 'Skip' })).toBeNull();
      expect(screen.getByText('Newroz fire')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('unwraps the box in its tier’s time, and lets the open box give way as the gift springs out', () => {
    vi.useFakeTimers();
    try {
      testAuth.client = fakeClient({ 'POST /gifts/g1/open': ok({ card: card({ myGiftId: 'g1', myOpened: true, tier: 'grand' }), equippable: null }) });
      renderWithProviders(
        <GiftUnwrap target={{ giftId: 'g1', card: card({ myGiftId: 'g1', tier: 'grand' }), fromName: 'Azad' }} onClose={() => undefined} onOpened={() => undefined} onThanks={async () => null} />,
      );
      expect(screen.getByTestId('gift-box-unwrap')).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(GIFT_UNWRAP_MS.grand);
      });
      expect(screen.getByText('Newroz fire')).toBeTruthy();
      expect(screen.getByTestId('gift-box-exit')).toBeTruthy();
      act(() => {
        vi.advanceTimersByTime(GIFT_BOX_EXIT_MS);
      });
      expect(screen.queryByTestId('gift-box')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows no Wear it for something that is not worn, and says when opening failed', async () => {
    testAuth.client = fakeClient({ 'POST /gifts/g1/open': fail({ code: 'GIFT_NOT_FOUND', status: 404, message: 'no such gift' }) });
    renderWithProviders(
      <GiftUnwrap target={{ giftId: 'g1', card: card({ myGiftId: 'g1', equippable: null }), fromName: 'Azad' }} onClose={() => undefined} onOpened={() => undefined} onThanks={async () => null} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(await screen.findByText('no such gift')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Wear it' })).toBeNull();
  });

  it('says in the unwrap why a thank-you was refused, and closes itself for Account standing', async () => {
    testAuth.client = fakeClient({ 'POST /gifts/g1/open': ok({ card: card({ myGiftId: 'g1', myOpened: true }), equippable: null }) });
    const onClose = vi.fn();
    const onThanks = vi.fn(async () => ({ kind: 'client' as const, status: 403, code: 'MUTED', message: 'muted', details: { scope: 'chat', until: null } }));
    renderWithProviders(
      <GiftUnwrap target={{ giftId: 'g1', card: card({ myGiftId: 'g1' }), fromName: 'Azad' }} onClose={onClose} onOpened={() => undefined} onThanks={onThanks} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Say thanks' }));
    // The chat's own notice is behind this sheet, so the reason is said here.
    expect(await screen.findByText('You can’t send messages right now.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Say thanks' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'See your account standing' }));
    expect(onClose).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('AccountStanding');
  });

  it('keeps the unseen buttons from a screen reader until the reveal, and drops the nameless stage after', async () => {
    testAuth.client = fakeClient({ 'POST /gifts/g1/open': ok({ card: card({ myGiftId: 'g1', myOpened: true }), equippable: null }) });
    renderWithProviders(
      <GiftUnwrap target={{ giftId: 'g1', card: card({ myGiftId: 'g1' }), fromName: 'Azad' }} onClose={() => undefined} onOpened={() => undefined} onThanks={async () => null} />,
    );
    // While it plays, only Skip is there to reach.
    expect(screen.queryByRole('button', { name: 'Say thanks' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(await screen.findByRole('button', { name: 'Say thanks' })).toBeTruthy();
    // Afterwards no button without a name is left.
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('aria-label') ?? button.textContent).toBeTruthy();
    }
  });

  it('says a Hevalo learner sent it when the sender may not be named here, rather than a blank name', async () => {
    testAuth.client = fakeClient({ 'POST /gifts/g1/open': ok({ card: card({ myGiftId: 'g1', myOpened: true }), equippable: null }) });
    renderWithProviders(
      <GiftUnwrap target={{ giftId: 'g1', card: card({ myGiftId: 'g1' }), fromName: '' }} onClose={() => undefined} onOpened={() => undefined} onThanks={async () => null} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Skip' }));
    expect(await screen.findByText('Newroz fire')).toBeTruthy();
    expect(screen.getByText('Gift from a Hevalo learner')).toBeTruthy();
  });
});

describe('GiftArrivals', () => {
  const received = (chat: GiftChatRef): GiftUserEvent => ({
    type: 'gift_received',
    giftId: 'g7',
    batchId: 'b7',
    from: { name: 'Rojda', avatarUrl: null },
    card: card({ myGiftId: 'g7' }),
    chat,
  });

  it('shows a banner for a gift that arrives elsewhere, and opens it in its chat', () => {
    testAuth.client = fakeClient({ 'GET /me/gifts/unseen': ok({ unseen: 1 }) });
    renderWithProviders(<GiftArrivals />);
    act(() => userEvents.handler?.(received({ kind: 'dm', userId: 'u2' })));
    expect(screen.getByText('Rojda sent you a gift')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open: Rojda sent you a gift' }));
    expect(navigate).toHaveBeenCalledWith('Chat', { userId: 'u2', username: 'Rojda', openGift: 'g7' });
    expect(screen.queryByText('Rojda sent you a gift')).toBeNull();
  });

  it('stays quiet when the gift lands in the chat already on screen', () => {
    testAuth.client = fakeClient();
    function OpenChat() {
      useOpenChat({ kind: 'group', groupId: 'g1' });
      return null;
    }
    renderWithProviders(
      <>
        <OpenChat />
        <GiftArrivals />
      </>,
    );
    act(() => userEvents.handler?.(received({ kind: 'group', groupId: 'g1' })));
    expect(screen.queryByText('Rojda sent you a gift')).toBeNull();
  });

  it('shows the banner for a chat that is open but behind another screen', async () => {
    testAuth.client = fakeClient({ 'GET /me/gifts/unseen': ok({ unseen: 1 }) });
    function OpenChat() {
      useOpenChat({ kind: 'dm', userId: 'u2' });
      return null;
    }
    renderWithProviders(
      <>
        <OpenChat />
        <GiftArrivals />
      </>,
    );
    // Their profile is pushed over the chat: the chat is still mounted, but not in front.
    act(() => focus.listeners.get('blur')?.forEach((cb) => cb()));
    act(() => userEvents.handler?.(received({ kind: 'dm', userId: 'u2' })));
    expect(screen.getByText('Rojda sent you a gift')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    // It sinks away before it is gone.
    await waitFor(() => expect(screen.queryByText('Rojda sent you a gift')).toBeNull());

    // Back in the chat: the gift appearing in the thread is the announcement.
    act(() => focus.listeners.get('focus')?.forEach((cb) => cb()));
    act(() => userEvents.handler?.(received({ kind: 'dm', userId: 'u2' })));
    expect(screen.queryByText('Rojda sent you a gift')).toBeNull();
  });

  it('tells VoiceOver in words, where a live region says nothing', () => {
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility');
    testAuth.client = fakeClient({ 'GET /me/gifts/unseen': ok({ unseen: 1 }) });
    renderWithProviders(<GiftArrivals />);
    act(() => userEvents.handler?.(received({ kind: 'dm', userId: 'u2' })));
    expect(announce).toHaveBeenCalledWith('Rojda sent you a gift');
    announce.mockRestore();
  });
});
