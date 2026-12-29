// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn() }), useFocusEffect: () => undefined }));
vi.mock('./useChatSocket', () => ({ useChatSocket: () => undefined }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { forgetKept, kept } from '../api/kept';
import type { ApiResult } from '../api/types';
import { en } from '../i18n/catalogues/en';
import type { TranslationKey } from '../i18n/translations';
import { onSnack } from '../theme/snack';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { tapSticker } from '../testing/stickers';
import { ChatScreen } from './ChatScreen';
import { resetChatDrafts } from './drafts';
import { messagePreview, previewIcon } from './preview';

/** Stickers in a chat: one tap sends one, it stands large on its own, and holding it keeps it. */

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  testAuth.user = { ...testAuth.user, id: 'me', username: 'me' };
});
afterEach(() => {
  cleanup();
  resetChatDrafts();
  forgetKept();
  vi.restoreAllMocks();
});

const at = '2026-10-20T10:00:00Z';
const sticker = (id: string, senderId: string, kind: string | null, more: Record<string, unknown> = {}) => ({
  id,
  senderId,
  username: senderId === 'u2' ? 'azad' : 'me',
  body: null,
  sticker: kind,
  kind: 'sticker',
  gift: null,
  game: null,
  createdAt: at,
  ...more,
});

function open(routes: Record<string, unknown> = {}) {
  const client = fakeClient({
    'GET /chat/u2/messages': ok({ messages: [] }),
    'POST /chat/u2/read': ok({ ok: true }),
    'POST /chat/u2/typing': ok({ ok: true }),
    'GET /me/stickers': ok({ favourites: ['logo'] }),
    ...routes,
  } as never);
  testAuth.client = client;
  renderWithProviders(<ChatScreen userId="u2" username="azad" onExit={() => undefined} />);
  return client;
}

/** Opens the stickers and taps the logo among them. */
const tapLogo = () => tapSticker('chat-sticker', 'logo');

const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));

describe('a sticker in a chat', () => {
  it('stands in Send’s place until something is typed', async () => {
    open();
    const field = await screen.findByLabelText('Message');
    expect(screen.getByRole('button', { name: 'Stickers' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    fireEvent.change(field, { target: { value: 'Silav' } });
    expect(screen.queryByRole('button', { name: 'Stickers' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Send' })).toBeTruthy();
  });

  it('is sent with one tap and is in the thread at once', async () => {
    let answer: (result: ApiResult<unknown>) => void = () => undefined;
    const client = open({ 'POST /chat/u2/messages': () => new Promise<ApiResult<unknown>>((resolve) => (answer = resolve)) });
    await tapLogo();
    const sending = await screen.findByTestId('message-sending');
    expect(within(sending).getByRole('img', { name: 'Sticker: Hevalo looks at you' })).toBeTruthy();
    expect(client.calls.filter((c) => c.method === 'POST' && c.path === '/chat/u2/messages').map((c) => c.body)).toEqual([{ sticker: 'logo' }]);
    await act(async () => answer(ok(sticker('m1', 'me', 'logo'))));
    expect(screen.queryByTestId('message-sending')).toBeNull();
    expect(screen.getAllByRole('img', { name: 'Sticker: Hevalo looks at you' })).toHaveLength(1);
  });

  it('waits as not sent where the server was not reached, and Cancel leaves the field as it was', async () => {
    open({ 'POST /chat/u2/messages': fail({ kind: 'network', status: 0 }) });
    const field = await screen.findByLabelText('Message');
    await tapLogo();
    fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('img', { name: 'Sticker: Hevalo looks at you' })).toBeNull());
    expect((field as HTMLTextAreaElement).value).toBe('');
  });

  it('is kept as a favourite by holding it', async () => {
    const said: string[] = [];
    const stop = onSnack((snack) => said.push(snack.text));
    const client = open({ 'GET /chat/u2/messages': ok({ messages: [sticker('m1', 'u2', 'hamo')] }), 'PUT /me/stickers/favourites/hamo': ok({ on: true }) });
    const art = await screen.findByTestId('sticker-hamo');
    fireEvent.mouseDown(art, { button: 0, buttons: 1 });
    const menu = await screen.findByTestId('message-menu', {}, { timeout: 3000 });
    fireEvent.mouseUp(art, { button: 0 });
    await settle();
    // There are no words to copy, and it is somebody else's to report.
    expect(within(menu).queryByText('Copy')).toBeNull();
    fireEvent.click(within(menu).getByText('Add to favourites'));
    await waitFor(() => expect(said).toEqual(['Added to favourites']));
    expect(client.calls.some((c) => c.method === 'PUT' && c.path === '/me/stickers/favourites/hamo')).toBe(true);
    stop();
  });

  it('shows one somebody made from the server and keeps it nowhere', async () => {
    const made = 'own:6f0a2f8e-3f1c-4a55-9d0c-0a4f8f3f2b11';
    open({ 'GET /chat/u2/messages': ok({ messages: [sticker('m1', 'u2', made)] }) });
    const art = await screen.findByRole('img', { name: 'Sticker: Homemade sticker' });
    expect(art.querySelector('img')!.getAttribute('src')).toMatch(/\/stickers\/6f0a2f8e-3f1c-4a55-9d0c-0a4f8f3f2b11$/);
    fireEvent.mouseDown(art, { button: 0, buttons: 1 });
    const menu = await screen.findByTestId('message-menu', {}, { timeout: 3000 });
    fireEvent.mouseUp(art, { button: 0 });
    await settle();
    expect(within(menu).queryByText('Add to favourites')).toBeNull();
  });

  it('offers the ones a person made only where the server says they may be sent', async () => {
    for (const madeStickers of [true, false]) {
      open({ 'GET /chat/u2/messages': ok({ messages: [], madeStickers }) });
      await settle();
      fireEvent.click(await screen.findByTestId('chat-sticker'));
      expect((await screen.findByTestId('chat-sticker-tray-tab-favourites'))).toBeTruthy();
      expect(screen.queryByTestId('chat-sticker-tray-tab-made') !== null).toBe(madeStickers);
      cleanup();
    }
  });

  it('reads as words once a moderator took it down, and as “Sticker” when this app does not have it yet', async () => {
    open({
      'GET /chat/u2/messages': ok({ messages: [sticker('m1', 'u2', null, { body: 'Removed by a moderator' }), sticker('m2', 'u2', 'fromNextYear')] }),
    });
    expect(await screen.findByText('Removed by a moderator')).toBeTruthy();
    expect(screen.getByText('Sticker')).toBeTruthy();
    expect(kept('favourite-stickers')).toBeUndefined();
  });

  it('is named, with its own icon, in the list of chats', () => {
    expect(messagePreview({ lastMessage: '', lastKind: 'sticker' }, (key: TranslationKey) => en[key])).toBe('Sticker');
    expect(previewIcon('sticker')).toBe('sticker');
  });
});
