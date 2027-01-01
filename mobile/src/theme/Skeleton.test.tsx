// @vitest-environment jsdom
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { renderWithProviders } from '../reports/testing/harness';
import { Skeleton } from './Skeleton';

patchReactNativeWeb({ reduceMotion: false });

const blocks = (): HTMLElement[] => screen.getAllByTestId('skeleton');
const seen = (): string[] => blocks().map((b) => b.style.opacity);
const pass = (ms: number): void => act(() => void vi.advanceTimersByTime(ms));

describe('a page’s placeholders', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('take their room at once, turn grey together when the wait is felt, and are lit only when it goes on', () => {
    renderWithProviders(
      <>
        <Skeleton width={80} height={20} />
        <Skeleton width={40} height={20} />
      </>,
    );
    expect(blocks()[0]!.style.width).toBe('80px');
    expect(seen()).toEqual(['0', '0']);
    pass(150);
    expect(seen()).toEqual(['1', '1']);
    // Nothing but the blocks themselves yet: most pages have their answer by now.
    expect(blocks().every((b) => b.childElementCount === 0)).toBe(true);
    pass(600);
    expect(blocks().every((b) => b.childElementCount === 1)).toBe(true);
  });

  it('are grey from the start where they take over from others, and begin anew once all are gone', () => {
    const { rerender, unmount } = renderWithProviders(<Skeleton key="a" />);
    pass(150);
    rerender(<Skeleton key="b" />);
    expect(seen()).toEqual(['1']);
    pass(600);
    expect(blocks()[0]!.childElementCount).toBe(1);
    unmount();
    pass(10);
    renderWithProviders(<Skeleton />);
    expect(seen()).toEqual(['0']);
    pass(150);
    expect(seen()).toEqual(['1']);
    expect(blocks()[0]!.childElementCount).toBe(0);
  });
});
