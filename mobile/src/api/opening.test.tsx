// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook, waitFor } from '@testing-library/react';

vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));

import { AppState } from 'react-native';
import { accountChanged } from '../auth/accountReset';
import { forgetOpening, lastTime, readOpening, useForNextTime } from './opening';

const MORNING = new Date(2027, 2, 21, 9, 0).getTime();
const HOUR = 3_600_000;

/** Who listens for the app leaving the front, once for the whole app; and the app going, as a phone tells it. */
const told = new Set<(state: string) => void>();
vi.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, tell: (state: string) => void) => (told.add(tell), { remove: () => told.delete(tell) })) as never);
const away = (): void => told.forEach((tell) => tell('background'));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: MORNING });
});
afterEach(() => {
  cleanup();
  forgetOpening();
  localStorage.clear();
  vi.useRealTimers();
});

const leave = (userId: string, parts: Record<string, unknown>): void => {
  const { unmount } = renderHook(() => {
    useForNextTime(userId, 'day', () => parts.day);
    useForNextTime(userId, 'posts', () => parts.posts);
  });
  away();
  unmount();
  forgetOpening();
};

describe('what Home opens on', () => {
  it('is what it stood on when the app was left', async () => {
    leave('u1', { day: { streak: 4 }, posts: null });
    expect(lastTime('day')).toBeNull();
    expect(await readOpening('u1')).toBe(true);
    expect(lastTime('day')).toEqual({ streak: 4 });
    expect(lastTime('posts')).toBeNull();
  });

  it('is of today, or of the last days where that is asked for', async () => {
    leave('u1', { day: 1, posts: 2 });
    await readOpening('u1');
    vi.setSystemTime(MORNING + 14 * HOUR);
    expect(lastTime('day')).toBe(1);
    vi.setSystemTime(MORNING + 24 * HOUR);
    expect(lastTime('day')).toBeNull();
    expect(lastTime('posts', 48 * HOUR)).toBe(2);
    vi.setSystemTime(MORNING + 49 * HOUR);
    expect(lastTime('posts', 48 * HOUR)).toBeNull();
  });

  it('is nobody else’s, and gone from the phone once another account signs in', async () => {
    leave('u1', { day: 1 });
    expect(await readOpening('u2')).toBe(false);
    expect(lastTime('day')).toBeNull();
    await readOpening('u1');
    accountChanged();
    expect(lastTime('day')).toBeNull();
    await waitFor(async () => expect(await readOpening('u1')).toBe(false));
  });

  it('is not left by a page that has gone, so an app left before anything was there keeps nothing', async () => {
    const { unmount } = renderHook(() => useForNextTime('u1', 'day', () => 1));
    unmount();
    away();
    expect(await readOpening('u1')).toBe(false);
  });
});
