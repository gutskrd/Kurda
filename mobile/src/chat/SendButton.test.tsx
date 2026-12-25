// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: vi.fn(), goBack: vi.fn() }), useFocusEffect: () => undefined }));
vi.mock('./useChatSocket', () => ({ useChatSocket: () => undefined }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import type { ApiResult } from '../api/types';
import { ChatScreen } from './ChatScreen';
import { resetChatDrafts } from './drafts';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  cleanup();
  resetChatDrafts();
});

const disabled = (el: HTMLElement) => el.getAttribute('aria-disabled') === 'true';

describe('the composer’s Send', () => {
  it('gives its place to the stickers until there is something to send', async () => {
    const client = fakeClient({
      'GET /chat/u2/messages': ok({ messages: [] }),
      'POST /chat/u2/read': ok({ ok: true }),
      'POST /chat/u2/typing': ok({ ok: true }),
      'POST /chat/u2/messages': ok({ id: 'm1', senderId: 'me', recipientId: 'u2', body: 'Silav', createdAt: '2026-10-20T10:00:00Z', readAt: null }),
    });
    testAuth.client = client;
    renderWithProviders(<ChatScreen userId="u2" username="azad" onExit={() => undefined} />);
    const field = await screen.findByLabelText('Message');
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Stickers' })).toBeTruthy();

    // Spaces are not a message.
    fireEvent.change(field, { target: { value: '   ' } });
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();

    fireEvent.change(field, { target: { value: 'Silav' } });
    expect(disabled(screen.getByRole('button', { name: 'Send' }))).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(client.calls.some((c) => c.method === 'POST' && c.path === '/chat/u2/messages')).toBe(true));
    expect(await screen.findByText('Silav')).toBeTruthy();
  });
});

/* A message is in the thread at once, drawn as pending, and is never left looking sent when the server refuses it. */
describe('a message being sent', () => {
  const sent = { id: 'm1', senderId: 'me', recipientId: 'u2', body: 'Silav', createdAt: '2026-10-20T10:00:00Z', readAt: null };

  /** The thread open on an empty conversation, with the send answered when the test says so. */
  async function open(): Promise<{ answer: (result: ApiResult<unknown>) => Promise<void>; field: HTMLElement }> {
    let resolve: (result: ApiResult<unknown>) => void = () => undefined;
    testAuth.client = fakeClient({
      'GET /chat/u2/messages': ok({ messages: [] }),
      'POST /chat/u2/read': ok({ ok: true }),
      'POST /chat/u2/typing': ok({ ok: true }),
      'POST /chat/u2/messages': () => new Promise<ApiResult<unknown>>((r) => (resolve = r)),
    });
    renderWithProviders(<ChatScreen userId="u2" username="azad" onExit={() => undefined} />);
    const field = await screen.findByLabelText('Message');
    fireEvent.change(field, { target: { value: 'Silav' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    return { answer: (result) => act(async () => resolve(result)), field };
  }

  it('is in the thread at once, as one on its way, and becomes the server’s when it answers', async () => {
    const { answer, field } = await open();
    // Before the server has answered: shown as pending, and the field is free for the next one.
    const sending = screen.getByTestId('message-sending');
    expect(sending.textContent).toContain('Silav');
    expect(sending.getAttribute('aria-busy')).toBe('true');
    expect((field as HTMLTextAreaElement).value).toBe('');
    const bubble = screen.getByText('Silav');
    await answer(ok(sent));
    expect(screen.queryByTestId('message-sending')).toBeNull();
    // The server's copy takes the same row, which is never drawn afresh.
    expect(screen.getAllByText('Silav')).toHaveLength(1);
    expect(screen.getByText('Silav')).toBe(bubble);
  });

  it('is taken out again when the server refuses it, with the words back in the field and the reason said', async () => {
    const { answer, field } = await open();
    expect(screen.getByTestId('message-sending')).toBeTruthy();
    await answer(fail({ message: 'You can’t message this person.' }));
    // Never left looking sent.
    expect(screen.queryByTestId('message-sending')).toBeNull();
    expect(screen.getAllByText('Silav')).toEqual([field]);
    expect((field as HTMLTextAreaElement).value).toBe('Silav');
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('keeps what was typed while it was on its way, after the words that did not go', async () => {
    const { answer, field } = await open();
    fireEvent.change(field, { target: { value: 'Çawa yî?' } });
    await answer(fail({ message: 'refused' }));
    expect((field as HTMLTextAreaElement).value).toBe('Silav\nÇawa yî?');
  });
});
