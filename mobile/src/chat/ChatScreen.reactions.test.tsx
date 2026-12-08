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
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Alert, type AlertButton } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { ChatScreen } from './ChatScreen';
import { resetChatDrafts } from './drafts';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  resetChatDrafts();
  cleanup();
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
  const client = fakeClient({ 'POST /chat/u2/read': ok({ ok: true }), ...routes } as never);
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

describe('reacting to a message', () => {
  it('shows the reactions under a message, the reader’s own chosen, and counts above one', async () => {
    open({
      'GET /chat/u2/messages': ok({
        messages: [
          from('m1', 'u2', 'Silav', 3, {
            reactions: [
              { emoji: '😂', count: 2, mine: true },
              { emoji: '❤️', count: 1, mine: false },
            ],
          }),
        ],
      }),
    });
    await screen.findByText('Silav');
    const laugh = screen.getByRole('button', { name: '😂 2' });
    expect(laugh.getAttribute('aria-selected')).toBe('true');
    expect(laugh.textContent).toBe('😂2');
    expect(screen.getByRole('button', { name: '❤️ 1' }).getAttribute('aria-selected')).toBe('false');
    // One alone shows no count.
    expect(screen.getByRole('button', { name: '❤️ 1' }).textContent).toBe('❤️');
  });

  it('puts a reaction on from the menu at once, and the server’s answer settles it', async () => {
    const client = open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3)] }),
      'PUT /chat/u2/messages/m1/reaction': ok({ reactions: [{ emoji: '❤️', count: 2, mine: true }] }),
    });
    const menu = await hold('Silav');
    fireEvent.click(within(menu).getByRole('button', { name: 'React with ❤️' }));
    await waitFor(() => expect(screen.queryByTestId('message-menu')).toBeNull());
    expect(client.calls.find((c) => c.method === 'PUT')).toEqual({ method: 'PUT', path: '/chat/u2/messages/m1/reaction', body: { emoji: '❤️' } });
    // Someone else reacted the same in the meantime: the answer counts them too.
    expect((await screen.findByRole('button', { name: '❤️ 2' })).getAttribute('aria-selected')).toBe('true');
  });

  it('offers the reader’s own reaction as one to take off, and a chip takes it off too', async () => {
    const client = open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3, { reactions: [{ emoji: '👍', count: 1, mine: true }] })] }),
      'PUT /chat/u2/messages/m1/reaction': ok({ reactions: [] }),
    });
    const menu = await hold('Silav');
    const own = within(menu).getByRole('button', { name: 'Remove your 👍' });
    expect(own.getAttribute('aria-selected')).toBe('true');
    // Closed with nothing done.
    fireEvent.click(within(menu).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByTestId('message-menu')).toBeNull());
    expect(client.calls.some((c) => c.method === 'PUT')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: '👍 1' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: '👍 1' })).toBeNull());
    expect(client.calls.find((c) => c.method === 'PUT')?.body).toEqual({ emoji: null });
  });

  it('puts the chips back as they were when the server refuses, and says why', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3, { reactions: [{ emoji: '😮', count: 1, mine: false }] })] }),
      'PUT /chat/u2/messages/m1/reaction': fail({ code: 'NOT_FRIENDS', message: 'not friends', status: 403 }),
    });
    const menu = await hold('Silav');
    fireEvent.click(within(menu).getByRole('button', { name: 'React with 🙏' }));
    await waitFor(() => expect(screen.queryByLabelText('🙏 1')).toBeNull());
    expect(screen.getByLabelText('😮 1')).toBeTruthy();
    expect(screen.getByRole('alert')).toBeTruthy();
    // No longer friends: the chips are only shown, and a hold offers no reactions.
    expect(screen.queryByRole('button', { name: '😮 1' })).toBeNull();
    const again = await hold('Silav');
    expect(within(again).queryByRole('button', { name: /^React with / })).toBeNull();
  });

  it('shows what the other side and the reader’s other devices change, as it happens', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'me', 'Ez hatim', 3), from('m2', 'u2', 'Baş e', 2)] }) });
    await screen.findByText('Baş e');
    act(() => live.send({ type: 'dm_reaction', from: 'u2', to: 'me', messageId: 'm1', emoji: '❤️', was: null }));
    expect(screen.getByRole('button', { name: '❤️ 1' }).getAttribute('aria-selected')).toBe('false');
    act(() => live.send({ type: 'dm_reaction', from: 'u2', to: 'me', messageId: 'm1', emoji: '😂', was: '❤️' }));
    expect(screen.queryByRole('button', { name: '❤️ 1' })).toBeNull();
    // The reader's own, from their other phone.
    act(() => live.send({ type: 'dm_reaction', from: 'me', to: 'u2', messageId: 'm2', emoji: '👍', was: null }));
    expect(screen.getByRole('button', { name: '👍 1' }).getAttribute('aria-selected')).toBe('true');
    // Another chat's change touches nothing here.
    act(() => live.send({ type: 'dm_reaction', from: 'u3', to: 'me', messageId: 'm2', emoji: '😢', was: null }));
    expect(screen.queryByRole('button', { name: '😢 1' })).toBeNull();
    // Unsent on their side: the words go and a quiet line stays in their place.
    act(() => live.send({ type: 'dm_unsent', from: 'u2', to: 'me', messageId: 'm2' }));
    expect(screen.queryByText('Baş e')).toBeNull();
    expect(screen.getByText('This message was unsent')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '👍 1' })).toBeNull();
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
    expect(screen.queryByRole('button', { name: '😢 1' })).toBeNull();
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
