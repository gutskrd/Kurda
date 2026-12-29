// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const focus = vi.hoisted(() => ({ leave: undefined as undefined | (() => void), come: undefined as undefined | (() => void) }));
vi.mock('@react-navigation/native', async () => {
  const { useEffect } = await import('react');
  return {
    useFocusEffect: (run: () => () => void) =>
      useEffect(() => {
        focus.come = () => {
          focus.leave = run();
        };
        focus.come();
        return () => focus.leave?.();
      }, [run]),
  };
});

import { CARD_WAITS_MS, useInTime } from './useInTime';

function Page({ ready, asking }: { ready: boolean; asking: boolean }): React.JSX.Element {
  const { waiting, late } = useInTime(ready, asking);
  return <p>{waiting ? 'waiting' : late ? 'late' : 'free'}</p>;
}
const says = (): string => screen.getByRole('paragraph').textContent ?? '';

describe('a card over what is there to read', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('is waited for while its answer is out, and may stand there when it comes in time', () => {
    const { rerender } = render(<Page ready={false} asking />);
    expect(says()).toBe('free');
    rerender(<Page ready asking />);
    expect(says()).toBe('waiting');
    rerender(<Page ready asking={false} />);
    expect(says()).toBe('free');
    act(() => void vi.advanceTimersByTime(CARD_WAITS_MS));
    expect(says()).toBe('free');
  });

  it('is left for the next visit when it takes too long', () => {
    const { rerender } = render(<Page ready asking />);
    act(() => void vi.advanceTimersByTime(CARD_WAITS_MS));
    expect(says()).toBe('late');
    rerender(<Page ready asking={false} />);
    expect(says()).toBe('late');
    act(() => focus.leave?.());
    expect(says()).toBe('free');
  });

  it('never takes away what is drawn already to ask again', () => {
    const { rerender } = render(<Page ready asking={false} />);
    rerender(<Page ready asking />);
    expect(says()).not.toBe('waiting');
    act(() => undefined);
    expect(says()).toBe('late');
  });
});
