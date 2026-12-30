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
const share = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('./share', async (real) => ({ ...(await real<object>()), shareRoj: share.run }));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo, AppState, type AppStateStatus } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { deviceStore } from '../keyboard/deviceStore';
import { SNACK_ACTION_MS, SnackBar } from '../theme/SnackBar';
import { draftOf, resetSending, sendAgain, sendRoj, takeBack, useKeepSending, useSender, useSending, type Made, type Sender, type Sending } from './sending';

const VIEW = { uri: 'file:///view.jpg', contentType: 'image/jpeg', width: 1080, height: 1920 };
const FACE = { uri: 'file:///face.jpg', contentType: 'image/jpeg', width: 1080, height: 1920 };
const made = (over: Partial<Made> = {}): Made => ({ kind: 'rubiru', view: VIEW, face: FACE, swapped: false, corner: 'top-left', ground: 'meadow', things: [], ...over });
const KEY = 'hevalo_roj_sending_v1';

let jobs: readonly Sending[] = [];
let sender: Sender | null = null;
function Home({ open = true }: { open?: boolean }): null {
  sender = useSender();
  jobs = useSending();
  useKeepSending(open);
  return null;
}
/** What each try is told, in turn; the ones past the list never answer. */
const answers = (...list: unknown[]): void => {
  share.run.mockImplementation(() => (list.length > 0 ? Promise.resolve(list.shift()) : new Promise(() => undefined)));
};
const settle = () => act(async () => undefined);
const HOUR = 3_600_000;

beforeEach(async () => {
  share.run.mockReset();
  resetSending();
  testAuth.client = fakeClient({ 'GET /roj': ok({ own: [], friends: [] }) });
  await deviceStore.remove(KEY);
  goOnline();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a day on its way up', () => {
  it('goes up behind whatever comes next, one after the other', async () => {
    answers({ ok: true, item: null }, { ok: true, item: null });
    renderWithProviders(<Home />);
    await settle();
    act(() => {
      sendRoj(sender!, made({ kind: 'photo', face: null }));
      sendRoj(sender!, made());
    });
    expect(jobs).toHaveLength(2);
    await vi.waitFor(() => expect(jobs).toHaveLength(0));
    expect(share.run.mock.calls.map(([a]) => a.draft.kind)).toEqual(['photo', 'rubiru']);
    expect(await deviceStore.get(KEY)).toBeNull();
  });

  it('goes on by itself when the connection is back, and asks its owner when it was refused', async () => {
    answers({ ok: false, error: 'No connection', offline: true }, { ok: false, error: 'These words are not allowed.' }, { ok: true, item: null });
    renderWithProviders(<Home />);
    await settle();
    act(() => sendRoj(sender!, made()));
    await vi.waitFor(() => expect(jobs[0]).toMatchObject({ error: 'No connection', offline: true }));
    act(() => goOffline());
    act(() => goOnline());
    await vi.waitFor(() => expect(jobs[0]).toMatchObject({ error: 'These words are not allowed.', offline: false }));
    expect(share.run).toHaveBeenCalledTimes(2);
    act(() => sendAgain(sender!, jobs[0]!.id));
    await vi.waitFor(() => expect(jobs).toHaveLength(0));
  });

  it('is picked up again after the app was closed, unless it has grown old', async () => {
    const was = (at: number) => ({ made: made(), at, kept: { checked: true, asked: false, keys: [[VIEW.uri, 'k1']] } });
    await deviceStore.set(KEY, JSON.stringify({ userId: testAuth.user!.id, jobs: [was(Date.now() - 30 * HOUR), was(Date.now() - 3 * HOUR), was(Date.now() - 60_000)] }));
    answers();
    renderWithProviders(<Home />);
    await vi.waitFor(() => expect(jobs).toHaveLength(2));
    // Three hours old waits for a word from its owner; a minute old goes on with the picture it already sent.
    expect(jobs.map((job) => job.error)).toEqual(['', null]);
    await vi.waitFor(() => expect(share.run).toHaveBeenCalledTimes(1));
    expect(share.run.mock.calls[0]![0].kept.keys.get(VIEW.uri)).toBe('k1');
  });

  it('is gone from the phone once it is thrown away or posts are switched off', async () => {
    answers({ ok: false, error: 'No.' });
    renderWithProviders(<Home />);
    await settle();
    act(() => sendRoj(sender!, made()));
    await vi.waitFor(() => expect(jobs[0]?.error).toBe('No.'));
    expect(await deviceStore.get(KEY)).not.toBeNull();
    act(() => takeBack(jobs[0]!.id));
    expect(jobs).toHaveLength(0);
    expect(await deviceStore.get(KEY)).toBeNull();
    cleanup();

    answers();
    act(() => sendRoj(sender!, made()));
    renderWithProviders(<Home open={false} />);
    await settle();
    expect(jobs).toHaveLength(0);
    expect(await deviceStore.get(KEY)).toBeNull();
  });

  it('shares the pictures as they stood: the large one first, and the corner of the small one', () => {
    expect(draftOf(made({ swapped: true, corner: 'bottom-right' }))).toMatchObject({ picture: FACE, face: VIEW, layers: { corner: 'bottom-right' } });
    expect(draftOf(made({ kind: 'photo', face: null, swapped: true, corner: 'bottom-right' }))).toMatchObject({ picture: VIEW, face: null });
    expect(draftOf(made({ kind: 'photo', face: null, corner: 'bottom-right' })).layers.corner).toBeUndefined();
  });

  it('shares a page of words as the other side of one photo, whichever of the two pictures was the large one', () => {
    const page = { text: 'Roj baş', ground: 'dawn', font: 'book', first: true } as const;
    const layers = { texts: [], stickers: [], word: null, corner: 'top-right', page };
    expect(draftOf(made({ kind: 'photo', face: null, corner: 'top-right', page }))).toMatchObject({ kind: 'photo', picture: VIEW, face: null, layers });
    // The smaller picture of a Rûbirû stays behind, and does not go up.
    expect(draftOf(made({ corner: 'top-right', page }))).toMatchObject({ kind: 'photo', picture: VIEW, face: null, layers });
    expect(draftOf(made({ corner: 'top-right', page, swapped: true }))).toMatchObject({ kind: 'photo', picture: FACE, face: null, layers });
  });
});

describe('a video that is being made ready', () => {
  it('has its writer’s row read again until it is there', async () => {
    vi.useFakeTimers();
    const item = { id: 'r1', kind: 'video', layers: { texts: [], stickers: [], word: null }, createdAt: new Date().toISOString() };
    let row = [{ ...item, making: true }] as object[];
    const client = fakeClient({ 'GET /roj': () => ok({ own: row, friends: [] }) });
    testAuth.client = client;
    const reads = () => client.calls.filter((c) => c.method === 'GET' && c.path === '/roj').length;
    renderWithProviders(<Home />);
    await settle();
    answers({ ok: true, item: row[0] });
    act(() => sendRoj(sender!, made({ kind: 'video', view: null, face: null, film: { uri: 'file:///clip.mp4', ms: 6000 } })));
    await settle();
    expect(share.run.mock.calls[0]![0].draft).toMatchObject({ kind: 'video', picture: null, film: { uri: 'file:///clip.mp4' } });
    const before = reads();
    await act(async () => vi.advanceTimersByTimeAsync(8_000));
    expect(reads()).toBe(before + 1);
    row = [item];
    await act(async () => vi.advanceTimersByTimeAsync(12_000));
    expect(reads()).toBe(before + 2);
    await act(async () => vi.advanceTimersByTimeAsync(60_000));
    expect(reads()).toBe(before + 2);
  });
});

describe('a day that can still be taken back', () => {
  const withUndo = async (): Promise<void> => {
    vi.useFakeTimers();
    vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
    renderWithProviders(
      <>
        <Home />
        <SnackBar />
      </>,
    );
    await settle();
  };
  const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  it('waits on the phone while Undo is offered, and goes up once the offer is gone', async () => {
    answers({ ok: true, item: null });
    await withUndo();
    act(() => sendRoj(sender!, made(), vi.fn()));
    expect(screen.getByTestId('snack').textContent).toContain('Sharing…');
    await pass(SNACK_ACTION_MS - 500);
    expect(share.run).not.toHaveBeenCalled();
    expect(jobs).toHaveLength(1);
    await pass(2000);
    expect(share.run).toHaveBeenCalledTimes(1);
    expect(jobs).toHaveLength(0);
  });

  it('is gone from the phone when it is taken back, and nothing of it is ever sent', async () => {
    const undo = vi.fn();
    await withUndo();
    act(() => sendRoj(sender!, made(), undo));
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(undo).toHaveBeenCalledTimes(1);
    expect(jobs).toHaveLength(0);
    await pass(120_000);
    expect(share.run).not.toHaveBeenCalled();
    expect(await deviceStore.get(KEY)).toBeNull();
  });

  it('goes up when the phone is put away, without waiting for the offer', async () => {
    answers({ ok: true, item: null });
    const listen = vi.spyOn(AppState, 'addEventListener');
    await withUndo();
    act(() => sendRoj(sender!, made(), vi.fn()));
    const heard = listen.mock.calls.filter(([type]) => type === 'change').map(([, on]) => on as (state: AppStateStatus) => void);
    await act(async () => heard.forEach((on) => on('background')));
    await pass(50);
    expect(share.run).toHaveBeenCalledTimes(1);
  });

  it('lets the first go when a second is shared, and offers to take back only the second', async () => {
    answers({ ok: true, item: null });
    const [first, second] = [vi.fn(), vi.fn()];
    await withUndo();
    act(() => sendRoj(sender!, made({ kind: 'photo', face: null }), first));
    await pass(300);
    act(() => sendRoj(sender!, made(), second));
    await pass(300);
    expect(share.run.mock.calls.map(([a]) => a.draft.kind)).toEqual(['photo']);
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    await pass(120_000);
    expect(share.run).toHaveBeenCalledTimes(1);
  });
});
