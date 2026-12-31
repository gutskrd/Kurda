// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, renderHook, waitFor } from '@testing-library/react';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));

import { AppState } from 'react-native';
import { forgetKept, keep, kept, useKept } from '../api/kept';
import { accountChanged } from '../auth/accountReset';
import { testAuth } from '../reports/testing/auth';
import { KEPT_CHATS, KEPT_GROUPS } from './list';
import { ChatsOnPhone, giveBack, worthKeeping } from './onPhone';

const told = new Set<(state: string) => void>();
vi.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, tell: (state: string) => void) => (told.add(tell), { remove: () => told.delete(tell) })) as never);

const KEY = 'hevalo_chats_last_v1';
const chat = (userId: string) => ({ userId, username: userId, lastMessage: 'Silav', lastFromMe: false, unread: 0, online: true });
const said = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, body: `Peyam ${i}` }));

/** Opens the app as this person, lets them see what `seen` holds, and leaves it; then the app is closed. */
function visit(user: object, seen: () => void): void {
  testAuth.user = { ...testAuth.user, supervision: null, kind: 'person', ...user } as never;
  const { unmount } = render(<ChatsOnPhone />);
  seen();
  told.forEach((tell) => tell('background'));
  unmount();
  forgetKept();
}

const usual = testAuth.user;
beforeEach(() => localStorage.clear());
afterEach(() => {
  cleanup();
  forgetKept();
  testAuth.user = usual;
});

describe('the chats a phone keeps', () => {
  it('are there again when the app opens, for the same person only', async () => {
    visit({ id: 'me' }, () => {
      keep(KEPT_CHATS, [chat('zelal')]);
      keep('dm:zelal', said(2));
    });
    await giveBack('you');
    expect(kept(KEPT_CHATS)).toBeUndefined();
    await giveBack('me');
    expect(kept('dm:zelal')).toEqual(said(2));
    // Nobody is said to be in the app from an earlier time.
    expect(kept<object[]>(KEPT_CHATS)![0]).not.toHaveProperty('online');
  });

  it('come to a list that was opened before they did, and still has nothing', async () => {
    visit({ id: 'me' }, () => keep(KEPT_CHATS, [chat('zelal')]));
    const { result } = renderHook(() => useKept<{ userId: string }[] | null>(KEPT_CHATS, null));
    expect(result.current[0]).toBeNull();
    await act(() => giveBack('me'));
    expect(result.current[0]!.map((c) => c.userId)).toEqual(['zelal']);
    act(() => result.current[1]([]));
    await act(() => giveBack('me'));
    expect(result.current[0]).toEqual([]);
  });

  it('never take the place of what was read since', async () => {
    visit({ id: 'me' }, () => keep(KEPT_CHATS, [chat('zelal')]));
    keep(KEPT_CHATS, [chat('baran')]);
    await giveBack('me');
    expect(kept<{ userId: string }[]>(KEPT_CHATS)!.map((c) => c.userId)).toEqual(['baran']);
  });

  it('are the newest few, and none of somebody blocked or a group left', () => {
    const people = Array.from({ length: 10 }, (_, i) => `p${i}`);
    const held = new Map<string, unknown>([
      [KEPT_CHATS, people.map(chat)],
      [KEPT_GROUPS, [{ id: 'g1', name: 'Çay' }]],
      ['dm:blocked', said(1)],
      ['group:left:thread', said(1)],
      ['profile:p1', { name: 'P' }],
      ...people.map((p) => [`dm:${p}`, said(40)] as const),
      ['group:g1', { name: 'Çay' }],
      ['group:g1:thread', said(3)],
    ]);
    const kept = worthKeeping(held)!;
    expect(Object.keys(kept).sort()).toEqual([KEPT_CHATS, KEPT_GROUPS, ...people.slice(3).map((p) => `dm:${p}`), 'group:g1', 'group:g1:thread'].sort());
    expect(kept['dm:p9']).toEqual(said(40).slice(-30));
  });

  it('are not kept for a child or a supervised teen, and go at sign-out', async () => {
    visit({ id: 'me' }, () => keep(KEPT_CHATS, [chat('zelal')]));
    expect(localStorage.getItem(KEY)).toContain('zelal');
    accountChanged();
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull());
    visit({ id: 'kid', kind: 'child' }, () => keep(KEPT_CHATS, [chat('zelal')]));
    expect(localStorage.getItem(KEY)).toBeNull();
    localStorage.setItem(KEY, 'from before');
    visit({ id: 'teen', supervision: {} }, () => keep(KEPT_CHATS, [chat('zelal')]));
    await waitFor(() => expect(localStorage.getItem(KEY)).toBeNull());
  });
});
