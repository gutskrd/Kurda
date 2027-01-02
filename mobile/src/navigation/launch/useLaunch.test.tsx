// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../../play/testing/native'));
const first = vi.hoisted(() => ({ today: true }));
const splash = vi.hoisted(() => ({ hide: vi.fn() }));
vi.mock('expo-splash-screen', () => ({ hide: splash.hide }));
vi.mock('./firstToday', () => ({ firstOpenToday: async () => first.today }));

import { forgetLogoTimes, noteLogoTimes } from '../../theme/dayLogo';
import { isLeaving } from '../../theme/sheetLeaving';
import { ORCHARD } from './orchard';
import { LAUNCH } from './splash';
import { resetLaunch, useLaunch } from './useLaunch';

/*
 * How long the opening stays: the day's first to its end, any other only as long as the app takes, and never twice.
 */

beforeEach(() => {
  vi.useFakeTimers();
  resetLaunch();
  first.today = true;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

async function open(ready: boolean, still = false, drawn = true) {
  const hook = renderHook((props: { ready: boolean }) => useLaunch(props.ready, still), { initialProps: { ready } });
  if (drawn) act(() => hook.result.current.drawn());
  await act(async () => undefined);
  return hook;
}
const pass = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

describe('useLaunch', () => {
  it('plays the day’s first opening to its end, although the app is ready', async () => {
    const { result } = await open(true);
    expect(result.current).toMatchObject({ phase: 'showing', plays: true });
    pass(ORCHARD.told - 1);
    expect(result.current.phase).toBe('showing');
    pass(1);
    expect(result.current.phase).toBe('leaving');
    act(() => result.current.gone());
    expect(result.current.phase).toBe('gone');
  });

  it('stays while the page a notification leads to is still coming, and goes once it lies there', async () => {
    first.today = false;
    const hook = renderHook((props: { coming: boolean }) => useLaunch(true, false, props.coming), { initialProps: { coming: true } });
    act(() => hook.result.current.drawn());
    await act(async () => undefined);
    expect(hook.result.current.phase).toBe('showing');
    hook.rerender({ coming: false });
    expect(hook.result.current.phase).toBe('leaving');
  });

  it('keeps the native splash until its picture can be drawn, and begins only then', async () => {
    splash.hide.mockClear();
    const { result } = await open(true, false, false);
    pass(LAUNCH.drawMs - 1);
    expect(splash.hide).not.toHaveBeenCalled();
    expect(result.current).toMatchObject({ phase: 'showing', plays: false });
    await act(async () => result.current.drawn());
    expect(splash.hide).toHaveBeenCalled();
    expect(result.current).toMatchObject({ phase: 'showing', plays: true });
  });

  it('waits no longer than three seconds for a picture that never comes', async () => {
    const { result } = await open(true, false, false);
    pass(LAUNCH.drawMs);
    await act(async () => undefined);
    expect(result.current.plays).toBe(true);
  });

  it('stays longer on one of the logo’s own days, for its face to be seen first', async () => {
    noteLogoTimes([{ mood: 'newroz', from: '2000-01-01', until: '2999-12-31' }]);
    const { result } = await open(true);
    pass(ORCHARD.told + LAUNCH.faceMs - 1);
    expect(result.current.phase).toBe('showing');
    pass(1);
    expect(result.current.phase).toBe('leaving');
    forgetLogoTimes();
  });

  it('keeps the scene without motion only as long as it takes to read', async () => {
    const { result } = await open(true, true);
    pass(LAUNCH.stillMs);
    expect(result.current.phase).toBe('leaving');
  });

  it('gives way at once to an app that is ready, on any later opening of the day, without starting the scene', async () => {
    first.today = false;
    const { result, rerender } = await open(false);
    pass(LAUNCH.waitMs - 1);
    expect(result.current).toMatchObject({ phase: 'showing', plays: false });
    rerender({ ready: true });
    expect(result.current).toMatchObject({ phase: 'leaving', plays: false });
    pass(LAUNCH.waitMs);
    expect(result.current.plays).toBe(false);
  });

  it('plays it on a later opening too when the app takes a while, and gives way as soon as the app is ready', async () => {
    first.today = false;
    const { result, rerender } = await open(false);
    pass(LAUNCH.waitMs);
    expect(result.current).toMatchObject({ phase: 'showing', plays: true });
    rerender({ ready: true });
    expect(result.current.phase).toBe('leaving');
  });

  it('waits for an app that is not ready, however long, and goes at a touch once it is', async () => {
    const { result, rerender } = await open(false);
    act(() => result.current.skip());
    pass(60_000);
    expect(result.current.phase).toBe('showing');
    rerender({ ready: true });
    expect(result.current.phase).toBe('leaving');
  });

  it('is not played again when the screens are mounted anew', async () => {
    const { result, unmount } = await open(true);
    act(() => result.current.skip());
    act(() => result.current.gone());
    unmount();
    expect((await open(true)).result.current.phase).toBe('gone');
  });

  it('holds back the sheets the app would open until it has gone', async () => {
    const { result } = await open(true);
    expect(isLeaving()).toBe(true);
    act(() => result.current.skip());
    act(() => result.current.gone());
    expect(isLeaving()).toBe(false);
  });
});
