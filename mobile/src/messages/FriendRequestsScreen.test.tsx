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
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { OPEN_CONTROLS } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import type { ApiResult } from '../api/types';
import { navigation } from '../play/testing/navigation';
import { SupervisionProvider } from '../parental/supervision';
import { UnreadProvider, useUnread } from './unread';
import { FriendRequestsScreen } from './FriendRequestsScreen';
import { watchNotices } from '../testing/notices';

patchReactNativeWeb({ reduceMotion: true });
const ME = { ...testAuth.user };
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const serverDown: ApiResult<never> = { ok: false, error: { kind: 'server', message: 'unavailable', status: 503 } };
const unread = {
  'GET /chat/unread': ok({ direct: [], groups: [] }),
  'GET /me/notifications/unread-count': ok({ count: 0 }),
  'GET /me/gifts/unseen': ok({ unseen: 0 }),
};

function open(routes: Record<string, unknown>) {
  testAuth.client = fakeClient({ ...unread, ...routes } as never);
  renderWithProviders(
    <UnreadProvider>
      <FriendRequestsScreen onExit={() => undefined} />
    </UnreadProvider>,
  );
}

describe('friend requests', () => {
  // A list that could not be loaded is not the same as nobody asking.
  it('says it could not load, rather than that nobody has asked, and tries again', async () => {
    let calls = 0;
    open({
      'GET /friends/requests': () => (++calls === 1 ? serverDown : ok({ requests: [{ userId: 'u3', username: 'rojin' }] })),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(screen.queryByText('No requests waiting')).toBeNull();
    expect(await screen.findByRole('button', { name: 'rojin' })).toBeTruthy();
  });

  it('puts a request back when the answer does not get through', async () => {
    let answer: (r: ApiResult<never>) => void = () => undefined;
    open({
      'GET /friends/requests': ok({ requests: [{ userId: 'u3', username: 'rojin' }] }),
      'POST /friends/requests/u3/accept': () => new Promise<ApiResult<never>>((resolve) => (answer = resolve)),
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Accept friend request from rojin' }));
    // Gone at once, as an answered request is …
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Accept friend request from rojin' })).toBeNull());
    // … and back when the server could not take the answer.
    answer(serverDown);
    expect(await screen.findByRole('button', { name: 'Accept friend request from rojin' })).toBeTruthy();
  });
});

describe('the request count', () => {
  function Count(): React.JSX.Element {
    return <span data-testid="requests">{useUnread().counts.requests}</span>;
  }

  it('drops as a request is answered, before the server has it, and comes back with the reason when refused', async () => {
    const said = watchNotices();
    let answer: (r: ApiResult<never>) => void = () => undefined;
    testAuth.client = fakeClient({
      ...unread,
      'GET /friends/requests': ok({ requests: [{ userId: 'u3', username: 'rojin' }] }),
      'POST /friends/requests/u3/decline': () => new Promise<ApiResult<never>>((resolve) => (answer = resolve)),
    } as never);
    renderWithProviders(
      <UnreadProvider>
        <Count />
        <FriendRequestsScreen onExit={() => undefined} />
      </UnreadProvider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Decline friend request from rojin' }));
    await waitFor(() => expect(screen.getByTestId('requests').textContent).toBe('0'));
    await act(async () => answer({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(screen.getByTestId('requests').textContent).toBe('1');
    expect(await screen.findByRole('button', { name: 'Decline friend request from rojin' })).toBeTruthy();
    expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
  });
});

describe('friend requests, as friendship tickets', () => {
  // Somebody without a display name is named once, by handle, with their own picture.
  it('says who is asking once, with the face they have everywhere else', async () => {
    open({ 'GET /friends/requests': ok({ requests: [{ userId: 'u3', username: 'rojin', avatarUrl: 'https://hevalo.app/cosmetics/avatars/default-01.png' }] }) });
    expect(await screen.findByText('Wants to be friends')).toBeTruthy();
    expect(screen.getAllByText('rojin')).toHaveLength(1);
    expect(screen.queryByText('rojin wants to be friends')).toBeNull();
    expect(document.querySelector('img[src="https://hevalo.app/cosmetics/avatars/default-01.png"]')).toBeTruthy();
  });

  it('shows who wants to be friends, stamps an accepted one "Friends", and offers the first message', async () => {
    let posted = '';
    open({
      'GET /friends/requests': ok({ requests: [{ userId: 'u3', username: 'rojin', displayName: 'Rojîn' }] }),
      'POST /friends/requests/u3/accept': () => {
        posted = 'accept';
        return ok({ ok: true });
      },
    });
    expect(await screen.findByText('Rojîn wants to be friends')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Accept friend request from rojin' }));
    // The same answer, through the same route as ever.
    expect(screen.getByText('Friends')).toBeTruthy();
    await waitFor(() => expect(posted).toBe('accept'));
    // A screen reader hears it.
    expect(await screen.findByText('You and Rojîn are friends now')).toBeTruthy();
    // The ticket stays, with the way into their conversation.
    fireEvent.click(screen.getByRole('button', { name: 'Say hi' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Chat', { userId: 'u3', username: 'rojin', displayName: 'Rojîn' });
  });

  it('declines through the same route, and under Reduce Motion the ticket is gone at once', async () => {
    let posted = '';
    open({
      'GET /friends/requests': ok({ requests: [{ userId: 'u4', username: 'baran' }] }),
      'POST /friends/requests/u4/decline': () => {
        posted = 'decline';
        return ok({ ok: true });
      },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Decline friend request from baran' }));
    expect(screen.queryByRole('button', { name: 'baran' })).toBeNull();
    await waitFor(() => expect(posted).toBe('decline'));
  });

  it('reads the requests again when pulled down', async () => {
    open({ 'GET /friends/requests': ok({ requests: [{ userId: 'u3', username: 'rojin', displayName: 'Rojîn' }] }) });
    const client = testAuth.client as ReturnType<typeof fakeClient>;
    await screen.findByText('Rojîn wants to be friends');
    const count = () => client.calls.filter((c) => c.method === 'GET' && c.path === '/friends/requests').length;
    const before = count();
    fireEvent.click(screen.getByTestId('pull-to-refresh'));
    await waitFor(() => expect(count()).toBe(before + 1));
  });
});

describe('friend requests a parent switched off', () => {
  afterEach(() => {
    testAuth.user = ME;
  });

  it('shows who asked with the parental note, and no way to accept or decline', async () => {
    const supervision = { controls: { ...OPEN_CONTROLS, friends: false }, minutesToday: 0, timeZone: 'UTC', paused: null, resumesAt: null };
    testAuth.user = { ...ME, supervision };
    testAuth.client = fakeClient({
      ...unread,
      'POST /me/usage': ok(supervision),
      'GET /friends/requests': ok({ requests: [{ userId: 'u3', username: 'rojin', displayName: 'Rojîn' }] }),
    } as never);
    renderWithProviders(
      <SupervisionProvider>
        <UnreadProvider>
          <FriendRequestsScreen onExit={() => undefined} />
        </UnreadProvider>
      </SupervisionProvider>,
    );
    expect(await screen.findByText('Rojîn wants to be friends')).toBeTruthy();
    expect(screen.getByTestId('parental-note').textContent).toBe('Your parent turned this off.');
    expect(screen.queryByRole('button', { name: 'Accept friend request from rojin' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Decline friend request from rojin' })).toBeNull();
    // Who asked can still be looked at.
    fireEvent.click(screen.getByRole('button', { name: 'rojin, Rojîn' }));
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u3' });
  });
});
