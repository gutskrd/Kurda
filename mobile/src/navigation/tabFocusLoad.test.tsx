// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, renderHook } from '@testing-library/react';
import { backFromPage, cover, refocus } from '../play/testing/navigation';
import { TAB_REUSE_MS, useTabFocusLoad } from './tabFocusLoad';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(86_400_000);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const settle = () => act(async () => undefined);

describe('a tab’s load on focus', () => {
  it('is kept over a tab switch for half a minute, and asked again back from a page', async () => {
    const load = vi.fn(async () => true);
    renderHook(() => useTabFocusLoad(load));
    await settle();
    expect(load).toHaveBeenCalledTimes(1);

    act(() => refocus());
    await settle();
    expect(load).toHaveBeenCalledTimes(1);

    act(() => backFromPage());
    await settle();
    expect(load).toHaveBeenCalledTimes(2);

    vi.setSystemTime(Date.now() + TAB_REUSE_MS - 1);
    act(() => refocus());
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    vi.setSystemTime(Date.now() + 1);
    act(() => refocus());
    await settle();
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('asks again at the next tab switch after a failed load', async () => {
    const load = vi.fn(async () => false);
    renderHook(() => useTabFocusLoad(load));
    await settle();
    act(() => refocus());
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('asks again when the tab was left before its answers came', async () => {
    let answer: (keep: boolean) => void = () => undefined;
    const load = vi.fn((_live: () => boolean) => new Promise<boolean>((resolve) => (answer = resolve)));
    renderHook(() => useTabFocusLoad(load));
    const firstLive = load.mock.calls[0]![0];
    act(() => refocus());
    expect(firstLive()).toBe(false);
    await act(async () => answer(true));
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('runs a new load at once, as a pull to refresh asks', async () => {
    const first = vi.fn(async () => true);
    const second = vi.fn(async () => true);
    const { rerender } = renderHook(({ load }) => useTabFocusLoad(load), { initialProps: { load: first } });
    await settle();
    rerender({ load: second });
    await settle();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('runs again at once for a new round, as a retry asks', async () => {
    const load = vi.fn(async () => true);
    const { rerender } = renderHook(({ round }) => useTabFocusLoad(load, round), { initialProps: { round: 0 } });
    await settle();
    rerender({ round: 0 });
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    rerender({ round: 1 });
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('is asked at once for news while on show, and behind another page only when come back to', async () => {
    const load = vi.fn(async () => true);
    const { result } = renderHook(() => useTabFocusLoad(load));
    await settle();
    act(() => result.current());
    await settle();
    expect(load).toHaveBeenCalledTimes(2);

    act(() => cover());
    act(() => result.current());
    act(() => result.current());
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
    act(() => refocus());
    await settle();
    expect(load).toHaveBeenCalledTimes(3);
  });

  it('loads a page lying beside the one on show once, and brings it up to date when it is turned to', async () => {
    const load = vi.fn(async () => true);
    const { rerender } = renderHook(({ shown }) => useTabFocusLoad(load, 0, shown), { initialProps: { shown: false } });
    await settle();
    expect(load).toHaveBeenCalledTimes(1);

    act(() => backFromPage());
    act(() => backFromPage());
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    rerender({ shown: true });
    await settle();
    expect(load).toHaveBeenCalledTimes(2);

    // Turned away and back at once, it is as new as it was.
    rerender({ shown: false });
    rerender({ shown: true });
    await settle();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('asks nothing for a page beside the one on show that is not to be loaded ahead, until it is turned to', async () => {
    const load = vi.fn(async () => true);
    const { rerender } = renderHook(({ shown, ahead }) => useTabFocusLoad(load, 0, shown, ahead), { initialProps: { shown: false, ahead: false } });
    await settle();
    expect(load).not.toHaveBeenCalled();
    rerender({ shown: true, ahead: false });
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
    rerender({ shown: false, ahead: false });
    rerender({ shown: false, ahead: true });
    await settle();
    expect(load).toHaveBeenCalledTimes(1);
  });
});
