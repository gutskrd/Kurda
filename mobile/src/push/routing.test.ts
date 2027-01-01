import { describe, expect, it } from 'vitest';
import type { ApiClient } from '../api/client';
import type { RootNavigation } from '../navigation/rootStack';
import { isConversationOnScreen, isShownInAppAnyway, openPushTarget } from './routing';
import { pushTarget, type PushTarget } from './target';

const FRIEND = '2b7c4a10-0000-4000-8000-000000000002';
const CLUB = '3c8d5b20-0000-4000-8000-000000000003';

/** The root stack as it stands: the tabs, and whatever is open over them. */
const stack = (...over: string[]) => ({ routes: [{ name: 'Tabs', state: { key: 'tab-1' } }, ...over.map((name) => ({ name }))] });

function fakes(routes: Record<string, unknown> = {}, state = stack()) {
  const went: Array<[string, unknown]> = [];
  // A tap on a streak reminder, or on news for the notification list, pops back to the tabs or turns them under what is
  // open (a dispatched action, with the tabs it is for); anything else is navigated to.
  const navigation = {
    navigate: (name: string, params?: unknown) => went.push([name, params]),
    dispatch: (action: { type: string; target?: string; payload: { name: string; params?: unknown } }) =>
      went.push([`${action.type}:${action.payload.name}${action.target ? `@${action.target}` : ''}`, action.payload.params]),
    getState: () => state,
  } as unknown as RootNavigation;
  const answer = async (path: string) =>
    path in routes ? { ok: true, data: routes[path] } : { ok: false, error: { kind: 'client', status: 404, message: 'no' } };
  const client = { get: answer, post: answer } as unknown as ApiClient;
  return { navigation, client, went };
}

/** Back down to the tabs, on the notifications beside the conversations. */
const ACTIVITY = [['POP_TO:Tabs', { screen: 'Messages', params: { view: 'activity' } }]];

/** Where a push with this data lands, once the navigation has settled. */
async function landing(data: Record<string, unknown> | null, routes: Record<string, unknown> = {}, state = stack()) {
  const f = fakes(routes, state);
  openPushTarget(pushTarget(data), f.navigation, f.client);
  // An invite is accepted on the way, which takes a round trip.
  await new Promise((resolve) => setTimeout(resolve, 0));
  return f.went;
}

describe('pushTarget: each push the API sends opens somewhere sensible', () => {
  it('a streak reminder (no kind, category streak) opens the lessons, whichever view of Learn was open last', async () => {
    expect(pushTarget({ category: 'streak' })).toEqual({ kind: 'learn' });
    const lessons = [['POP_TO:Tabs', { screen: 'Learn', params: { view: 'lessons' } }]];
    expect(await landing({ category: 'streak' })).toEqual(lessons);
    // Pages to browse are closed on the way, as the tabs are under them.
    expect(await landing({ category: 'streak' }, {}, stack('Settings', 'SettingsPage'))).toEqual(lessons);
  });

  it('a streak reminder closes no lesson, practice, post or game under way, and turns Learn to the lessons beneath it', async () => {
    const beneath = [['JUMP_TO:Learn@tab-1', { view: 'lessons' }]];
    for (const open of ['Lesson', 'Practice', 'JumpTest', 'RoadBuilder', 'Compose', 'StoryGame', 'ProverbRound']) {
      expect(await landing({ category: 'streak' }, {}, stack(open))).toEqual(beneath);
    }
    // A page opened from the post being written does not let the post be closed either.
    expect(await landing({ category: 'streak' }, {}, stack('Compose', 'Plus'))).toEqual(beneath);
  });

  it('the day’s badges open Badges', async () => {
    expect(await landing({ kind: 'badge', day: '2026-10-21', category: 'progress' })).toEqual([['Badges', undefined]]);
  });

  it('moving up a league, and a Pêla week, open the league on Rankings', async () => {
    expect(await landing({ kind: 'league_promotion', weekKey: '2026-10-19', tier: 'cem', category: 'progress' })).toEqual([['Rankings', { span: 'week' }]]);
    expect(await landing({ kind: 'league_trophy', weekKey: '2026-10-19', tier: 'okyanus', category: 'progress' })).toEqual([['Rankings', { span: 'week' }]]);
    expect(await landing({ kind: 'league_safe', weekKey: '2026-10-19', tier: 'cem', category: 'progress' })).toEqual([['Rankings', { span: 'week' }]]);
  });

  it('an invite to play is accepted on the way into its lobby', async () => {
    const data = { kind: 'play_invite', inviteId: 'i1', game: 'wordle-battle', lobbyId: 'b1', category: 'games' };
    expect(await landing(data, { '/play/invites/i1/accept': { game: 'wordle-battle', lobbyId: 'b1' } })).toEqual([['WordleBattle', { id: 'b1' }]]);
  });

  it('a gift opens the chat it came in, with the gift to unwrap', async () => {
    const data = { kind: 'gift', chat: `dm:${FRIEND}`, giftId: 'gf1', category: 'friends' };
    expect(await landing(data)).toEqual([['Chat', { userId: FRIEND, username: '', openGift: 'gf1' }]]);
  });

  it('a message opens its conversation: the group’s chat, or the chat with whoever wrote it', async () => {
    const inGroup = { kind: 'group_message', groupId: CLUB, groupName: 'Koma Kurmancî', fromUserId: FRIEND, fromName: 'Azad', what: 'text', category: 'messages' };
    expect(await landing(inGroup)).toEqual([['GroupThread', { groupId: CLUB, name: 'Koma Kurmancî' }]]);
    const direct = { kind: 'dm', fromUserId: FRIEND, fromName: 'Azad', username: 'azad', what: 'gift', category: 'messages' };
    expect(await landing(direct)).toEqual([['Chat', { userId: FRIEND, username: 'azad' }]]);
    // without its conversation there is nothing to open but the list
    expect(pushTarget({ kind: 'group_message', category: 'messages' })).toEqual({ kind: 'inbox' });
    expect(pushTarget({ kind: 'dm', category: 'messages' })).toEqual({ kind: 'inbox' });
  });

  it('a group’s news about one’s place in it opens the group, and a request to come back the requests', async () => {
    expect(await landing({ kind: 'group_banned', groupId: CLUB, category: 'friends' })).toEqual([['GroupThread', { groupId: CLUB, name: '' }]]);
    expect(await landing({ kind: 'group_request', groupId: CLUB, category: 'friends' })).toEqual([['GroupRequests', { groupId: CLUB }]]);
  });

  it('news that leaves one out of a group opens the notification list, not a group that is no longer shown to them', async () => {
    expect(await landing({ kind: 'group_removed', groupId: CLUB, category: 'friends' })).toEqual(ACTIVITY);
    expect(await landing({ kind: 'group_request_approved', rejoined: 'false', groupId: CLUB, category: 'friends' })).toEqual(ACTIVITY);
  });

  it('a report outcome, or a decision on the account, opens where those are', async () => {
    expect(await landing({ kind: 'report_outcome', category: 'moderation' })).toEqual([['MyReports', undefined]]);
    expect(await landing({ kind: 'sanction', category: 'moderation' })).toEqual([['AccountStanding', undefined]]);
  });

  it('a letter opens the window with its bird named, which lands it before it is read', async () => {
    const T = '6f9b1c2e-1d2a-4b3c-8d4e-5f6a7b8c9d0e';
    expect(pushTarget({ kind: 'letter', threadId: T, how: 'home', category: 'letters' })).toEqual({ kind: 'link', link: { screen: 'Letters', params: { bird: T } } });
    expect(await landing({ kind: 'letter', threadId: T, category: 'letters' })).toEqual([['Letters', { bird: T }]]);
    expect(await landing({ kind: 'letter', category: 'letters' })).toEqual([['Letters', undefined]]);
  });

  it('a caring message is read in full in the notification list, which has its helpline', async () => {
    expect(pushTarget({ kind: 'caring_message', helplineUrl: 'https://example.org/help' })).toEqual({ kind: 'inbox' });
    expect(await landing({ kind: 'caring_message' })).toEqual(ACTIVITY);
  });

  it('a test send, a kind this version does not know, or no data at all opens the notification list', async () => {
    const inbox: PushTarget = { kind: 'inbox' };
    expect(pushTarget({ category: 'events' })).toEqual(inbox);
    expect(pushTarget({ kind: 'something_new', category: 'progress' })).toEqual(inbox);
    expect(pushTarget({})).toEqual(inbox);
    expect(pushTarget(null)).toEqual(inbox);
    expect(await landing(undefined as unknown as null)).toEqual(ACTIVITY);
  });

  it('closes nothing under way for the notification list, and turns Messages to it beneath', async () => {
    expect(await landing({ category: 'events' }, {}, stack('Lesson'))).toEqual([['JUMP_TO:Messages@tab-1', { view: 'activity' }]]);
    // Pages to browse are closed on the way, as the tabs are under them.
    expect(await landing({ category: 'events' }, {}, stack('Settings'))).toEqual(ACTIVITY);
  });

  it('a kind with its ids missing is not followed into a dead screen', () => {
    // An invite without its lobby: nothing to open but the list.
    expect(pushTarget({ kind: 'play_invite', inviteId: 'i1', category: 'games' })).toEqual({ kind: 'inbox' });
  });

  it('a streak category does not override a kind that names a screen', () => {
    expect(pushTarget({ kind: 'badge', category: 'streak' })).toEqual({ kind: 'link', link: { screen: 'Badges' } });
  });
});

describe('isConversationOnScreen', () => {
  const message = { screen: 'Chat', userId: FRIEND, username: 'azad' };

  it('is true for a message from the person whose chat is open', () => {
    expect(isConversationOnScreen(message, { name: 'Chat', params: { userId: FRIEND, username: 'azad' } })).toBe(true);
    expect(isConversationOnScreen({ kind: 'gift', chat: `dm:${FRIEND}` }, { name: 'Chat', params: { userId: FRIEND } })).toBe(true);
    expect(isConversationOnScreen({ kind: 'gift', chat: `group:${CLUB}` }, { name: 'GroupThread', params: { groupId: CLUB } })).toBe(true);
  });

  it('is false for another chat, another screen, or a push that is not a conversation', () => {
    expect(isConversationOnScreen(message, { name: 'Chat', params: { userId: 'someone-else' } })).toBe(false);
    expect(isConversationOnScreen(message, { name: 'Tabs' })).toBe(false);
    expect(isConversationOnScreen(message, undefined)).toBe(false);
    expect(isConversationOnScreen({ kind: 'gift', chat: `group:${CLUB}` }, { name: 'Chat', params: { userId: CLUB } })).toBe(false);
    expect(isConversationOnScreen({ category: 'streak' }, { name: 'Chat', params: { userId: FRIEND } })).toBe(false);
    expect(isConversationOnScreen(null, { name: 'Chat', params: { userId: FRIEND } })).toBe(false);
  });

  it('is true for an answer about the post made together that is open, and about no other', () => {
    for (const kind of ['joint_joined', 'joint_declined']) {
      const answer = { kind, boardId: CLUB, fromUserId: FRIEND };
      expect(isConversationOnScreen(answer, { name: 'Joint', params: { boardId: CLUB } })).toBe(true);
      expect(isConversationOnScreen(answer, { name: 'Joint', params: { boardId: FRIEND } })).toBe(false);
      expect(isConversationOnScreen(answer, { name: 'Tabs' })).toBe(false);
    }
  });

  it('hides a letter over the letters window and over its own correspondence, which show it themselves', () => {
    const T = '6f9b1c2e-1d2a-4b3c-8d4e-5f6a7b8c9d0e';
    const letter = { kind: 'letter', threadId: T, how: 'window', category: 'letters' };
    expect(isConversationOnScreen(letter, { name: 'Letters' })).toBe(true);
    expect(isConversationOnScreen(letter, { name: 'Letters', params: { bird: CLUB } })).toBe(true);
    expect(isConversationOnScreen(letter, { name: 'LetterThread', params: { threadId: T } })).toBe(true);
    // Anywhere else it is news: another correspondence, Home, a chat.
    expect(isConversationOnScreen(letter, { name: 'LetterThread', params: { threadId: CLUB } })).toBe(false);
    expect(isConversationOnScreen(letter, { name: 'Tabs' })).toBe(false);
    expect(isConversationOnScreen(letter, { name: 'Chat', params: { userId: FRIEND } })).toBe(false);
    // A letter naming no correspondence is still hidden over the window, and shown over every correspondence.
    expect(isConversationOnScreen({ kind: 'letter' }, { name: 'Letters' })).toBe(true);
    expect(isConversationOnScreen({ kind: 'letter' }, { name: 'LetterThread', params: { threadId: T } })).toBe(false);
  });

  it('hides a message push over its own conversation, and shows it over any other', () => {
    const inGroup = { kind: 'group_message', groupId: CLUB, groupName: 'Koma', fromUserId: FRIEND, what: 'text' };
    const direct = { kind: 'dm', fromUserId: FRIEND, username: 'azad', what: 'text' };
    expect(isConversationOnScreen(inGroup, { name: 'GroupThread', params: { groupId: CLUB, name: 'Koma' } })).toBe(true);
    expect(isConversationOnScreen(direct, { name: 'Chat', params: { userId: FRIEND, username: 'azad' } })).toBe(true);
    // the writer's own chat is another conversation than the group they wrote in, and the other way round
    expect(isConversationOnScreen(inGroup, { name: 'Chat', params: { userId: FRIEND } })).toBe(false);
    expect(isConversationOnScreen(direct, { name: 'GroupThread', params: { groupId: CLUB } })).toBe(false);
    expect(isConversationOnScreen(inGroup, { name: 'GroupThread', params: { groupId: '4d9e6c30-0000-4000-8000-000000000004' } })).toBe(false);
    expect(isConversationOnScreen(direct, { name: 'Tabs' })).toBe(false);
  });

  it('is false for news about one’s own place in the group that is open, which the chat does not say', () => {
    expect(isConversationOnScreen({ kind: 'group_banned', groupId: CLUB }, { name: 'GroupThread', params: { groupId: CLUB } })).toBe(false);
    expect(isConversationOnScreen({ kind: 'group_removed', groupId: CLUB }, { name: 'GroupThread', params: { groupId: CLUB } })).toBe(false);
  });
});

describe('isShownInAppAnyway', () => {
  it('leaves a gift, and an invite to play in a direct chat, to the app’s own banners', () => {
    expect(isShownInAppAnyway({ kind: 'dm', fromUserId: FRIEND, what: 'gift' })).toBe(true);
    expect(isShownInAppAnyway({ kind: 'group_message', groupId: CLUB, what: 'gift' })).toBe(true);
    expect(isShownInAppAnyway({ kind: 'dm', fromUserId: FRIEND, what: 'game' })).toBe(true);
  });

  it('shows words, and a game started for the whole group, which nothing else announces', () => {
    expect(isShownInAppAnyway({ kind: 'dm', fromUserId: FRIEND, what: 'text' })).toBe(false);
    expect(isShownInAppAnyway({ kind: 'group_message', groupId: CLUB, what: 'text' })).toBe(false);
    expect(isShownInAppAnyway({ kind: 'group_message', groupId: CLUB, what: 'game' })).toBe(false);
    expect(isShownInAppAnyway({ kind: 'gift', what: 'gift' })).toBe(false);
    expect(isShownInAppAnyway(null)).toBe(false);
  });
});
