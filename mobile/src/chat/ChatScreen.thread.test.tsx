// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
const navigation = vi.hoisted(() => ({ navigate: vi.fn(), goBack: vi.fn() }));
vi.mock('@react-navigation/native', () => ({ useNavigation: () => navigation, useFocusEffect: () => undefined }));
// The thread's live events, handed to the test to send.
const live: { send: (event: unknown) => void } = { send: () => undefined };
vi.mock('./useChatSocket', () => ({
  useChatSocket: (onEvent: (event: unknown) => void) => {
    live.send = onEvent;
  },
}));
// Which messages are drawn, each time one is.
const drawn = vi.hoisted(() => [] as string[]);
vi.mock('./MessageContent', async (original) => {
  const kept = await original<typeof import('./MessageContent')>();
  return {
    ...kept,
    MessageContent: (props: Parameters<typeof kept.MessageContent>[0]) => {
      drawn.push(props.message.body ?? '');
      return kept.MessageContent(props);
    },
  };
});
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
import { resetCourseDialect } from '../learn/courseDialect';
import { ChatScreen } from './ChatScreen';
import { resetChatDrafts } from './drafts';
import { resetOutbox } from './outbox';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  resetChatDrafts();
  resetOutbox();
  goOnline();
  cleanup();
  resetCourseDialect();
  localStorage.removeItem('kurda_locale_v1');
});

/** The middle of today, so that minutes ago are never yesterday's. */
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date().setHours(12, 0, 0, 0) }));
afterAll(() => void vi.useRealTimers());

/** So many minutes before now. */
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
  const client = fakeClient({ 'POST /chat/u2/read': ok({ ok: true }), 'POST /chat/u2/typing': ok({ ok: true }), ...routes } as never);
  testAuth.client = client;
  testAuth.user = { ...testAuth.user, id: 'me', username: 'me' };
  renderWithProviders(<ChatScreen userId="u2" username="rojda" onExit={() => undefined} />);
  return client;
}

describe('a conversation as it is read', () => {
  it('draws a run of their messages as one turn: one face at its foot, one tail, and the day over it', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3), from('m2', 'u2', 'Çawa yî?', 2), from('m3', 'me', 'Baş im', 1)] }),
    });
    await screen.findByText('Silav');
    // The day is named once, over its first message.
    expect(screen.getAllByRole('heading', { name: 'Today' })).toHaveLength(1);
    // Two messages of theirs in a row: one face, at the foot of the run, not one beside each.
    expect(screen.getAllByTestId('run-face')).toHaveLength(1);
    // A tail on the last bubble of each run: theirs and yours.
    expect(screen.getAllByTestId('bubble-tail')).toHaveLength(2);
  });

  it('draws none of its messages again for a letter typed, and only the one before it for a new one', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 9), from('m2', 'me', 'Silav!', 8), from('m3', 'u2', 'Çawa yî?', 2)] }),
    });
    await screen.findByText('Silav');
    drawn.length = 0;
    for (const words of ['B', 'Ba', 'Baş']) fireEvent.change(screen.getByLabelText('Message'), { target: { value: words } });
    expect(drawn).toEqual([]);
    act(() => live.send({ type: 'dm', from: 'u2', message: from('m4', 'u2', 'Li ku yî?', 0) }));
    await screen.findByText('Li ku yî?');
    expect([...new Set(drawn)].sort()).toEqual(['Li ku yî?', 'Çawa yî?']);
  });

  it('keeps words typed and not sent for when the conversation is opened again', async () => {
    const routes = { 'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3)] }) };
    open(routes);
    await screen.findByText('Silav');
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Ez ê sibê werim' } });
    cleanup();
    open(routes);
    await screen.findByText('Silav');
    expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toBe('Ez ê sibê werim');
  });

  it('draws a line over the first of their messages not read before it opened, gone once you write back', async () => {
    open({
      'GET /chat/u2/messages': ok({
        messages: [
          from('m1', 'u2', 'Silav', 9, { readAt: minutesAgo(8) }),
          from('m2', 'me', 'Silav, çawa yî?', 7),
          from('m3', 'u2', 'Baş im', 3),
          from('m4', 'u2', 'Tu?', 2),
        ],
      }),
      'POST /chat/u2/messages': ok(from('m5', 'me', 'Ez jî', 0)),
    });
    await screen.findByText('Silav');
    const line = screen.getByTestId('unread-line');
    expect(line.textContent).toBe('New messages');
    // Right over the first unread one, once.
    expect(screen.getAllByTestId('unread-line')).toHaveLength(1);
    expect(line.nextElementSibling?.textContent).toContain('Baş im');
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Ez jî' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(screen.queryByTestId('unread-line')).toBeNull());
  });

  it('draws no line when everything had been read', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 3, { readAt: minutesAgo(2) }), from('m2', 'me', 'Baş im', 1)] }) });
    await screen.findByText('Silav');
    expect(screen.queryByTestId('unread-line')).toBeNull();
  });

  it('says "Read" beside the time of your own message once they have read it', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'me', 'Silav', 1, { readAt: minutesAgo(0) })] }) });
    await screen.findByText('Silav');
    expect(screen.getByText(/· Read$/)).toBeTruthy();
  });

  it('says it once, under your newest message, rather than under every run of yours', async () => {
    open({
      'GET /chat/u2/messages': ok({
        messages: [from('m1', 'me', 'Silav', 5, { readAt: minutesAgo(0) }), from('m2', 'u2', 'Çawa yî?', 4), from('m3', 'me', 'Baş im', 1, { readAt: minutesAgo(0) })],
      }),
    });
    await screen.findByText('Baş im');
    expect(screen.getAllByText(/· Read$/)).toHaveLength(1);
  });

  /* As on the website: sent, then delivered when it reaches their phone, then read. */
  it('says whether your message was sent, delivered or read, and moves on as they get it', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'me', 'Silav', 1)] }) });
    await screen.findByText('Silav');
    expect(screen.getByText(/· Sent$/)).toBeTruthy();
    act(() => live.send({ type: 'dm_delivered', by: 'u2' }));
    expect(screen.getByText(/· Delivered$/)).toBeTruthy();
    act(() => live.send({ type: 'dm_read', by: 'u2' }));
    expect(screen.getByText(/· Read$/)).toBeTruthy();
  });

  it('shows a message of nothing but emoji large, with no bubble or tail', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'me', '❤️', 1)] }) });
    await screen.findByText('❤️');
    expect(screen.queryByTestId('bubble-tail')).toBeNull();
  });

  it('shows a bubble of dots while they are writing, said to a screen reader as who is typing', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 1)] }) });
    await screen.findByText('Silav');
    expect(screen.queryByTestId('typing-bubble')).toBeNull();
    act(() => live.send({ type: 'dm_typing', from: 'u2' }));
    expect(screen.getByTestId('typing-bubble')).toBeTruthy();
    expect(screen.getByLabelText('rojda is typing…')).toBeTruthy();
  });

  it('shows their picture and that they are online in the header, from the list of conversations', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 1)] }),
      'GET /chat/conversations': ok({ conversations: [{ userId: 'u2', username: 'rojda', avatarUrl: null, online: true, lastMessage: 'Silav', lastFromMe: false, unread: 0 }] }),
    });
    await screen.findByText('Silav');
    expect(await screen.findByTestId('header-online')).toBeTruthy();
  });
});

describe('a conversation nobody has written in yet', () => {
  it('says how to begin with a friend who shows how they live with Kurdish, and asks for Kurdish in the field', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [] }),
      'GET /chat/conversations': ok({ conversations: [] }),
      'GET /users/u2': ok({ userId: 'u2', username: 'rojda', displayName: 'Rojda', avatarUrl: null, online: true, kurdishSign: 'hear' }),
    });
    expect(await screen.findByText('Speak Kurdish to me. I may answer in another language.')).toBeTruthy();
    expect(screen.queryByText(/This is the start of your conversation/)).toBeNull();
    expect(screen.getByPlaceholderText('Write in Kurdish')).toBeTruthy();
    expect(screen.getByTestId('header-online')).toBeTruthy();
  });

  it('keeps the plain field for somebody just starting', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [] }),
      'GET /chat/conversations': ok({ conversations: [{ userId: 'u2', username: 'rojda', avatarUrl: null, online: false, kurdishSign: 'start' }] }),
    });
    expect(await screen.findByText('Short words, please. I’m just starting.')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Write in Kurdish')).toBeNull();
  });

  it('opens on who it is with and three greetings, and sends one with a tap', async () => {
    const client = open({
      'GET /chat/u2/messages': ok({ messages: [] }),
      'POST /chat/u2/messages': (body: unknown) => ok(from('m1', 'me', (body as { body: string }).body, 0)),
    });
    expect(await screen.findByText('This is the start of your conversation with rojda.')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'rojda' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Rojbaş!' }));
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/chat/u2/messages' && (c.body as { body: string }).body === 'Rojbaş!')).toBe(true));
    // The greeting is the conversation now: the welcome has made way for it.
    expect(await screen.findByText('Rojbaş!')).toBeTruthy();
    expect(screen.queryByText('This is the start of your conversation with rojda.')).toBeNull();
  });

  it('greets in Soranî for a reader of the Soranî interface, on any course', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    open({ 'GET /chat/u2/messages': ok({ messages: [] }) });
    expect(await screen.findByRole('button', { name: 'سڵاو! 👋' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Rojbaş!' })).toBeNull();
  });
});

/* As on the website: a message the server was not reached for stays where it was written, for Try again or Cancel. */
describe('a message that did not go', () => {
  const field = () => screen.getByPlaceholderText(/message/i) as HTMLTextAreaElement;
  const write = (words: string) => {
    fireEvent.change(field(), { target: { value: words } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  };

  it('stays in the thread as not sent, and goes on Try again', async () => {
    let tries = 0;
    const client = open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 2)] }),
      'POST /chat/u2/messages': (body: unknown) =>
        tries++ === 0 ? fail({ kind: 'network', status: 0, message: 'offline' }) : ok(from('m2', 'me', (body as { body: string }).body, 0)),
    });
    await screen.findByText('Silav');
    write('Tu li ku yî?');
    expect(await screen.findByText('Not sent')).toBeTruthy();
    expect(screen.getByText('Tu li ku yî?')).toBeTruthy();
    // The words are in the thread, not back in the field.
    expect(field().value).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByText('Not sent')).toBeNull());
    expect(client.calls.filter((c) => c.method === 'POST' && c.path === '/chat/u2/messages')).toHaveLength(2);
    expect(screen.getByText('Tu li ku yî?')).toBeTruthy();
  });

  it('says it will go out by itself where there is no connection, and is still there when the chat is opened again', async () => {
    const routes = {
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 2)] }),
      'POST /chat/u2/messages': fail({ kind: 'network', status: 0, message: 'offline' }),
    };
    open(routes);
    await screen.findByText('Silav');
    act(goOffline);
    write('Tu li ku yî?');
    expect(await screen.findByText('Goes out once you’re online')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    cleanup();
    open(routes);
    expect(await screen.findByText('Tu li ku yî?')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeTruthy();
  });

  it('leaves the thread on Cancel, its words back in the field', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 2)] }),
      'POST /chat/u2/messages': fail({ kind: 'network', status: 0, message: 'offline' }),
    });
    await screen.findByText('Silav');
    write('Tu li ku yî?');
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    expect(screen.queryByText('Not sent')).toBeNull();
    expect(field().value).toBe('Tu li ku yî?');
  });

  it('leaves the thread at once when the server refuses it, saying why and keeping the words', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 2)] }),
      'POST /chat/u2/messages': fail({ status: 403, code: 'NOT_FRIENDS', message: 'Not friends' }),
    });
    await screen.findByText('Silav');
    write('Tu li ku yî?');
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText('Not sent')).toBeNull();
    expect(field().value).toBe('Tu li ku yî?');
  });

  it('says plainly that contact details can’t go to someone under 18, and keeps the words to change', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 2)] }),
      'POST /chat/u2/messages': fail({ status: 422, code: 'CHAT_CONTACT', message: 'contact details' }),
    });
    await screen.findByText('Silav');
    write('min.example');
    expect((await screen.findByRole('alert')).textContent).toContain('That message wasn’t sent: phone numbers, email addresses, links and usernames');
    expect(field().value).toBe('min.example');
  });
});

describe('a conversation that could not be read', () => {
  it('says so, with the way to ask again, rather than offering a first hello', async () => {
    let reads = 0;
    open({
      // The first read fails, the second finds the messages.
      'GET /chat/u2/messages': () => (reads++ === 0 ? fail({ kind: 'server', status: 500, message: 'down' }) : ok({ messages: [from('m1', 'u2', 'Silav', 1)] })),
    });
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeTruthy();
    expect(screen.queryByText('This is the start of your conversation with rojda.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Silav')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

describe('a long conversation', () => {
  let height = 2000;
  /**
   * Scrolls the thread to its far end, where the inverted list keeps the oldest messages, a few times over while the
   * list draws its later rows in batches.
   */
  const scrollBack = async () => {
    for (let i = 0; i < 4; i++) {
      const thread = screen.getByTestId('chat-thread');
      // A new height each time, as the list reaches its end only once for each length of content.
      height += 100;
      Object.defineProperty(thread, 'scrollHeight', { configurable: true, value: height });
      Object.defineProperty(thread, 'offsetHeight', { configurable: true, value: 600 });
      thread.scrollTop = height - 600;
      fireEvent.scroll(thread);
      await act(() => new Promise((done) => setTimeout(done, 100)));
    }
  };
  const olderReads = (calls: { path: string }[]) => calls.filter((c) => c.path.startsWith('/chat/u2/messages?before='));

  it('reads the page before its oldest message as it is scrolled back, and stops at the conversation’s start', async () => {
    const page = Array.from({ length: 30 }, (_, i) => from(`m${i}`, 'u2', `new ${i}`, 30 - i));
    const client = open({
      'GET /chat/u2/messages': ok({ messages: page }),
      [`GET /chat/u2/messages?before=${encodeURIComponent(page[0]!.createdAt)}`]: ok({ messages: [from('o1', 'u2', 'Silav', 120)] }),
    });
    await screen.findByText('new 29');
    await scrollBack();
    expect(olderReads(client.calls)).toHaveLength(1);
    expect(await screen.findByText('Silav')).toBeTruthy();
    // That page was short, so it held the first message: scrolling back again asks for nothing.
    await scrollBack();
    expect(olderReads(client.calls)).toHaveLength(1);
  });

  it('says when the older messages did not come, asks no more by itself, and brings them on Try again', async () => {
    const page = Array.from({ length: 30 }, (_, i) => from(`m${i}`, 'u2', `new ${i}`, 30 - i));
    let tries = 0;
    const client = open({
      'GET /chat/u2/messages': ok({ messages: page }),
      [`GET /chat/u2/messages?before=${encodeURIComponent(page[0]!.createdAt)}`]: () =>
        tries++ === 0 ? fail({ kind: 'network', message: 'offline' }) : ok({ messages: [from('o1', 'u2', 'Silav', 120)] }),
    });
    await screen.findByText('new 29');
    await scrollBack();
    expect(await screen.findByText('Couldn’t load more.')).toBeTruthy();
    expect(olderReads(client.calls)).toHaveLength(1);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    });
    expect(await screen.findByText('Silav')).toBeTruthy();
    expect(screen.queryByText('Couldn’t load more.')).toBeNull();
  });

  it('asks for nothing older when the first page already holds the whole conversation', async () => {
    const client = open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav', 2), from('m2', 'me', 'Baş im', 1)] }) });
    await screen.findByText('Silav');
    await scrollBack();
    expect(olderReads(client.calls)).toHaveLength(0);
  });
});
