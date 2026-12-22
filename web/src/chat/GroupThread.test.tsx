import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import type { GroupStanding } from '@kurda/shared';
import { AuthProvider } from '../auth/AuthProvider';
import { I18nProvider } from '../i18n/I18nProvider';
import { ProfileModalProvider } from '../profile/ProfileModal';
import { RealtimeProvider } from '../realtime/RealtimeProvider';
import type { RealtimeClient } from '../realtime/RealtimeClient';
import type { RealtimeEventEnvelope, RealtimeState } from '../realtime/events';
import { jsonResponse } from '../test/utils';
import { en } from '../i18n/en';
import { GroupThread } from './GroupThread';

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  localStorage.clear();
});

type Call = { url: string; method: string; body: unknown };
type Route = [method: string, path: RegExp, answer: (call: Call) => Response | Promise<Response>];

/** The API as a table of answers, the first match winning; every call is kept. */
function stubApi(routes: Route[]): Call[] {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      const call: Call = { url, method, body: typeof init?.body === 'string' ? JSON.parse(init.body) : null };
      calls.push(call);
      for (const [m, path, answer] of routes) if (m === method && path.test(url)) return answer(call);
      if (url.endsWith('/me')) return jsonResponse(200, { user: { id: 'me', username: 'baran' } });
      return jsonResponse(200, {});
    }),
  );
  return calls;
}

/** A realtime client whose room events and connection state a test sends. */
function fakeRealtime(): { client: RealtimeClient; emit: (env: RealtimeEventEnvelope) => void; become: (s: RealtimeState) => void; heard: () => boolean; typed: unknown[] } {
  const listeners = new Set<(env: RealtimeEventEnvelope) => void>();
  const states = new Set<(s: RealtimeState) => void>();
  const typed: unknown[] = [];
  const fake = {
    state: 'idle' as RealtimeState,
    on(type: string, handler: (arg: unknown) => void) {
      const set = (type === 'event' ? listeners : type === 'state' ? states : null) as Set<(arg: unknown) => void> | null;
      set?.add(handler);
      return () => set?.delete(handler);
    },
    connect() {},
    destroy() {},
    join() {},
    leave() {},
    sendTyping(target: unknown) {
      if (fake.state !== 'open') return false;
      typed.push(target);
      return true;
    },
  };
  const become = (s: RealtimeState): void => {
    fake.state = s;
    act(() => states.forEach((h) => h(s)));
  };
  return { client: fake as unknown as RealtimeClient, emit: (env) => listeners.forEach((h) => h(env)), become, heard: () => states.size > 0, typed };
}

function mount(props: Partial<React.ComponentProps<typeof GroupThread>> = {}): ReturnType<typeof fakeRealtime> {
  const rt = fakeRealtime();
  render(
    <I18nProvider>
      <AuthProvider>
        <MemoryRouter initialEntries={['/app/messages?group=g1']}>
          <RealtimeProvider client={rt.client}>
            <ProfileModalProvider>
              <GroupThread groupId="g1" {...props} />
            </ProfileModalProvider>
          </RealtimeProvider>
        </MemoryRouter>
      </AuthProvider>
    </I18nProvider>,
  );
  return rt;
}

const member = (userId: string, username: string, role: 'owner' | 'moderator' | 'member') => ({
  userId,
  username,
  avatarUrl: null,
  role,
  joinedAt: '2026-01-01T00:00:00.000Z',
});

function detail(over: Record<string, unknown> = {}): Record<string, unknown> {
  const myRole = (over.myRole as string | null | undefined) === undefined ? 'member' : over.myRole;
  return {
    id: 'g1',
    name: 'Hevalên Amedê',
    description: null,
    ownerId: 'u-owen',
    archivedAt: null,
    memberCount: 3,
    photoUrl: null,
    myRole,
    standing: { kind: 'member', role: myRole },
    members: [member('me', 'baran', (myRole as 'member') ?? 'member'), member('u-owen', 'owen', 'owner'), member('u-rojda', 'rojda', 'member')],
    ...over,
  };
}

const message = (id: string, senderId: string, username: string, body: string, createdAt = '2026-10-29T09:00:00.000Z') => ({
  id,
  senderId,
  username,
  avatarUrl: null,
  body,
  kind: 'text',
  createdAt,
  deleted: false,
});

const history = (messages: unknown[], cleared: unknown = { forEveryone: null, forMe: null }): Route => [
  'GET',
  /\/groups\/g1\/chat$/,
  () => jsonResponse(200, { messages, cleared }),
];
const group = (over: Record<string, unknown> = {}): Route => ['GET', /\/groups\/g1$/, () => jsonResponse(200, detail(over))];
/** What the server answers anyone who is neither in the group nor banned from it, whether it exists or not. */
const noSuchGroup = (): Response => jsonResponse(404, { code: 'GROUP_NOT_FOUND', message: 'no such group' });
/** All it tells someone banned: the name, the picture, and where they stand. */
const bannedDetail = (standing: Extract<GroupStanding, { kind: 'banned' }>): Record<string, unknown> =>
  detail({ description: null, ownerId: null, memberCount: 0, members: [], myRole: null, standing });
const friendsList: Route = [
  'GET',
  /\/friends\?limit=500$/,
  () =>
    jsonResponse(200, {
      friends: [
        { userId: 'u-rojda', username: 'rojda', displayName: 'Rojda', avatarUrl: null },
        { userId: 'u-azad', username: 'azad', displayName: null, avatarUrl: null },
      ],
    }),
];

describe('an empty group chat', () => {
  it('welcomes with the group and greetings in Kurmanci, and a tap sends one', async () => {
    const calls = stubApi([
      history([]),
      group(),
      ['POST', /\/groups\/g1\/chat$/, (c) => jsonResponse(200, message('m9', 'me', 'baran', (c.body as { body: string }).body))],
    ]);
    mount();

    expect(await screen.findByText('This is the start of Hevalên Amedê')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Hevalên Amedê' })).toBeInTheDocument();
    const hello = within(screen.getByRole('group', { name: 'Say hello in Kurdish' }));
    expect(hello.getAllByRole('button').map((b) => b.textContent)).toEqual(['Silav! 👋', 'Rojbaş!', 'Çawa yî?']);
    expect(hello.getByRole('button', { name: 'Send “Rojbaş!”' })).toHaveAttribute('lang', 'ku');

    await userEvent.click(hello.getByRole('button', { name: 'Send “Rojbaş!”' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.url.endsWith('/groups/g1/chat'))?.body).toEqual({ body: 'Rojbaş!' }));
    expect(await screen.findByText('Rojbaş!', { selector: '.bubble *' })).toBeInTheDocument();
    expect(screen.queryByText('Say hello in Kurdish')).not.toBeInTheDocument();
  });

  it('greets in Sorani, right to left, for a learner on the Sorani course', async () => {
    localStorage.setItem('hevalo.learn.courseDialect', 'sorani');
    stubApi([history([]), group()]);
    mount();
    const chip = await screen.findByRole('button', { name: 'Send “سڵاو! 👋”' });
    expect(chip).toHaveAttribute('lang', 'ckb');
    expect(chip).toHaveAttribute('dir', 'rtl');
    expect(screen.getByRole('button', { name: 'Send “چۆنی؟”' })).toBeInTheDocument();
  });

  it('greets in Sorani for a reader of the Sorani interface, whatever their course, and in Kurmanci for a Kurmanci one', async () => {
    localStorage.setItem('hevalo.learn.courseDialect', 'kurmanci');
    localStorage.setItem('hevalo_locale', 'ckb');
    stubApi([history([]), group()]);
    mount();
    expect(await screen.findByText('سڵاو! 👋')).toHaveAttribute('dir', 'rtl');
    cleanup();

    localStorage.setItem('hevalo.learn.courseDialect', 'sorani');
    localStorage.setItem('hevalo_locale', 'ku');
    stubApi([history([]), group()]);
    mount();
    expect(await screen.findByText('Silav! 👋')).toHaveAttribute('lang', 'ku');
  });

  it('says when you cleared it for yourself instead of the start', async () => {
    stubApi([history([], { forEveryone: null, forMe: '2026-10-28T10:00:00.000Z' }), group()]);
    mount();
    expect(await screen.findByText(/^You cleared this chat on .+\. New messages will show here\.$/)).toBeInTheDocument();
    expect(screen.queryByText(/This is the start/)).not.toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Say hello in Kurdish' })).toBeInTheDocument();
  });

  it('says who cleared it for everyone at the top, with the welcome under it while nothing is said', async () => {
    stubApi([history([], { forEveryone: { at: '2026-10-28T10:00:00.000Z', by: 'owen' }, forMe: null }), group()]);
    mount();
    expect(await screen.findByText(/^owen cleared the chat · /)).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Say hello in Kurdish' })).toBeInTheDocument();
    expect(screen.queryByText(/This is the start/)).not.toBeInTheDocument();
  });

  it('keeps the line above what was said since, and names nobody when the account is gone', async () => {
    stubApi([
      history([message('m2', 'u-rojda', 'rojda', 'Ez li vir im')], { forEveryone: { at: '2026-10-28T10:00:00.000Z', by: null }, forMe: null }),
      group(),
    ]);
    mount();
    expect(await screen.findByText(/^An admin cleared the chat · /)).toBeInTheDocument();
    expect(screen.getByText('Ez li vir im')).toBeInTheDocument();
    expect(screen.queryByText('Say hello in Kurdish')).not.toBeInTheDocument();
  });

  it('leaves the greetings out once a send is refused because you are muted here', async () => {
    stubApi([history([]), group(), ['POST', /\/groups\/g1\/chat$/, () => jsonResponse(403, { code: 'MUTED', message: 'muted' })]]);
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Send “Silav! 👋”' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Say hello in Kurdish' })).not.toBeInTheDocument());
    expect(screen.getByText('This is the start of Hevalên Amedê')).toBeInTheDocument();
  });

  it('offers the owner of a group with nobody else in it to add friends', async () => {
    const calls = stubApi([
      history([]),
      group({ myRole: 'owner', memberCount: 1, members: [member('me', 'baran', 'owner')] }),
      friendsList,
      ['POST', /\/groups\/g1\/invite$/, (c) => ((c.body as { userId: string }).userId === 'u-azad' ? jsonResponse(409, { code: 'MEMBER_BANNED', message: 'banned' }) : jsonResponse(200, { ok: true }))],
    ]);
    mount();

    await userEvent.click(await screen.findByRole('button', { name: 'Add friends' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Add friends' }));
    await userEvent.click(await sheet.findByRole('button', { name: 'Add Rojda' }));
    expect(await sheet.findByRole('button', { name: 'Rojda is added' })).toBeDisabled();
    expect(calls.find((c) => c.url.endsWith('/groups/g1/invite'))?.body).toEqual({ userId: 'u-rojda' });

    await userEvent.click(sheet.getByRole('button', { name: 'Add azad' }));
    expect(await sheet.findByText('azad is banned from this group. Unban them first.')).toBeInTheDocument();
  });

  it('says kindly why a friend cannot join while someone under 18 there is not their friend', async () => {
    stubApi([
      history([]),
      group({ myRole: 'owner', memberCount: 1, members: [member('me', 'baran', 'owner')] }),
      friendsList,
      ['POST', /\/groups\/g1\/invite$/, () => jsonResponse(409, { code: 'GROUP_FRIENDS_ONLY', message: 'friends only' })],
    ]);
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Add friends' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Add friends' }));
    await userEvent.click(await sheet.findByRole('button', { name: 'Add Rojda' }));
    expect(await sheet.findByText(en['error.code.groupFriendsOnly'])).toBeInTheDocument();
  });

  it('says once to someone under 18 how to stay safe in a group, and keeps it put away', async () => {
    stubApi([['GET', /\/me$/, () => jsonResponse(200, { user: { id: 'me', username: 'baran', minor: true } })], history([]), group()]);
    mount();
    expect(await screen.findByRole('heading', { name: en['chat.safety.title'] })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: en['chat.safety.ok'] }));
    expect(screen.queryByRole('heading', { name: en['chat.safety.title'] })).not.toBeInTheDocument();
    expect(localStorage.getItem('hevalo.chatSafety.group.seen')).toBe('me');
  });

  it('does not offer a plain member to add friends', async () => {
    stubApi([history([]), group({ myRole: 'member', memberCount: 1, members: [member('me', 'baran', 'member')] })]);
    mount();
    await screen.findByText('This is the start of Hevalên Amedê');
    expect(screen.queryByRole('button', { name: 'Add friends' })).not.toBeInTheDocument();
  });

  it('opens a group that was just made with the add-friends sheet up, and Done leaves you in its chat', async () => {
    stubApi([history([]), group({ myRole: 'owner', memberCount: 1, members: [member('me', 'baran', 'owner')] }), friendsList]);
    mount({ addFriends: true });

    // nothing was pressed: the sheet is there by itself, with the friends listed
    const sheet = within(await screen.findByRole('dialog', { name: 'Add friends' }));
    expect(await sheet.findByRole('button', { name: 'Add Rojda' })).toBeInTheDocument();
    await userEvent.click(sheet.getByRole('button', { name: 'Done' }));

    expect(screen.queryByRole('dialog', { name: 'Add friends' })).not.toBeInTheDocument();
    expect(screen.getByText('This is the start of Hevalên Amedê')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeInTheDocument();
  });
});

describe('clearing a group chat', () => {
  const said = [message('m1', 'u-rojda', 'rojda', 'Silav hevalno'), message('m2', 'me', 'baran', 'Rojbaş')];

  async function menuItems(): Promise<string[]> {
    await userEvent.click(await screen.findByRole('button', { name: 'Chat options' }));
    return within(screen.getByRole('menu')).getAllByRole('menuitem').map((i) => i.textContent ?? '');
  }

  it('gives a member Clear chat for me only, asks first, and Cancel changes nothing', async () => {
    const calls = stubApi([history(said), group()]);
    mount();
    await screen.findByText('Silav hevalno');
    expect(await menuItems()).toEqual(['Clear chat for me']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Clear chat for me' }));

    const ask = screen.getByRole('alertdialog', { name: 'Clear this chat for you?' });
    expect(within(ask).getByText('The messages so far disappear for you only. Everyone else still sees them.')).toBeInTheDocument();
    await userEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(calls.some((c) => c.url.endsWith('/chat/clear'))).toBe(false);
    expect(screen.getByText('Silav hevalno')).toBeInTheDocument();
  });

  it('clears it for you, and the chat says so where the messages were', async () => {
    const calls = stubApi([
      history(said),
      group(),
      ['POST', /\/groups\/g1\/chat\/clear$/, () => jsonResponse(200, { cleared: { forEveryone: null, forMe: '2026-10-29T10:00:00.000Z' } })],
    ]);
    mount();
    await screen.findByText('Silav hevalno');
    await menuItems();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Clear chat for me' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Clear for me' }));

    await waitFor(() => expect(screen.queryByText('Silav hevalno')).not.toBeInTheDocument());
    expect(calls.find((c) => c.url.endsWith('/chat/clear'))?.body).toEqual({ for: 'me' });
    expect(screen.getByText(/^You cleared this chat on /)).toBeInTheDocument();
    expect(screen.getByText('Chat cleared for you.')).toBeInTheDocument();
  });

  it('lets an admin clear it for everyone, after saying how many it reaches and that it cannot be undone', async () => {
    const calls = stubApi([
      history(said),
      group({ myRole: 'moderator' }),
      ['POST', /\/groups\/g1\/chat\/clear$/, () => jsonResponse(200, { cleared: { forEveryone: { at: '2026-10-29T10:00:00.000Z', by: 'baran' }, forMe: null } })],
    ]);
    mount();
    await screen.findByText('Silav hevalno');
    expect(await menuItems()).toEqual(['Clear chat for me', 'Clear chat for everyone']);
    await userEvent.click(screen.getByRole('menuitem', { name: 'Clear chat for everyone' }));

    const ask = screen.getByRole('alertdialog', { name: 'Clear this chat for all 3 members?' });
    expect(within(ask).getByText(/deleted for everyone and the chat shows that you cleared it\. This can’t be undone\./)).toBeInTheDocument();
    await userEvent.click(within(ask).getByRole('button', { name: 'Clear for everyone' }));

    await waitFor(() => expect(screen.queryByText('Silav hevalno')).not.toBeInTheDocument());
    expect(calls.find((c) => c.url.endsWith('/chat/clear'))?.body).toEqual({ for: 'everyone' });
    expect(screen.getByText(/^You cleared the chat · /)).toBeInTheDocument();
  });

  it('says why a clear did not happen, and keeps the question open', async () => {
    stubApi([history(said), group({ myRole: 'owner' }), ['POST', /\/groups\/g1\/chat\/clear$/, () => jsonResponse(403, { code: 'NOT_GROUP_ADMIN', message: 'Only the owner and admins can do that.' })]]);
    mount();
    await screen.findByText('Silav hevalno');
    await menuItems();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Clear chat for everyone' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Clear for everyone' }));
    expect(await within(screen.getByRole('alertdialog')).findByRole('alert')).toBeInTheDocument();
    expect(screen.getByText('Silav hevalno')).toBeInTheDocument();
  });
});

describe('muting a group’s notifications', () => {
  const said = [message('m1', 'u-rojda', 'rojda', 'Silav hevalno')];
  const quiet = (muted: boolean, mutedUntil: string | null = null) => ({ notifications: { muted, mutedUntil } });
  const options = async () => userEvent.click(await screen.findByRole('button', { name: 'Chat options' }));

  it('offers how long, saves the choice, and then offers to turn them back on', async () => {
    const calls = stubApi([
      history(said),
      group(quiet(false)),
      ['PUT', /\/groups\/g1\/notifications$/, () => jsonResponse(200, { muted: true, mutedUntil: '2026-10-29T17:00:00.000Z' })],
    ]);
    mount();
    await screen.findByText('Silav hevalno');
    await options();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mute notifications' }));

    const choices = screen.getByRole('group', { name: 'How long should this group stay quiet?' });
    expect(within(choices).getAllByRole('button').map((b) => b.textContent)).toEqual(['For 1 hour', 'For 8 hours', 'For a week', 'Until I turn it back on']);
    await userEvent.click(within(choices).getByRole('button', { name: 'For 8 hours' }));

    await waitFor(() => expect(screen.queryByRole('group', { name: 'How long should this group stay quiet?' })).not.toBeInTheDocument());
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ mutedFor: '8h' });
    expect(screen.getByText('Notifications muted')).toBeInTheDocument();
    await options();
    expect(screen.getByRole('menuitem', { name: 'Unmute notifications' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Mute notifications' })).not.toBeInTheDocument();
  });

  it('turns a muted group’s notifications back on from the menu at once', async () => {
    const calls = stubApi([history(said), group(quiet(true)), ['PUT', /\/groups\/g1\/notifications$/, () => jsonResponse(200, { muted: false, mutedUntil: null })]]);
    mount();
    await screen.findByText('Silav hevalno');
    await options();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unmute notifications' }));

    expect(await screen.findByText('Notifications are back on')).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ mutedFor: null });
  });

  it('says why a mute did not happen, and keeps the choices open', async () => {
    stubApi([history(said), group(quiet(false)), ['PUT', /\/groups\/g1\/notifications$/, () => jsonResponse(500, { code: 'INTERNAL', message: 'boom' })]]);
    mount();
    await screen.findByText('Silav hevalno');
    await options();
    await userEvent.click(screen.getByRole('menuitem', { name: 'Mute notifications' }));
    await userEvent.click(screen.getByRole('button', { name: 'For a week' }));

    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'How long should this group stay quiet?' })).toBeInTheDocument();
  });
});

describe('a group chat as it changes elsewhere', () => {
  it('empties every open view at once when an admin clears it for everyone', async () => {
    stubApi([history([message('m1', 'u-rojda', 'rojda', 'Silav hevalno', '2026-10-29T09:00:00.000Z')]), group()]);
    const rt = mount();
    await screen.findByText('Silav hevalno');
    // the room is listened to once the session has settled; until then an event has no listener
    await waitFor(() => {
      rt.emit({ room: 'group:g1', event: { type: 'group_chat_cleared', groupId: 'g1', at: '2026-10-29T10:00:00.000Z', by: 'owen' } });
      expect(screen.queryByText('Silav hevalno')).not.toBeInTheDocument();
    });
    expect(screen.getAllByText(/^owen cleared the chat · /).length).toBeGreaterThan(0);
    expect(screen.getByRole('group', { name: 'Say hello in Kurdish' })).toBeInTheDocument();
  });

  it('ignores a clear in another group', async () => {
    stubApi([history([message('m1', 'u-rojda', 'rojda', 'Silav hevalno')]), group()]);
    const rt = mount();
    await screen.findByText('Silav hevalno');
    // a message arriving after it proves the room was being listened to when the other group's clear came
    await waitFor(() => {
      rt.emit({ room: 'group:g2', event: { type: 'group_chat_cleared', groupId: 'g2', at: '2026-10-29T10:00:00.000Z', by: 'owen' } });
      rt.emit({ room: 'group:g1', event: { type: 'group_msg', groupId: 'g1', message: message('m5', 'u-owen', 'owen', 'Hûn çawa ne?', '2026-10-29T10:30:00.000Z') } });
      expect(screen.getByText('Hûn çawa ne?')).toBeInTheDocument();
    });
    expect(screen.getByText('Silav hevalno')).toBeInTheDocument();
    expect(screen.queryByText(/cleared the chat/)).not.toBeInTheDocument();
  });

  it('takes the messages of a banned member out when they are deleted with the ban', async () => {
    stubApi([history([message('m1', 'u-rojda', 'rojda', 'Tiştekî xerab'), message('m2', 'u-owen', 'owen', 'Bes e')]), group()]);
    const rt = mount();
    await screen.findByText('Tiştekî xerab');
    await waitFor(() => {
      rt.emit({ room: 'group:g1', event: { type: 'group_msgs_deleted', groupId: 'g1', senderId: 'u-rojda' } });
      expect(screen.queryByText('Tiştekî xerab')).not.toBeInTheDocument();
    });
    expect(screen.getByText('message deleted')).toBeInTheDocument();
    expect(screen.getByText('Bes e')).toBeInTheDocument();
  });
});

describe('a group from outside', () => {
  const banned = (request: Extract<GroupStanding, { kind: 'banned' }>['request'], until: string | null = '2026-11-05T10:00:00.000Z'): Route => [
    'GET',
    /\/groups\/g1$/,
    () => jsonResponse(200, bannedDetail({ kind: 'banned', until, reason: 'Reklam', request })),
  ];
  const notIn = () => jsonResponse(403, { code: 'NOT_A_MEMBER', message: 'you are not in this group' });
  const refused: Route = ['GET', /\/groups\/g1\/chat$/, notIn];

  it('tells someone who is not in it that there is no such group, and shows nothing of it', async () => {
    const calls = stubApi([refused, ['GET', /\/groups\/g1$/, noSuchGroup]]);
    mount();

    expect(await screen.findByRole('heading', { name: 'Group not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to messages' })).toHaveAttribute('href', '/app/messages');
    // no way in, no chat, and no page of the group to open
    expect(screen.queryByRole('button', { name: /join/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByTitle('Group info')).not.toBeInTheDocument();
    expect(screen.queryByText(/members/)).not.toBeInTheDocument();
    expect(calls.some((c) => c.url.endsWith('/join'))).toBe(false);
  });

  it('shows a banned person until when, the reason, and a way to ask with a note', async () => {
    const calls = stubApi([
      refused,
      banned({ kind: 'can_ask' }),
      ['POST', /\/groups\/g1\/requests$/, () => jsonResponse(200, { request: { kind: 'pending', sentAt: '2026-10-29T10:00:00.000Z' } })],
    ]);
    mount();
    expect(await screen.findByText(/^You’re banned from this group until .+\.$/)).toBeInTheDocument();
    expect(screen.getByText('Reklam')).toBeInTheDocument();
    // the group by name, and nothing else of it: no way in, no roster, no page to open
    expect(screen.getByRole('heading', { name: 'Hevalên Amedê' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /join/i })).not.toBeInTheDocument();
    expect(screen.queryByTitle('Group info')).not.toBeInTheDocument();
    expect(screen.queryByText(/members/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Ask to come back' }));
    const sheet = within(await screen.findByRole('dialog', { name: 'Ask to come back' }));
    expect(sheet.getByText('The admins will see this.')).toBeInTheDocument();
    await userEvent.type(sheet.getByLabelText(/A note to the admins/), 'Bibore');
    expect(sheet.getByText('6/200')).toBeInTheDocument();
    await userEvent.click(sheet.getByRole('button', { name: 'Send request' }));

    expect(await screen.findByText(/^Request sent on .+\. The admins will decide\.$/)).toBeInTheDocument();
    expect(calls.find((c) => c.method === 'POST' && c.url.endsWith('/groups/g1/requests'))?.body).toEqual({ note: 'Bibore' });
    expect(screen.getByRole('button', { name: 'Withdraw request' })).toBeInTheDocument();
  });

  it('withdraws a waiting request, which can then be made again', async () => {
    const calls = stubApi([refused, banned({ kind: 'pending', sentAt: '2026-10-29T08:00:00.000Z' }), ['DELETE', /\/groups\/g1\/requests$/, () => jsonResponse(200, { ok: true })]]);
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw request' }));
    expect(await screen.findByRole('button', { name: 'Ask to come back' })).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/groups/g1/requests'))).toBe(true);
  });

  it('says when a turned-down person may ask again, and when requests are closed', async () => {
    stubApi([refused, banned({ kind: 'wait', until: '2026-11-05T10:00:00.000Z' }, null)]);
    mount();
    expect(await screen.findByText('You’re banned from this group for good.')).toBeInTheDocument();
    expect(screen.getByText(/^You can ask again on .+\.$/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask to come back' })).not.toBeInTheDocument();
  });

  it('says plainly when the admins take no more requests', async () => {
    stubApi([refused, banned({ kind: 'closed' })]);
    mount();
    expect(await screen.findByText('The admins aren’t taking requests from you.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ask to come back' })).not.toBeInTheDocument();
  });

  it('shows the wait the server answers with when a request comes too soon', async () => {
    stubApi([
      refused,
      banned({ kind: 'can_ask' }),
      ['POST', /\/groups\/g1\/requests$/, () => jsonResponse(429, { code: 'REQUEST_WAIT', message: 'wait', details: { until: '2026-11-05T10:00:00.000Z' } })],
    ]);
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Ask to come back' }));
    await userEvent.click(within(await screen.findByRole('dialog', { name: 'Ask to come back' })).getByRole('button', { name: 'Send request' }));
    expect(await screen.findByText(/^You can ask again on .+\.$/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Ask to come back' })).not.toBeInTheDocument();
  });

  it('shows the request as sent at once, and opens the sheet again with the note and why when the note is refused', async () => {
    let answer!: (res: Response) => void;
    stubApi([refused, banned({ kind: 'can_ask' }), ['POST', /\/groups\/g1\/requests$/, () => new Promise<Response>((r) => (answer = r))]]);
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Ask to come back' }));
    const sheet = await screen.findByRole('dialog', { name: 'Ask to come back' });
    await userEvent.type(within(sheet).getByLabelText(/A note to the admins/), 'Bibore');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Send request' }));
    expect(screen.getByText(/^Request sent on .+\. The admins will decide\.$/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Ask to come back' })).not.toBeInTheDocument();

    answer(jsonResponse(422, { code: 'GROUP_TEXT_REJECTED', message: 'no' }));
    const again = within(await screen.findByRole('dialog', { name: 'Ask to come back' }));
    expect(again.getByLabelText(/A note to the admins/)).toHaveValue('Bibore');
    expect(again.getByRole('alert')).toHaveTextContent('Some of those words aren’t allowed here. Try different ones.');
    expect(screen.getByRole('button', { name: 'Ask to come back' })).toBeInTheDocument();
  });

  it('withdraws at once, and shows the request waiting again if the server keeps it', async () => {
    let answer!: (res: Response) => void;
    stubApi([refused, banned({ kind: 'pending', sentAt: '2026-10-29T08:00:00.000Z' }), ['DELETE', /\/groups\/g1\/requests$/, () => new Promise<Response>((r) => (answer = r))]]);
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Withdraw request' }));
    expect(screen.getByRole('button', { name: 'Ask to come back' })).toBeInTheDocument();
    answer(jsonResponse(503, {}));
    expect(await screen.findByRole('button', { name: 'Withdraw request' })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on our end. Please try again shortly.');
  });
});

describe('being taken out while the chat is open', () => {
  it('turns the thread into a calm card when a send finds you were removed', async () => {
    let removed = false;
    stubApi([
      history([message('m1', 'u-rojda', 'rojda', 'Silav hevalno')]),
      ['GET', /\/groups\/g1$/, () => (removed ? noSuchGroup() : jsonResponse(200, detail()))],
      [
        'POST',
        /\/groups\/g1\/chat$/,
        () => {
          removed = true;
          return jsonResponse(403, { code: 'NOT_A_MEMBER', message: 'you are not in this group' });
        },
      ],
    ]);
    mount();
    await screen.findByText('Silav hevalno');
    await userEvent.type(screen.getByRole('textbox'), 'Silav{Enter}');

    const gone = await screen.findByRole('heading', { name: 'You’re no longer in this group' });
    await waitFor(() => expect(gone).toHaveFocus());
    // the group they were just in keeps its name; the way back is an admin's to give
    expect(screen.getByRole('heading', { name: 'Hevalên Amedê' })).toBeInTheDocument();
    expect(screen.getByText('An admin can add you again.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /join/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByText('Silav hevalno')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Chat options' })).not.toBeInTheDocument();
  });

  it('shows the ban and the way to ask when the next read finds you banned', async () => {
    let banned = false;
    stubApi([
      [
        'GET',
        /\/groups\/g1\/chat$/,
        () => (banned ? jsonResponse(403, { code: 'GROUP_BANNED', message: 'banned', details: { until: null } }) : jsonResponse(200, { messages: [message('m1', 'u-rojda', 'rojda', 'Silav')] })),
      ],
      ['GET', /\/groups\/g1$/, () => jsonResponse(200, banned ? bannedDetail({ kind: 'banned', until: null, reason: null, request: { kind: 'can_ask' } }) : detail())],
      [
        'POST',
        /\/groups\/g1\/chat$/,
        () => {
          banned = true;
          return jsonResponse(403, { code: 'GROUP_BANNED', message: 'banned', details: { until: null } });
        },
      ],
    ]);
    mount();
    await screen.findByText('Silav');
    await userEvent.type(screen.getByRole('textbox'), 'Hey{Enter}');
    expect(await screen.findByRole('heading', { name: 'You’re no longer in this group' })).toBeInTheDocument();
    expect(await screen.findByText('You’re banned from this group for good.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ask to come back' })).toBeInTheDocument();
  });
});

describe('saying you are typing', () => {
  it('says so over the live connection while it is open, and over HTTP while it is not', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const calls = stubApi([history([message('m1', 'u-rojda', 'rojda', 'Silav')]), group()]);
    const rt = mount();
    await screen.findByText('Silav');
    const overHttp = (): number => calls.filter((c) => c.method === 'POST' && /\/groups\/g1\/chat\/typing$/.test(c.url)).length;
    await userEvent.type(screen.getByRole('textbox'), 'H');
    await waitFor(() => expect(overHttp()).toBe(1));
    expect(rt.typed).toEqual([]);

    rt.become('open');
    // pings are a few seconds apart, however fast the typing
    vi.setSystemTime(Date.now() + 3_100);
    await userEvent.type(screen.getByRole('textbox'), 'e');
    expect(rt.typed).toEqual([{ group: 'g1' }]);
    expect(overHttp()).toBe(1);
  });
});

describe('a notification about requests to come back', () => {
  it('opens the group on its own page', async () => {
    const waiting = { userId: 'u-berfin', username: 'berfin', avatarUrl: null, note: null, sentAt: '2026-10-28T10:00:00.000Z', declines: 0 };
    stubApi([history([]), group({ myRole: 'owner', pendingRequests: 1 }), ['GET', /\/groups\/g1\/requests$/, () => jsonResponse(200, { requests: [waiting] })]]);
    mount({ openInfo: true });
    expect(await screen.findByRole('dialog', { name: 'Group info' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /Requests to come back/ })).toBeInTheDocument();
  });
});

describe('keeping up with the group', () => {
  it('reads nothing on a timer while the connection is open, and reads the chat, the group and the receipt again when it comes back', async () => {
    // only the intervals are fake; findBy waits on one of its own, so the waits below use real timeouts
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const calls = stubApi([history([message('m1', 'u-owen', 'owen', 'Silav hemû')]), group()]);
    const rt = mount();
    const asked = (method: string, path: RegExp): number => calls.filter((c) => c.method === method && path.test(c.url)).length;
    const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 50));
    // the messages can be on the page before the app listens to the connection
    for (let i = 0; i < 100 && !(screen.queryByText('Silav hemû') && rt.heard()); i++) await settle();
    expect(screen.getByText('Silav hemû')).toBeInTheDocument();
    rt.become('connecting');
    rt.become('open');
    await settle();
    const chats = asked('GET', /\/groups\/g1\/chat$/);
    const details = asked('GET', /\/groups\/g1$/);
    const receipts = asked('POST', /\/groups\/g1\/chat\/read$/);

    vi.advanceTimersByTime(10 * 60_000);
    await settle();
    expect(asked('GET', /\/groups\/g1\/chat$/)).toBe(chats);

    rt.become('reconnecting');
    rt.become('open');
    await settle();
    expect(asked('GET', /\/groups\/g1\/chat$/)).toBe(chats + 1);
    expect(asked('GET', /\/groups\/g1$/)).toBe(details + 1);
    expect(asked('POST', /\/groups\/g1\/chat\/read$/)).toBe(receipts + 1);
    expect(screen.getByText('Silav hemû')).toBeInTheDocument();
  });
});

describe('reacting and unsending in a group', () => {
  const mine = (id: string, body: string) => message(id, 'me', 'baran', body, '2026-10-29T09:05:00.000Z');

  it('puts a reaction on at once, and settles on the server’s answer', async () => {
    let answer: () => void = () => undefined;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    const calls = stubApi([
      history([message('m1', 'u-rojda', 'rojda', 'Silav hevalno')]),
      group(),
      [
        'PUT',
        /\/groups\/g1\/chat\/m1\/reaction$/,
        async () => {
          await answered;
          return jsonResponse(200, { reactions: [{ emoji: '❤️', count: 2, mine: true }] });
        },
      ],
    ]);
    mount();
    const bubble = await screen.findByText('Silav hevalno');
    act(() => {
      bubble.closest('.bubble-line')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    await userEvent.click(screen.getByRole('menuitemradio', { name: '❤️' }));
    // shown before the server answers
    expect(screen.getByRole('button', { name: '❤️ 1' })).toHaveAttribute('aria-pressed', 'true');
    expect(calls.find((c) => c.method === 'PUT')?.body).toEqual({ emoji: '❤️' });
    answer();
    expect(await screen.findByRole('button', { name: '❤️ 2' })).toBeInTheDocument();
  });

  it('takes the reaction back off and says why when the server refuses it', async () => {
    stubApi([
      history([message('m1', 'u-rojda', 'rojda', 'Silav hevalno')]),
      group(),
      ['PUT', /\/reaction$/, () => jsonResponse(403, { code: 'CHAT_MUTED', message: 'you are muted from chat' })],
    ]);
    mount();
    const bubble = await screen.findByText('Silav hevalno');
    act(() => {
      bubble.closest('.bubble-line')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    await userEvent.click(screen.getByRole('menuitemradio', { name: '👍' }));
    await waitFor(() => expect(screen.queryByRole('group', { name: 'Reactions' })).not.toBeInTheDocument());
    expect(document.querySelector('.chat-senderr')).not.toBeNull();
  });

  it('unsends your own message after asking, in its place', async () => {
    const calls = stubApi([history([mine('m2', 'Ev şaş bû')]), group(), ['DELETE', /\/groups\/g1\/chat\/m2$/, () => jsonResponse(200, { ok: true })]]);
    mount();
    const bubble = await screen.findByText('Ev şaş bû');
    act(() => {
      bubble.closest('.bubble-line')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    await userEvent.click(screen.getByRole('menuitem', { name: 'Unsend' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Unsend' }));
    expect(screen.getByText('You unsent a message')).toBeInTheDocument();
    expect(screen.queryByText('Ev şaş bû')).not.toBeInTheDocument();
    expect(calls.some((c) => c.method === 'DELETE' && c.url.endsWith('/groups/g1/chat/m2'))).toBe(true);
  });

  it('shows other members’ reactions and unsending as they happen, and a moderator’s removal as removed', async () => {
    stubApi([history([mine('m2', 'Silav!'), message('m3', 'u-rojda', 'rojda', 'Bibore'), message('m4', 'u-owen', 'owen', 'Tiştekî xerab')]), group()]);
    const rt = mount();
    await screen.findByText('Silav!');
    // a message arriving proves the room is listened to, since a change to a count must arrive only once
    await waitFor(() => {
      rt.emit({ room: 'group:g1', event: { type: 'group_msg', groupId: 'g1', message: message('m5', 'u-owen', 'owen', 'Ez jî', '2026-10-29T10:30:00.000Z') } });
      expect(screen.getByText('Ez jî')).toBeInTheDocument();
    });
    act(() => {
      rt.emit({ room: 'group:g1', event: { type: 'group_reaction', groupId: 'g1', messageId: 'm2', userId: 'u-rojda', emoji: '😂', was: null } });
    });
    expect(screen.getByRole('button', { name: '😂 1' })).toHaveAttribute('aria-pressed', 'false');
    act(() => {
      rt.emit({ room: 'group:g1', event: { type: 'group_reaction', groupId: 'g1', messageId: 'm2', userId: 'u-rojda', emoji: '❤️', was: '😂' } });
    });
    expect(screen.queryByRole('button', { name: '😂 1' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: '❤️ 1' })).toBeInTheDocument();
    act(() => {
      rt.emit({ room: 'group:g1', event: { type: 'group_msg_deleted', groupId: 'g1', id: 'm3', unsent: true } });
      rt.emit({ room: 'group:g1', event: { type: 'group_msg_deleted', groupId: 'g1', id: 'm4', unsent: false } });
    });
    expect(screen.getByText('This message was unsent')).toBeInTheDocument();
    expect(screen.getByText('message deleted')).toBeInTheDocument();
  });

  it('offers no reactions once a send is refused because you are muted here', async () => {
    stubApi([
      history([message('m1', 'u-rojda', 'rojda', 'Silav hevalno')]),
      group(),
      ['POST', /\/groups\/g1\/chat$/, () => jsonResponse(403, { code: 'MUTED', message: 'you are muted in this group' })],
    ]);
    mount();
    const bubble = await screen.findByText('Silav hevalno');
    await userEvent.type(screen.getByRole('textbox', { name: 'Message' }), 'Silav{Enter}');
    await waitFor(() => expect(document.querySelector('.chat-senderr')).not.toBeNull());
    act(() => {
      bubble.closest('.bubble-line')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
    });
    expect(screen.queryByRole('group', { name: 'React' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Report' })).toBeInTheDocument();
  });
});
