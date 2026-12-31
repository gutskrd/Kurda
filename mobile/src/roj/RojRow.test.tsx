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
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react';
import { NO_LAYERS, type RojItem } from '@kurda/shared';
import { renderWithProviders, settle } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { navigation } from '../play/testing/navigation';
import { RojRow } from './RojRow';
import { resetSending, sendRoj, useSender, type Made, type Sender } from './sending';
import { resetRoj } from './store';

patchReactNativeWeb({ reduceMotion: true });
const me = testAuth.user;
beforeEach(() => {
  navigation.navigate.mockReset();
  resetRoj();
  resetSending();
  share.run.mockReset();
});
afterEach(() => {
  cleanup();
  act(goOnline);
  testAuth.user = me;
  vi.restoreAllMocks();
});

const HOUR = 3_600_000;
const item = (id: string, over: Partial<RojItem> = {}): RojItem => ({
  id,
  kind: 'words',
  picture: null,
  face: null,
  ground: 'meadow',
  card: null,
  layers: NO_LAYERS,
  createdAt: new Date(Date.now() - HOUR).toISOString(),
  expiresAt: new Date(Date.now() + 23 * HOUR).toISOString(),
  seen: false,
  reaction: null,
  ...over,
});
const friend = (id: string, username: string) => ({ id, username, displayName: null, avatarUrl: null });

function open(friends: unknown[], tray: { own: RojItem[]; friends: unknown[] } = { own: [], friends: [] }) {
  testAuth.client = fakeClient({ 'GET /me/social': ok({ friends, unread: {} }), 'GET /roj': ok(tray) });
  renderWithProviders(<RojRow />);
}

/** Whether a card shows a day, and whether it is framed as new. */
const shows = (testID: string): string | null => within(screen.getByTestId(testID)).queryByTestId(/^day-(new|seen)$/)?.getAttribute('data-testid') ?? null;

describe('the row of days on Home', () => {
  it('puts your own first, then new days, days already seen, and friends without one', async () => {
    open(
      [
        { userId: 'a', username: 'away', online: false, lastSeenAt: '2026-10-20T10:00:00Z' },
        { userId: 'o', username: 'rojin', online: true },
        { userId: 'p', username: 'azad', online: true, activity: { kind: 'race', since: '2026-10-21T10:00:00Z' } },
        { userId: 's', username: 'sara', online: false },
      ],
      { own: [], friends: [{ user: friend('s', 'sara'), items: [item('1', { seen: true })] }, { user: friend('n', 'nur'), items: [item('2')] }] },
    );
    await screen.findByRole('button', { name: 'away' });
    await screen.findByRole('button', { name: 'nur, new' });
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['Share your day', 'nur, new', 'sara, seen', 'azad, playing now', 'rojin, online', 'away']);
    expect(shows('roj-day-n')).toBe('day-new');
    // Nothing of a day is seen before it is opened.
    expect(screen.getByTestId('roj-day-n').textContent).toBe('nur');
    expect(shows('roj-day-s')).toBe('day-seen');
    fireEvent.click(screen.getByRole('button', { name: 'nur, new' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Roj', { userId: 'n' });
    fireEvent.click(screen.getByRole('button', { name: 'rojin, online' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('UserProfile', { userId: 'o' });
  });

  it('brings the friends without a day only once the days are known, or could not be read', async () => {
    let answer = (_: unknown): void => {};
    const friends = [{ userId: 'o', username: 'rojin', online: true }];
    const later = (() => new Promise((go) => (answer = go))) as never;
    testAuth.client = fakeClient({ 'GET /me/social': ok({ friends, unread: {} }), 'GET /roj': later });
    renderWithProviders(<RojRow />);
    await settle();
    expect(screen.queryByRole('button', { name: 'rojin, online' })).toBeNull();
    await act(async () => answer(fail({ kind: 'server', status: 503 })));
    expect(screen.getByRole('button', { name: 'rojin, online' })).toBeTruthy();
  });

  it('writes a first name under a face and says the whole one', async () => {
    open([{ userId: 'o', username: 'rojin', displayName: 'Rojîn Ehmed', online: false }], { own: [], friends: [{ user: { ...friend('n', 'nur'), displayName: 'Nûr Dilovan' }, items: [item('2')] }] });
    expect(within(await screen.findByRole('button', { name: 'Nûr Dilovan, new' })).getByText('Nûr')).toBeTruthy();
    expect(within(await screen.findByRole('button', { name: 'Rojîn Ehmed' })).getByText('Rojîn')).toBeTruthy();
  });

  it('opens the camera from your own face until there is a day of yours, then that day', async () => {
    open([]);
    fireEvent.click(await screen.findByTestId('roj-mine'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('RojMake');
    expect(screen.getByTestId('roj-plus')).toBeTruthy();
    cleanup();
    resetRoj();

    open([], { own: [item('1')], friends: [] });
    // Your own is never news to you.
    await vi.waitFor(() => expect(shows('roj-mine')).toBe('day-seen'));
    expect(screen.queryByTestId('roj-plus')).toBeNull();
    fireEvent.click(screen.getByTestId('roj-mine'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Roj', { userId: testAuth.user!.id });
  });

  it('leaves out a day whose hours have run out', async () => {
    open([], { own: [], friends: [{ user: friend('n', 'nur'), items: [item('2', { expiresAt: new Date(Date.now() - 1000).toISOString() })] }] });
    await screen.findByTestId('roj-mine');
    await vi.waitFor(() => expect(testAuth.client.get).toHaveBeenCalledWith('/roj'));
    expect(screen.queryByTestId('roj-day-n')).toBeNull();
  });

  // Posting needs an account, and the empty wall finds people, so a guest with no friends has no row.
  it('is not there for a guest', () => {
    testAuth.user = { ...me!, guest: true };
    open([]);
    expect(screen.queryByTestId('roj-row')).toBeNull();
  });

  describe('while a day of yours is on its way', () => {
    const PHOTO = { uri: 'file:///view.jpg', contentType: 'image/jpeg', width: 1080, height: 1920 };
    const made: Made = { kind: 'photo', view: PHOTO, face: null, swapped: false, corner: 'top-left', ground: 'meadow', things: [] };
    let sender: Sender | null = null;
    function Who(): null {
      sender = useSender();
      return null;
    }
    async function sending(): Promise<void> {
      renderWithProviders(<Who />);
      open([]);
      await screen.findByTestId('roj-mine');
      await act(async () => sendRoj(sender!, made));
    }

    it('shows how far it is as it goes up, and lets the finished one be seen', async () => {
      let arrive: (answer: unknown) => void = () => undefined;
      share.run.mockImplementation(({ onProgress }: { onProgress: (fraction: number) => void }) => {
        onProgress(0.5);
        return new Promise((resolve) => (arrive = resolve));
      });
      await sending();
      expect(screen.getByRole('button', { name: 'Sharing…' }).textContent).toBe('My day');
      expect(screen.getByTestId('roj-going')).toBeTruthy();
      expect(screen.queryByTestId('roj-plus')).toBeNull();
      expect(within(screen.getByTestId('roj-mine')).getByTestId('day-ring')).toBeTruthy();
      fireEvent.click(screen.getByTestId('roj-mine'));
      expect(navigation.navigate).not.toHaveBeenCalled();

      await act(async () => arrive({ ok: true, item: item('new', { kind: 'photo' }) }));
      fireEvent.click(await screen.findByRole('button', { name: 'My day' }));
      expect(navigation.navigate).toHaveBeenLastCalledWith('Roj', { userId: testAuth.user!.id });
    });

    it('says calmly that one without a connection waits, and lets it be changed or thrown away', async () => {
      share.run.mockResolvedValue({ ok: false, error: 'Can’t reach Hevalo right now.', offline: true });
      await sending();
      act(goOffline);
      expect(await screen.findByTestId('roj-waits')).toBeTruthy();
      expect(screen.queryByTestId('roj-stuck')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'My day, Goes out once you’re online' }));
      expect(await screen.findByText('Goes out once you’re online')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
      expect(screen.getByRole('button', { name: 'Change' })).toBeTruthy();
      share.run.mockResolvedValue({ ok: true, item: null });
      act(goOnline);
      await vi.waitFor(() => expect(screen.queryByTestId('roj-waits')).toBeNull());
      expect(share.run).toHaveBeenCalledTimes(2);
    });

    it('keeps one that was refused, to be tried again, changed or thrown away', async () => {
      share.run.mockResolvedValue({ ok: false, error: 'These words are not allowed.' });
      await sending();
      expect(await screen.findByTestId('roj-stuck')).toBeTruthy();
      fireEvent.click(screen.getByTestId('roj-mine'));
      expect(await screen.findByText('These words are not allowed.')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await vi.waitFor(() => expect(share.run).toHaveBeenCalledTimes(2));

      fireEvent.click(await screen.findByRole('button', { name: 'My day, These words are not allowed.' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Change' }));
      expect(navigation.navigate).toHaveBeenLastCalledWith('RojMake', { made });
      expect(screen.queryByTestId('roj-stuck')).toBeNull();
      expect(screen.getByTestId('roj-plus')).toBeTruthy();
    });
  });
});
