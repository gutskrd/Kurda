// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn() }), useFocusEffect: () => undefined }));
// The thread's live events, handed to the test to send.
const live: { send: (event: unknown) => void } = { send: () => undefined };
vi.mock('./useChatSocket', () => ({
  useChatSocket: (onEvent: (event: unknown) => void) => {
    live.send = onEvent;
  },
}));
// The camera is a screen of its own (roj/RojFaces.test.tsx); here only what a chat does with it.
vi.mock('../roj/FaceCameraOver', () => ({
  FaceCameraOver: ({ mark, who, onGive }: { mark: string; who: string; onGive: (how: object) => void }) => <button onClick={() => onGive({ plain: true })}>{`camera ${mark} ${who}`}</button>,
}));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Alert, type AlertButton } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { resetFaces } from '../roj/faces';
import { ChatScreen } from './ChatScreen';
import { resetChatDrafts } from './drafts';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  resetChatDrafts();
  cleanup();
  resetFaces();
  vi.restoreAllMocks();
});

const minutesAgo = (n: number): string => new Date(Date.now() - n * 60_000).toISOString();
const from = (id: string, senderId: string, body: string, ago: number, more: Record<string, unknown> = {}) => ({
  id,
  senderId,
  username: senderId === 'u2' ? 'rojda' : 'me',
  body,
  createdAt: minutesAgo(ago),
  kind: 'text',
  gift: null,
  game: null,
  ...more,
});

function open(routes: Record<string, unknown>) {
  const client = fakeClient({ 'POST /chat/u2/read': ok({ ok: true }), 'GET /roj/faces': ok({ faces: [] }), ...routes } as never);
  testAuth.client = client;
  testAuth.user = { ...testAuth.user, id: 'me', username: 'me' };
  renderWithProviders(<ChatScreen userId="u2" username="rojda" onExit={() => undefined} />);
  return client;
}

// React-native-web wires a pressable's handlers in an effect, so a press the moment a menu appears can land before
// they exist; let it settle first.
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));

/** Holds the message saying `words` until its menu is up. */
async function hold(words: string): Promise<HTMLElement> {
  const message = await screen.findByText(words);
  fireEvent.mouseDown(message, { button: 0, buttons: 1 });
  const menu = await screen.findByTestId('message-menu', {}, { timeout: 3000 });
  // The finger lifts once the menu is up, as it does on a phone.
  fireEvent.mouseUp(message, { button: 0 });
  await settle();
  return menu;
}

const pile = () => screen.queryByRole('button', { name: /^Reactions: / });
const piled = () => pile()?.getAttribute('aria-label')?.replace('Reactions: ', '') ?? null;
const HEART = 'https://pics.test/heart.webp';
const keeps = (reaction: string, picture: string) => ok({ faces: [{ id: 'f1', reaction, picture, checking: false }] });
/** What the server says to a reaction. */
const put = (reaction: string | null, over: Record<string, unknown> = {}) =>
  ok({ reaction, reactionFace: null, checking: false, kept: null, reactions: reaction ? [{ emoji: reaction, count: 1, mine: true }] : [], faces: [], ...over });
const sent = (client: { calls: { method: string; body?: unknown }[] }) => client.calls.filter((c) => c.method === 'PUT').map((c) => c.body);

describe('reacting to a message', () => {
  it('shows who reacted at the foot of a message: their faces, and how many more', async () => {
    open({
      'GET /chat/u2/messages': ok({
        messages: [
          from('m1', 'u2', 'Silav', 3, {
            reactions: [
              { emoji: '😍', count: 1, mine: false },
              { emoji: '❤️', count: 1, mine: true },
            ],
            faces: [{ userId: 'u2', reaction: '😍', face: HEART, faceId: 'f9' }],
          }),
        ],
      }),
    });
    await screen.findByText('Silav');
    expect(piled()).toBe('😍 1, ❤️ 1');
    expect(pile()!.querySelector('img')?.getAttribute('src')).toBe(HEART);
    expect(pile()!.textContent).toContain('❤️');
  });

  it('puts a reaction on from the menu at once, and the server’s answer settles it', async () => {
    const client = open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3)] }),
      'PUT /chat/u2/messages/m1/reaction': put('❤️', { reactions: [{ emoji: '❤️', count: 2, mine: true }] }),
    });
    const menu = await hold('Silav');
    fireEvent.click(within(menu).getByRole('radio', { name: 'React with ❤️' }));
    expect(piled()).toBe('❤️ 1');
    await waitFor(() => expect(screen.queryByTestId('message-menu')).toBeNull());
    expect(client.calls.find((c) => c.method === 'PUT')).toMatchObject({ path: '/chat/u2/messages/m1/reaction', body: { emoji: '❤️' } });
    // The other side reacted the same in the meantime: the answer counts them too.
    await waitFor(() => expect(piled()).toBe('❤️ 2'));
  });

  it('sends the face kept for a reaction, shown before the server has answered', async () => {
    const client = open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3)] }),
      'GET /roj/faces': keeps('😍', HEART),
      'PUT /chat/u2/messages/m1/reaction': put('😍', { reactionFace: HEART, faces: [{ userId: 'me', reaction: '😍', face: HEART, faceId: 'f1' }] }),
    });
    const menu = await hold('Silav');
    fireEvent.click(await within(menu).findByRole('radio', { name: '😍, your photo' }));
    expect(pile()!.querySelector('img')?.getAttribute('src')).toBe(HEART);
    await waitFor(() => expect(sent(client)).toEqual([{ emoji: '😍' }]));
    expect(screen.queryByText(/^camera/)).toBeNull();
  });

  it('takes the picture first where there is none yet, saying who will see it', async () => {
    const client = open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3)] }),
      'GET /roj/faces': ok({ faces: [] }),
      'PUT /chat/u2/messages/m1/reaction': put('👍'),
    });
    const menu = await hold('Silav');
    fireEvent.click(within(menu).getByRole('radio', { name: 'React with 👍' }));
    const camera = await screen.findByText('camera 👍 Only rojda can see your face.');
    expect(pile()).toBeNull();
    fireEvent.click(camera);
    expect(piled()).toBe('👍 1');
    await waitFor(() => expect(sent(client)).toEqual([{ emoji: '👍', plain: true }]));
  });

  it('takes the reader’s own off by choosing it again, or from who reacted', async () => {
    const client = open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3, { reactions: [{ emoji: '🙏', count: 1, mine: true }] })] }),
      'PUT /chat/u2/messages/m1/reaction': (body: { emoji: string | null }) => put(body.emoji),
      'GET /chat/u2/messages/m1/reactions': ok({ people: [{ user: { id: 'me', username: 'me', displayName: null, avatarUrl: null }, reacted: { reaction: '🙏', face: null, faceId: null } }] }),
    });
    const own = within(await hold('Silav')).getByRole('radio', { name: 'React with 🙏' });
    expect(own.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(own);
    await waitFor(() => expect(pile()).toBeNull());
    await waitFor(() => expect(sent(client)).toEqual([{ emoji: null }]));

    await waitFor(() => expect(screen.queryByTestId('message-menu')).toBeNull());
    fireEvent.click(within(await hold('Silav')).getByRole('radio', { name: 'React with 🙏' }));
    await waitFor(() => expect(sent(client)).toHaveLength(2));
    fireEvent.click(pile()!);
    fireEvent.click(await screen.findByTestId('roj-reacted-me'));
    fireEvent.click(await screen.findByText('Take it off here'));
    await waitFor(() => expect(pile()).toBeNull());
    expect(sent(client).at(-1)).toEqual({ emoji: null });
  });

  it('puts the message back as it was when the server refuses, and says why', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3, { reactions: [{ emoji: '😲', count: 1, mine: false }] })] }),
      'PUT /chat/u2/messages/m1/reaction': fail({ code: 'NOT_FRIENDS', message: 'not friends', status: 403 }),
    });
    const menu = await hold('Silav');
    fireEvent.click(within(menu).getByRole('radio', { name: 'React with 🙏' }));
    expect(piled()).toBe('😲 1, 🙏 1');
    await waitFor(() => expect(piled()).toBe('😲 1'));
    expect(screen.getByRole('alert')).toBeTruthy();
    // No longer friends: a hold offers no reactions, and nothing to answer with.
    const again = await hold('Silav');
    expect(within(again).queryByRole('radio')).toBeNull();
    expect(within(again).queryByTestId('message-reply')).toBeNull();
  });

  it('shows what the other side and the reader’s other devices change, as it happens', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'me', 'Ez hatim', 3), from('m2', 'u2', 'Baş e', 2)] }) });
    await screen.findByText('Baş e');
    act(() => live.send({ type: 'dm_reaction', from: 'u2', to: 'me', messageId: 'm1', emoji: '😍', was: null, face: HEART, faceId: 'f9' }));
    expect(piled()).toBe('😍 1');
    expect(pile()!.querySelector('img')?.getAttribute('src')).toBe(HEART);
    act(() => live.send({ type: 'dm_reaction', from: 'u2', to: 'me', messageId: 'm1', emoji: '😂', was: '😍', face: null, faceId: null }));
    expect(piled()).toBe('😂 1');
    expect(pile()!.querySelector('img')).toBeNull();
    act(() => live.send({ type: 'dm_reaction', from: 'u2', to: 'me', messageId: 'm1', emoji: null, was: '😂' }));
    expect(pile()).toBeNull();
    // The reader's own, from their other phone.
    act(() => live.send({ type: 'dm_reaction', from: 'me', to: 'u2', messageId: 'm2', emoji: '👍', was: null }));
    expect(piled()).toBe('👍 1');
    // Another chat's change touches nothing here.
    act(() => live.send({ type: 'dm_reaction', from: 'u3', to: 'me', messageId: 'm2', emoji: '😢', was: null }));
    expect(piled()).toBe('👍 1');
    // Unsent on their side: the words go and a quiet line stays in their place.
    act(() => live.send({ type: 'dm_unsent', from: 'u2', to: 'me', messageId: 'm2' }));
    expect(screen.queryByText('Baş e')).toBeNull();
    expect(screen.getByText('This message was unsent')).toBeTruthy();
    expect(pile()).toBeNull();
  });
});

describe('unsending a message', () => {
  it('unsends the reader’s own message once they confirm, leaving a quiet line in its place', async () => {
    const client = open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'me', 'Bibore', 3, { reactions: [{ emoji: '😢', count: 1, mine: false }] })] }),
      'DELETE /chat/u2/messages/m1': ok({ ok: true }),
    });
    const asked: { title: string; buttons: AlertButton[] }[] = [];
    vi.spyOn(Alert, 'alert').mockImplementation((title, _message, buttons) => {
      asked.push({ title, buttons: buttons ?? [] });
    });
    const menu = await hold('Bibore');
    // Your own: Copy and Unsend, nothing to report.
    expect(within(menu).queryByTestId('message-report')).toBeNull();
    fireEvent.click(within(menu).getByTestId('message-unsend'));
    await waitFor(() => expect(asked).toHaveLength(1));
    expect(asked[0]!.title).toBe('Unsend this message?');
    expect(asked[0]!.buttons.map((b) => [b.text, b.style])).toEqual([
      ['Cancel', 'cancel'],
      ['Unsend', 'destructive'],
    ]);
    act(() => asked[0]!.buttons[1]!.onPress?.());
    expect(screen.queryByText('Bibore')).toBeNull();
    expect(screen.getByText('You unsent a message')).toBeTruthy();
    expect(pile()).toBeNull();
    expect(client.calls.some((c) => c.method === 'DELETE' && c.path === '/chat/u2/messages/m1')).toBe(true);
  });

  it('keeps the message when the reader cancels, and brings it back when the server refuses', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'me', 'Bibore', 3)] }),
      'DELETE /chat/u2/messages/m1': fail({ code: 'MESSAGE_NOT_FOUND', message: 'not found', status: 404 }),
    });
    const asked: AlertButton[][] = [];
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      asked.push(buttons ?? []);
    });
    fireEvent.click(within(await hold('Bibore')).getByTestId('message-unsend'));
    await waitFor(() => expect(asked).toHaveLength(1));
    act(() => asked[0]![0]!.onPress?.());
    expect(screen.getByText('Bibore')).toBeTruthy();

    fireEvent.click(within(await hold('Bibore')).getByTestId('message-unsend'));
    await waitFor(() => expect(asked).toHaveLength(2));
    act(() => asked[1]![1]!.onPress?.());
    expect(await screen.findByText('Bibore')).toBeTruthy();
    expect(screen.queryByText('You unsent a message')).toBeNull();
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('shows a message unsent before the thread opened as a quiet line, with nothing to hold', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', '', 3, { deleted: true, unsent: true, reactions: [] }), from('m2', 'me', 'Çi bû?', 2)] }) });
    fireEvent.mouseDown(await screen.findByText('This message was unsent'), { button: 0, buttons: 1 });
    await settle();
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(screen.queryByTestId('message-menu')).toBeNull();
  });
});
