// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo, Animated } from 'react-native';
import { emptyScene, giftLoopMoves, type EmptySceneName } from '@kurda/shared';
import { EMPTY_FILES } from './emptyFiles';
import { EmptyScene } from './EmptyScene';

const NAMES = Object.keys(EMPTY_FILES) as EmptySceneName[];

/** A picture loader that has every picture after `late` ms, except those it is told are missing. */
function pictures(late = 0, missing: (uri: string) => boolean = () => false): void {
  vi.stubGlobal(
    'Image',
    class {
      onload: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      set src(uri: string) {
        setTimeout(() => (missing(uri) ? this.onerror?.({}) : this.onload?.({})), late);
      }
    },
  );
}

const still = (reduce: boolean): void => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduce);
};
const opacity = (name: EmptySceneName): string => getComputedStyle(screen.getByTestId(`empty-scene-${name}`)).opacity;

beforeEach(() => still(false));
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the scene of an empty page', () => {
  it('has a bundled picture for every part, so it plays with no connection', () => {
    for (const name of NAMES) expect(Object.keys(EMPTY_FILES[name]).sort(), name).toEqual(emptyScene(name).map((part) => part.name).sort());
  });

  it('comes in as a whole once every part is there, and then plays on the native driver', async () => {
    pictures(5);
    const timings = vi.spyOn(Animated, 'timing');
    const loops = vi.spyOn(Animated, 'loop');
    render(<EmptyScene name="hare" width={200} />);
    expect(opacity('hare')).toBe('0');
    expect(loops).not.toHaveBeenCalled();
    await waitFor(() => expect(opacity('hare')).toBe('1'));
    await waitFor(() => expect(loops).toHaveBeenCalledTimes(emptyScene('hare').filter((part) => giftLoopMoves(part) || part.keys.some((key) => key.o !== 1)).length));
    for (const [, config] of timings.mock.calls) expect(config.useNativeDriver).toBe(true);
  });

  it('shows itself even when a part cannot be read', async () => {
    pictures(0, () => true);
    render(<EmptyScene name="cat" width={200} />);
    await waitFor(() => expect(opacity('cat')).toBe('1'));
  });

  it('stands still under Reduce Motion', async () => {
    still(true);
    pictures();
    const loops = vi.spyOn(Animated, 'loop');
    render(<EmptyScene name="duck" width={200} />);
    await waitFor(() => expect(opacity('duck')).toBe('1'));
    await act(async () => new Promise((r) => setTimeout(r, 20)));
    expect(loops).not.toHaveBeenCalled();
  });
});
