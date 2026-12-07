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
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { DARK, LIGHT } from '../theme/palette';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { navigation } from '../play/testing/navigation';
import { FriendsRow } from './FriendsRow';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => navigation.navigate.mockReset());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function open(friends: unknown[]) {
  testAuth.client = fakeClient({ 'GET /me/social': ok({ friends, unread: {} }) });
  renderWithProviders(<FriendsRow />);
}

describe('the row of friends on Home', () => {
  /* The rings show only who is around: playing first, then online, then the rest; screen readers hear the same. */
  it('puts friends who are playing first, then those online, each opening their profile', async () => {
    open([
      { userId: 'a', username: 'away', online: false, lastSeenAt: '2026-10-20T10:00:00Z' },
      { userId: 'o', username: 'rojin', online: true },
      { userId: 'p', username: 'azad', online: true, activity: { kind: 'race', since: '2026-10-21T10:00:00Z' } },
    ]);
    await screen.findByRole('button', { name: 'away' });
    const names = screen.getAllByRole('button').map((b) => b.getAttribute('aria-label'));
    expect(names).toEqual(['azad, playing now', 'rojin, online', 'away']);
    fireEvent.click(screen.getByRole('button', { name: 'rojin, online' }));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'o' });
  });

  // Gold is for what is earned, and being in a game is not.
  it('rings a friend in a game in the ink, and nothing in colour', async () => {
    open([{ userId: 'p', username: 'azad', online: true, activity: { kind: 'race', since: '2026-10-21T10:00:00Z' } }]);
    const face = await screen.findByRole('button', { name: 'azad, playing now' });
    const ring = face.querySelector('circle')?.getAttribute('stroke');
    // Whichever theme the harness draws in.
    expect([LIGHT.textPrimary, DARK.textPrimary]).toContain(ring);
    expect(face.querySelectorAll('stop')).toHaveLength(0);
  });

  // Posting is the header’s "+", and the empty wall finds people, so an empty row would only repeat them.
  it('is not there at all until there are friends to show', async () => {
    open([]);
    await vi.waitFor(() => expect(testAuth.client.get).toHaveBeenCalled());
    expect(screen.queryByTestId('friends-row')).toBeNull();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
  });
});
