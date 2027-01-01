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

import { act, cleanup } from '@testing-library/react';
import { ChatScreen } from '../chat/ChatScreen';
import { GroupThreadScreen } from '../groups/GroupThreadScreen';
import { LibraryPostScreen } from '../library/LibraryPostScreen';
import { MemeDetailScreen } from '../memes/MemeDetailScreen';
import { fakeClient, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { PublicProfileScreen } from '../social/PublicProfileScreen';
import { askedByLink, askedByNotification } from './arrival';

const ID = '7fedf69f-f49d-4d5f-bf85-6f0fd7cd7456';
const nothing = (): void => undefined;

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
    const ahead = askedByNotification(data);
    expect(ahead.length).toBeGreaterThan(0);
    expect(await asks(page)).toEqual(expect.arrayContaining([...ahead]));
  });

  it('is nothing for a page that is not asked ahead', () => {
    expect(askedByNotification({ category: 'streak' })).toEqual([]);
    expect(askedByNotification({ kind: 'group_removed', groupId: ID })).toEqual([]);
  });
});

describe('what the page behind a link asks', () => {
  it('is known for the website’s addresses, on either of the app’s own beginnings', () => {
    const post = askedByNotification({ kind: 'commented', postId: ID });
    expect(askedByLink(`https://hevalo.app/app/library/${ID}`)).toEqual(post);
    expect(askedByLink(`hevalo://app/library/${ID}?from=x`)).toEqual(post);
    expect(askedByLink(`hevalo://app/dimen/${ID}`)).toEqual(askedByNotification({ kind: 'commented', postId: ID, postType: 'image' }));
    expect(askedByLink(`hevalo://app/users/${ID}/`)).toEqual(askedByNotification({ kind: 'followed', fromUserId: ID }));
    expect(askedByLink('hevalo://app/letters?bird=1')).toEqual(['/letters?landings=1']);
  });

  it('is nothing for any other', () => {
    for (const url of ['hevalo://home', 'hevalo://app/letters/1', 'https://hevalo.app/app/library', 'exp://127.0.0.1:8081']) expect(askedByLink(url)).toEqual([]);
  });
});

describe('what opened the app', () => {
  const fresh = async (): Promise<typeof import('./arrival')> => {
    vi.resetModules();
    return import('./arrival');
  };

  it('is asked for once, a tapped notification before a link', async () => {
    Object.assign(phone, { link: `hevalo://app/users/${ID}`, tapped: { kind: 'dm', fromUserId: ID } });
    const { askedOnArrival } = await fresh();
    expect(await askedOnArrival()).toEqual([`/chat/${ID}/messages`, '/chat/conversations']);
    expect(await askedOnArrival()).toEqual([]);
  });

  it('is a link where nothing was tapped, and nothing for an app opened from its icon', async () => {
    phone.link = `hevalo://app/users/${ID}`;
    expect((await (await fresh()).askedOnArrival())[0]).toBe(`/users/${ID}`);
    phone.link = null;
    expect(await (await fresh()).askedOnArrival()).toEqual([]);
  });

  it('is left where the phone is slow to say', async () => {
    phone.stuck = true;
    expect(await (await fresh()).askedOnArrival()).toEqual([]);
  });
});
