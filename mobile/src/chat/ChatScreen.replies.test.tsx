// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
// The thread's live events, handed to the test to send.
const live: { send: (event: unknown) => void } = { send: () => undefined };
vi.mock('./useChatSocket', () => ({
  useChatSocket: (onEvent: (event: unknown) => void) => {
    live.send = onEvent;
  },
}));
import { aboutPost, type PostLink } from '@kurda/shared';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { navigation } from '../play/testing/navigation';
import { drag } from '../testing/finger';
import { watchNotices } from '../testing/notices';
import { tapSticker } from '../testing/stickers';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { memoryStore } from '../keyboard/deviceStore';
import { resetFaces } from '../roj/faces';
import { ChatScreen } from './ChatScreen';
import { resetChatDrafts } from './drafts';
import { REPLY_AT } from './useReplySwipe';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  resetChatDrafts();
  resetFaces();
  vi.restoreAllMocks();
});

const at = (ago: number): string => new Date(Date.now() - ago * 60_000).toISOString();
const from = (id: string, senderId: string, body: string | null, ago: number, more: Record<string, unknown> = {}) => ({
  id,
  senderId,
  username: senderId === 'u2' ? 'rojda' : 'me',
  body,
  createdAt: at(ago),
  kind: 'text',
  gift: null,
  game: null,
  ...more,
});
const quote = (id: string, senderId: string, body: string, more: Record<string, unknown> = {}) => ({ id, open: true, senderId, username: senderId === 'u2' ? 'rojda' : 'me', displayName: null, kind: 'text', body, sticker: null, ...more });

function open(messages: unknown[], routes: Record<string, unknown> = {}, about?: PostLink) {
  const client = fakeClient({ 'GET /chat/u2/messages': ok({ messages }), 'POST /chat/u2/read': ok({ ok: true }), 'GET /roj/faces': ok({ faces: [] }), ...routes } as never);
  testAuth.client = client;
  testAuth.user = { ...testAuth.user, id: 'me', username: 'me' };
  renderWithProviders(<ChatScreen userId="u2" username="rojda" aboutPost={about} onExit={() => undefined} />);
  return client;
}
const said = (client: ReturnType<typeof open>) => client.calls.filter((c) => c.method === 'POST' && c.path === '/chat/u2/messages').map((c) => c.body);
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));
async function hold(words: string): Promise<HTMLElement> {
  const message = await screen.findByText(words);
  fireEvent.mouseDown(message, { button: 0, buttons: 1 });
  const menu = await screen.findByTestId('message-menu', {}, { timeout: 3000 });
  fireEvent.mouseUp(message, { button: 0 });
  await settle();
  return menu;
}
const strip = () => screen.queryByTestId('reply-strip');
async function replyTo(words: string): Promise<HTMLElement> {
  fireEvent.click(within(await hold(words)).getByTestId('message-reply'));
  return screen.findByTestId('reply-strip');
}
const field = () => screen.getByLabelText('Message') as HTMLTextAreaElement;
const type = (words: string) => fireEvent.change(field(), { target: { value: words } });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Send' }));

describe('a mention in a chat', () => {
  it('opens the person from their name: green in what is said to you, underlined in your own green bubble', async () => {
    const both = [
      { name: 'rojda', userId: 'u2' },
      { name: 'azad', userId: 'me' },
    ];
    open([from('m1', 'u2', 'Were @azad', 3, { mentions: both }), from('m2', 'me', 'Baş e @rojda', 2, { mentions: both })]);
    const mine = await screen.findByRole('link', { name: '@rojda' });
    const theirs = screen.getByRole('link', { name: '@azad' });
    expect(getComputedStyle(mine).textDecoration).toBe('underline');
    expect(getComputedStyle(theirs).textDecoration).not.toBe('underline');
    fireEvent.click(mine);
    expect(navigation.navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u2' });
  });

  it('is offered while an "@" is typed, from the two people here', async () => {
    const client = open([], { 'GET /mentions/people?q=&with=u2': ok({ people: [{ userId: 'u2', username: 'rojda', displayName: null, avatarUrl: null }] }) });
    await waitFor(() => expect(field()).toBeTruthy());
    type('Silav @');
    fireEvent.click(await screen.findByTestId('mention-pick-u2'));
    await settle();
    expect(field().value).toBe('Silav @rojda ');
    expect(client.calls.some((c) => c.path.startsWith('/mentions/people'))).toBe(true);
  });
});

describe('answering a message', () => {
  it('is the first thing a held message offers, and puts it over the field, ready to write', async () => {
    open([from('m1', 'u2', 'Tu yê bêyî?', 3)]);
    const menu = await hold('Tu yê bêyî?');
    expect(within(menu).getAllByRole('button').map((b) => b.textContent).filter(Boolean)).toEqual(['Reply', 'Copy', 'Report']);
    fireEvent.click(within(menu).getByTestId('message-reply'));
    const over = await screen.findByTestId('reply-strip');
    expect(over.textContent).toBe('rojdaTu yê bêyî?');
    await waitFor(() => expect(document.activeElement).toBe(field()));
  });

  it('goes with the message it answers, which stands over the words at once', async () => {
    const client = open([from('m1', 'u2', 'Tu yê bêyî?', 3)], {
      'POST /chat/u2/messages': (body: { body: string }) => ok(from('m2', 'me', body.body, 0, { replyTo: quote('m1', 'u2', 'Tu yê bêyî?') })),
    });
    await replyTo('Tu yê bêyî?');
    type('Belê');
    send();
    expect(strip()).toBeNull();
    expect(screen.getByTestId('message-quote').textContent).toBe('rojdaTu yê bêyî?');
    await waitFor(() => expect(said(client)).toEqual([{ body: 'Belê', replyTo: 'm1' }]));
    // The next one is an ordinary message again.
    type('Sibê');
    send();
    await waitFor(() => expect(said(client)[1]).toEqual({ body: 'Sibê' }));
  });

  it('can be answered with a sticker', async () => {
    const client = open([from('m1', 'u2', 'Tu yê bêyî?', 3)], {
      'POST /chat/u2/messages': ok(from('m2', 'me', null, 0, { kind: 'sticker', sticker: 'goose', replyTo: quote('m1', 'u2', 'Tu yê bêyî?') })),
    });
    await replyTo('Tu yê bêyî?');
    await tapSticker('chat-sticker', 'goose', 'animals');
    await waitFor(() => expect(said(client)).toEqual([{ sticker: 'goose', replyTo: 'm1' }]));
    expect(strip()).toBeNull();
    expect(screen.getByTestId('message-quote')).toBeTruthy();
  });

  it('is let go of with ✕, the words staying', async () => {
    const client = open([from('m1', 'u2', 'Silav', 3)], { 'POST /chat/u2/messages': ok(from('m2', 'me', 'Roj baş', 0)) });
    await replyTo('Silav');
    type('Roj baş');
    fireEvent.click(screen.getByTestId('reply-cancel'));
    expect(strip()).toBeNull();
    expect(field().value).toBe('Roj baş');
    send();
    await waitFor(() => expect(said(client)).toEqual([{ body: 'Roj baş' }]));
  });

  it('comes back with the words when the server refuses them', async () => {
    open([from('m1', 'u2', 'Silav', 3)], { 'POST /chat/u2/messages': fail({ code: 'LANGUAGE', message: 'no', status: 422 }) });
    await replyTo('Silav');
    type('Roj baş');
    send();
    expect(strip()).toBeNull();
    await waitFor(() => expect(field().value).toBe('Roj baş'));
    expect(strip()?.textContent).toBe('rojdaSilav');
  });

  it('is kept with the words when the chat is left and opened again', async () => {
    resetChatDrafts(memoryStore());
    open([from('m1', 'u2', 'Silav', 3)]);
    await replyTo('Silav');
    type('Roj');
    cleanup();
    open([from('m1', 'u2', 'Silav', 3)]);
    await screen.findByText('Silav', { selector: '[data-testid="chat-thread"] *' });
    expect(field().value).toBe('Roj');
    expect(strip()?.textContent).toBe('rojdaSilav');
  });

  it('lets go of a message that is unsent meanwhile, and says so where it was quoted', async () => {
    open([from('m1', 'u2', 'Silav', 3), from('m2', 'me', 'Belê', 2, { replyTo: quote('m1', 'u2', 'Silav') })]);
    await screen.findByText('Belê');
    fireEvent.click(within(await hold('Belê')).getByTestId('message-reply'));
    await screen.findByTestId('reply-strip');
    act(() => live.send({ type: 'dm_unsent', from: 'me', to: 'u2', messageId: 'm2' }));
    expect(strip()).toBeNull();
    act(() => live.send({ type: 'dm_reaction', from: 'u2', to: 'me', messageId: 'm1', emoji: '❤️', was: null }));
    cleanup();
    open([from('m1', 'u2', '', 3, { deleted: true, unsent: true }), from('m2', 'me', 'Belê', 2, { replyTo: quote('m1', 'u2', 'Silav') })]);
    await screen.findByText('Belê');
    expect(screen.getByTestId('message-quote').textContent).toBe('This message is gone.');
    expect(screen.queryByText('Silav')).toBeNull();
  });

  it('is not offered on a message that is on its way or was not sent', async () => {
    open([], { 'POST /chat/u2/messages': fail({ kind: 'network', message: 'offline' }) });
    await waitFor(() => expect(screen.queryByLabelText('Loading…')).toBeNull());
    type('Roj baş');
    send();
    const waiting = await screen.findByTestId('message-failed');
    fireEvent.mouseDown(within(waiting).getByText('Roj baş'), { button: 0, buttons: 1 });
    const menu = await screen.findByTestId('message-menu', {}, { timeout: 3000 });
    expect(within(menu).queryByTestId('message-reply')).toBeNull();
  });
});

describe('writing about a post', () => {
  const POST: PostLink = { type: 'library', id: '0b6f6b1e-3a7c-4c55-9a51-6f1f3f2a9d10' };
  const URL = `https://hevalo.app/app/library/${POST.id}`;
  const read = {
    [`GET /chat/shared?posts=${POST.id}`]: ok({
      posts: [{ gone: false, id: POST.id, author: { id: 'u2', username: 'rojda', displayName: 'Rojda', avatarUrl: null }, kind: 'gotin', title: null, excerpt: 'Baran dibare.', image: null, pictures: 0, poll: false, at: at(9) }],
      days: [],
    }),
  };

  it('has the post over the field, and sends it along with the words', async () => {
    const client = open([], { ...read, 'POST /chat/u2/messages': ok(from('m9', 'me', aboutPost(URL, 'Li vir jî!'), 0)) }, POST);
    expect(await screen.findByText('Baran dibare.')).toBeTruthy();
    expect(strip()!.textContent).toContain('Rojda');
    type('Li vir jî!');
    send();
    await waitFor(() => expect(said(client)).toEqual([{ body: aboutPost(URL, 'Li vir jî!') }]));
    expect(await screen.findByText('Li vir jî!')).toBeTruthy();
    expect(field().value).toBe('');
  });

  it('is let go of with ✕, and comes back with the words when the server refuses them', async () => {
    const client = open([], { ...read, 'POST /chat/u2/messages': fail({ status: 429, kind: 'client', code: 'RATE_LIMITED', message: 'slow down' }) }, POST);
    await screen.findByText('Baran dibare.');
    type('Silav');
    send();
    await waitFor(() => expect(said(client)).toHaveLength(1));
    await waitFor(() => expect(field().value).toBe('Silav'));
    expect(strip()).toBeTruthy();
    fireEvent.click(screen.getByTestId('reply-cancel'));
    send();
    await waitFor(() => expect(said(client)[1]).toEqual({ body: 'Silav' }));
  });

  it('goes before a sticker, which has no words to carry it', async () => {
    const client = open([], { ...read, 'POST /chat/u2/messages': ok(from('m9', 'me', URL, 0)) }, POST);
    await screen.findByText('Baran dibare.');
    await tapSticker('chat-sticker', 'goose', 'animals');
    await waitFor(() => expect(said(client)).toHaveLength(2));
    expect(said(client)[0]).toEqual({ body: URL });
    expect(said(client)[1]).toMatchObject({ sticker: expect.any(String) });
  });
});

describe('pulling a message aside', () => {
  const pull = (words: string, by: number, down = 0) => drag(screen.getByText(words), [-by, down], { steps: 20 });

  it('answers it once pulled far enough', async () => {
    open([from('m1', 'u2', 'Silav', 3)]);
    await screen.findByText('Silav');
    await pull('Silav', REPLY_AT - 10);
    expect(strip()).toBeNull();
    await pull('Silav', REPLY_AT + 40);
    expect((await screen.findByTestId('reply-strip')).textContent).toBe('rojdaSilav');
  });

  it('makes the arrow for that message alone, and only as it is pulled', async () => {
    open([from('m1', 'u2', 'Silav', 3), from('m2', 'me', 'Belê', 2)]);
    await screen.findByText('Silav');
    expect(screen.queryAllByTestId('reply-arrow')).toHaveLength(0);
    await pull('Silav', REPLY_AT - 10);
    expect(screen.getAllByTestId('reply-arrow')).toHaveLength(1);
  });

  it('leaves the other direction to the phone’s way back, and up and down to the thread', async () => {
    open([from('m1', 'u2', 'Silav', 3)]);
    await screen.findByText('Silav');
    await pull('Silav', -120);
    await pull('Silav', 80, 160);
    expect(strip()).toBeNull();
  });
});

describe('from an answer to the message it quotes', () => {
  const original = () => screen.getByText('Silav', { selector: ':not([data-testid="message-quote"] *)' });

  it('goes there and marks it for a moment', async () => {
    open([from('m1', 'u2', 'Silav', 3), from('m2', 'me', 'Belê', 2, { replyTo: quote('m1', 'u2', 'Silav') })]);
    await screen.findByText('Belê');
    expect(original()).toBeTruthy();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    fireEvent.click(screen.getByTestId('message-quote'));
    expect(screen.getByTestId('message-marked')).toBeTruthy();
    act(() => void vi.advanceTimersByTime(1700));
    expect(screen.queryByTestId('message-marked')).toBeNull();
    vi.useRealTimers();
  });

  it('reads older pages until it is there', async () => {
    const page = Array.from({ length: 30 }, (_, i) => from(`n${i}`, 'u2', `Peyam ${i}`, 40 - i, i === 29 ? { replyTo: quote('m1', 'me', 'Kevin') } : {}));
    const client = open(page, { [`GET /chat/u2/messages?before=${encodeURIComponent(page[0]!.createdAt)}`]: ok({ messages: [from('m1', 'me', 'Kevin', 90)] }) });
    await screen.findByText('Peyam 29');
    fireEvent.click(screen.getByTestId('message-quote'));
    await waitFor(() => expect(client.calls.some((c) => c.path.includes('?before='))).toBe(true));
  });

  it('says so when it is no longer in the thread', async () => {
    const notices = watchNotices();
    open([from('m2', 'me', 'Belê', 2, { replyTo: quote('m1', 'u2', 'Silav') })]);
    await screen.findByText('Belê');
    fireEvent.click(screen.getByTestId('message-quote'));
    await waitFor(() => expect(notices).toHaveBeenCalledWith('This message is gone.'));
  });
});
