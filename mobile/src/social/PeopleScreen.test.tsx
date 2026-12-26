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
import { Alert } from 'react-native';
import type { FriendStatus } from '@kurda/shared';
import { accountChanged } from '../auth/accountReset';
import { navigation } from '../play/testing/navigation';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { reachEnd } from '../testing/lists';
import { hostActions, type SheetAction } from '../theme/actionSheet';
import { PeopleScreen } from './PeopleScreen';

/* Who follows somebody, whom they follow and who their friends are. */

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

const person = (id: string, name: string, status: FriendStatus) => ({ userId: id, username: name.toLowerCase(), displayName: name, avatarUrl: null, status });
const page = (people: unknown[], next: string | null = null, total = people.length) => ok({ people, total, next });

function open(userId: string, list: 'followers' | 'following' | 'friends', routes: Record<string, unknown>) {
  const client = fakeClient({ 'POST /me/followers/seen': ok({ ok: true }), ...routes } as never);
  testAuth.client = client;
  renderWithProviders(<PeopleScreen userId={userId} name="Rojda" list={list} onExit={() => undefined} />);
  return client;
}
const names = () => screen.queryAllByRole('button', { name: /open profile$/ }).map((b) => b.getAttribute('aria-label')!.split(', ')[1]);

describe('your followers', () => {
  it('stand the latest first, are looked at from then on, and are followed back in the row', async () => {
    const client = open('me', 'followers', {
      'GET /users/me/people/followers': page([person('a', 'Azad', 'follower'), person('b', 'Berfin', 'friends')]),
      'POST /users/a/follow': ok({ status: 'friends' }),
    });
    expect(await screen.findByRole('button', { name: 'Friends, Berfin' })).toBeTruthy();
    expect(names()).toEqual(['Azad', 'Berfin']);
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/me/followers/seen')).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: 'Follow, Azad' }));
    expect(screen.getByRole('button', { name: 'Friends, Azad' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'azad, Azad, open profile' }));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'a' });
  });

  it('are taken off the list from the menu, after a yes, and leave it at once', async () => {
    const ask = vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.at(-1)?.onPress?.());
    const client = open('me', 'followers', { 'GET /users/me/people/followers': page([person('a', 'Azad', 'follower')]), 'DELETE /me/followers/a': ok({ status: 'none' }) });
    const more = await screen.findByRole('button', { name: 'More about Azad' });
    const actions: SheetAction[] = [];
    const stop = hostActions((request) => actions.push(...request.actions));
    fireEvent.click(more);
    stop();
    expect(actions.map((a) => a.label)).toEqual(['Remove follower', 'Report', 'Block']);
    act(() => actions[0]!.onPress());
    expect(ask.mock.calls[0]?.slice(0, 2)).toEqual(['Remove Azad from your followers?', 'They are not told.']);
    expect(names()).toEqual([]);
    expect(screen.getByText('No followers yet')).toBeTruthy();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/me/followers/a')).toBe(true));
  });
});

describe('whom you follow', () => {
  it('stop with the button in their row, and stay there to be followed again', async () => {
    const client = open('me', 'following', { 'GET /users/me/people/following': page([person('a', 'Azad', 'following')]), 'DELETE /users/a/follow': ok({ status: 'none' }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Following, Azad' }));
    expect(screen.getByRole('button', { name: 'Follow, Azad' })).toBeTruthy();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/users/a/follow')).toBe(true));
    expect(names()).toEqual(['Azad']);
    // Only your followers are new to you.
    expect(client.calls.some((c) => c.path === '/me/followers/seen')).toBe(false);
  });

  it('are nobody at first, with the way to find somebody', async () => {
    open('me', 'friends', { 'GET /users/me/people/friends': page([]) });
    expect(await screen.findByText('No friends yet')).toBeTruthy();
    expect(screen.getByText('When you follow each other, you are friends.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Find friends' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Search');
  });
});

describe('somebody else’s people', () => {
  it('turn from one list to the next under their name, with yourself among them and nothing to end', async () => {
    const client = open('u2', 'following', {
      'GET /users/u2/people/following': page([person('me', 'Rojda', 'self'), person('a', 'Azad', 'none')]),
      'GET /users/u2/people/followers': page([person('b', 'Berfin', 'none')]),
    });
    expect(await screen.findByRole('button', { name: 'Follow, Azad' })).toBeTruthy();
    expect(screen.queryByTestId('follow-me')).toBeNull();
    expect(screen.queryByRole('button', { name: /^More about/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Followers' }));
    expect(await screen.findByRole('button', { name: 'Follow, Berfin' })).toBeTruthy();
    expect(names()).toEqual(['Berfin']);
    expect(client.calls.some((c) => c.path === '/me/followers/seen')).toBe(false);
  });

  it('come a page at a time, and are searched by name on the server', async () => {
    const client = open('u2', 'followers', {
      'GET /users/u2/people/followers': page([person('a', 'Azad', 'none')], 'c1', 2),
      'GET /users/u2/people/followers?cursor=c1': page([person('a', 'Azad', 'none'), person('b', 'Berfin', 'none')], null, 2),
      'GET /users/u2/people/followers?q=ber': page([person('b', 'Berfin', 'none')]),
      'GET /users/u2/people/followers?q=x': page([]),
    });
    expect(await screen.findByRole('button', { name: 'Follow, Azad' })).toBeTruthy();
    await reachEnd('people-list', () => client.calls.some((c) => c.path.includes('cursor=c1')));
    // Somebody already shown is not shown twice.
    await waitFor(() => expect(names()).toEqual(['Azad', 'Berfin']));
    const field = screen.getByLabelText('Search by name or username…');
    fireEvent.change(field, { target: { value: 'be' } });
    fireEvent.change(field, { target: { value: 'ber' } });
    await waitFor(() => expect(names()).toEqual(['Berfin']));
    expect(client.calls.some((c) => c.path.endsWith('q=be'))).toBe(false);
    fireEvent.change(field, { target: { value: 'x' } });
    expect(await screen.findByText('No one found.')).toBeTruthy();
    // Cleared, the whole list is back as it was.
    fireEvent.change(field, { target: { value: '' } });
    await waitFor(() => expect(names()).toEqual(['Azad', 'Berfin']));
  });

  it('say why they could not be read, and are asked again', async () => {
    let up = false;
    open('u2', 'followers', {
      'GET /users/u2/people/followers': () => (up ? page([person('a', 'Azad', 'none')]) : { ok: false, error: { kind: 'server', message: 'down', status: 503 } }),
    });
    const again = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByText('No followers yet')).toBeNull();
    up = true;
    fireEvent.click(again);
    expect(await screen.findByRole('button', { name: 'Follow, Azad' })).toBeTruthy();
  });
});
