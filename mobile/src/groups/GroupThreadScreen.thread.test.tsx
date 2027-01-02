// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
// The room's live events, handed to the test to send.
const room = vi.hoisted(() => ({ emit: (_event: Record<string, unknown>): void => undefined }));
vi.mock('../realtime/useRoomEvents', () => ({
  useRoomEvents: (_name: string, handler: (event: Record<string, unknown>) => void) => {
    room.emit = handler;
  },
}));
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { tapSticker } from '../testing/stickers';
import { GroupThreadScreen } from './GroupThreadScreen';
import { resetChatDrafts } from '../chat/drafts';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  resetChatDrafts();
});

/** The middle of today, so that minutes ago are never yesterday's. */
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date().setHours(12, 0, 0, 0) }));
afterAll(() => void vi.useRealTimers());

/** So many minutes before now. */
const minutesAgo = (n: number): string => new Date(Date.now() - n * 60_000).toISOString();
const said = (id: string, senderId: string, username: string, body: string, ago: number, more: Record<string, unknown> = {}) => ({
  id,
  senderId,
  username,
  avatarUrl: null,
  body,
  createdAt: minutesAgo(ago),
  deleted: false,
  kind: 'text',
  gift: null,
  game: null,
  ...more,
});

function open(messages: unknown[], history?: () => unknown, send?: () => unknown, unread?: number) {
  testAuth.client = fakeClient({
    ...(send ? { 'POST /groups/g1/chat': send } : {}),
    ...(unread === undefined ? {} : { 'GET /me/groups/unread': ok({ unread: [{ groupId: 'g2', unread: 9 }, { groupId: 'g1', unread }] }) }),
    'POST /groups/g1/chat/read': ok({ ok: true }),
    'GET /groups/g1': ok({
      id: 'g1',
      name: 'Newroz club',
      description: null,
      ownerId: 'u-owner',
      archivedAt: null,
      memberCount: 3,
      photoUrl: null,
      myRole: 'member',
      members: [{ userId: 'me', username: 'rojda', avatarUrl: null, role: 'member', joinedAt: minutesAgo(600) }],
      standing: { kind: 'member', role: 'member' },
    }),
    'GET /groups/g1/chat': history ?? ok({ messages, cleared: { forEveryone: null, forMe: null } }),
  } as never);
  testAuth.user = { ...testAuth.user, id: 'me', username: 'rojda' };
  renderWithProviders(
    <GroupThreadScreen groupId="g1" name="Newroz club" onExit={() => undefined} onOpenMembers={() => undefined} onLeft={() => undefined} onFindPeople={() => undefined} />,
  );
}

describe('a group’s thread as it is read', () => {
  it('names each member once, over the first message of their run, with their face once at its foot', async () => {
    open([
      said('m1', 'u2', 'azad', 'Silav', 5),
      said('m2', 'u2', 'azad', 'Kes li vir e?', 4),
      said('m3', 'u3', 'şêrîn', 'Erê!', 3),
      said('m4', 'me', 'rojda', 'Ez jî', 2),
    ]);
    await screen.findByText('Silav');
    // He spoke twice and is named once; your own messages carry no name.
    expect(screen.getAllByText('azad')).toHaveLength(1);
    expect(screen.getAllByText('şêrîn')).toHaveLength(1);
    expect(screen.queryByText('rojda')).toBeNull();
    // A face for each of the two runs of other people's messages, none for yours.
    expect(screen.getAllByTestId('run-face')).toHaveLength(2);
    expect(screen.getAllByRole('heading', { name: 'Today' })).toHaveLength(1);
  });

  it('names a member by the name they chose, where they chose one', async () => {
    open([said('m1', 'u2', 'azad', 'Silav', 5, { displayName: 'Azad Botî' }), said('m2', 'u3', 'şêrîn', 'Erê!', 3)]);
    await screen.findByText('Silav');
    expect(screen.getByText('Azad Botî')).toBeTruthy();
    expect(screen.queryByText('azad')).toBeNull();
    expect(screen.getByText('şêrîn')).toBeTruthy();
  });

  it('draws a line over the first of the messages the group counted as unread, past your own', async () => {
    open(
      [
        said('m1', 'u2', 'baran', 'Rojbaş', 9),
        said('m2', 'u3', 'zinar', 'Sibê em li ku ne?', 5),
        said('m3', 'me', 'rojda', 'Li parkê', 4),
        said('m4', 'u2', 'baran', 'Baş e', 2),
      ],
      undefined,
      undefined,
      2,
    );
    await screen.findByText('Rojbaş');
    const line = await screen.findByTestId('unread-line');
    // Two unread from others, zinar’s and baran’s last, with yours between them not counted: the line is over zinar’s.
    expect(line.nextElementSibling?.textContent).toContain('Sibê em li ku ne?');
  });

  it('keeps a removed message in its place, saying it was removed', async () => {
    open([said('m1', 'u2', 'azad', 'Silav', 3), said('m2', 'u2', 'azad', '', 2, { deleted: true, body: null })]);
    await screen.findByText('Silav');
    expect(screen.getByText('This message was removed.')).toBeTruthy();
  });

  it('shows who is writing as a bubble of dots with their name over it', async () => {
    open([said('m1', 'u2', 'azad', 'Silav', 1)]);
    await screen.findByText('Silav');
    expect(screen.queryByTestId('typing-bubble')).toBeNull();
    act(() => room.emit({ type: 'group_typing', groupId: 'g1', userId: 'u3', username: 'serin.k', displayName: 'Şêrîn' }));
    expect(screen.getByTestId('typing-bubble')).toBeTruthy();
    expect(screen.getByText('Şêrîn is typing…')).toBeTruthy();
    // Your own typing pings come back from the room and are not shown to you.
    act(() => room.emit({ type: 'group_typing', groupId: 'g1', userId: 'me', username: 'rojda' }));
    expect(screen.queryByText(/rojda/)).toBeNull();
  });
});

describe('a message to the group that did not go', () => {
  it('stays in the thread as not sent, and leaves on Cancel with its words back in the field', async () => {
    open([said('m1', 'u2', 'azad', 'Silav', 2)], undefined, () => fail({ kind: 'network', status: 0, message: 'offline' }));
    await screen.findByText('Silav');
    const field = screen.getByPlaceholderText(/message/i) as HTMLTextAreaElement;
    fireEvent.change(field, { target: { value: 'Ez têm' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByText('Not sent')).toBeTruthy();
    expect(field.value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Not sent')).toBeNull();
    expect(field.value).toBe('Ez têm');
  });
});

describe('a group’s thread that could not be read', () => {
  it('says so, with the way to ask again, rather than welcoming the reader to an empty group', async () => {
    let reads = 0;
    open([], () =>
      reads++ === 0
        ? fail({ kind: 'server', status: 500, message: 'down' })
        : ok({ messages: [said('m1', 'u2', 'azad', 'Silav', 2)], cleared: { forEveryone: null, forMe: null } }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Silav')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('does not offer the greetings while the history is missing', async () => {
    open([], () => fail({ kind: 'server', status: 500, message: 'down' }));
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Rojbaş!' })).toBeNull();
  });
});

describe('a sticker in a group', () => {
  it('is sent with one tap, and the room’s echo of it takes the place of the one on its way', async () => {
    open([said('m1', 'u2', 'azad', 'Silav', 5)], undefined, () => new Promise(() => undefined));
    await screen.findByText('Silav');
    await tapSticker('chat-sticker', 'logo');
    expect(await screen.findByTestId('message-sending')).toBeTruthy();
    expect((testAuth.client as ReturnType<typeof fakeClient>).calls.filter((c) => c.method === 'POST' && c.path === '/groups/g1/chat').map((c) => c.body)).toEqual([{ sticker: 'logo' }]);
    act(() => room.emit({ type: 'group_msg', groupId: 'g1', message: { ...said('m2', 'me', 'rojda', '', 0), body: null, kind: 'sticker', sticker: 'logo' } }));
    expect(screen.queryByTestId('message-sending')).toBeNull();
    expect(screen.getAllByTestId('sticker-logo')).toHaveLength(1);
  });
});
