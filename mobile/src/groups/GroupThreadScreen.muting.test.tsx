// @vitest-environment jsdom
/** Muting a group's notifications from its thread's menu, and turning them back on. */
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
// The room is not listened to here: nothing arrives while the menu is used.
vi.mock('../realtime/useRoomEvents', () => ({ useRoomEvents: () => undefined }));
const felt = vi.hoisted(() => [] as string[]);
vi.mock('../feedback/haptics', async (actual) => ({ ...(await actual<object>()), haptic: (event: string) => felt.push(event) }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo, Alert, type AlertButton } from 'react-native';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { GroupThreadScreen } from './GroupThreadScreen';
import { resetChatDrafts } from '../chat/drafts';

patchReactNativeWeb({ reduceMotion: true });
afterEach(() => {
  resetChatDrafts();
  cleanup();
  felt.length = 0;
  vi.restoreAllMocks();
});

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const HOUR = 3_600_000;

const detail = (notifications?: { muted: boolean; mutedUntil: string | null }) =>
  ok({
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
    ...(notifications ? { notifications } : {}),
  });

const history = ok({
  messages: [{ id: 'm1', senderId: 'u2', username: 'azad', avatarUrl: null, body: 'Silav hevalno', createdAt: ago(HOUR), deleted: false }],
  cleared: { forEveryone: null, forMe: null },
});

function thread(notifications: { muted: boolean; mutedUntil: string | null } | undefined, routes: Record<string, unknown> = {}) {
  const client = fakeClient({ 'GET /groups/g1/chat': history, 'POST /groups/g1/chat/read': ok({ ok: true }), 'GET /groups/g1': detail(notifications), ...routes } as never);
  testAuth.client = client;
  testAuth.user = { ...testAuth.user, id: 'me', username: 'rojda' };
  renderWithProviders(<GroupThreadScreen groupId="g1" name="Newroz club" onExit={() => undefined} onOpenMembers={() => undefined} onLeft={() => undefined} onFindPeople={() => undefined} />);
  return client;
}

/** The sheets shown from now on: the menu, then how long to mute for. */
function alerts(): Array<{ title: string; buttons: AlertButton[] }> {
  const shown: Array<{ title: string; buttons: AlertButton[] }> = [];
  vi.spyOn(Alert, 'alert').mockImplementation((title, _message, buttons) => {
    shown.push({ title, buttons: buttons ?? [] });
  });
  return shown;
}
const press = (buttons: AlertButton[], text: string) => act(async () => buttons.find((b) => b.text === text)!.onPress?.());

describe('muting a group’s notifications', () => {
  it('asks for how long, saves it, and then offers to turn them back on', async () => {
    const client = thread({ muted: false, mutedUntil: null }, { 'PUT /groups/g1/notifications': ok({ muted: true, mutedUntil: new Date(Date.now() + 8 * HOUR).toISOString() }) });
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await screen.findByText('Silav hevalno');
    const shown = alerts();
    fireEvent.click(await screen.findByRole('button', { name: 'Chat options' }));
    expect(shown[0]!.buttons.map((b) => b.text)).toEqual(['Mute notifications', 'Report group', 'Clear chat for me', 'Cancel']);
    await press(shown[0]!.buttons, 'Mute notifications');
    expect(shown[1]!.title).toBe('How long should this group stay quiet?');
    expect(shown[1]!.buttons.map((b) => b.text)).toEqual(['For 1 hour', 'For 8 hours', 'For a week', 'Until I turn it back on', 'Cancel']);
    await press(shown[1]!.buttons, 'For 8 hours');

    expect(client.calls.find((c) => c.path === '/groups/g1/notifications')?.body).toEqual({ mutedFor: '8h' });
    expect(felt).toContain('tap');
    expect(announce).toHaveBeenCalledWith('Notifications muted');
    fireEvent.click(screen.getByRole('button', { name: 'Chat options' }));
    await waitFor(() => expect(shown[2]!.buttons.map((b) => b.text)).toContain('Unmute notifications'));
  });

  it('turns a muted group’s notifications back on in one tap', async () => {
    const client = thread({ muted: true, mutedUntil: null }, { 'PUT /groups/g1/notifications': ok({ muted: false, mutedUntil: null }) });
    const announce = vi.spyOn(AccessibilityInfo, 'announceForAccessibility');
    await screen.findByText('Silav hevalno');
    const shown = alerts();
    fireEvent.click(await screen.findByRole('button', { name: 'Chat options' }));
    await press(shown[0]!.buttons, 'Unmute notifications');
    expect(client.calls.find((c) => c.path === '/groups/g1/notifications')?.body).toEqual({ mutedFor: null });
    expect(announce).toHaveBeenCalledWith('Notifications are back on');
  });

  it('feels and says a refusal, and leaves the group as it was', async () => {
    thread({ muted: false, mutedUntil: null }, { 'PUT /groups/g1/notifications': fail({ code: 'NOT_A_MEMBER', status: 403 }) });
    await screen.findByText('Silav hevalno');
    const shown = alerts();
    fireEvent.click(await screen.findByRole('button', { name: 'Chat options' }));
    await press(shown[0]!.buttons, 'Mute notifications');
    await press(shown[1]!.buttons, 'For a week');
    expect(felt).toContain('error');
    fireEvent.click(screen.getByRole('button', { name: 'Chat options' }));
    expect(shown[2]!.buttons.map((b) => b.text)).toContain('Mute notifications');
  });

  it('offers nothing about notifications until the server says how the group buzzes the reader', async () => {
    thread(undefined);
    await screen.findByText('Silav hevalno');
    const shown = alerts();
    fireEvent.click(await screen.findByRole('button', { name: 'Chat options' }));
    expect(shown[0]!.buttons.map((b) => b.text)).toEqual(['Report group', 'Clear chat for me', 'Cancel']);
  });
});
