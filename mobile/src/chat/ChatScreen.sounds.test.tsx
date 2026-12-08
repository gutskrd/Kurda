// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
// The screen's focus, for the test to take away as a screen pushed over it would.
const focus: { blur: () => void } = { blur: () => undefined };
vi.mock('@react-navigation/native', async () => {
  const { useEffect } = await import('react');
  return {
    useNavigation: () => ({ navigate: () => undefined, goBack: () => undefined }),
    useFocusEffect: (effect: () => void | (() => void)) => {
      useEffect(() => {
        const cleanup = effect();
        focus.blur = () => cleanup?.();
      }, [effect]);
    },
  };
});
// The thread's live events, handed to the test to send.
const live: { send: (event: unknown) => void } = { send: () => undefined };
vi.mock('./useChatSocket', () => ({
  useChatSocket: (onEvent: (event: unknown) => void) => {
    live.send = onEvent;
  },
}));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { setMessageSounds } from '../feedback/soundPref';
import { onSound, resetSounds } from '../feedback/sounds';
import { ChatScreen } from './ChatScreen';
import { resetChatDrafts } from './drafts';

/* A message is heard as it goes once the server has it, and as it arrives from them while their conversation is in front. */

patchReactNativeWeb({ reduceMotion: true });

let heard: string[] = [];
let stop = (): void => undefined;
beforeEach(() => {
  resetSounds();
  heard = [];
  stop = onSound((f) => heard.push(f));
});
afterEach(async () => {
  stop();
  await setMessageSounds(true);
  resetChatDrafts();
  cleanup();
});

const from = (id: string, senderId: string, body: string) => ({
  id,
  senderId,
  username: senderId === 'u2' ? 'rojda' : 'me',
  body,
  createdAt: new Date().toISOString(),
  kind: 'text',
  gift: null,
  game: null,
});

function open(routes: Record<string, unknown>): void {
  testAuth.client = fakeClient({ 'POST /chat/u2/read': ok({ ok: true }), 'POST /chat/u2/typing': ok({ ok: true }), ...routes } as never);
  testAuth.user = { ...testAuth.user, id: 'me', username: 'me' };
  renderWithProviders(<ChatScreen userId="u2" username="rojda" onExit={() => undefined} />);
}

describe('the sounds of a conversation', () => {
  it('is heard as sent once the server has the message, and not for one it refused', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav')] }), 'POST /chat/u2/messages': ok(from('m2', 'me', 'Ez jî')) });
    await screen.findByText('Silav');
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Ez jî' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    await waitFor(() => expect(heard).toEqual(['message-sent']));

    cleanup();
    resetSounds();
    heard = [];
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav')] }), 'POST /chat/u2/messages': fail({ status: 403, code: 'NOT_FRIENDS', message: 'Not friends' }) });
    await screen.findByText('Silav');
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Tu li wir î?' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(heard).toEqual([]);
  });

  it('is heard when their message arrives, but not from someone else, nor with Message sounds off', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav')] }) });
    await screen.findByText('Silav');
    act(() => live.send({ type: 'dm', from: 'u2', message: from('m2', 'u2', 'Çawa yî?') }));
    expect(screen.getByText('Çawa yî?')).toBeTruthy();
    expect(heard).toEqual(['message-received']);

    resetSounds();
    heard = [];
    act(() => live.send({ type: 'dm', from: 'u3', message: { ...from('m3', 'u3', 'Ji yekî din'), senderId: 'u3' } }));
    expect(heard).toEqual([]);

    await setMessageSounds(false);
    act(() => live.send({ type: 'dm', from: 'u2', message: from('m4', 'u2', 'Tu li wir î?') }));
    expect(screen.getByText('Tu li wir î?')).toBeTruthy();
    expect(heard).toEqual([]);
  });

  it('keeps quiet what arrives while another screen is over the conversation', async () => {
    open({ 'GET /chat/u2/messages': ok({ messages: [from('m1', 'u2', 'Silav')] }) });
    await screen.findByText('Silav');
    act(() => focus.blur());
    act(() => live.send({ type: 'dm', from: 'u2', message: from('m2', 'u2', 'Çawa yî?') }));
    expect(screen.getByText('Çawa yî?')).toBeTruthy();
    expect(heard).toEqual([]);
  });
});
