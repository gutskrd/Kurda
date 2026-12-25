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
// The fire as its props: how big it burns, whoever draws it.
vi.mock('../theme/Fire', () => import('../theme/testing/fireProbe'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert } from 'react-native';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { PublicProfileScreen } from './PublicProfileScreen';
import { watchNotices } from '../testing/notices';
import { atHandle } from '../profile/handle';
import { navigation } from '../play/testing/navigation';

/*
 * Another learner's profile: their streak's fire as big as their streak, so a friend a year in shows the Newroz fire.
 */

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function visit(streak: number): void {
  testAuth.client = fakeClient({
    'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran', friendStatus: 'friends', private: false, xp: 9000, streak, achievements: 4 }),
    'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
  });
  renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
}

describe('the streak of another learner', () => {
  it('burns as big as their streak: the Newroz fire after a year', async () => {
    visit(400);
    expect(await screen.findByText('400')).toBeTruthy();
    expect(screen.getByTestId('fire').dataset.stage).toBe('newroz');
  });

  it('is a campfire after nine days, and cold logs with none', async () => {
    visit(9);
    expect(await screen.findByText('9')).toBeTruthy();
    expect(screen.getByTestId('fire').dataset.stage).toBe('campfire');
    cleanup();
    visit(0);
    expect(await screen.findByText(atHandle('baran'))).toBeTruthy();
    expect(screen.getByTestId('fire').dataset.stage).toBe('cold');
  });
});

/**
 * A profile is somebody before it is their numbers: the name they chose, their handle, where they are from, their bio,
 * and what you can do, and only then the streak and XP.
 */
describe('who somebody is', () => {
  const show = (extra: Record<string, unknown>): void => {
    testAuth.client = fakeClient({
      'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran Şêx', friendStatus: 'friends', private: false, xp: 410, streak: 3, achievements: 5, ...extra }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
    });
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
  };

  it('reads how a friend lives with Kurdish in their own words, and nothing where they do not show it', async () => {
    show({ kurdishSign: 'voice' });
    expect(await screen.findByText('I speak Kurdish. Reading it is new to me.')).toBeTruthy();
    cleanup();
    show({ kurdishSign: null });
    expect(await screen.findByText('410')).toBeTruthy();
    expect(screen.queryByTestId('friend-sign')).toBeNull();
  });

  it('shows the same three figures as every profile: Friends says 0 with nobody, and their count with friends', async () => {
    show({});
    expect(await screen.findByText('410')).toBeTruthy();
    expect(screen.getByText('Friends')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy();
    cleanup();
    testAuth.client = fakeClient({
      'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran Şêx', friendStatus: 'friends', private: false, xp: 410, streak: 3 }),
      'GET /users/u2/friends?limit=12': ok({ friends: [{ userId: 'u3', username: 'lorin' }], total: 7 }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
    });
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
    expect(await screen.findByText('7')).toBeTruthy();
    expect(screen.getByText('Friends · 7')).toBeTruthy();
    // The figure opens who they know, as the line under the bio does.
    expect(screen.queryByRole('button', { name: 'lorin' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: '7 Friends' }));
    expect(await screen.findByRole('button', { name: 'lorin' })).toBeTruthy();
  });

  it('leads with the name they chose, with the handle under it, their country and their own words', async () => {
    show({ bio: 'Ez ji çîrokan hez dikim.', country: 'NL' });
    const name = await screen.findByRole('heading', { name: 'Baran Şêx' });
    const handle = screen.getByText(atHandle('baran'));
    // The chosen name first, the handle after it.
    expect(name.compareDocumentPosition(handle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Netherlands')).toBeTruthy();
    expect(screen.getByText('Ez ji çîrokan hez dikim.')).toBeTruthy();
  });

  it('puts the numbers beside their face and what you can do under their name, falling back to the handle where no name was chosen', async () => {
    show({ displayName: null });
    const name = await screen.findByRole('heading', { name: 'baran' });
    const message = screen.getByRole('button', { name: 'Message' });
    const xp = screen.getByText('410');
    expect(xp.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(name.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Nothing is said about a bio that is not there.
    expect(screen.queryByText(/bio/i)).toBeNull();
  });

  /** The server sends somebody's XP inside their level. */
  it('reads their XP from their level, where the server sends it', async () => {
    testAuth.client = fakeClient({
      'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran', friendStatus: 'friends', private: false, streak: 2, achievements: 1, level: { xp: 1385, level: 4 } }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
    });
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
    // shortened beside their face, and said whole to a screen reader
    expect(await screen.findByText('1.3K')).toBeTruthy();
    expect(screen.getByLabelText('1,385 XP')).toBeTruthy();
  });

  it('shows neither their words nor where they are from on a profile that is private', async () => {
    show({ private: true, friendStatus: 'none', bio: 'Ez ji çîrokan hez dikim.', country: 'NL' });
    expect(await screen.findByRole('heading', { name: 'Baran Şêx' })).toBeTruthy();
    expect(screen.queryByText('Ez ji çîrokan hez dikim.')).toBeNull();
    expect(screen.queryByText('Netherlands')).toBeNull();
  });
});

/**
 * What can be done about somebody, as against with them, is behind the ⋯ at the end of the top bar: share their
 * profile, unfriend, report, block. Report and Block are separate items, each one tap from the menu.
 */
describe('the menu about somebody', () => {
  const visitBaran = (friendStatus: string, routes: Record<string, unknown> = {}): ReturnType<typeof fakeClient> => {
    const client = fakeClient({
      'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran Şêx', friendStatus, private: false, xp: 410, streak: 3, achievements: 5 }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
      ...routes,
    });
    testAuth.client = client;
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
    return client;
  };
  /** The choices a sheet was shown with, as their words. */
  const choices = (alert: { mock: { calls: unknown[][] } }, call = 0): string[] =>
    ((alert.mock.calls[call]?.[2] as { text?: string }[] | undefined) ?? []).map((button) => button.text ?? '');

  it('is at the top of the screen, and holds share, report and block, each plainly named', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    visitBaran('none');
    fireEvent.click(await screen.findByRole('button', { name: 'More about Baran Şêx' }));
    expect(alert.mock.calls[0]?.[0]).toBe('Baran Şêx');
    expect(choices(alert)).toEqual(['Share profile', 'Report', 'Block', 'Cancel']);
    // None of it is on the card itself.
    expect(screen.queryByRole('button', { name: 'Block' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Report' })).toBeNull();
  });

  it('ends a friendship from the menu, asked first, and a friend’s card is for writing and playing', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const client = visitBaran('friends', { 'DELETE /friends/u2': ok({ ok: true }) });
    expect(await screen.findByRole('button', { name: 'Message' })).toBeTruthy();
    // The card has no button that only says they are a friend.
    expect(screen.queryByRole('button', { name: /Friends/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'More about Baran Şêx' }));
    expect(choices(alert)).toEqual(['Share profile', 'Remove friend', 'Report', 'Block', 'Cancel']);
    const remove = (alert.mock.calls[0]?.[2] as { text?: string; onPress?: () => void }[]).find((button) => button.text === 'Remove friend');
    remove?.onPress?.();
    // Asked first, by name, before anything is sent.
    expect(client.calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(alert.mock.calls[1]?.[0]).toBe('Remove Baran Şêx as a friend?');
    expect(choices(alert, 1)).toEqual(['Cancel', 'Remove']);
    const confirm = (alert.mock.calls[1]?.[2] as { style?: string; onPress?: () => void }[]).find((button) => button.style === 'destructive');
    confirm?.onPress?.();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/friends/u2')).toBe(true));
  });

  it('ends a friendship as soon as it is confirmed, and brings it back with the reason when refused', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
    const said = watchNotices();
    let answer: (r: unknown) => void = () => undefined;
    visitBaran('friends', { 'DELETE /friends/u2': () => new Promise((resolve) => (answer = resolve)) } as never);
    expect(await screen.findByRole('button', { name: 'Message' })).toBeTruthy();
    // Remove friend is picked from the menu, and the question after it answered yes.
    alert.mockImplementationOnce((_title, _message, buttons) => buttons?.find((b) => b.text === 'Remove friend')?.onPress?.());
    fireEvent.click(screen.getByRole('button', { name: 'More about Baran Şêx' }));
    // No longer friends before the server answers.
    expect(screen.getByRole('button', { name: 'Add friend' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Message' })).toBeNull();
    await act(async () => answer({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(screen.getByRole('button', { name: 'Message' })).toBeTruthy();
    expect(said).toHaveBeenLastCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
  });

  it('leaves their banner in the page’s own colour while they wear no background', async () => {
    visitBaran('none');
    expect(await screen.findByRole('button', { name: 'More about Baran Şêx' })).toBeTruthy();
    expect(screen.queryByTestId('profile-horizon')).toBeNull();
  });
});

/** Baran's profile, as a stranger sees it, without their friendship. */
const BARAN = { userId: 'u2', username: 'baran', displayName: 'Baran', private: false, xp: 10, streak: 0, achievements: 0 };

describe('asking to be friends', () => {
  it('hands the request over from the button, which then says Requested, and takes it back through the same routes', async () => {
    resetHaptics();
    const felt: HapticEvent[] = [];
    const stop = onHaptic((event) => felt.push(event));
    // A confirmation answered yes, as a person tapping its destructive choice would.
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
    let status = 'none';
    const client = fakeClient({
      'GET /users/u2': () => ok({ ...BARAN, friendStatus: status }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
      'POST /friends/requests': () => {
        status = 'pending_out';
        return ok({ ok: true });
      },
      'DELETE /friends/requests/u2': () => {
        status = 'none';
        return ok({ ok: true });
      },
    });
    testAuth.client = client;
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add friend' }));
    expect(await screen.findByRole('button', { name: 'Requested' })).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST' && c.path === '/friends/requests')?.body).toEqual({ userId: 'u2' });
    expect(felt).toEqual(['tap']);
    // Said aloud as it goes.
    expect(await screen.findByText('Request sent')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Requested' }));
    expect(await screen.findByRole('button', { name: 'Add friend' })).toBeTruthy();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/friends/requests/u2')).toBe(true));
    stop();
  });

  it('says Requested before the server answers, sends the withdrawal after it, and goes back with the reason when refused', async () => {
    const said = watchNotices();
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
    const answers: ((r: unknown) => void)[] = [];
    let status = 'none';
    const client = fakeClient({
      'GET /users/u2': () => ok({ ...BARAN, friendStatus: status }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
      'POST /friends/requests': () =>
        new Promise((resolve) =>
          answers.push((r) => {
            status = 'pending_out';
            resolve(r);
          }),
        ),
      'DELETE /friends/requests/u2': () => new Promise((resolve) => answers.push(resolve)),
    } as never);
    testAuth.client = client;
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Add friend' }));
    expect(screen.getByRole('button', { name: 'Requested' })).toBeTruthy();
    // Taken back, once confirmed, before the first has been answered: shown at once, sent after it.
    fireEvent.click(screen.getByRole('button', { name: 'Requested' }));
    expect(screen.getByRole('button', { name: 'Add friend' })).toBeTruthy();
    const writes = () => client.calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`);
    expect(writes()).toEqual(['POST /friends/requests']);
    await act(async () => answers[0]!(ok({ outcome: 'requested' })));
    expect(writes()).toEqual(['POST /friends/requests', 'DELETE /friends/requests/u2']);
    await act(async () => answers[1]!({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    // The withdrawal did not go: the request stands, as the server has it.
    expect(screen.getByRole('button', { name: 'Requested' })).toBeTruthy();
    expect(said).toHaveBeenCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
  });
});

describe('a friend’s garden', () => {
  const garden = { level: 1 as const, things: [{ kind: 'hinar' as const, u: 3, v: 3, stage: 1 as const, ready: false }] };
  const show = (friendStatus: string): void => {
    testAuth.client = fakeClient({
      'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran', friendStatus, private: false, xp: 410, streak: 3, garden }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
    });
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
  };

  it('opens from a friend’s profile', async () => {
    show('friends');
    fireEvent.click(await screen.findByRole('button', { name: 'Visit garden' }));
    expect(navigation.navigate).toHaveBeenCalledWith('FriendGarden', { userId: 'u2' });
  });

  it('is not offered to somebody who is not a friend', async () => {
    show('none');
    expect(await screen.findByText('410')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Visit garden' })).toBeNull();
  });
});

describe('blocking somebody', () => {
  it('leaves their profile at once, once confirmed, and says why when the block was refused', async () => {
    const said = watchNotices();
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.find((b) => b.text === 'Block')?.onPress?.());
    let answer: (r: unknown) => void = () => undefined;
    testAuth.client = fakeClient({
      'GET /users/u2': ok({ ...BARAN, friendStatus: 'friends' }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
      'POST /friends/u2/block': () => new Promise((resolve) => (answer = resolve)),
    } as never);
    const onExit = vi.fn();
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={onExit} />);
    fireEvent.click(await screen.findByRole('button', { name: 'More about Baran' }));
    expect(onExit).toHaveBeenCalledTimes(1);
    await act(async () => answer({ ok: false, error: { kind: 'client', status: 409, code: 'LIMIT_REACHED', message: 'too many' } }));
    expect(said).toHaveBeenCalledWith(expect.any(String));
  });
});
