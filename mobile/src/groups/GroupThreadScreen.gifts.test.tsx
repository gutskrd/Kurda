// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
// The catch-up on refocus (realtime/catchUp) is not under test here; a focus effect runs once, as the screen comes into
// view.
const navigate = vi.fn();
vi.mock('@react-navigation/native', async () => {
  const { useEffect } = await import('react');
  return {
    useNavigation: () => ({ navigate, goBack: vi.fn() }),
    useFocusEffect: (effect: () => void | (() => void)) => useEffect(effect, [effect]),
  };
});
// The room's live events are not under test here.
vi.mock('../realtime/useRoomEvents', () => ({ useRoomEvents: () => undefined }));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { Alert, type AlertButton } from 'react-native';
import type { GiftCatalogItem } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fakeClient, ok, testAuth } from '../reports/testing/auth';
import { GroupThreadScreen } from './GroupThreadScreen';
import { resetChatDrafts } from '../chat/drafts';

patchReactNativeWeb();
afterEach(() => {
  cleanup();
  resetChatDrafts();
});

const item: GiftCatalogItem = {
  sku: 'gift-pisik',
  name: 'Pisîk',
  category: 'gift',
  assetUrl: null,
  price: 300,
  tier: 'common',
  alreadyOwnedBy: [],
  freeGiftEligible: false,
};

describe('GroupThreadScreen gifts', () => {
  it('gives to friends among the members, and names whoever it did not reach', async () => {
    const client = fakeClient({
      'GET /groups/g1/chat': ok({ messages: [] }),
      'POST /groups/g1/chat/read': ok({ ok: true }),
      'GET /groups/g1': ok({ id: 'g1', name: 'Newroz club', members: [{ userId: 'me' }, { userId: 'u2' }, { userId: 'u3' }, { userId: 'u9' }] }),
      // u9 is a member but not a friend; u4 is a friend but not a member.
      'GET /friends?limit=500': ok({
        friends: [
          { userId: 'u2', username: 'shilan', displayName: 'Şîlan' },
          { userId: 'u3', username: 'azad', displayName: null },
          { userId: 'u4', username: 'kawa', displayName: null },
        ],
      }),
      'GET /gifts/catalog?to=u2,u3': ok({ items: [item], balance: { zer: 1000 }, freeGifts: 0, hold: null }),
      'POST /gifts': ok({ batchId: 'b1', sent: ['u2'], skipped: [{ userId: 'u3', reason: 'already_owned' }], balance: { zer: 700 }, freeGifts: 0, message: null }),
    });
    testAuth.client = client;
    renderWithProviders(
      <GroupThreadScreen groupId="g1" name="Newroz club" onExit={() => undefined} onOpenMembers={() => undefined} onLeft={() => undefined} onFindPeople={() => undefined} />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Send a gift' }));
    fireEvent.click(await screen.findByRole('checkbox', { name: 'All my friends here' }));
    // Only friends who are members are offered.
    expect(screen.getByRole('checkbox', { name: 'Şîlan' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'azad' })).toBeTruthy();
    expect(screen.queryByRole('checkbox', { name: 'kawa' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    // The gifts are fetched as the step opens, behind the group's own reads: give a busy run time to draw them.
    fireEvent.click(await screen.findByRole('radio', { name: /^Pisîk/ }, { timeout: 3000 }));
    fireEvent.click(screen.getByRole('button', { name: 'Send 1 × Pisîk' }));
    // It reached Şîlan; Azad is named, with why, under the thread.
    expect(await screen.findByText('azad already has it.')).toBeTruthy();
    await waitFor(() => expect(client.calls.find((c) => c.path === '/gifts')?.body).toMatchObject({ toUserIds: ['u2', 'u3'] }));
    // Typing again clears it.
    fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'spas' } });
    expect(screen.queryByText('azad already has it.')).toBeNull();
  });
});

describe('GroupThreadScreen header', () => {
  const thread = (myRole: string) =>
    fakeClient({
      'GET /groups/g1/chat': ok({ messages: [] }),
      'POST /groups/g1/chat/read': ok({ ok: true }),
      'GET /groups/g1': ok({ id: 'g1', name: 'Newroz club', members: [], myRole }),
    });

  /** The ⋯ in the header, opened: the system's sheet (an alert here), and the labels it offers. */
  const openMenu = async (): Promise<AlertButton[]> => {
    const sheets: AlertButton[][] = [];
    vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      sheets.push(buttons ?? []);
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Chat options' }));
    expect(sheets).toHaveLength(1);
    return sheets[0]!;
  };

  it('offers a member to report the group and to clear the chat for themselves', async () => {
    testAuth.client = thread('member');
    renderWithProviders(
      <GroupThreadScreen groupId="g1" name="Newroz club" onExit={() => undefined} onOpenMembers={() => undefined} onLeft={() => undefined} onFindPeople={() => undefined} />,
    );
    const menu = await openMenu();
    expect(menu.map((b) => b.text)).toEqual(['Report group', 'Clear chat for me', 'Cancel']);
    act(() => menu.find((b) => b.text === 'Report group')!.onPress?.());
    expect(navigate).toHaveBeenLastCalledWith('Report', {
      id: expect.any(String),
      ask: { target: { type: 'group', groupId: 'g1' }, name: 'Newroz club', leavable: { groupId: 'g1', name: 'Newroz club' } },
    });
  });

  it('does not offer its owner to report their own group, and lets them clear it for everyone', async () => {
    testAuth.client = thread('owner');
    renderWithProviders(
      <GroupThreadScreen groupId="g1" name="Newroz club" onExit={() => undefined} onOpenMembers={() => undefined} onLeft={() => undefined} onFindPeople={() => undefined} />,
    );
    const menu = await openMenu();
    expect(menu.map((b) => b.text)).toEqual(['Clear chat for me', 'Clear chat for everyone', 'Cancel']);
  });
});

describe('GroupThreadScreen reports', () => {
  const thread = (myRole: string) =>
    fakeClient({
      'GET /groups/g1/chat': ok({
        messages: [
          { id: 'm1', senderId: 'u3', username: 'azad', avatarUrl: null, body: 'silav', createdAt: '2026-10-13T10:00:00.000Z', deleted: false, kind: 'text', gift: null, game: null },
        ],
      }),
      'POST /groups/g1/chat/read': ok({ ok: true }),
      'GET /groups/g1': ok({ id: 'g1', name: 'Newroz club', members: [], myRole }),
      'POST /reports': ok({
        report: { id: 'r1', targetType: 'group_message', category: 'spam', status: 'open', targetLabel: null, createdAt: '2026-10-13T10:00:00.000Z', closedAt: null, canAppeal: false, caseId: 'c1' },
        deduped: false,
      }),
    });

  // React-native-web wires a pressable's handlers in an effect, so a press the moment a sheet appears can land before
  // they exist; let it settle first.
  const settle = () => act(async () => new Promise<void>((resolve) => setTimeout(resolve, 0)));

  /** Holds the message, chooses Report, and gives what the report's pages were asked. */
  const reportTheMessage = async (): Promise<unknown> => {
    navigate.mockReset();
    // A hold opens the message's menu: the reactions over it, and Copy then Report under it.
    fireEvent.mouseDown(await screen.findByText('silav'), { button: 0, buttons: 1 });
    // A hold is a real long press, so wait longer than findBy's default second.
    const report = await screen.findByTestId('message-report', {}, { timeout: 3000 });
    expect(screen.getByTestId('message-copy')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'React with ❤️' })).toBeTruthy();
    await settle();
    fireEvent.click(report);
    // The menu leaves first.
    await waitFor(() => expect(navigate).toHaveBeenCalled());
    const [page, params] = navigate.mock.lastCall as [string, { ask: unknown }];
    expect(page).toBe('Report');
    return params.ask;
  };

  it('offers a member to leave the club after reporting a message in it', async () => {
    const client = thread('member');
    testAuth.client = client;
    renderWithProviders(
      <GroupThreadScreen groupId="g1" name="Newroz club" onExit={() => undefined} onOpenMembers={() => undefined} onLeft={() => undefined} onFindPeople={() => undefined} />,
    );
    await waitFor(() => expect(client.calls.some((c) => c.path === '/groups/g1')).toBe(true));
    expect(await reportTheMessage()).toMatchObject({ target: { type: 'group_message' }, leavable: { groupId: 'g1', name: 'Newroz club' } });
  });

  it('does not offer its owner to leave, which the server would refuse', async () => {
    const client = thread('owner');
    testAuth.client = client;
    renderWithProviders(
      <GroupThreadScreen groupId="g1" name="Newroz club" onExit={() => undefined} onOpenMembers={() => undefined} onLeft={() => undefined} onFindPeople={() => undefined} />,
    );
    await waitFor(() => expect(client.calls.some((c) => c.path === '/groups/g1')).toBe(true));
    expect(await reportTheMessage()).toMatchObject({ blockable: { name: 'azad' }, leavable: null });
  });
});

describe('GroupThreadScreen field', () => {
  it('offers the microphone and stickers of one’s own making only where the server says they may be sent', async () => {
    for (const open of [true, false]) {
      testAuth.client = fakeClient({
        'GET /groups/g1/chat': ok({ messages: [], voices: open, madeStickers: open }),
        'POST /groups/g1/chat/read': ok({ ok: true }),
        'GET /groups/g1': ok({ id: 'g1', name: 'Newroz club', members: [], myRole: 'member' }),
        'GET /me/stickers': ok({ favourites: [], own: [] }),
      });
      renderWithProviders(
        <GroupThreadScreen groupId="g1" name="Newroz club" onExit={() => undefined} onOpenMembers={() => undefined} onLeft={() => undefined} onFindPeople={() => undefined} />,
      );
      await waitFor(() => expect(screen.queryByTestId('chat-mic') !== null).toBe(open));
      fireEvent.click(screen.getByTestId('chat-sticker'));
      expect(await screen.findByTestId('chat-sticker-tray-tab-favourites')).toBeTruthy();
      expect(screen.queryByTestId('chat-sticker-tray-tab-made') !== null).toBe(open);
      cleanup();
    }
  });
});
