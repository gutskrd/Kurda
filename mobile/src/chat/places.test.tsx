// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { I18nProvider } from '../i18n/I18nContext';
import { usePlaces } from './places';

/** The middle of today, so that minutes ago are never yesterday's. */
beforeAll(() => void vi.useFakeTimers({ toFake: ['Date'], now: new Date().setHours(12, 0, 0, 0) }));
afterAll(() => void vi.useRealTimers());

afterEach(cleanup);

const said = (id: string, senderId: string, minutes: number) => ({ id, senderId, createdAt: new Date(Date.now() - minutes * 60_000).toISOString() });

describe('usePlaces', () => {
  it('gives a message that sits as it did the very same place, when another comes', () => {
    const thread = [said('m1', 'her', 3), said('m2', 'me', 2), said('m3', 'her', 1)];
    const hook = renderHook(({ now }) => usePlaces(now), { initialProps: { now: thread }, wrapper: I18nProvider });
    const before = hook.result.current;
    expect(before.get('m3')).toMatchObject({ first: true, last: true, timed: true });
    hook.rerender({ now: [...thread, said('m4', 'her', 0)] });
    const after = hook.result.current;
    expect(after.get('m1')).toBe(before.get('m1'));
    expect(after.get('m2')).toBe(before.get('m2'));
    // The one before it is no longer the last of its run.
    expect(after.get('m3')).toMatchObject({ first: true, last: false, timed: false });
    expect(after.get('m4')).toMatchObject({ day: null, first: false, last: true, timed: true });
  });
});
