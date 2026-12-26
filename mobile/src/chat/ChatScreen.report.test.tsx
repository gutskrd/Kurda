// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
const navigate = vi.fn();
vi.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate, goBack: vi.fn() }), useFocusEffect: () => undefined }));
// The thread's live events are not under test here.
vi.mock('./useChatSocket', () => ({ useChatSocket: () => undefined }));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { MESSAGE_MARKS } from '@kurda/shared';
import { Alert, type AlertButton } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { clipboardStub } from '../reports/testing/stubs';
import { ChatScreen } from './ChatScreen';
import { resetChatDrafts } from './drafts';

patchReactNativeWeb();
afterEach(() => {
  cleanup();
  resetChatDrafts();
});

// React-native-web wires a pressable's handlers in an effect, so a press the moment a menu appears can land before
// they exist; let it settle first.
const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));

describe('reporting from the top of a conversation', () => {
  /* Holding a message offers a report of that message; the "⋯" at the top is about the person: their profile, a report, a block. */
  /* Nothing sits beside a message: held, it offers its words to copy and, for someone else's, a report, listed last as the system orders it. */
  it('offers the reactions, Copy and Report when a message is held, and copies its words', async () => {
    testAuth.client = fakeClient({
      'GET /chat/u2/messages': ok({
        messages: [{ id: 'm1', senderId: 'u2', username: 'rojda', body: 'silav', createdAt: '2026-10-13T10:00:00.000Z', kind: 'text', gift: null, game: null }],
      }),
    });
    renderWithProviders(<ChatScreen userId="u2" username="rojda" onExit={() => undefined} />);
    fireEvent.mouseDown(await screen.findByText('silav'), { button: 0, buttons: 1 });
    const menu = await screen.findByTestId('message-menu', {}, { timeout: 3000 });
    expect(within(menu).getAllByRole('radio').map((b) => b.getAttribute('aria-label'))).toEqual(MESSAGE_MARKS.map((e) => (e === 'now' ? 'Your face, just this once' : `React with ${e}`)));
    // Someone else’s message: nothing to unsend, and Report last.
    expect([within(menu).getByTestId('message-copy'), within(menu).getByTestId('message-report')].map((b) => b.textContent)).toEqual(['Copy', 'Report']);
    expect(within(menu).queryByTestId('message-unsend')).toBeNull();
    await settle();
    fireEvent.click(within(menu).getByTestId('message-copy'));
    await waitFor(() => expect(clipboardStub.text).toBe('silav'));
    expect(screen.queryByTestId('message-menu')).toBeNull();
  });

  // The name and face at the top are the quickest way to their profile.
  it('opens their profile from the name at the top', async () => {
    navigate.mockReset();
    testAuth.client = fakeClient({ 'GET /chat/u2/messages': ok({ messages: [] }) });
    renderWithProviders(<ChatScreen userId="u2" username="rojda" onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'rojda' }));
    expect(navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u2' });
  });

  it('offers the profile, a report and a block from the header, the block last and confirmed', async () => {
    const client = fakeClient({
      'GET /chat/u2/messages': ok({
        messages: [{ id: 'm1', senderId: 'u2', username: 'rojda', body: 'silav', createdAt: '2026-10-13T10:00:00.000Z', kind: 'text', gift: null, game: null }],
      }),
      'POST /friends/u2/block': ok({}),
    });
    testAuth.client = client;
    const alerts: { title: string; buttons: AlertButton[] }[] = [];
    vi.spyOn(Alert, 'alert').mockImplementation((title, _message, buttons) => {
      alerts.push({ title, buttons: buttons ?? [] });
    });
    const onExit = vi.fn();
    renderWithProviders(<ChatScreen userId="u2" username="rojda" onExit={onExit} />);
    await screen.findByText('silav');
    fireEvent.click(screen.getByRole('button', { name: 'More about rojda' }));
    const menu = alerts[0]!;
    expect(menu.buttons.map((b) => b.text)).toEqual(['View profile', 'Report rojda', 'Block rojda', 'Cancel']);
    expect(menu.buttons[2]!.style).toBe('destructive');

    act(() => menu.buttons[0]!.onPress?.());
    expect(navigate).toHaveBeenCalledWith('UserProfile', { userId: 'u2' });

    act(() => menu.buttons[1]!.onPress?.());
    expect(navigate).toHaveBeenLastCalledWith('Report', {
      id: expect.any(String),
      ask: { target: { type: 'user', userId: 'u2' }, name: 'rojda', blockable: { userId: 'u2', name: 'rojda' } },
    });

    // A block is asked again before it is done, and ends the conversation.
    act(() => menu.buttons[2]!.onPress?.());
    const confirm = alerts[1]!;
    expect(confirm.title).toBe('Block rojda?');
    await act(async () => {
      confirm.buttons.find((b) => b.style === 'destructive')!.onPress?.();
    });
    expect(client.calls.some((c) => c.method === 'POST' && c.path.endsWith('/block'))).toBe(true);
    expect(onExit).toHaveBeenCalled();
  });

  it('tells someone under 18, at the top of their first conversation, to keep contact details out and where to report', async () => {
    const before = testAuth.user;
    testAuth.user = { ...before, minor: true };
    try {
      testAuth.client = fakeClient({ 'GET /chat/u2/messages': ok({ messages: [] }) });
      renderWithProviders(<ChatScreen userId="u2" username="rojda" onExit={() => undefined} />);
      expect(await screen.findByTestId('chat-safety-dm')).toBeTruthy();
      fireEvent.click(screen.getByTestId('chat-safety-ok'));
      expect(screen.queryByTestId('chat-safety-dm')).toBeNull();
    } finally {
      testAuth.user = before;
      localStorage.clear();
    }
  });
});
