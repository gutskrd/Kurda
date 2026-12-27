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
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { FriendStatus } from '@kurda/shared';
import { accountChanged } from '../auth/accountReset';
import { en } from '../i18n/catalogues/en';
import { navigation } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { watchNotices } from '../testing/notices';
import { SnackBar } from '../theme/SnackBar';
import { FollowRequestsScreen } from './FollowRequestsScreen';

/* Who asked to follow a private account: let in, turned down, and turned down by mistake. */

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  testAuth.user = { ...testAuth.user, knownAdult: true };
  navigation.navigate.mockReset();
});
afterEach(() => {
  cleanup();
  act(() => accountChanged());
  vi.restoreAllMocks();
});

const person = (id: string, name: string, status: FriendStatus = 'none') => ({ userId: id, username: name.toLowerCase(), displayName: name, avatarUrl: null, status });
const AZAD = person('a', 'Azad');
const BERFIN = person('b', 'Berfin');

function open(routes: Record<string, unknown> = {}, people: unknown[] = [AZAD, BERFIN]) {
  const client = fakeClient({ 'GET /me/follow-requests': ok({ people, total: people.length, next: null }), ...routes } as never);
  testAuth.client = client;
  renderWithProviders(
    <>
      <FollowRequestsScreen onExit={() => undefined} />
      <SnackBar />
    </>,
  );
  return client;
}
const names = () => screen.queryAllByRole('button', { name: /open profile$/ }).map((b) => b.getAttribute('aria-label')!.split(', ')[1]);
const sent = (client: ReturnType<typeof open>) => client.calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`);

describe('the people who asked to follow you', () => {
  it('are let in with one tap, and can be followed back where they stand', async () => {
    const client = open({ 'POST /me/follow-requests/a': ok({ status: 'follower' }), 'POST /users/a/follow': ok({ status: 'friends' }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Accept, Azad' }));
    expect(screen.queryByRole('button', { name: 'Accept, Azad' })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: 'Follow, Azad' }));
    expect(await screen.findByRole('button', { name: 'Friends, Azad' })).toBeTruthy();
    expect(names()).toEqual(['Azad', 'Berfin']);
    await waitFor(() => expect(sent(client)).toEqual(['POST /me/follow-requests/a', 'POST /users/a/follow']));
  });

  it('leave the list when turned down, and come back when that was a slip', async () => {
    const client = open({ 'DELETE /me/follow-requests/b': ok({ ok: true }), 'PUT /me/follow-requests/b': ok({ ok: true }) });
    await screen.findByRole('button', { name: 'Accept, Berfin' });
    fireEvent.click(screen.getAllByTestId('request-decline')[1]!);
    expect(names()).toEqual(['Azad']);
    fireEvent.click(await screen.findByRole('button', { name: en['common.undo'] }));
    await waitFor(() => expect(names()).toEqual(['Azad', 'Berfin']));
    await waitFor(() => expect(sent(client)).toEqual(['DELETE /me/follow-requests/b', 'PUT /me/follow-requests/b']));
  });

  it('stay to be answered when the answer did not arrive, and go when they had asked no longer', async () => {
    const said = watchNotices();
    open({ 'POST /me/follow-requests/a': fail({ code: 'INTERNAL' }), 'POST /me/follow-requests/b': fail({ code: 'REQUEST_GONE' }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Accept, Azad' }));
    await waitFor(() => expect(said).toHaveBeenCalledTimes(1));
    expect(screen.getByRole('button', { name: 'Accept, Azad' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept, Berfin' }));
    await waitFor(() => expect(names()).toEqual(['Azad']));
    expect(said).toHaveBeenCalledTimes(1);
  });

  it('open their profile from their face, and say so when nobody waits', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'azad, Azad, open profile' }));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'a' });
    cleanup();
    act(() => accountChanged());
    open({}, []);
    expect(await screen.findByText(en['follow.none.requests'])).toBeTruthy();
  });
});
