// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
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

/* Friends: incoming requests are friendship tickets, and asking somebody you may know hands them one. */

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  forgetReach();
});

function open(extra: Record<string, unknown> = {}) {
  const client = fakeClient({
    'GET /friends': ok({ friends: [] }),
    'GET /friends/requests': ok({ requests: [{ userId: 'u3', username: 'rojin', displayName: 'Rojîn' }] }),
    'GET /friends/requests/outgoing': ok({ requests: [] }),
    'GET /friends/suggestions': ok({ suggestions: [{ userId: 'u7', username: 'zana', displayName: 'Zana', mutualCount: 3 }] }),
    'POST /friends/requests': ok({ ok: true }),
    'POST /friends/requests/u3/accept': ok({ ok: true }),
    'POST /friends/requests/u3/decline': ok({ ok: true }),
    ...extra,
  } as never);
  testAuth.client = client;
  renderWithProviders(<SocialScreen onExit={() => undefined} />);
  return client;
}

describe('Friends', () => {
  it('shows a request coming in as who wants to be friends, and accepts it through the same route', async () => {
    const client = open();
    expect(await screen.findByText('Wants to be friends')).toBeTruthy();
    // The screen's title and the list's heading say "Friends" already.
    const before = screen.getAllByText('Friends').length;
    fireEvent.click(screen.getByRole('button', { name: 'Accept friend request from rojin' }));
    // Stamped, and said.
    expect(screen.getAllByText('Friends')).toHaveLength(before + 1);
    expect(screen.queryByRole('button', { name: 'Accept friend request from rojin' })).toBeNull();
    expect(screen.getByText('You and Rojîn are friends now')).toBeTruthy();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/friends/requests/u3/accept')).toBe(true));
  });

  it('adds a friend without typing: your own code to show, or theirs to scan', async () => {
    testAuth.user = { ...testAuth.user, knownAdult: true };
    open();
    fireEvent.click(await screen.findByTestId('friends-code'));
    expect(navigation.navigate).toHaveBeenCalledWith('FriendCode');
    fireEvent.click(screen.getByTestId('friends-scan'));
    expect(navigation.navigate).toHaveBeenCalledWith('ScanCode');
  });

  it('shows no code of your own to an account that cannot be sent a request', async () => {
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
      'DELETE /friends/u5': ok(null),
    });
    await screen.findByText('Dîlan');
    const actions: SheetAction[] = [];
    const stop = hostActions((request) => actions.push(...request.actions));
    fireEvent.click(screen.getByRole('button', { name: 'More about Dîlan' }));
    stop();
    expect(actions.map((a) => a.label)).toEqual(['Remove friend', 'Report', 'Block']);
    actions[0]!.onPress();
    expect(screen.getByText('Dîlan')).toBeTruthy();
    act(() => ask.mock.calls[0]![2]![1]!.onPress!());
    await waitFor(() => expect(screen.queryByText('Dîlan')).toBeNull());
    expect(client.calls).toContainEqual({ method: 'DELETE', path: '/friends/u5', body: undefined });
    ask.mockRestore();
  });

  it('declines through the same route', async () => {
    const client = open();
    fireEvent.click(await screen.findByRole('button', { name: 'Decline friend request from rojin' }));
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/friends/requests/u3/decline')).toBe(true));
  });

  it('turns Add into Requested as it asks, and the person then leaves the suggestions', async () => {
    const client = open();
    fireEvent.click(await screen.findByRole('button', { name: 'Add' }));
    expect(screen.getByRole('button', { name: 'Requested' })).toBeTruthy();
    expect(screen.getByText('Request sent')).toBeTruthy();
    await waitFor(() => expect(client.calls.find((c) => c.method === 'POST' && c.path === '/friends/requests')?.body).toEqual({ userId: 'u7' }));
    await waitFor(() => expect(screen.queryByText('3 mutual friends')).toBeNull());
  });

  it('takes a withdrawn request away at once, once confirmed, and brings it back with the reason when refused', async () => {
    const said = watchNotices();
    const confirm = vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.at(-1)?.onPress?.());
    let answer: (r: unknown) => void = () => undefined;
    let outgoing = [{ userId: 'u9', username: 'baran', displayName: null }];
    open({
      'GET /friends/requests/outgoing': () => ok({ requests: outgoing }),
      'DELETE /friends/requests/u9': () => new Promise((resolve) => (answer = resolve)),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel your request to baran' }));
    // A question with a yes that is not a second Cancel.
    expect(confirm.mock.calls[0]?.[0]).toBe('Withdraw your request to baran?');
    expect((confirm.mock.calls[0]?.[2] ?? []).map((b) => b.text)).toEqual(['Cancel', 'Withdraw request']);
    expect(screen.queryByRole('button', { name: 'Cancel your request to baran' })).toBeNull();
    // Still there on the server, and read again after the refusal.
    outgoing = [{ userId: 'u9', username: 'baran', displayName: null }];
    await act(async () => answer({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(await screen.findByRole('button', { name: 'Cancel your request to baran' })).toBeTruthy();
    expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
    confirm.mockRestore();
  });

  it('brings a declined request back with the reason when the answer did not get through', async () => {
    const said = watchNotices();
    let answer: (r: unknown) => void = () => undefined;
    open({ 'POST /friends/requests/u3/decline': () => new Promise((resolve) => (answer = resolve)) });
    fireEvent.click(await screen.findByRole('button', { name: 'Decline friend request from rojin' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Decline friend request from rojin' })).toBeNull());
    await act(async () => answer({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(await screen.findByRole('button', { name: 'Decline friend request from rojin' })).toBeTruthy();
    expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
  });

  it('leaves somebody just blocked out of every list at once, and brings them back if the block was refused', async () => {
    open({ 'GET /friends': ok({ friends: [{ userId: 'u5', username: 'dilan', displayName: null }] }) });
    expect(await screen.findByText('dilan')).toBeTruthy();
    act(() => hideBlocked('u5'));
    expect(screen.queryByText('dilan')).toBeNull();
    act(() => unhideBlocked('u5'));
    expect(screen.getByText('dilan')).toBeTruthy();
  });

  it('reads the three lists again when pulled down', async () => {
    const client = open();
    await screen.findByText('Wants to be friends');
    const count = (path: string) => client.calls.filter((c) => c.method === 'GET' && c.path === path).length;
    const before = ['/friends', '/friends/requests', '/friends/requests/outgoing'].map(count);
    fireEvent.click(screen.getByTestId('pull-to-refresh'));
    await waitFor(() => expect(['/friends', '/friends/requests', '/friends/requests/outgoing'].map(count)).toEqual(before.map((n) => n + 1)));
  });
});

describe('Finding people', () => {
  const field = () => screen.getByLabelText('Search by name or username…');
  const searches = (client: ReturnType<typeof open>) => client.calls.filter((c) => c.path.startsWith('/users/search')).map((c) => c.path);
  const azad = { userId: 'u2', username: 'azad', displayName: null };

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
