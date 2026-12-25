import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ link: null as string | null, tapped: null as object | null, stuck: false }));
vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-linking', () => ({ getInitialURL: () => (phone.stuck ? new Promise(() => undefined) : Promise.resolve(phone.link)) }));
vi.mock('expo-notifications', () => ({ getLastNotificationResponse: () => phone.tapped }));
vi.mock('../../push/device', () => ({ pushSupported: () => true }));
vi.mock('../../keyboard/deviceStore', async (original) => {
  const { memoryStore } = await original<typeof import('../../keyboard/deviceStore')>();
  return { deviceStore: memoryStore() };
});

import { deviceStore, type memoryStore } from '../../keyboard/deviceStore';
import { firstOpenToday } from './firstToday';

const { data: kept } = deviceStore as ReturnType<typeof memoryStore>;

/* The day's first opening, asked of the phone's own day, and never for someone who came for something. */

const day = (d: number, hour = 9): Date => new Date(2027, 2, d, hour);

beforeEach(() => {
  kept.clear();
  Object.assign(phone, { link: null, tapped: null, stuck: false });
});
afterEach(() => vi.useRealTimers());

describe('firstOpenToday', () => {
  it('is yes once a day', async () => {
    expect(await firstOpenToday(day(20))).toBe(true);
    expect(await firstOpenToday(day(20, 22))).toBe(false);
    expect(await firstOpenToday(day(21, 0))).toBe(true);
  });

  it('is no after a link or a tapped notification, and that opening counts as the day’s first', async () => {
    phone.link = 'https://hevalo.app/app/users/1';
    expect(await firstOpenToday(day(20))).toBe(false);
    phone.link = null;
    expect(await firstOpenToday(day(20))).toBe(false);
    phone.tapped = {};
    expect(await firstOpenToday(day(21))).toBe(false);
  });

  it('is no when the phone does not answer, so the app is never kept shut', async () => {
    vi.useFakeTimers();
    phone.stuck = true;
    const answer = firstOpenToday(day(20));
    await vi.advanceTimersByTimeAsync(400);
    expect(await answer).toBe(false);
  });
});
