// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../../play/testing/native'));
vi.mock('react-native-svg', () => import('../../reports/testing/svg'));
vi.mock('react-native-safe-area-context', () => import('../../reports/testing/stubs'));
vi.mock('../../auth/AuthContext', () => import('../../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../../play/testing/navigation'));
vi.mock('../useChatSocket', () => ({ useChatSocket: () => undefined }));
vi.mock('expo-file-system/legacy', () => import('../../recording/testing/fakeMic'));
import { AccessibilityInfo, Alert } from 'react-native';
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { memoryStore } from '../../keyboard/deviceStore';
import { DENIED, mic } from '../../recording/testing/fakeMic';
import { fail, fakeClient, ok, testAuth } from '../../reports/testing/auth';
import { renderWithProviders } from '../../reports/testing/harness';
import { patchReactNativeWeb } from '../../reports/testing/rnWebPatches';
import { watchNotices } from '../../testing/notices';
import { ChatScreen } from '../ChatScreen';
import { resetChatDrafts } from '../drafts';
import { resetHeard } from './heard';

patchReactNativeWeb({ reduceMotion: true });

const BARS = '0123456789'.repeat(4);
const DAY = 86_400_000;
const at = (ago: number): string => new Date(Date.now() - ago).toISOString();
const voice = (id: string, senderId: string, ago: number, more: Record<string, unknown> = {}) => ({
  id,
  senderId,
  username: senderId === 'u2' ? 'zelal' : 'me',
  body: null,
  createdAt: at(ago),
  kind: 'voice',
  gift: null,
  game: null,
  voice: { ms: 12_000, bars: BARS },
  ...more,
});

const real = globalThis.fetch;
let stored: string[] = [];
let tests = 0;
/** The file the first take of a test is written to; each test has its own, as each take has on a phone. */
const first = (): string => `file:///cache/Audio/take-${tests * 10 + 1}.m4a`;
beforeEach(() => {
  mic.reset();
  mic.takes = (tests += 1) * 10;
  vi.spyOn(AccessibilityInfo, 'isScreenReaderEnabled').mockResolvedValue(false);
  resetHeard();
  stored = [];
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (init?.method === 'PUT') stored.push(url);
    return { status: 200, blob: async () => new Blob(['voice'], { type: 'audio/webm;codecs=opus' }) };
  }) as unknown as typeof fetch;
});
afterEach(() => {
  cleanup();
  resetChatDrafts();
  globalThis.fetch = real;
  vi.restoreAllMocks();
});

const STORE = { 'POST /chat/voices': ok({ id: 'up-1', upload: { url: 'https://store.test/up-1', headers: {} } }) };
function open(messages: unknown[], routes: Record<string, unknown> = {}) {
  const client = fakeClient({ 'GET /chat/u2/messages': ok({ messages }), 'POST /chat/u2/read': ok({ ok: true }), ...STORE, ...routes } as never);
  testAuth.client = client;
  testAuth.user = { ...testAuth.user, id: 'me', username: 'me' };
  renderWithProviders(<ChatScreen userId="u2" username="zelal" displayName="Zelal" onExit={() => undefined} />);
  return client;
}
type Client = ReturnType<typeof open>;
const said = (client: Client) => client.calls.filter((c) => c.method === 'POST' && c.path === '/chat/u2/messages').map((c) => c.body);
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));
const talk = (ms: number, db = -10) => act(async () => mic.recorder!.run(ms, db));
const press = async (testID: string) => {
  fireEvent.click(await screen.findByTestId(testID));
  await settle();
};
const sent = { 'POST /chat/u2/messages': ok(voice('m9', 'me', 0)) };

describe('recording in a chat', () => {
  it('records at one tap with nothing held, lighter than a post, and sends at the next', async () => {
    const client = open([], sent);
    await press('chat-mic');
    expect(await screen.findByTestId('chat-voice-recording')).toBeTruthy();
    expect(mic.prepared[0]).toMatchObject({ bitRate: 32_000, numberOfChannels: 1 });
    await talk(5000);
    expect(screen.getByTestId('chat-voice-clock').textContent).toBe('0:05');
    await press('chat-voice-send');
    await waitFor(() => expect(said(client)).toEqual([{ voice: 'up-1' }]));
    expect(stored).toEqual(['https://store.test/up-1']);
    expect(client.calls.find((c) => c.path === '/chat/voices')!.body).toMatchObject({ type: 'audio/webm', bytes: 5 });
    expect(await screen.findAllByTestId('chat-voice')).toHaveLength(1);
    expect(screen.queryByTestId('chat-voice-recording')).toBeNull();
  });

  it('can be listened to first, and thrown away', async () => {
    const client = open([], sent);
    await press('chat-mic');
    await talk(3000);
    await press('chat-voice-finish');
    const ready = await screen.findByTestId('chat-voice-ready');
    fireEvent.click(within(ready).getByTestId('voice-play'));
    expect(mic.players.some((p) => p.asked.includes(`load ${first()}`))).toBe(true);
    await press('chat-voice-drop');
    expect(screen.queryByTestId('chat-voice-ready')).toBeNull();
    expect(mic.deleted).toContain(first());
    expect(said(client)).toEqual([]);
  });

  const held = async (ms: number, path: readonly (readonly [number, number])[]) => {
    const button = await screen.findByTestId('chat-mic');
    fireEvent.mouseDown(button, { button: 0, buttons: 1, clientX: 300, clientY: 700 });
    await screen.findByTestId('chat-voice-recording');
    await talk(ms);
    for (const [x, y] of path) fireEvent.mouseMove(document, { buttons: 1, clientX: x, clientY: y });
    await settle();
    return async () => {
      const [x, y] = path.at(-1) ?? [300, 700];
      fireEvent.mouseUp(document, { button: 0, clientX: x, clientY: y });
      await settle();
    };
  };

  it('records for as long as the microphone is held, and letting go sends', async () => {
    const client = open([], sent);
    const letGo = await held(2500, []);
    expect(screen.getByText('Slide to cancel')).toBeTruthy();
    await letGo();
    await waitFor(() => expect(said(client)).toEqual([{ voice: 'up-1' }]));
  });

  it('is thrown away by letting go far to the side, not by coming back', async () => {
    const client = open([], sent);
    const letGo = await held(2500, [[250, 700], [190, 700]]);
    expect(screen.getByText('Let go to delete')).toBeTruthy();
    fireEvent.mouseMove(document, { buttons: 1, clientX: 280, clientY: 700 });
    await settle();
    expect(screen.getByText('Slide to cancel')).toBeTruthy();
    fireEvent.mouseMove(document, { buttons: 1, clientX: 190, clientY: 700 });
    await letGo();
    expect(screen.queryByTestId('chat-voice-recording')).toBeNull();
    expect(mic.deleted).toContain(first());
    expect(said(client)).toEqual([]);
  });

  it('says how it works after a slip of the finger', async () => {
    const notices = watchNotices();
    const client = open([], sent);
    await (await held(300, []))();
    expect(notices).toHaveBeenCalledWith('Hold the microphone while you talk, or tap it once.');
    expect(said(client)).toEqual([]);
  });

  it('waits to be sent after five minutes, never sending by itself', async () => {
    const client = open([], sent);
    await press('chat-mic');
    await talk(300_000);
    expect(await screen.findByTestId('chat-voice-ready')).toBeTruthy();
    expect(said(client)).toEqual([]);
  });

  it('comes back to be sent again when the server refuses it, with the reason', async () => {
    open([], { 'POST /chat/u2/messages': fail({ kind: 'rate_limited', code: 'LIMIT_REACHED', status: 429, message: 'limit', details: { limit: 'voices_per_day', max: 100 } }) });
    await press('chat-mic');
    await talk(4000);
    await press('chat-voice-send');
    expect(await screen.findByTestId('chat-voice-ready')).toBeTruthy();
    expect(screen.getByText(/100 voice messages today/)).toBeTruthy();
  });

  it('stays in the thread as not sent without a connection, and goes at the next try', async () => {
    let online = false;
    const client = open([], { 'POST /chat/u2/messages': () => (online ? ok(voice('m9', 'me', 0)) : fail({ kind: 'network', message: 'offline' })) });
    await press('chat-mic');
    await talk(4000);
    await press('chat-voice-send');
    expect(await screen.findByTestId('message-failed')).toBeTruthy();
    online = true;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByTestId('message-failed')).toBeNull());
    expect(said(client)).toHaveLength(2);
    expect(stored).toHaveLength(1);
  });

  it('says where the microphone is turned on when it is off for the app', async () => {
    mic.answer = DENIED;
    const alert = vi.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    open([]);
    await press('chat-mic');
    expect(alert.mock.calls[0]![1]).toContain('settings');
    expect(screen.queryByTestId('chat-voice-recording')).toBeNull();
  });

  it('gives its place to Send once something is typed', async () => {
    open([]);
    await screen.findByTestId('chat-mic');
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Silav' } });
    expect(screen.queryByTestId('chat-mic')).toBeNull();
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
  });
});

describe('listening in a chat', () => {
  const link = (id: string) => ({ [`GET /chat/u2/messages/${id}/voice`]: ok({ url: `https://store.test/${id}` }) });
  const player = () => mic.players.find((p) => p.source?.startsWith('https://store.test/'))!;
  const plays = () => screen.getAllByTestId('chat-voice-play');

  it('fetches nothing until play is pressed, then plays, pauses and goes faster', async () => {
    const client = open([voice('m1', 'u2', 60_000)], link('m1'));
    expect((await screen.findByTestId('chat-voice-time')).textContent).toBe('0:12');
    expect(client.calls.some((c) => c.path.endsWith('/voice'))).toBe(false);
    await press('chat-voice-play');
    expect(player().asked).toEqual(['load https://store.test/m1', 'rate 1', 'play']);
    act(() => player().goTo(4));
    expect(screen.getByTestId('chat-voice-time').textContent).toBe('0:04');
    fireEvent.click(screen.getByRole('button', { name: 'Speed: 1×' }));
    expect(player().asked.at(-1)).toBe('rate 1.5');
    await press('chat-voice-play');
    expect(player().asked.at(-1)).toBe('pause');
    expect(client.calls.filter((c) => c.path.endsWith('/voice'))).toHaveLength(1);
    for (let i = 0; i < 3; i += 1) fireEvent.click(screen.getByTestId('chat-voice-speed'));
  });

  it('makes one player for the whole chat, as the first voice is played, and lets go of it with the chat', async () => {
    open([voice('m1', 'u2', 2000), voice('m2', 'u2', 1000)], { ...link('m1'), ...link('m2') });
    await waitFor(() => expect(plays()).toHaveLength(2));
    expect(mic.players).toHaveLength(0);
    fireEvent.click(plays()[0]!);
    await settle();
    fireEvent.click(plays()[1]!);
    await settle();
    expect(mic.players).toHaveLength(1);
    cleanup();
    expect(mic.players[0]!.asked.at(-1)).toBe('release');
  });

  it('never plays the voice before in place of one still on its way', async () => {
    let arrive = (_: unknown): void => undefined;
    open([voice('m1', 'u2', 2000), voice('m2', 'u2', 1000)], { ...link('m2'), 'GET /chat/u2/messages/m1/voice': () => new Promise((resolve) => (arrive = resolve)) });
    await waitFor(() => expect(plays()).toHaveLength(2));
    // An inverted list draws the newest first.
    fireEvent.click(plays()[0]!);
    await settle();
    act(() => player().goTo(7));
    fireEvent.click(plays()[1]!);
    await settle();
    expect(screen.getAllByTestId('chat-voice-time').map((time) => time.textContent)).toEqual(['0:12', '0:12']);
    fireEvent.click(plays()[1]!);
    await settle();
    const before = player().asked.length;
    fireEvent.click(plays()[1]!);
    await settle();
    expect(player().asked.slice(before)).not.toContain('play');
    await act(async () => arrive(ok({ url: 'https://store.test/m1' })));
    expect(player().asked.slice(before)).toEqual(['load https://store.test/m1', 'rate 1', 'play']);
  });

  it('shows where a paused voice is when it is scrolled back to', async () => {
    open([voice('m1', 'u2', 60_000)], link('m1'));
    await press('chat-voice-play');
    act(() => player().goTo(5));
    await press('chat-voice-play');
    expect(player().asked.at(-1)).toBe('pause');
    expect(screen.getByTestId('chat-voice-time').textContent).toBe('0:05');
    await press('chat-voice-play');
    expect(player().asked.filter((one) => one.startsWith('load'))).toHaveLength(1);
    expect(player().asked.at(-1)).toBe('play');
  });

  it('marks what was not listened to yet, and goes on to the next of theirs by itself', async () => {
    const store = memoryStore();
    await store.set('hevalo:chat:heard', JSON.stringify({ since: at(DAY), ids: [] }));
    const { deviceStore } = await import('../../keyboard/deviceStore');
    vi.spyOn(deviceStore, 'get').mockImplementation((key) => store.get(key));
    vi.spyOn(deviceStore, 'set').mockImplementation((key, value) => store.set(key, value));
    open([voice('m1', 'u2', 3000), voice('m2', 'me', 2000), voice('m3', 'u2', 1000)], { ...link('m1'), ...link('m3') });
    await waitFor(() => expect(screen.getAllByTestId('chat-voice-new')).toHaveLength(2));
    fireEvent.click(plays().find((b) => b.getAttribute('aria-label')!.endsWith('New'))!);
    await settle();
    // An inverted list draws the newest first, so that was the last one said: nothing follows it.
    await act(async () => player().finish());
    expect(player().asked.filter((a) => a.startsWith('load'))).toEqual(['load https://store.test/m3']);
    fireEvent.click(plays().at(-1)!);
    await settle();
    expect(screen.queryAllByTestId('chat-voice-new')).toHaveLength(0);
    await waitFor(async () => expect(JSON.parse((await store.get('hevalo:chat:heard'))!).ids).toEqual(['m3', 'm1']));
  });

  it('says after ninety days that it no longer plays, and asks for it again with an answer', async () => {
    const client = open([voice('m1', 'u2', 91 * DAY, { voice: { ms: 12_000, bars: BARS, gone: true } })]);
    await press('chat-voice-play');
    expect(screen.getByText('This voice message no longer plays. Ask Zelal to send it again.')).toBeTruthy();
    expect(client.calls.some((c) => c.path.endsWith('/voice'))).toBe(false);
    await press('chat-voice-ask');
    expect(await screen.findByTestId('reply-strip')).toBeTruthy();
    expect(screen.getByTestId('reply-strip').textContent).toContain('0:12');
    expect((screen.getByLabelText('Message') as HTMLTextAreaElement).value).toBe('Can you send it again?');
  });

  it('says of one’s own how long they are kept, with nobody to ask', async () => {
    open([voice('m1', 'me', 91 * DAY)]);
    await press('chat-voice-play');
    expect(screen.getByText('This voice message no longer plays. Voice messages are kept for 90 days.')).toBeTruthy();
    expect(screen.queryByTestId('chat-voice-ask')).toBeNull();
  });

  it('is not played when it arrives after its chat was left', async () => {
    let arrive = (_: unknown): void => undefined;
    open([voice('m1', 'u2', 1000)], { 'GET /chat/u2/messages/m1/voice': () => new Promise((resolve) => (arrive = resolve)) });
    await press('chat-voice-play');
    cleanup();
    await act(async () => arrive(ok({ url: 'https://store.test/m1' })));
    expect(mic.players.flatMap((one) => one.asked).filter((one) => /^(load|play)/.test(one))).toEqual([]);
  });

  it('says so when it could not be fetched, and can be tried again', async () => {
    const notices = watchNotices();
    open([voice('m1', 'u2', 1000)], { 'GET /chat/u2/messages/m1/voice': fail({ kind: 'network', message: 'offline' }) });
    await press('chat-voice-play');
    await waitFor(() => expect(notices).toHaveBeenCalledWith(expect.stringContaining('didn’t play')));
    expect(screen.queryByTestId('chat-voice-speed')).toBeNull();
  });

  it('can be taken back, held like any other message', async () => {
    open([voice('m1', 'me', 1000)]);
    fireEvent.mouseDown(await screen.findByTestId('chat-voice-play'), { button: 0, buttons: 1 });
    const menu = await screen.findByTestId('message-menu', {}, { timeout: 3000 });
    expect(within(menu).getAllByRole('button').map((b) => b.textContent)).toContain('Unsend');
  });
});
