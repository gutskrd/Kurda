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
// The room as the screen hears it: a test says what arrives.
const room = vi.hoisted(() => ({ emit: (_event: Record<string, unknown>) => undefined as void }));
vi.mock('../realtime/useRoomEvents', () => ({
  useRoomEvents: (_name: string, handler: (event: Record<string, unknown>) => void) => {
    room.emit = handler;
  },
}));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Alert, type AlertButton } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { GroupThreadScreen } from './GroupThreadScreen';
import { resetChatDrafts } from '../chat/drafts';
import { resetFaces } from '../roj/faces';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  resetChatDrafts();
  cleanup();
  resetFaces();
  vi.restoreAllMocks();
});

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const HOUR = 3_600_000;
const message = (id: string, senderId: string, username: string, body: string, at: string, more: Record<string, unknown> = {}) => ({
  id,
  senderId,
  username,
  avatarUrl: null,
  body,
  createdAt: at,
  deleted: false,
  kind: 'text',
  gift: null,
  game: null,
  ...more,
});

const detail = ok({
  id: 'g1',
  name: 'Newroz club',
  description: null,
  ownerId: 'u-owner',
  archivedAt: null,
  memberCount: 12,
  photoUrl: null,
  myRole: 'member',
  members: [{ userId: 'me', username: 'rojda', avatarUrl: null, role: 'member', joinedAt: ago(HOUR) }],
  standing: { kind: 'member', role: 'member' },
});

function thread(messages: unknown[], routes: Record<string, unknown> = {}) {
  const client = fakeClient({
    'GET /groups/g1/chat': ok({ messages, cleared: { forEveryone: null, forMe: null } }),
    'POST /groups/g1/chat/read': ok({ ok: true }),
    'GET /groups/g1': detail,
    'GET /roj/faces': ok({ faces: [] }),
    ...routes,
  } as never);
  testAuth.client = client;
  testAuth.user = { ...testAuth.user, id: 'me', username: 'rojda' };
  renderWithProviders(<GroupThreadScreen groupId="g1" name="Newroz club" onExit={() => undefined} onOpenMembers={() => undefined} onLeft={() => undefined} onFindPeople={() => undefined} />);
  return client;
}

// React-native-web wires a pressable's handlers in an effect, so a press the moment a menu appears can land before
// they exist; let it settle first.
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));

async function hold(words: string): Promise<HTMLElement> {
  const held = await screen.findByText(words);
  fireEvent.mouseDown(held, { button: 0, buttons: 1 });
  const menu = await screen.findByTestId('message-menu', {}, { timeout: 3000 });
  fireEvent.mouseUp(held, { button: 0 });
  await settle();
  return menu;
}

const piled = () => screen.queryByRole('button', { name: /^Reactions: / })?.getAttribute('aria-label')?.replace('Reactions: ', '') ?? null;

describe('reacting and unsending in a group', () => {
  it('puts a reaction on a member’s message through the group’s own route', async () => {
    const client = thread([message('m1', 'u2', 'azad', 'Silav hemû', ago(HOUR))], {
      'PUT /groups/g1/chat/m1/reaction': ok({ reaction: '🙏', reactionFace: null, checking: false, kept: null, reactions: [{ emoji: '🙏', count: 1, mine: true }], faces: [] }),
    });
    fireEvent.click(within(await hold('Silav hemû')).getByRole('radio', { name: 'React with 🙏' }));
    expect(piled()).toBe('🙏 1');
    await waitFor(() => expect(client.calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/groups/g1/chat/m1/reaction', body: { emoji: '🙏' } }));
  });

  it('shows members’ reactions as they happen, and tells an unsent message from a removed one', async () => {
    thread([message('m1', 'u2', 'azad', 'Yek', ago(2 * HOUR)), message('m2', 'u3', 'berfin', 'Du', ago(HOUR)), message('m3', 'u3', 'berfin', 'Sê', ago(HOUR / 2))]);
    await screen.findByText('Sê');
    act(() => room.emit({ type: 'group_reaction', groupId: 'g1', messageId: 'm1', userId: 'u3', emoji: '😂', was: null }));
    act(() => room.emit({ type: 'group_reaction', groupId: 'g1', messageId: 'm1', userId: 'u4', emoji: '😂', was: null }));
    expect(piled()).toBe('😂 2');
    act(() => room.emit({ type: 'group_reaction', groupId: 'g1', messageId: 'm1', userId: 'u4', emoji: null, was: '😂' }));
    expect(piled()).toBe('😂 1');
    // Another group's traffic touches nothing here.
    act(() => room.emit({ type: 'group_reaction', groupId: 'g2', messageId: 'm1', userId: 'u5', emoji: '😂', was: null }));
    expect(piled()).toBe('😂 1');

    act(() => room.emit({ type: 'group_msg_deleted', groupId: 'g1', id: 'm2', unsent: true }));
    act(() => room.emit({ type: 'group_msg_deleted', groupId: 'g1', id: 'm3', unsent: false }));
    expect(screen.queryByText('Du')).toBeNull();
    expect(screen.getByText('This message was unsent')).toBeTruthy();
    expect(screen.queryByText('Sê')).toBeNull();
    expect(screen.getByText('This message was removed.')).toBeTruthy();
  });

  it('unsends the reader’s own message once they confirm', async () => {
    const client = thread([message('m1', 'me', 'rojda', 'Şaş bû', ago(HOUR))], { 'DELETE /groups/g1/chat/m1': ok({ ok: true }) });
    const asked: AlertButton[][] = [];
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      asked.push(buttons ?? []);
    });
    fireEvent.click(within(await hold('Şaş bû')).getByTestId('message-unsend'));
    await waitFor(() => expect(asked).toHaveLength(1));
    act(() => asked[0]!.find((b) => b.style === 'destructive')!.onPress?.());
    expect(screen.getByText('You unsent a message')).toBeTruthy();
    expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/groups/g1/chat/m1')).toBe(true);
  });

  it('stops offering reactions once the reader may not post, saying why', async () => {
    thread([message('m1', 'u2', 'azad', 'Silav', ago(HOUR), { reactions: [{ emoji: '❤️', count: 1, mine: false }] })], {
      'PUT /groups/g1/chat/m1/reaction': fail({ code: 'MUTED', message: 'muted', status: 403 }),
    });
    fireEvent.click(within(await hold('Silav')).getByRole('radio', { name: 'React with ❤️' }));
    expect(piled()).toBe('❤️ 2');
    // Back as it was, and only shown from now on.
    await waitFor(() => expect(piled()).toBe('❤️ 1'));
    expect(screen.getByRole('alert')).toBeTruthy();
    const menu = await hold('Silav');
    expect(within(menu).queryByRole('radio')).toBeNull();
    expect(within(menu).queryByTestId('message-reply')).toBeNull();
  });
});
