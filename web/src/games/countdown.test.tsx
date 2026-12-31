import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { clockText, useCountdown } from './countdown';

afterEach(() => {
  vi.useRealTimers();
});

describe('a round’s clock', () => {
  it('reads the time left from the wall clock, so a tab slowed in the background is right on its return', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'));
    const sync = {};
    const { result } = renderHook(() => useCountdown(60_000, sync));
    expect(result.current).toBe(60_000);
    // Twenty seconds pass with no timer let run, as in a hidden tab, then the tab is looked at again.
    vi.setSystemTime(new Date('2026-12-08T12:00:20Z'));
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current).toBe(40_000);
  });

  it('starts again from each new reading the server gives, and stops at nought', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:00:00Z'));
    const { result, rerender } = renderHook(({ ms, sync }) => useCountdown(ms, sync), { initialProps: { ms: 5_000, sync: { n: 1 } as object } });
    act(() => {
      vi.advanceTimersByTime(6_000);
    });
    expect(result.current).toBe(0);
    rerender({ ms: 30_000, sync: { n: 2 } });
    expect(result.current).toBe(30_000);
  });

  it('writes minutes and seconds, the last minute included', () => {
    expect(clockText(9 * 60_000 + 42_000)).toBe('9:42');
    expect(clockText(59_001)).toBe('1:00');
    expect(clockText(5_000)).toBe('0:05');
    expect(clockText(-1)).toBe('0:00');
  });
});
