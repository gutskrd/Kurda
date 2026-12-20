// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { act, cleanup, render, screen } from '@testing-library/react';
import { View } from 'react-native';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { ThemeProvider } from './ThemeProvider';
import { BUBBLE_MS, RisesForBubble, WhyBubble } from './WhyBubble';

/* A card whose bubble shows stands over the cards beside it, since a bubble's own order only counts inside its card. */

patchReactNativeWeb();

beforeEach(() => vi.useFakeTimers());

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function Row({ shown }: { shown: number }): React.JSX.Element {
  return (
    <ThemeProvider>
      <View>
        <RisesForBubble testID="first">
          <WhyBubble text="You need 30 more gems." shown={shown} />
        </RisesForBubble>
        <RisesForBubble testID="second" />
      </View>
    </ThemeProvider>
  );
}

describe('a why bubble in a row of cards', () => {
  it('raises its own card over the next while it shows, and lets it settle once it has gone', () => {
    const { rerender } = render(<Row shown={0} />);
    expect(getComputedStyle(screen.getByTestId('first')).zIndex).not.toBe('30');
    rerender(<Row shown={1} />);
    expect(getComputedStyle(screen.getByTestId('first')).zIndex).toBe('30');
    expect(getComputedStyle(screen.getByTestId('second')).zIndex).not.toBe('30');
    act(() => vi.advanceTimersByTime(BUBBLE_MS + 1000));
    expect(getComputedStyle(screen.getByTestId('first')).zIndex).not.toBe('30');
  });
});
