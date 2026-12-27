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
vi.mock('../theme/Pressable', () => import('../testing/reach'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert } from 'react-native';
import { forgetReach } from '../testing/reach';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { navigation } from '../play/testing/navigation';
import { SocialScreen } from './SocialScreen';
import { hideBlocked, unhideBlocked } from './blocks';
import { watchNotices } from '../testing/notices';
import { hostActions, type SheetAction } from '../theme/actionSheet';

/* Friends: who follows you and you them, who is new among your followers, and people to follow. */

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  testAuth.user = { ...testAuth.user, knownAdult: true };
});
afterEach(() => {
  cleanup();
  forgetReach();
});

function open(extra: Record<string, unknown> = {}) {
  const client = fakeClient({
    'GET /friends': ok({ friends: [] }),
    'GET /me/followers/new': ok({ people: [{ userId: 'u3', username: 'rojin', displayName: 'Rojîn', avatarUrl: null, status: 'follower' }], total: 1 }),
    'GET /friends/suggestions': ok({ suggestions: [{ userId: 'u7', username: 'zana', displayName: 'Zana', mutualCount: 3 }] }),
    'POST /users/u7/follow': ok({ status: 'following' }),
    ...extra,
  } as never);
  testAuth.client = client;
  renderWithProviders(<SocialScreen onExit={() => undefined} />);
  return client;
}

describe('Friends', () => {
  it('puts who has just followed you first, on the way to all your followers', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'New followers\u00A0·\u00A01, Rojîn' }));
    expect(navigation.navigate).toHaveBeenCalledWith('People', { userId: 'me', name: expect.any(String), list: 'followers' });
  });

  it('adds a friend without typing: your own code to show, or theirs to scan', async () => {
    open();
    fireEvent.click(await screen.findByTestId('friends-code'));
    expect(navigation.navigate).toHaveBeenCalledWith('FriendCode');
    fireEvent.click(screen.getByTestId('friends-scan'));
    expect(navigation.navigate).toHaveBeenCalledWith('ScanCode');
  });

  it('shows no code of your own to an account others cannot add by one', async () => {
    testAuth.user = { ...testAuth.user, knownAdult: false };
    open();
    expect(await screen.findByTestId('friends-scan')).toBeTruthy();
    expect(screen.queryByTestId('friends-code')).toBeNull();
  });

  it('has a friend’s name, whether they are here, and a button each to write to them and to play', async () => {
    open({
      'GET /friends': ok({
        friends: [
          { userId: 'u5', username: 'dilan', displayName: 'Dîlan', online: true },
          { userId: 'u6', username: 'azad', displayName: 'Azad', online: false },
        ],
      }),
    });
    expect(await screen.findByText('Dîlan')).toBeTruthy();
    expect(screen.getAllByTestId('person-online')).toHaveLength(1);
    expect(screen.getByText('Online')).toBeTruthy();
    expect(screen.getByText(/@azad/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Message Dîlan' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Chat', { userId: 'u5', username: 'dilan', displayName: 'Dîlan' });
    expect(screen.getByRole('button', { name: 'Play with Dîlan' })).toBeTruthy();
  });

  it('ends a friendship from the menu on their row, once it is confirmed', async () => {
    const ask = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const client = open({
      'GET /friends': ok({ friends: [{ userId: 'u5', username: 'dilan', displayName: 'Dîlan' }] }),
      'DELETE /users/u5/follow': ok({ status: 'follower' }),
    });
    await screen.findByText('Dîlan');
    const actions: SheetAction[] = [];
    const stop = hostActions((request) => actions.push(...request.actions));
    fireEvent.click(screen.getByRole('button', { name: 'More about Dîlan' }));
    stop();
    expect(actions.map((a) => a.label)).toEqual(['Unfollow', 'Remove follower', 'Report', 'Block']);
    actions[0]!.onPress();
    expect(ask.mock.calls[0]?.slice(0, 2)).toEqual(['Unfollow Dîlan?', 'You will no longer be friends.']);
    expect(screen.getByText('Dîlan')).toBeTruthy();
    act(() => ask.mock.calls[0]![2]![1]!.onPress!());
    expect(screen.queryByText('Dîlan')).toBeNull();
    await waitFor(() => expect(client.calls).toContainEqual({ method: 'DELETE', path: '/users/u5/follow', body: undefined }));
    ask.mockRestore();
  });

  it('brings a friend back with the reason when stopping did not get through', async () => {
    const said = watchNotices();
    const ask = vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.at(-1)?.onPress?.());
    let answer: (r: unknown) => void = () => undefined;
    open({
      'GET /friends': ok({ friends: [{ userId: 'u5', username: 'dilan', displayName: 'Dîlan' }] }),
      'DELETE /me/followers/u5': () => new Promise((resolve) => (answer = resolve)),
    });
    await screen.findByText('Dîlan');
    const actions: SheetAction[] = [];
    const stop = hostActions((request) => actions.push(...request.actions));
    fireEvent.click(screen.getByRole('button', { name: 'More about Dîlan' }));
    stop();
    act(() => actions[1]!.onPress());
    expect(ask.mock.calls[0]?.slice(0, 2)).toEqual(['Remove Dîlan from your followers?', 'You will no longer be friends. They are not told.']);
    expect(screen.queryByText('Dîlan')).toBeNull();
    await act(async () => answer({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(screen.getByText('Dîlan')).toBeTruthy();
    expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
    ask.mockRestore();
  });

  it('follows somebody you may know at once, and stops again with the same button', async () => {
    const client = open({ 'DELETE /users/u7/follow': ok({ status: 'none' }) });
    fireEvent.click(await screen.findByRole('button', { name: 'Follow, Zana' }));
    fireEvent.click(screen.getByRole('button', { name: 'Following, Zana' }));
    expect(screen.getByRole('button', { name: 'Follow, Zana' })).toBeTruthy();
    // They stay where they were, with why they were suggested.
    expect(screen.getByText('3 mutual friends')).toBeTruthy();
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/users/u7/follow').map((c) => c.method)).toEqual(['POST', 'DELETE']));
  });

  it('asks a young reader before each follow, and follows only after a yes', async () => {
    testAuth.user = { ...testAuth.user, knownAdult: false };
    const ask = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Follow, Zana' }));
    expect(ask.mock.calls[0]?.slice(0, 2)).toEqual(['Follow Zana?', 'If they follow you back, you are friends and can write to each other.']);
    expect(screen.getByRole('button', { name: 'Follow, Zana' })).toBeTruthy();
    act(() => ask.mock.calls[0]![2]![1]!.onPress!());
    expect(screen.getByRole('button', { name: 'Following, Zana' })).toBeTruthy();
    ask.mockRestore();
  });

  it('leaves somebody just blocked out of every list at once, and brings them back if the block was refused', async () => {
    open({ 'GET /friends': ok({ friends: [{ userId: 'u5', username: 'dilan', displayName: null }] }) });
    expect(await screen.findByText('dilan')).toBeTruthy();
    act(() => hideBlocked('u5'));
    expect(screen.queryByText('dilan')).toBeNull();
    act(() => unhideBlocked('u5'));
    expect(screen.getByText('dilan')).toBeTruthy();
  });

  it('reads both lists again when pulled down', async () => {
    const client = open();
    await screen.findByTestId('new-followers');
    const count = (path: string) => client.calls.filter((c) => c.method === 'GET' && c.path === path).length;
    const before = ['/friends', '/me/followers/new'].map(count);
    fireEvent.click(screen.getByTestId('pull-to-refresh'));
    await waitFor(() => expect(['/friends', '/me/followers/new'].map(count)).toEqual(before.map((n) => n + 1)));
  });
});

describe('Finding people', () => {
  const field = () => screen.getByLabelText('Search by name or username…');
  const searches = (client: ReturnType<typeof open>) => client.calls.filter((c) => c.path.startsWith('/users/search')).map((c) => c.path);
  const azad = { userId: 'u2', username: 'azad', displayName: null, status: 'none' };

  it('waits for a pause in typing, and asks once for what was typed by then', async () => {
    const client = open({ 'GET /users/search?q=azad': ok({ results: [azad] }) });
    await screen.findByText('Zana');
    for (const value of ['az', 'aza', 'azad']) fireEvent.change(field(), { target: { value } });
    expect(await screen.findByRole('button', { name: 'azad, open profile' })).toBeTruthy();
    expect(searches(client)).toEqual(['/users/search?q=azad']);
  });

  it('lets go of an answer that comes back after the field was cleared', async () => {
    let answer: ((v: unknown) => void) | null = null;
    open({ 'GET /users/search?q=az': () => new Promise((go) => (answer = go)) });
    await screen.findByText('Zana');
    fireEvent.change(field(), { target: { value: 'az' } });
    await waitFor(() => expect(answer).not.toBeNull());
    fireEvent.change(field(), { target: { value: '' } });
    await act(async () => answer!(ok({ results: [azad] })));
    expect(screen.queryByText('azad')).toBeNull();
    expect(screen.getByText('Zana')).toBeTruthy();
  });

  it('says when it could not search, rather than that nobody was found, and tries again', async () => {
    let calls = 0;
    open({
      'GET /users/search?q=azad': () => (++calls === 1 ? { ok: false, error: { kind: 'server', message: 'unavailable', status: 503 } } : ok({ results: [azad] })),
    });
    await screen.findByText('Zana');
    fireEvent.change(field(), { target: { value: 'azad' } });
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(screen.queryByText('No one found.')).toBeNull();
    expect(await screen.findByRole('button', { name: 'azad, open profile' })).toBeTruthy();
  });
});
