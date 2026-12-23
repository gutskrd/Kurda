import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { atMembershipEnd } from './membership-end.js';

const HOUR = 3_600_000;

describe('atMembershipEnd', () => {
  beforeEach(() => void vi.useFakeTimers({ now: Date.parse('2026-12-23T10:00:00Z') }));
  afterEach(() => void vi.useRealTimers());
  const inMs = (ms: number): string => new Date(Date.now() + ms).toISOString();

  it('acts once, just after the end, however far away it is', () => {
    const act = vi.fn();
    atMembershipEnd(inMs(60 * 24 * HOUR), act);
    vi.advanceTimersByTime(60 * 24 * HOUR);
    expect(act).not.toHaveBeenCalled();
    vi.advanceTimersByTime(5_000);
    expect(act).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(48 * HOUR);
    expect(act).toHaveBeenCalledTimes(1);
  });

  it('acts as soon as a phone that slept past the end wakes', () => {
    const act = vi.fn();
    atMembershipEnd(inMs(3 * HOUR), act);
    vi.setSystemTime(Date.now() + 10 * HOUR);
    vi.advanceTimersToNextTimer();
    expect(act).toHaveBeenCalledTimes(1);
  });

  it('does nothing without an end still to come, or once stopped', () => {
    const act = vi.fn();
    atMembershipEnd(null, act);
    atMembershipEnd('no date', act);
    atMembershipEnd(inMs(-HOUR), act);
    atMembershipEnd(inMs(HOUR), act)();
    vi.advanceTimersByTime(5 * HOUR);
    expect(act).not.toHaveBeenCalled();
  });
});
