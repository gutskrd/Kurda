// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { Animated } from 'react-native';

vi.mock('react-native', () => import('../../play/testing/native'));

import { MeltsUnderBar, PageSlid } from './UnderBar';

afterEach(cleanup);

const shown = (slid: Animated.Value | null) => {
  const line = (
    <MeltsUnderBar from={20} to={40}>
      <b data-testid="line">What does this mean?</b>
    </MeltsUnderBar>
  );
  const view = render(slid ? <PageSlid.Provider value={slid}>{line}</PageSlid.Provider> : line);
  return Number(getComputedStyle(view.getByTestId('line').parentElement!).opacity);
};

describe('a line over the question, as the page slides under the bar', () => {
  it('stands in full until the page has slid near it', () => {
    expect(shown(new Animated.Value(0))).toBe(1);
    cleanup();
    expect(shown(new Animated.Value(20))).toBe(1);
  });

  it('melts away before the bar reaches it, and stays within a screen reader’s reach', () => {
    const left = shown(new Animated.Value(200));
    expect(left).toBeGreaterThan(0.01);
    expect(left).toBeLessThan(0.05);
  });

  it('simply stands where no page slides', () => {
    expect(shown(null)).toBe(1);
  });
});
