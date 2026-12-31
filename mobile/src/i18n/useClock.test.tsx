// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { memo } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useClock, useDayStart } from './useClock';

beforeEach(() => void vi.useFakeTimers({ now: new Date(2026, 4, 10, 23, 58, 30) }));
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

let drawn = 0;
const Said = memo(function Said({ since }: { since: number }) {
  const minutes = useClock((now) => Math.floor((now - since) / 60_000));
  drawn += 1;
  return <p>{`${minutes} min`}</p>;
});

it('says what is true now, a minute later too, without the page around it being drawn', () => {
  drawn = 0;
  render(<Said since={Date.now()} />);
  expect(screen.getByText('0 min')).toBeTruthy();
  act(() => void vi.advanceTimersByTime(30_000));
  // the minute has begun, but what it says is the same: nothing is drawn
  expect(drawn).toBe(1);
  act(() => void vi.advanceTimersByTime(60_000));
  expect(screen.getByText('1 min')).toBeTruthy();
  expect(drawn).toBe(2);
});

it('knows the day has changed, and leaves no timer behind', () => {
  const Day = () => <p>{new Date(useDayStart()).getDate()}</p>;
  const { unmount } = render(<Day />);
  expect(screen.getByText('10')).toBeTruthy();
  act(() => void vi.advanceTimersByTime(90_000));
  expect(screen.getByText('11')).toBeTruthy();
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});
