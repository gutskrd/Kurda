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
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { NO_LAYERS, type RojItem } from '@kurda/shared';
import { DARK, LIGHT } from '../theme/palette';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { RojRow } from './RojRow';
import { resetRoj } from './store';

patchReactNativeWeb({ reduceMotion: true });
const me = testAuth.user;
beforeEach(() => {
  navigation.navigate.mockReset();
  resetRoj();
});
afterEach(() => {
  cleanup();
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

const lit = (testID: string): string | null => within(screen.getByTestId(testID)).getByTestId('rays-up').getAttribute('fill');

describe('the row of faces on Home', () => {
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
    expect([LIGHT.sun, DARK.sun]).toContain(lit('roj-day-n'));
    expect([LIGHT.lockedMark, DARK.lockedMark]).toContain(lit('roj-day-s'));
    fireEvent.click(screen.getByRole('button', { name: 'nur, new' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Roj', { userId: 'n' });
    fireEvent.click(screen.getByRole('button', { name: 'rojin, online' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('UserProfile', { userId: 'o' });
  });

  it('opens the camera from your own face until there is a day of yours, then that day', async () => {
    open([]);
    fireEvent.click(await screen.findByTestId('roj-mine'));
    expect(navigation.navigate).toHaveBeenLastCalledWith('RojMake');
    expect(screen.getByTestId('roj-plus')).toBeTruthy();
    cleanup();

    open([], { own: [item('1', { seen: true })], friends: [] });
    await vi.waitFor(() => expect(screen.queryByTestId('rays-up')).toBeTruthy());
    expect(screen.queryByTestId('roj-plus')).toBeNull();
    expect([LIGHT.sun, DARK.sun]).toContain(lit('roj-mine'));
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
});
