// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
const navigate = vi.hoisted(() => vi.fn());
vi.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate, goBack: vi.fn() }) }));
import { act, cleanup, fireEvent, renderHook, screen, waitFor } from '@testing-library/react';
import { AppState } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { watchDialogs } from '../testing/dialogs';
import { GiftSheet } from './GiftSheet';
import { GiftSentNote } from '../gifts/GiftSentNote';
import { refreshGiftBadge, useUnseenGifts } from './useUnseenGifts';
import { ReceivedGifts } from './ReceivedGifts';

patchReactNativeWeb();
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const item = { sku: 'bg_mountain', name: 'Mountain dawn', price: 500, currency: 'Zêr' };
const friends = ok({ friends: [{ userId: 'u2', username: 'shilan', displayName: 'Şîlan' }] });

describe('GiftSheet (the Shop)', () => {
  let dialogs: ReturnType<typeof watchDialogs>;
  beforeEach(() => {
    dialogs = watchDialogs();
  });

  /** Chooses Şîlan and says yes to the question that follows. */
  const give = async () => {
    fireEvent.click(await screen.findByRole('button', { name: 'A gift for Şîlan' }));
    dialogs.press(dialogs.count() - 1, 'Send gift');
  };

  it('gives the item and names the friend as the list showed them', async () => {
    testAuth.client = fakeClient({ 'GET /friends?limit=1000': friends, 'POST /shop/gift': ok({ balance: 4100 }) });
    const onSent = vi.fn();
    renderWithProviders(<GiftSheet item={item} onClose={() => undefined} onSent={onSent} />);
    // Each row is named for its friend, not only for the item.
    const client = testAuth.client as ReturnType<typeof fakeClient>;
    fireEvent.click(await screen.findByRole('button', { name: 'A gift for Şîlan' }));
    // It is asked with the price and the name first, and nothing is sent until the answer.
    expect([dialogs.title(0), dialogs.message(0)]).toEqual(['Mountain dawn for Şîlan?', '500 Zêr. A gift can’t be taken back once it’s sent.']);
    dialogs.press(0, 'Cancel');
    expect(client.calls.filter((c) => c.path === '/shop/gift')).toEqual([]);
    await give();
    await waitFor(() => expect(onSent).toHaveBeenCalledWith(4100, { userId: 'u2', username: 'shilan', name: 'Şîlan' }));
  });

  it('says the friends could not be read, never that there are none, and reads them again on Try again', async () => {
    let up = false;
    testAuth.client = fakeClient({ 'GET /friends?limit=1000': () => (up ? friends : fail({ status: 503, message: 'down' })) });
    renderWithProviders(<GiftSheet item={item} onClose={() => undefined} onSent={() => undefined} />);
    expect(await screen.findByText('Couldn’t load this')).toBeTruthy();
    expect(screen.queryByText(/no friends/i)).toBeNull();
    up = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('button', { name: 'A gift for Şîlan' })).toBeTruthy();
  });

  it('says what a limit on the account stops, instead of the server’s English', async () => {
    testAuth.client = fakeClient({
      'GET /friends?limit=1000': friends,
      'POST /shop/gift': fail({ code: 'MUTED', message: "you can't send messages right now", details: { scope: 'chat', until: null } }),
    });
    const onSent = vi.fn();
    renderWithProviders(<GiftSheet item={item} onClose={() => undefined} onSent={onSent} />);
    await give();
    expect(await screen.findByText('You can’t send messages right now.')).toBeTruthy();
    expect(onSent).not.toHaveBeenCalled();
  });

  it('closes itself before Account standing opens, so the link is not hidden under it', async () => {
    navigate.mockReset();
    testAuth.client = fakeClient({
      'GET /friends?limit=1000': friends,
      'POST /shop/gift': fail({ code: 'MUTED', details: { scope: 'chat', until: null } }),
    });
    const onClose = vi.fn();
    renderWithProviders(<GiftSheet item={item} onClose={onClose} onSent={() => undefined} />);
    await give();
    fireEvent.click(await screen.findByRole('link', { name: 'See your account standing' }));
    expect(onClose).toHaveBeenCalled();
    expect(navigate).toHaveBeenCalledWith('AccountStanding');
  });

  it('says this route’s own refusals in the reader’s words, naming the friend', async () => {
    const answers = [
      fail({ code: 'ALREADY_OWNED', status: 409, message: 'they already own this item' }),
      fail({ code: 'GIFT_NOT_ALLOWED', message: 'a gift to a new friend can be sent once you have been friends for a day' }),
      fail({ code: 'GIFT_DAILY_LIMIT', status: 429, kind: 'rate_limited', message: 'that is all the gifts for today' }),
    ];
    testAuth.client = fakeClient({ 'GET /friends?limit=1000': friends, 'POST /shop/gift': () => answers.shift()! });
    renderWithProviders(<GiftSheet item={item} onClose={() => undefined} onSent={() => undefined} />);
    // Each refusal re-enables the row in a later render; let it settle before pressing again, or the press can land
    // while the row is still busy.
    const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));
    await give();
    expect(await screen.findByText('Şîlan already has it.')).toBeTruthy();
    await settle();
    await give();
    expect(await screen.findByText('You can’t send Şîlan a gift yet.')).toBeTruthy();
    await settle();
    await give();
    expect(await screen.findByText('That’s today’s limit for Şîlan.')).toBeTruthy();
  });

  it('tries again with the same key after a dropped connection, and a new one after a refusal', async () => {
    const answers = [
      { ok: false as const, error: { kind: 'network' as const, message: 'offline' } },
      fail({ code: 'PRICE_CHANGED', status: 409 }),
      ok({ balance: 4100 }),
    ];
    const client = fakeClient({ 'GET /friends?limit=1000': friends, 'POST /shop/gift': () => answers.shift()! });
    testAuth.client = client;
    const onSent = vi.fn();
    renderWithProviders(<GiftSheet item={item} onClose={() => undefined} onSent={onSent} />);
    await give();
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/shop/gift')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());
    await give();
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/shop/gift')).toHaveLength(2));
    await screen.findByText(/price/i);
    await give();
    await waitFor(() => expect(onSent).toHaveBeenCalled());
    const keys = client.calls.filter((c) => c.path === '/shop/gift').map((c) => (c.body as { idempotencyKey: string }).idempotencyKey);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });
});

describe('GiftSentNote', () => {
  it('says where the gift went, and how many, with the way there', () => {
    const onOpenChat = vi.fn();
    renderWithProviders(<GiftSentNote itemName="Mountain dawn" to="Şîlan" onOpenChat={onOpenChat} onDismiss={() => undefined} />);
    expect(screen.getByText('Gift sent to Şîlan')).toBeTruthy();
    expect(screen.getByText('1 × Mountain dawn · It’s waiting in your chat with Şîlan.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open the chat' }));
    expect(onOpenChat).toHaveBeenCalledTimes(1);
  });

  it('says how many went when several did', () => {
    renderWithProviders(<GiftSentNote itemName="Gul" quantity={3} to="Şîlan" onOpenChat={() => undefined} onDismiss={() => undefined} />);
    expect(screen.getByText('3 × Gul · It’s waiting in your chat with Şîlan.')).toBeTruthy();
  });
});

describe('ReceivedGifts', () => {
  const SEEN = '2026-11-30T10:00:00Z';
  const HAMO = { id: 'u2', username: 'hamo' };

  it('lists what came with how many of each, one included, and its picture small', async () => {
    testAuth.client = fakeClient({
      'GET /me/gifts': ok({
        gifts: [
          { id: 'g1', sku: 'gift-cay', name: 'Çay', category: 'gift', assetUrl: '/cosmetics/gifts/made-01-cay.png', quantity: 6, from: HAMO, seenAt: SEEN, createdAt: SEEN },
          // from a server older than several at once, which means one
          { id: 'g2', sku: 'gift-gul', name: 'Gul', category: 'gift', assetUrl: null, from: null, seenAt: SEEN, createdAt: SEEN },
        ],
        unseen: 0,
      }),
    } as never);
    const { container } = renderWithProviders(<ReceivedGifts />);
    expect(await screen.findByText('6 × Çay')).toBeTruthy();
    await waitFor(() => expect(container.querySelector('img')?.getAttribute('src')).toBe('https://hevalo.app/cosmetics/small/gifts/made-01-cay.webp'));
    expect(screen.getByText('Gift from hamo')).toBeTruthy();
    expect(screen.getByText('1 × Gul')).toBeTruthy();
  });
});

describe('useUnseenGifts', () => {
  it('reads the count alone, again when a gift arrives, and never on a timer', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let unseen = 1;
    const client = fakeClient({ 'GET /me/gifts/unseen': () => ok({ unseen }) });
    testAuth.client = client;
    const { result } = renderHook(() => useUnseenGifts());
    await waitFor(() => expect(result.current).toBe(1));

    // A minute passes and nothing is asked: there is no poll.
    const asked = client.calls.length;
    await act(async () => {
      vi.advanceTimersByTime(120_000);
    });
    expect(client.calls.length).toBe(asked);
    // The social summary reads friends, groups and notifications too, for one number.
    expect(client.calls.some((c) => c.path === '/me/social')).toBe(false);

    // A gift arrives (GiftArrivals calls this): counted again.
    unseen = 2;
    act(() => refreshGiftBadge());
    await waitFor(() => expect(result.current).toBe(2));
  });

  it('drops as soon as the gifts are on screen, and the count read after the mark has the last word', async () => {
    let marked: (r: unknown) => void = () => undefined;
    testAuth.client = fakeClient({
      'GET /me/gifts/unseen': ok({ unseen: 2 }),
      'GET /me/gifts': ok({ gifts: [], unseen: 2 }),
      'POST /me/gifts/seen': () => new Promise((resolve) => (marked = resolve)),
    } as never);
    const { result } = renderHook(() => useUnseenGifts());
    await waitFor(() => expect(result.current).toBe(2));
    renderWithProviders(<ReceivedGifts />);
    // Cleared before the server has answered the mark.
    await waitFor(() => expect(result.current).toBe(0));
    // The mark did not take: the count read after it says so.
    await act(async () => marked({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    await waitFor(() => expect(result.current).toBe(2));
  });

  it('counts again back from the background, and not after a glance at Control Centre', async () => {
    const listeners: Array<(state: string) => void> = [];
    vi.spyOn(AppState, 'addEventListener').mockImplementation(((_type: string, cb: (state: string) => void) => {
      listeners.push(cb);
      return { remove: () => undefined };
    }) as unknown as typeof AppState.addEventListener);
    const send = (state: string) => act(() => listeners.forEach((cb) => cb(state)));
    const client = fakeClient({ 'GET /me/gifts/unseen': ok({ unseen: 0 }) });
    testAuth.client = client;
    renderHook(() => useUnseenGifts());
    const counts = () => client.calls.filter((c) => c.path === '/me/gifts/unseen').length;
    await waitFor(() => expect(counts()).toBe(1));

    // iOS: inactive and active again, with the app running and its connection open all along.
    send('inactive');
    send('active');
    expect(counts()).toBe(1);

    send('inactive');
    send('background');
    send('active');
    await waitFor(() => expect(counts()).toBe(2));
  });
});
