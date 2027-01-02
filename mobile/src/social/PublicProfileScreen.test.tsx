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
// The fire as its props: how big it burns, whoever draws it.
vi.mock('../theme/Fire', () => import('../theme/testing/fireProbe'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert } from 'react-native';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { en } from '../i18n/catalogues/en';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { PersonRow } from './PersonRow';
import { PublicProfileScreen } from './PublicProfileScreen';
import { watchNotices } from '../testing/notices';
import { atHandle } from '../profile/handle';
import { navigation } from '../play/testing/navigation';

/*
 * Another learner's profile: their streak's fire as big as their streak, so a friend a year in shows the Newroz fire.
 */

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  testAuth.user = { ...testAuth.user, knownAdult: true };
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** What the web's React Native keeps on an element for its layout handler. */
type Measured = Element & { __reactLayoutHandler?: (event: unknown) => void };

const COUNTS = { posts: 12, followers: 410, following: 36 };

function visit(streak: number): void {
  testAuth.client = fakeClient({
    'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran', friendStatus: 'friends', private: false, xp: 9000, streak, achievements: 4, counts: COUNTS }),
    'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
  });
  renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
}

/** The profile's three dots, and in them what else there is to know about the account. */
async function openAbout(): Promise<void> {
  const menu = vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.find((b) => b.text === en['profile.about'])?.onPress?.());
  fireEvent.click(await screen.findByTestId('profile-more'));
  await screen.findByTestId('about-account');
  menu.mockRestore();
}

describe('the streak of another learner', () => {
  it('burns as big as their streak: the Newroz fire after a year', async () => {
    visit(400);
    await openAbout();
    expect(screen.getByTestId('about-streak').textContent).toBe('Streak · 400 days');
    expect(screen.getByTestId('fire').dataset.stage).toBe('newroz');
  });

  it('is a campfire after nine days, and nothing is said of none', async () => {
    visit(9);
    await openAbout();
    expect(screen.getByTestId('fire').dataset.stage).toBe('campfire');
    cleanup();
    visit(0);
    await openAbout();
    expect(screen.queryByTestId('about-streak')).toBeNull();
  });
});

/**
 * A profile is somebody before it is their numbers: the name they chose, their handle, where they are from, their bio,
 * and what you can do.
 */
describe('who somebody is', () => {
  const show = (extra: Record<string, unknown>): void => {
    testAuth.client = fakeClient({
      'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran Şêx', friendStatus: 'friends', private: false, xp: 410, streak: 3, achievements: 5, counts: COUNTS, ...extra }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
    });
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
  };

  it('reads how a friend lives with Kurdish in their own words, and nothing where they do not show it', async () => {
    show({ kurdishSign: 'voice', joinedYear: 2025 });
    await openAbout();
    expect(screen.getByTestId('about-joined').textContent).toBe('Joined 2025');
    expect(await screen.findByText('I speak Kurdish. Reading it is new to me.')).toBeTruthy();
    cleanup();
    show({ kurdishSign: null });
    await openAbout();
    expect(screen.queryByTestId('about-joined')).toBeNull();
    expect(screen.queryByTestId('friend-sign')).toBeNull();
  });

  it('opens with the face and name just tapped, while the rest is read', async () => {
    const person = { userId: 'u9', username: 'zerya', displayName: 'Zerya Amed', avatarUrl: null };
    renderWithProviders(<PersonRow person={person} onOpen={() => undefined} />);
    fireEvent.click(screen.getByRole('button', { name: /Zerya Amed/ }));
    cleanup();
    testAuth.client = fakeClient({ 'GET /users/u9': () => new Promise(() => undefined) });
    renderWithProviders(<PublicProfileScreen userId="u9" onExit={() => undefined} />);
    expect(await screen.findByText('Zerya Amed')).toBeTruthy();
    expect(screen.getByText(atHandle('zerya'))).toBeTruthy();
    expect(screen.queryByTestId('profile-follow')).toBeNull();
  });

  it('shows the same three figures as every profile, the posts below them and the people behind them', async () => {
    show({});
    expect((await screen.findByTestId('profile-facts')).textContent).toMatch(/12Posts410Followers36Following$/);
    // The head above the posts, as the phone measures it, is how far the page goes down.
    const page = screen.getByTestId('profile-page');
    act(() => (page.firstElementChild!.firstElementChild as Measured).__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height: 480 } } }));
    fireEvent.click(screen.getByRole('button', { name: '12 Posts' }));
    expect(page.scrollTop).toBe(480);
    fireEvent.click(screen.getByRole('button', { name: '410 Followers' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('People', { userId: 'u2', name: 'Baran Şêx', list: 'followers' });
    fireEvent.click(screen.getByRole('button', { name: '36 Following' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('People', { userId: 'u2', name: 'Baran Şêx', list: 'following' });
  });

  it('opens who their friends are from the line under their words', async () => {
    testAuth.client = fakeClient({
      'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran Şêx', friendStatus: 'friends', private: false, streak: 3, counts: COUNTS }),
      'GET /users/u2/friends?limit=3': ok({ friends: [{ userId: 'u3', username: 'lorin' }], total: 7 }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
    });
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Friends\u00A0·\u00A07, lorin' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('People', { userId: 'u2', name: 'Baran Şêx', list: 'friends' });
  });

  it('leads with the name they chose, with the handle under it and their own words, their country behind the three dots', async () => {
    show({ bio: 'Ez ji çîrokan hez dikim.', country: 'NL' });
    const name = await screen.findByRole('heading', { name: 'Baran Şêx' });
    const handle = screen.getByText(atHandle('baran'));
    // The chosen name first, the handle after it.
    expect(name.compareDocumentPosition(handle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByText('Ez ji çîrokan hez dikim.')).toBeTruthy();
    expect(screen.queryByText('Netherlands')).toBeNull();
    await openAbout();
    expect(screen.getByText('Netherlands')).toBeTruthy();
  });

  it('opens the people their words call, and lets you take your own name out of them', async () => {
    testAuth.user = { ...testAuth.user, id: 'me' };
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    show({ bio: 'Mamosteya @rojda. Birayê @azad.', bioMentions: [{ name: 'rojda', userId: 'me' }, { name: 'azad', userId: 'u7' }] });
    fireEvent.click(await screen.findByRole('link', { name: '@azad' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('UserProfile', { userId: 'u7' });
    fireEvent.click(screen.getByRole('button', { name: 'More about Baran Şêx' }));
    const ways = alert.mock.calls[0]?.[2] as { text?: string; onPress?: () => void }[];
    act(() => ways.find((way) => way.text === 'Remove my mention')?.onPress?.());
    expect(screen.getAllByRole('link').map((name) => name.textContent)).toEqual(['@azad']);
    expect(screen.getByText(/Mamosteya @rojda/)).toBeTruthy();
  });

  it('shows the background and the icon they wear, and nothing of either where they wear none', async () => {
    const worn = (kind: string, file: string) => ({ sku: file, assetKey: `${kind}/${file}`, url: `/cosmetics/${kind}/${file}`, giftedBy: null });
    show({ background: worn('backgrounds', 'plus-qedife.webp'), icon: worn('icons', 'made-08-caydan.png') });
    const icon = await screen.findByLabelText('Profile icon');
    expect(icon.querySelector('img')?.getAttribute('src') ?? icon.getAttribute('src')).toBe('https://hevalo.app/cosmetics/small/icons/made-08-caydan.webp');
    expect(document.querySelector('img[src="https://hevalo.app/cosmetics/backgrounds/plus-qedife.webp"]')).not.toBeNull();
    cleanup();
    show({ background: null, icon: null });
    await screen.findByText(atHandle('baran'));
    expect(screen.queryByLabelText('Profile icon')).toBeNull();
    expect(document.querySelector('img[src*="/cosmetics/backgrounds/"]')).toBeNull();
  });

  it('sets the member’s gold seal beside their name, and nothing beside anybody else’s', async () => {
    show({ premium: true });
    expect(await screen.findByLabelText('Hevalo+ member')).toBeTruthy();
    cleanup();
    show({ premium: false });
    await screen.findByText(atHandle('baran'));
    expect(screen.queryByLabelText('Hevalo+ member')).toBeNull();
  });

  it('puts the numbers beside their face and what you can do under their name, falling back to the handle where no name was chosen', async () => {
    show({ displayName: null });
    const name = await screen.findByRole('heading', { name: 'baran' });
    const message = screen.getByRole('button', { name: 'Message' });
    const followers = screen.getByText('410');
    expect(followers.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(name.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // Nothing is said about a bio that is not there.
    expect(screen.queryByText(/bio/i)).toBeNull();
  });

  it('shows neither their words nor where they are from on a profile that is private', async () => {
    show({ private: true, counts: null, friendStatus: 'none', bio: 'Ez ji çîrokan hez dikim.', country: 'NL' });
    expect(await screen.findByRole('heading', { name: 'Baran Şêx' })).toBeTruthy();
    expect(screen.queryByText('Ez ji çîrokan hez dikim.')).toBeNull();
    expect(screen.queryByText('Netherlands')).toBeNull();
    expect(screen.queryByTestId('profile-facts')).toBeNull();
  });
});

/**
 * What can be done about somebody, as against with them, is behind the ⋯ at the end of the top bar: share their
 * profile, see what else there is to know, take a follower off, report, block. Report and Block are separate items, each one tap from the menu.
 */
describe('the menu about somebody', () => {
  const visitBaran = (friendStatus: string, routes: Record<string, unknown> = {}): ReturnType<typeof fakeClient> => {
    const client = fakeClient({
      'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran Şêx', friendStatus, private: false, xp: 410, streak: 3, achievements: 5, counts: COUNTS }),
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

  it('is at the top of the screen, and holds share, about, report and block, each plainly named', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    visitBaran('none');
    fireEvent.click(await screen.findByRole('button', { name: 'More about Baran Şêx' }));
    expect(alert.mock.calls[0]?.[0]).toBe('Baran Şêx');
    expect(choices(alert)).toEqual(['Share profile', 'About this account', 'Report', 'Block', 'Cancel']);
    // None of it is on the card itself.
    expect(screen.queryByRole('button', { name: 'Block' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Report' })).toBeNull();
  });

  it('takes a follower off your list, asked first, whom you do not follow yourself', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const client = visitBaran('follower', { 'DELETE /me/followers/u2': ok({ status: 'none' }) });
    expect(await screen.findByText('Follows you')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'More about Baran Şêx' }));
    expect(choices(alert)).toEqual(['Share profile', 'About this account', 'Remove follower', 'Report', 'Block', 'Cancel']);
    const remove = (alert.mock.calls[0]?.[2] as { text?: string; onPress?: () => void }[]).find((button) => button.text === 'Remove follower');
    remove?.onPress?.();
    // Asked first, by name, before anything is sent.
    expect(client.calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(alert.mock.calls[1]?.slice(0, 2)).toEqual(['Remove Baran Şêx from your followers?', 'They are not told.']);
    act(() => (alert.mock.calls[1]?.[2] as { style?: string; onPress?: () => void }[]).find((button) => button.style === 'destructive')?.onPress?.());
    expect(screen.queryByText('Follows you')).toBeNull();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/me/followers/u2')).toBe(true));
  });

  it('ends a friendship behind the friend’s own button as soon as it is confirmed, and brings it back with the reason when refused', async () => {
    const alert = vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => buttons?.find((b) => b.style === 'destructive')?.onPress?.());
    const said = watchNotices();
    let answer: (r: unknown) => void = () => undefined;
    visitBaran('friends', { 'DELETE /users/u2/follow': () => new Promise((resolve) => (answer = resolve)) } as never);
    // A friend's card is for writing and playing.
    expect(await screen.findByRole('button', { name: 'Message' })).toBeTruthy();
    // Unfollow is picked from the menu, and the question after it answered yes.
    alert.mockImplementationOnce((_title, _message, buttons) => buttons?.find((b) => b.text === 'Unfollow')?.onPress?.());
    fireEvent.click(screen.getByRole('button', { name: 'Friends' }));
    expect(alert.mock.calls[1]?.slice(0, 2)).toEqual(['Unfollow Baran Şêx?', 'You will no longer be friends.']);
    // Before the server answers: they follow you still, and are one follower down.
    expect(screen.getByRole('button', { name: 'Follow back' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '409 Followers' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Message' })).toBeNull();
    await act(async () => answer({ ok: false, error: { kind: 'network', message: 'network request failed' } }));
    expect(screen.getByRole('button', { name: 'Message' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '410 Followers' })).toBeTruthy();
    expect(said).toHaveBeenLastCalledWith('Can’t reach Hevalo right now. Check your connection and try again.');
  });

  it('leaves their banner in the page’s own colour while they wear no background', async () => {
    visitBaran('none');
    expect(await screen.findByRole('button', { name: 'More about Baran Şêx' })).toBeTruthy();
    expect(screen.queryByTestId('profile-horizon')).toBeNull();
  });
});

/** Baran's profile, as a stranger sees it, before anything is said of the two of you. */
describe('a private account', () => {
  const FRONT = { userId: 'u2', username: 'baran', displayName: 'Baran', private: true, asks: true, bio: 'Ez ji çîrokan hez dikim.', counts: COUNTS };

  it('shows who they are and that following is asked for, and takes the asking back with the same button', async () => {
    let friendStatus = 'none';
    const answer = (status: string) => () => ok({ status: (friendStatus = status) });
    const client = fakeClient({
      'GET /users/u2': () => ok({ ...FRONT, friendStatus }),
      'POST /users/u2/follow': answer('requested'),
      'DELETE /users/u2/follow': answer('none'),
    });
    testAuth.client = client;
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
    expect(await screen.findByText(en['profile.asks.title'])).toBeTruthy();
    expect(screen.getByText('Ez ji çîrokan hez dikim.')).toBeTruthy();
    // The figures are read, and open nothing.
    expect(screen.queryByRole('button', { name: /Followers/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en['follow.do'] }));
    expect(screen.getByText(en['profile.asks.waiting'])).toBeTruthy();
    // Being let in changes the number, asking does not.
    expect(screen.getByLabelText(/410/)).toBeTruthy();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/users/u2/follow')).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: en['follow.requested'] }));
    expect(screen.getByRole('button', { name: en['follow.do'] })).toBeTruthy();
    await waitFor(() => expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/users/u2/follow')).toBe(true));
    // Hevalo gives no posts of theirs, and the page has no place for any.
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByTestId('profile-grid')).toBeNull();
  });
});

const BARAN = { userId: 'u2', username: 'baran', displayName: 'Baran', private: false, xp: 10, streak: 0, achievements: 0, counts: COUNTS };

it('asks for what they posted beside who they are, not after it, and once', async () => {
  let who: () => void = () => undefined;
  const client = fakeClient({ 'GET /users/u2': () => new Promise((resolve) => (who = () => resolve(ok({ ...BARAN, friendStatus: 'none', sections: {} })))) });
  testAuth.client = client;
  renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
  const posts = (): number => client.calls.filter((c) => c.path.startsWith('/users/u2/activity?kind=posts&half=first')).length;
  await waitFor(() => expect(posts()).toBe(1));
  await act(async () => who());
  expect(await screen.findAllByRole('tab')).not.toHaveLength(0);
  expect(posts()).toBe(1);
});

describe('following somebody', () => {
  it('shows it before the server answers, their number with it, and stops again with the same button', async () => {
    resetHaptics();
    const felt: HapticEvent[] = [];
    const stop = onHaptic((event) => felt.push(event));
    const answers: ((r: unknown) => void)[] = [];
    let status = 'none';
    const client = fakeClient({
      'GET /users/u2': () => ok({ ...BARAN, friendStatus: status, counts: { ...COUNTS, followers: status === 'following' ? 411 : 410 } }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
      'POST /users/u2/follow': () => new Promise((resolve) => answers.push(resolve)),
      'DELETE /users/u2/follow': () => new Promise((resolve) => answers.push(resolve)),
    } as never);
    testAuth.client = client;
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Follow' }));
    expect(screen.getByRole('button', { name: 'Following' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '411 Followers' })).toBeTruthy();
    expect(felt).toEqual(['tap']);
    const writes = () => client.calls.filter((c) => c.method !== 'GET').map((c) => `${c.method} ${c.path}`);
    status = 'following';
    await act(async () => answers[0]!(ok({ status: 'following' })));
    expect(screen.getByRole('button', { name: '411 Followers' })).toBeTruthy();
    // No question: nothing is lost that a tap does not bring back.
    fireEvent.click(screen.getByRole('button', { name: 'Following' }));
    expect(screen.getByRole('button', { name: 'Follow' })).toBeTruthy();
    expect(writes()).toEqual(['POST /users/u2/follow', 'DELETE /users/u2/follow']);
    stop();
  });

  it('makes friends of somebody who follows you, and says so', async () => {
    let status = 'follower';
    testAuth.client = fakeClient({
      'GET /users/u2': () => ok({ ...BARAN, friendStatus: status }),
      'GET /users/u2/activity?kind=posts&half=first&limit=12': ok({ items: [] }),
      'POST /users/u2/follow': () => {
        status = 'friends';
        return ok({ status });
      },
    });
    renderWithProviders(<PublicProfileScreen userId="u2" onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Follow back' }));
    expect(screen.getByRole('button', { name: 'Message' })).toBeTruthy();
    expect(await screen.findByText('You and Baran are friends now')).toBeTruthy();
  });
});

describe('a friend’s garden', () => {
  const garden = { level: 1 as const, things: [{ kind: 'hinar' as const, u: 3, v: 3, stage: 1 as const, ready: false }] };
  const show = (friendStatus: string): void => {
    testAuth.client = fakeClient({
      'GET /users/u2': ok({ userId: 'u2', username: 'baran', displayName: 'Baran', friendStatus, private: false, xp: 410, streak: 3, garden, counts: COUNTS }),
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
