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
/** The parts of Hevalo a test says a parent has switched off. */
const parent = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('../parental/supervision', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../parental/supervision')>()),
  useParentalOff: (part: string) => parent.off.has(part),
}));
// The connection's live events, handed to the test to send.
type Hears = (event: { type: string; [key: string]: unknown }, room: string) => void;
const live = vi.hoisted(() => {
  const listeners = new Set<Hears>();
  return { listeners, send: ((event, room) => [...listeners].forEach((hears) => hears(event, room))) as Hears };
});
vi.mock('../realtime/RealtimeProvider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../realtime/RealtimeProvider')>()),
  useRealtimeListener: (onEvent: Hears) => {
    useEffect(() => {
      live.listeners.add(onEvent);
      return () => void live.listeners.delete(onEvent);
    });
  },
}));
import { useEffect } from 'react';
import { act, cleanup, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import { DEFAULT_PAPER, type LettersHome } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { forgetKept, keep } from '../api/kept';
import { cover, navigation, refocus } from '../play/testing/navigation';
import { useOpenChat } from '../chat/openChat';
import { en } from '../i18n/catalogues/en';
import { MessagesScreen } from './MessagesScreen';
import { useTellLatest } from './latest';
import { KEPT_CHATS, KEPT_GROUPS, listTime, type DirectConversation } from './list';
import { resetRoj } from '../roj/store';
import { hideBlocked, unhideBlocked } from '../social/blocks';
import { UnreadProvider } from './unread';

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  navigation.navigate.mockReset();
  parent.off.clear();
});
afterEach(() => {
  cleanup();
  resetRoj();
  vi.restoreAllMocks();
});

const CHATS: DirectConversation[] = [
  { userId: 'u-azad', username: 'azad', lastMessage: 'Sibê em lîstikekê bikin?', lastAt: '2026-10-20T09:00:00Z', lastFromMe: false, unread: 2 },
  { userId: 'u-rojhat', username: 'rojhat', lastMessage: 'Baş e', lastAt: '2026-10-19T09:00:00Z', lastFromMe: true, unread: 0 },
];
const GROUPS = [
  {
    id: 'g1',
    name: 'Hevalên Kurmancî',
    description: null,
    ownerId: null,
    archivedAt: null,
    memberCount: 14,
    myRole: 'member',
    lastMessage: 'Silav hemû',
    lastKind: 'text',
    lastAt: '2026-10-20T10:00:00Z',
    lastFromMe: false,
    lastSender: 'Zîlan',
  },
  { id: 'g2', name: 'Klûba helbestê', description: null, ownerId: null, archivedAt: null, memberCount: 6, myRole: 'member', lastAt: null },
];

const FOLLOWERS = [
  { userId: 'u-dilan', username: 'dilan', displayName: 'Dilan', avatarUrl: null, status: 'follower' },
  { userId: 'u-baran', username: 'baran', displayName: null, avatarUrl: null, status: 'follower' },
];

function open(
  { chats = CHATS, groups = GROUPS, followers = FOLLOWERS } = {},
  more: Parameters<typeof fakeClient>[0] = {},
) {
  const client = fakeClient({
    'GET /chat/conversations': ok({ conversations: chats }),
    'GET /me/groups': ok({ groups }),
    'GET /me/groups/unread': ok({ unread: [{ groupId: 'g1', unread: 3 }, { groupId: 'g2', unread: 0 }] }),
    'GET /me/followers/new': ok({ people: followers, total: followers.length }),
    'GET /me/notifications': ok({ notifications: [] }),
    ...more,
  });
  testAuth.client = client;
  renderWithProviders(<MessagesScreen />);
  return client;
}

const rowNames = () =>
  screen
    .getAllByTestId(/^conversation-/)
    .map((row) => row.getAttribute('data-testid')!.replace('conversation-', ''));

describe('Messages', () => {
  /* People, not messages, so they cannot sink under the chats. */
  it('puts the new followers in a row of their own above the conversations', async () => {
    open();
    const row = await screen.findByRole('button', { name: 'New followers\u00A0·\u00A02, Dilan, baran' });
    expect(screen.getByText('Dilan, baran')).toBeTruthy();
    fireEvent.click(row);
    expect(navigation.navigate).toHaveBeenCalledWith('People', { userId: 'me', name: expect.any(String), list: 'followers' });
  });

  it('puts whoever asked to follow a private account above them, opening where they are let in', async () => {
    const asked = { people: [{ userId: 'u-zin', username: 'zin', displayName: 'Zîn', avatarUrl: null, status: 'none' }], total: 1 };
    open({}, { 'GET /me/followers/new': ok({ people: FOLLOWERS, total: 2, asked }) });
    const row = await screen.findByRole('button', { name: `${en['follow.requests']}\u00A0·\u00A01, Zîn` });
    expect(screen.getByRole('button', { name: 'New followers\u00A0·\u00A02, Dilan, baran' })).toBeTruthy();
    fireEvent.click(row);
    expect(navigation.navigate).toHaveBeenCalledWith('FollowRequests');
  });

  /* A bird at your window waits on you before anything else in letters. */
  it('leads the letters row with a bird waiting at your window, and opens letters from it', async () => {
    const baran = { id: 'u-baran', name: 'Baran', bird: 3 };
    const home: LettersHome = {
      refusal: null,
      bird: 1,
      birdChosen: true,
      zer: 0,
      out: null,
      visitor: {
        person: baran,
        letter: { id: 'l9', mine: false, body: 'Silav!', removed: false, sentAt: '2026-11-13T19:00:00.000Z', readAt: null, decor: null },
        since: '2026-11-14T09:00:00.000Z',
        leavesAt: '2026-11-15T09:00:00.000Z',
      },
      birdsOut: 0,
      sky: [],
      callsLeft: 5,
      homecoming: null,
      arrival: null,
      penPals: [{ threadId: 't1', person: { id: 'u-rojin', name: 'Rojin', bird: 2 }, lastLetterAt: '2026-11-13T10:00:00.000Z', yourTurn: true, unread: 0 }],
      roomForMore: true,
      paper: DEFAULT_PAPER,
    };
    open({}, { 'GET /letters?landings=1': ok(home) });
    const row = await screen.findByTestId('messages-letters');
    expect(row.getAttribute('aria-label')).toBe('Letters, Baran’s bird is at your window');
    fireEvent.click(row);
    expect(navigation.navigate).toHaveBeenCalledWith('Letters');
  });

  it('has no row for them when nobody is new', async () => {
    open({ followers: [] });
    await screen.findByTestId('conversation-dm:u-azad');
    expect(screen.queryByTestId('new-followers')).toBeNull();
  });

  it('lists direct and group conversations, an unread one said in words', async () => {
    open();
    await screen.findByTestId('conversation-dm:u-azad');
    expect(rowNames()).toEqual(['group:g1', 'dm:u-azad', 'dm:u-rojhat', 'group:g2']);
    expect(screen.getByTestId('conversation-dm:u-azad').getAttribute('aria-label')).toBe('azad, 2 unread. Sibê em lîstikekê bikin?');
    // A message you sent says so.
    expect(screen.getByText('You: Baş e')).toBeTruthy();
    // A group shows who spoke last and when, like a chat; one where nothing is said yet says how many are in it.
    expect(screen.getByText('Zîlan: Silav hemû')).toBeTruthy();
    expect(screen.getByTestId('conversation-group:g1').textContent).toContain(listTime('2026-10-20T10:00:00Z', 'en'));
    expect(screen.getByText('6 members')).toBeTruthy();
  });

  it('says a group is muted, and greys its count, as it will not buzz the phone', async () => {
    const muted = { ...GROUPS[0]!, notificationsMuted: true };
    open({ groups: [muted, GROUPS[1]!] });
    const row = await screen.findByTestId('conversation-group:g1');
    expect(row.getAttribute('aria-label')).toBe('Hevalên Kurmancî, 3 unread, Notifications muted. Zîlan: Silav hemû');
    expect(screen.getByTestId('muted-count-group:g1')).toBeTruthy();
    expect(screen.getByTestId('conversation-group:g2').getAttribute('aria-label')).not.toContain('Notifications muted');
  });

  it('marks a friend who is in the app now with the header’s green dot, and says so', async () => {
    open({ chats: [{ ...CHATS[0]!, online: true }, CHATS[1]!] });
    await screen.findByTestId('conversation-dm:u-azad');
    expect(screen.getByTestId('online-dm:u-azad')).toBeTruthy();
    expect(screen.queryByTestId('online-dm:u-rojhat')).toBeNull();
    expect(screen.getByTestId('conversation-dm:u-azad').getAttribute('aria-label')).toBe('azad, 2 unread, online. Sibê em lîstikekê bikin?');
  });

  it('names a conversation by the name the person chose, finds it by their username too, and opens it with that name', async () => {
    open({ chats: [{ ...CHATS[0]!, displayName: 'Botan' }, CHATS[1]!] });
    const row = await screen.findByTestId('conversation-dm:u-azad');
    expect(row.textContent).toContain('Botan');
    fireEvent.change(screen.getByLabelText('Search conversations'), { target: { value: 'azad' } });
    expect(screen.getByTestId('conversation-dm:u-azad')).toBeTruthy();
    fireEvent.click(screen.getByTestId('conversation-dm:u-azad'));
    expect(navigation.navigate).toHaveBeenCalledWith('Chat', { userId: 'u-azad', username: 'azad', displayName: 'Botan' });
  });

  it('opens a conversation in one tap', async () => {
    open();
    fireEvent.click(await screen.findByTestId('conversation-dm:u-azad'));
    expect(navigation.navigate).toHaveBeenCalledWith('Chat', { userId: 'u-azad', username: 'azad', displayName: null });
    fireEvent.click(screen.getByTestId('conversation-group:g1'));
    expect(navigation.navigate).toHaveBeenCalledWith('GroupThread', { groupId: 'g1', name: 'Hevalên Kurmancî' });
  });

  it('narrows to what is unread, and to groups', async () => {
    open();
    await screen.findByTestId('conversation-dm:u-azad');
    // The chip counts the conversations with something unread.
    fireEvent.click(screen.getByRole('button', { name: 'Unread, 2' }));
    expect(rowNames()).toEqual(['group:g1', 'dm:u-azad']);
    fireEvent.click(screen.getByRole('button', { name: 'Groups' }));
    expect(rowNames()).toEqual(['group:g1', 'group:g2']);
    expect(screen.queryByTestId('new-followers')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'All' }));
    expect(rowNames()).toHaveLength(4);
  });

  /* Every group is private: only the reader's own are listed and the server is asked for no others. */
  it('offers no groups to find or join, under any filter', async () => {
    const client = open();
    await screen.findByTestId('conversation-dm:u-azad');
    for (const filter of ['All', 'Unread, 2', 'Groups']) {
      fireEvent.click(screen.getByRole('button', { name: filter }));
      expect(screen.queryByRole('button', { name: /discover|join/i })).toBeNull();
      expect(screen.queryByText(/open group|invite-only/i)).toBeNull();
    }
    expect(client.calls.some((c) => c.path === '/groups')).toBe(false);
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('starts a group in one tap from the header: a name is all it asks, and its chat opens on adding friends', async () => {
    const client = open({}, { 'POST /groups': ok({ id: 'g-new' }) });
    // One tap, at the head of the list everyone lands on.
    fireEvent.click(await screen.findByTestId('messages-new-group'));
    // Nothing to choose about who may find or join it.
    expect(screen.queryByText(/privacy|invite-only|anyone can|everyone/i)).toBeNull();
    // Faded until it has a name, though a press still says why.
    expect(getComputedStyle(screen.getByRole('button', { name: 'Create group' }).firstElementChild!).opacity).toBe('0.5');
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: '  Koma nû ' } });
    expect(getComputedStyle(screen.getByRole('button', { name: 'Create group' })).opacity).toBe('1');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Create group' }));
    });
    expect(client.calls.find((c) => c.method === 'POST' && c.path === '/groups')?.body).toEqual({ name: 'Koma nû' });
    // On to its chat, told to open the sheet for adding friends by itself.
    expect(navigation.navigate).toHaveBeenCalledWith('GroupThread', { groupId: 'g-new', name: 'Koma nû', addFriends: true });
  });

  /** The empty state's own New group, beside the one in the header. */
  function emptyNewGroup(): HTMLElement {
    const offers = screen.getAllByRole('button', { name: 'New group' }).filter((b) => b.getAttribute('data-testid') !== 'messages-new-group');
    expect(offers).toHaveLength(1);
    return offers[0] as HTMLElement;
  }

  it('keeps New group in the header whatever the list shows', async () => {
    open();
    const button = await screen.findByTestId('messages-new-group');
    expect(button.getAttribute('aria-label')).toBe('New group');
    fireEvent.click(screen.getByRole('button', { name: 'Unread, 2' }));
    fireEvent.change(screen.getByLabelText('Search conversations'), { target: { value: 'kl' } });
    fireEvent.click(screen.getByTestId('messages-new-group'));
    expect(screen.getByLabelText('Name')).toBeTruthy();
  });

  it('offers New group where there are no groups yet, in place of an empty list', async () => {
    open({ groups: [], followers: [] });
    await screen.findByTestId('conversation-dm:u-azad');
    fireEvent.click(screen.getByRole('button', { name: 'Groups' }));
    expect(screen.getByText('No groups yet')).toBeTruthy();
    fireEvent.click(emptyNewGroup());
    expect(screen.getByLabelText('Name')).toBeTruthy();
  });

  it('filters what is loaded as you type, and says when nothing matches', async () => {
    const client = open();
    await screen.findByTestId('conversation-dm:u-azad');
    const asked = client.calls.length;
    fireEvent.change(screen.getByLabelText('Search conversations'), { target: { value: 'roj' } });
    expect(rowNames()).toEqual(['dm:u-rojhat']);
    fireEvent.change(screen.getByLabelText('Search conversations'), { target: { value: 'nobody' } });
    expect(screen.getByText('No conversations match “nobody”')).toBeTruthy();
    // No request per letter: the list is filtered where it is.
    expect(client.calls.length).toBe(asked);
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(rowNames()).toHaveLength(4);
  });

  it('offers a way to find friends, and to start a group, when there is nobody to talk to yet', async () => {
    open({ chats: [], groups: [], followers: [] });
    fireEvent.click(await screen.findByRole('button', { name: 'Find friends' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Search');
    expect(screen.getByText('No messages yet')).toBeTruthy();
    fireEvent.click(emptyNewGroup());
    expect(screen.getByLabelText('Name')).toBeTruthy();
  });

  it('opens its header’s “+” into a message, a group or a friend’s code, and runs the one chosen once the menu has gone', async () => {
    open();
    fireEvent.click(await screen.findByTestId('messages-plus'));
    const ways = await screen.findByTestId('messages-ways');
    expect(['messages-way-message', 'messages-way-group', 'messages-way-scan'].map((id) => within(ways).getByTestId(id).getAttribute('aria-label'))).toEqual([
      'New message',
      'New group',
      'Scan a code',
    ]);
    fireEvent.click(within(ways).getByTestId('messages-way-scan'));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('ScanCode'));
    expect(screen.queryByTestId('messages-ways')).toBeNull();

    fireEvent.click(screen.getByTestId('messages-plus'));
    fireEvent.click(within(await screen.findByTestId('messages-ways')).getByTestId('messages-way-group'));
    expect(await screen.findByLabelText('Name')).toBeTruthy();
  });
});

describe('The row of days above the chats', () => {
  const HOUR = 3_600_000;
  const day = {
    user: { id: 'u-rojhat', username: 'rojhat', displayName: 'Rojhat', avatarUrl: null },
    items: [{ id: 'd1', kind: 'words', picture: null, face: null, ground: 'meadow', card: null, layers: { texts: [], stickers: [], strokes: [] }, createdAt: new Date(Date.now() - HOUR).toISOString(), expiresAt: new Date(Date.now() + HOUR).toISOString(), seen: false, reaction: null }],
  };
  const friends = [
    { userId: 'u-rojhat', username: 'rojhat', displayName: 'Rojhat', online: false },
    { userId: 'u-azad', username: 'azad', displayName: 'Azad', online: true },
  ];
  const withDays = () => open({}, { 'GET /me/social': ok({ friends, unread: {} }), 'GET /roj': ok({ own: [], friends: [day] }) });

  it('stands under the search and over everything else, a day opening the day and a face alone the chat', async () => {
    withDays();
    const row = within(await screen.findByTestId('roj-row'));
    fireEvent.click(await row.findByRole('button', { name: 'Rojhat, new' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Roj', { userId: 'u-rojhat' });
    fireEvent.click(row.getByRole('button', { name: 'Azad, online' }));
    expect(navigation.navigate).toHaveBeenLastCalledWith('Chat', { userId: 'u-azad', username: 'azad', displayName: 'Azad' });
    const follows = (a: HTMLElement, b: HTMLElement): boolean => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(follows(screen.getByLabelText('Search conversations'), screen.getByTestId('roj-row'))).toBe(true);
    expect(follows(screen.getByTestId('roj-row'), await screen.findByRole('button', { name: 'New followers\u00A0·\u00A02, Dilan, baran' }))).toBe(true);
  });

  it('steps aside, with the new followers, while somebody is looked for', async () => {
    withDays();
    await screen.findByRole('button', { name: 'New followers\u00A0·\u00A02, Dilan, baran' });
    fireEvent.change(screen.getByLabelText('Search conversations'), { target: { value: 'azad' } });
    expect(screen.queryByTestId('roj-row')).toBeNull();
    expect(screen.queryByRole('button', { name: 'New followers\u00A0·\u00A02, Dilan, baran' })).toBeNull();
    expect(rowNames()).toEqual(['dm:u-azad']);
    fireEvent.change(screen.getByLabelText('Search conversations'), { target: { value: '' } });
    expect(screen.getByTestId('roj-row')).toBeTruthy();
  });
});

describe('Messages while open', () => {
  it('reads the list again once after a burst of new messages, receipts and group messages, as the website does', async () => {
    const dilan = { userId: 'u-dilan', username: 'dilan', lastMessage: 'Silav', lastAt: '2026-10-21T09:00:00Z', lastFromMe: false, unread: 1 };
    let reads = 0;
    testAuth.client = fakeClient({
      // A later read has a new conversation in it.
      'GET /chat/conversations': () => ok({ conversations: reads++ > 0 ? [dilan, ...CHATS] : CHATS }),
      'GET /me/groups': ok({ groups: GROUPS }),
      'GET /me/groups/unread': ok({ unread: [] }),
      'GET /me/followers/new': ok({ people: [], total: 0 }),
      'GET /me/notifications': ok({ notifications: [] }),
    });
    renderWithProviders(<MessagesScreen />);
    await screen.findByTestId('conversation-dm:u-azad');
    const before = reads;
    // Typing changes no row.
    act(() => live.send({ type: 'dm_typing' }, 'user:me'));
    act(() => {
      live.send({ type: 'dm' }, 'user:me');
      live.send({ type: 'dm_read' }, 'user:me');
      live.send({ type: 'group_msg' }, 'group:g1');
    });
    expect(await screen.findByTestId('conversation-dm:u-dilan')).toBeTruthy();
    expect(reads).toBe(before + 1);
  });

  it('puts a new message on its conversation’s row at once, without reading the list again', async () => {
    const client = open();
    const row = await screen.findByTestId('conversation-dm:u-azad');
    const asked = client.calls.length;
    const message = { id: 'm9', senderId: 'u-azad', body: 'Ez hatim malê', createdAt: '2026-10-22T09:00:00.000Z' };
    act(() => live.send({ type: 'dm', from: 'u-azad', message }, 'user:me'));
    expect(within(row).getByText('Ez hatim malê')).toBeTruthy();
    expect(rowNames()[0]).toBe('dm:u-azad');
    // The same message arriving twice counts once.
    const label = screen.getByTestId('conversation-dm:u-azad').textContent;
    act(() => live.send({ type: 'dm', from: 'u-azad', message }, 'user:me'));
    expect(screen.getByTestId('conversation-dm:u-azad').textContent).toBe(label);
    await act(() => new Promise((r) => setTimeout(r, 500)));
    expect(client.calls).toHaveLength(asked);
  });

  it('asks for nothing behind the chat on screen, whose newest line it shows', async () => {
    const client = open();
    await screen.findByTestId('conversation-dm:u-azad');
    act(() => cover());
    const asked = client.calls.length;
    const said = (id: string, senderId: string, body: string, minute: number) => ({ id, senderId, body, createdAt: `2026-10-22T09:0${minute}:00.000Z` });
    const theirs = said('m1', 'u-azad', 'Tu li ku yî?', 1);
    const chat = renderHook(({ messages }) => {
      useOpenChat({ kind: 'dm', userId: 'u-azad' });
      useTellLatest({ kind: 'dm', userId: 'u-azad' }, messages, 'me');
    }, { initialProps: { messages: [theirs] } });
    act(() => {
      live.send({ type: 'dm', from: 'u-azad', message: theirs }, 'user:me');
      live.send({ type: 'dm_read', by: 'u-azad' }, 'user:me');
    });
    chat.rerender({ messages: [theirs, said('m2', 'me', 'Li malê me', 2)] });
    const row = screen.getByTestId('conversation-dm:u-azad');
    expect(within(row).getByText('You: Li malê me')).toBeTruthy();
    // Unsent from the chat, it is not the newest line any more; what is, the list reads when it is come back to.
    act(() => live.send({ type: 'dm_unsent' }, 'user:me'));
    await act(() => new Promise((r) => setTimeout(r, 500)));
    expect(client.calls).toHaveLength(asked);
    act(() => refocus());
    await waitFor(() => expect(client.calls.length).toBeGreaterThan(asked));
  });
});

describe('Messages, when the conversations cannot be read', () => {
  /* An error is not an empty inbox: it says what happened and offers to try again. */
  it('offers to try again instead of saying there are no messages', async () => {
    testAuth.client = fakeClient({
      'GET /me/groups': ok({ groups: [] }),
      'GET /me/groups/unread': ok({ unread: [] }),
      'GET /me/followers/new': ok({ people: [], total: 0 }),
      'GET /me/notifications': ok({ notifications: [] }),
    });
    renderWithProviders(<MessagesScreen />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByText('No messages yet')).toBeNull();
  });

  it('keeps the list it had, groups too, and reads it again by itself once there is a connection', async () => {
    keep(KEPT_CHATS, CHATS);
    keep(KEPT_GROUPS, [{ ...GROUPS[0], unread: 0 }]);
    const lost = fail({ status: 0, kind: 'network' });
    let chats: ReturnType<typeof ok> = lost;
    goOffline();
    const client = open({}, { 'GET /chat/conversations': () => chats, 'GET /me/groups': lost, 'GET /me/groups/unread': lost, 'GET /me/followers/new': lost });
    await waitFor(() => expect(client.calls.some((c) => c.path === '/me/groups')).toBe(true));
    await act(async () => undefined);
    expect(rowNames().sort()).toEqual(['dm:u-azad', 'dm:u-rojhat', 'group:g1']);
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    chats = ok({ conversations: [{ ...CHATS[0]!, lastMessage: 'Ez hatim' }] });
    act(() => goOnline());
    expect(await screen.findByText('Ez hatim', undefined, { timeout: 3000 })).toBeTruthy();
    forgetKept();
  });
});

/* A list whose last row is taken away while the change is on its way shows what an empty list shows. */
describe('Messages when its last conversation is blocked', () => {
  it('shows the empty state, without the search, filters or new-group row of a list', async () => {
    open({ chats: [CHATS[0]!], groups: [], followers: [] });
    expect(await screen.findByText('azad')).toBeTruthy();
    act(() => hideBlocked('u-azad'));
    expect(screen.queryByText('azad')).toBeNull();
    expect(screen.getByText('No messages yet')).toBeTruthy();
    expect(screen.queryByLabelText('Search messages')).toBeNull();
    act(() => unhideBlocked('u-azad'));
    expect(await screen.findByText('azad')).toBeTruthy();
  });
});

/* Notifications are Activity, beside the conversations, rather than a bell on every tab. */
describe('Messages and Activity', () => {
  const BADGE = {
    id: 'n1',
    category: 'progress',
    title: 'A new badge',
    body: 'You earned Ders.',
    data: { kind: 'badge' },
    createdAt: new Date().toISOString(),
    readAt: null,
  };

  /** The tab as the shell has it, with the counts behind its badges. */
  function inbox(props: React.ComponentProps<typeof MessagesScreen> = {}) {
    const client = fakeClient({
      'GET /chat/conversations': ok({ conversations: CHATS }),
      'GET /chat/unread': ok({ direct: [], groups: [] }),
      'GET /me/groups': ok({ groups: [] }),
      'GET /me/groups/unread': ok({ unread: [] }),
      'GET /me/followers/new': ok({ people: [], total: 0 }),
      'GET /friends': ok({ friends: [] }),
      'GET /me/notifications': ok({ notifications: [BADGE] }),
      'GET /me/notifications/unread-count': ok({ count: 1 }),
      'GET /me/gifts/unseen': ok({ unseen: 0 }),
      'GET /play/invites': ok({ incoming: [], outgoing: [] }),
    });
    testAuth.client = client;
    renderWithProviders(
      <UnreadProvider>
        <MessagesScreen {...props} />
      </UnreadProvider>,
    );
    return client;
  }

  it('switches to the notifications, with how many are unread on the switch and their settings in the corner', async () => {
    inbox();
    expect(await screen.findByText('azad')).toBeTruthy();
    const activity = await screen.findByRole('button', { name: 'Activity, 1' });
    expect(within(activity).getByTestId('segment-count').textContent).toBe('1');
    fireEvent.click(activity);
    expect(await screen.findByText('A new badge')).toBeTruthy();
    expect(screen.queryByText('azad')).toBeNull();
    // The corner's "+" and New group start conversations; on Activity the corner is the way to the notification settings.
    expect(screen.queryByRole('button', { name: 'New message' })).toBeNull();
    expect(screen.queryByTestId('messages-new-group')).toBeNull();
    fireEvent.click(screen.getByTestId('activity-settings'));
    expect(navigation.navigate).toHaveBeenCalledWith('Notifications');
    fireEvent.click(screen.getByRole('button', { name: 'Messages' }));
    expect(await screen.findByText('azad')).toBeTruthy();
  });

  it('opens on Activity when a notification asks for it, once', async () => {
    const shown = vi.fn();
    inbox({ view: 'activity', onViewShown: shown });
    expect(await screen.findByText('A new badge')).toBeTruthy();
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('keeps Activity when a parent has switched chat off, with the parent’s wall in place of the conversations', async () => {
    parent.off.add('chat');
    const client = inbox();
    expect(await screen.findByTestId('parental-wall-chat')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New message' })).toBeNull();
    expect(screen.queryByTestId('messages-new-group')).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: /^Activity/ }));
    expect(await screen.findByText('A new badge')).toBeTruthy();
    // Nothing of the conversations is asked for, since the server would refuse it.
    expect(client.calls.some((c) => c.path === '/chat/conversations')).toBe(false);
  });
});
