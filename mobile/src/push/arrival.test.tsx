// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
const phone = vi.hoisted(() => ({ link: null as string | null, tapped: null as object | null, stuck: false }));
vi.mock('expo-linking', () => ({ getInitialURL: () => (phone.stuck ? new Promise(() => undefined) : Promise.resolve(phone.link)) }));
vi.mock('expo-notifications', () => ({ getLastNotificationResponse: () => (phone.tapped ? { notification: { request: { content: { data: phone.tapped } } } } : null) }));
vi.mock('./device', async (original) => ({ ...(await original<object>()), pushSupported: () => true }));

/** Told that a page opens over the tabs. */
const expected = vi.hoisted(() => vi.fn());
vi.mock('../navigation/pageComing', async (original) => ({ ...(await original<object>()), expectPage: expected }));
import { act, cleanup } from '@testing-library/react';
import { ChatScreen } from '../chat/ChatScreen';
import { GroupThreadScreen } from '../groups/GroupThreadScreen';
import { LibraryPostScreen } from '../library/LibraryPostScreen';
import { MemeDetailScreen } from '../memes/MemeDetailScreen';
import { fakeClient, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { PublicProfileScreen } from '../social/PublicProfileScreen';
import { GardenScreen } from '../garden/GardenScreen';
import { LearnScreen } from '../learn/LearnScreen';
import { NotificationList } from '../notifications/NotificationList';
import { arrivalBehind, arrivalByLink } from './arrival';
import { pushTarget } from './target';

const ID = '7fedf69f-f49d-4d5f-bf85-6f0fd7cd7456';
const nothing = (): void => undefined;
const behind = (data: Record<string, unknown>) => arrivalBehind(pushTarget(data));

beforeEach(() => Object.assign(phone, { link: null, tapped: null, stuck: false }));
afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe('what the page behind a notification asks', () => {
  /** Every plain question a page asks as it opens, with nothing answered yet. */
  const asks = async (page: React.ReactElement): Promise<string[]> => {
    const client = fakeClient({});
    testAuth.client = client;
    renderWithProviders(page);
    await act(async () => undefined);
    return client.calls.filter((call) => call.method === 'GET').map((call) => call.path);
  };

  it.each([
    ['a message', { kind: 'dm', fromUserId: ID, username: 'baran' }, <ChatScreen userId={ID} username="baran" onExit={nothing} />],
    ['a group’s message', { kind: 'group_message', groupId: ID, groupName: 'Hevalên çayê' }, <GroupThreadScreen groupId={ID} name="Hevalên çayê" onExit={nothing} onOpenMembers={nothing} onLeft={nothing} onFindPeople={nothing} />],
    ['a comment on a post', { kind: 'commented', postId: ID, postType: 'library' }, <LibraryPostScreen postId={ID} onExit={nothing} />],
    ['a comment on a picture', { kind: 'commented', postId: ID, postType: 'image' }, <MemeDetailScreen postId={ID} onExit={nothing} />],
    ['a new follower', { kind: 'followed', fromUserId: ID }, <PublicProfileScreen userId={ID} onExit={nothing} />],
  ] as const)('is asked ahead for %s', async (_, data, page) => {
    const ahead = behind(data);
    expect(ahead.asks.length).toBeGreaterThan(0);
    expect(ahead.home).toBe(false);
    expect(await asks(page)).toEqual(expect.arrayContaining([...ahead.asks]));
  });

  it.each([
    ['the lessons for a reminder', { category: 'streak' }, <LearnScreen />],
    ['the garden for a friend’s visit', { kind: 'garden_visit' }, <GardenScreen />],
    ['the notifications for anything else', { category: 'progress' }, <NotificationList />],
  ] as const)('is asked ahead for a tab that opens without Home: %s', async (_, data, tab) => {
    const ahead = behind(data);
    expect(ahead.asks.length).toBeGreaterThan(0);
    expect(ahead.home).toBe(false);
    expect(await asks(tab)).toEqual(expect.arrayContaining([...ahead.asks]));
  });

  it('is nothing for a page that is not asked ahead, and Home where a game’s invite has still to be taken', () => {
    expect(behind({ kind: 'league_safe' })).toEqual({ asks: [], home: false });
    expect(behind({ kind: 'play_invite', inviteId: ID, game: 'quiz', lobbyId: ID })).toEqual({ asks: [], home: true });
  });
});

describe('what the page behind a link asks', () => {
  it('is known for the website’s addresses, on either of the app’s own beginnings', () => {
    const post = behind({ kind: 'commented', postId: ID });
    expect(arrivalByLink(`https://hevalo.app/app/library/${ID}`)).toEqual(post);
    expect(arrivalByLink(`hevalo://app/library/${ID}?from=x`)).toEqual(post);
    expect(arrivalByLink(`hevalo://app/dimen/${ID}`)).toEqual(behind({ kind: 'commented', postId: ID, postType: 'image' }));
    expect(arrivalByLink(`hevalo://app/users/${ID}/`)).toEqual(behind({ kind: 'followed', fromUserId: ID }));
    expect(arrivalByLink(`HTTPS://HEVALO.APP/ADD/${ID.toUpperCase()}`)).toEqual(behind({ kind: 'followed', fromUserId: ID }));
    expect(arrivalByLink('hevalo://app/letters?bird=1').asks).toEqual(['/letters?landings=1']);
    for (const url of ['hevalo://learn', 'https://hevalo.app/app/learn?view=lessons']) expect(arrivalByLink(url)).toEqual(behind({ category: 'streak' }));
  });

  it('is nothing for any other', () => {
    for (const url of ['hevalo://home', 'hevalo://app/letters/1', 'hevalo://app/learn/riddles', 'https://hevalo.app/app/library', 'exp://127.0.0.1:8081']) expect(arrivalByLink(url)).toEqual({ asks: [], home: true });
  });
});

describe('what opened the app', () => {
  const fresh = async (): Promise<typeof import('./arrival')> => {
    vi.resetModules();
    return import('./arrival');
  };

  it('is told once, a tapped notification before a link', async () => {
    Object.assign(phone, { link: `hevalo://app/users/${ID}`, tapped: { kind: 'dm', fromUserId: ID } });
    const { onArrival } = await fresh();
    expect((await onArrival()).asks).toEqual([`/chat/${ID}/messages`, '/chat/conversations']);
    expect((await onArrival()).asks).toEqual([]);
  });

  it('is a link where nothing was tapped, and nothing for an app opened from its icon', async () => {
    phone.link = `hevalo://app/users/${ID}`;
    expect((await (await fresh()).onArrival()).asks[0]).toBe(`/users/${ID}`);
    phone.link = null;
    expect(await (await fresh()).onArrival()).toEqual({ asks: [], home: true });
  });

  it('is left where the phone is slow to say', async () => {
    phone.stuck = true;
    expect((await (await fresh()).onArrival()).asks).toEqual([]);
  });

  it('is where the navigation starts: on a tab at once, while a page waits for the tabs and is expected over them', async () => {
    const { addressOnArrival } = await fresh();
    phone.link = 'hevalo://app/letters';
    expect(await addressOnArrival()).toBe('hevalo://app/letters');
    phone.tapped = { category: 'streak' };
    expect(await addressOnArrival()).toBe('hevalo://learn?view=lessons');
    phone.tapped = { kind: 'garden_visit' };
    expect(await addressOnArrival()).toBe('hevalo://garden');
    expect(expected).not.toHaveBeenCalled();
    Object.assign(phone, { link: null, tapped: { kind: 'dm', fromUserId: ID } });
    expect(await addressOnArrival()).toBeNull();
    expect(expected).toHaveBeenCalledTimes(1);
  });
});
