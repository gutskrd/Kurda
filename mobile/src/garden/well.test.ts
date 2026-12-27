// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '../i18n/catalogues/en';
import { interpolate } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { minutesWords, useWellFull, waitWords, wellClock } from './well';

/* The well’s clock as the phone shows it: the countdown and the waits in words. */

const t = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(en[key] ?? key, vars);
const number = String;
const MINUTE = 60_000;

describe('the well’s countdown', () => {
  it('ticks as hours, minutes and seconds, minutes and seconds under an hour, rounded up to the second', () => {
    expect(wellClock(4 * 60 * MINUTE, 'en')).toBe('4:00:00');
    expect(wellClock(65 * MINUTE + 9_000, 'en')).toBe('1:05:09');
    expect(wellClock(4 * MINUTE + 8_200, 'en')).toBe('4:09');
    expect(wellClock(400, 'en')).toBe('0:01');
  });

  it('is written in the reader’s own digits', () => {
    expect(wellClock(65 * MINUTE + 9_000, 'ckb')).toBe('١:٠٥:٠٩');
  });
});

describe('the well’s waits in words', () => {
  it('says hours, minutes, or both', () => {
    expect(minutesWords(t, 240, number)).toBe('4 h');
    expect(minutesWords(t, 210, number)).toBe('3 h 30 min');
    expect(minutesWords(t, 45, number)).toBe('45 min');
  });

  it('rounds a wait up to the minute, and never says nothing is left while something is', () => {
    expect(waitWords(t, 14 * MINUTE + 1, number)).toBe('15 min');
    expect(waitWords(t, 500, number)).toBe('1 min');
  });
});

describe('whether the well is full', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('changes once, as the wait runs out, and draws nothing in between', () => {
    let drawn = 0;
    const at = Date.now();
    const { result } = renderHook(() => {
      drawn += 1;
      return useWellFull(5 * MINUTE, at);
    });
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(5 * MINUTE - 1));
    expect([result.current, drawn]).toEqual([false, 1]);
    act(() => vi.advanceTimersByTime(1));
    expect([result.current, drawn]).toEqual([true, 2]);
  });

  it('is so at once with nothing to wait for', () => {
    expect(renderHook(() => useWellFull(null, Date.now())).result.current).toBe(true);
    expect(renderHook(() => useWellFull(0, Date.now())).result.current).toBe(true);
  });
});
