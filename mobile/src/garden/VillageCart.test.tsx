// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('../a11y/useReducedMotion', () => ({ useReducedMotion: () => reduced }));
import { act, cleanup, render, screen } from '@testing-library/react';
import { Animated } from 'react-native';
import type { GardenBox, GardenCart } from '@kurda/shared';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { VillageCart } from './VillageCart';

/*
 * The village's cart on the meadow: it is only drawn while it is here or on its way, drives off once it is full and back
 * once a lesson has brought it, and fades instead for a learner who asks for less motion.
 */

patchReactNativeWeb();

let reduced = false;
const cart = (over: Partial<GardenCart> = {}): GardenCart => ({ n: 1, at: 'here', wants: ['tulips', 'bread'], loaded: [], ...over });
const placed = (box: GardenBox) => ({ position: 'absolute' as const, left: box.left, top: box.top, width: box.width, height: box.height });
const onWay = vi.fn();
const drawn = (its: GardenCart): React.JSX.Element => <VillageCart cart={its} placed={placed} light={null} onWay={onWay} />;
/** The way being gone, ended by the test itself. */
let arrive: (() => void) | null = null;

beforeEach(() => {
  reduced = false;
  arrive = null;
  onWay.mockClear();
  vi.spyOn(Animated, 'timing').mockImplementation(
    () => ({ start: (done?: Animated.EndCallback) => (arrive = () => done?.({ finished: true })), stop: () => (arrive = null), reset: () => undefined }) as unknown as Animated.CompositeAnimation,
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the village’s cart on the meadow', () => {
  it('stands there with what is still wanted shown pale, and is not drawn at all while it is away', () => {
    const { rerender, unmount } = render(drawn(cart({ loaded: ['tulips'] })));
    expect(screen.getByTestId('garden-place-cart')).toBeTruthy();
    expect(screen.getByTestId('garden-over-good-tulips')).toBeTruthy();
    expect(screen.getByTestId('garden-over-good-bread-wished')).toBeTruthy();
    rerender(drawn(cart({ n: 2, wants: ['roses'] })));
    expect(screen.getByTestId('garden-over-good-roses-wished')).toBeTruthy();
    expect(onWay).not.toHaveBeenCalledWith(true);
    unmount();
    const { container } = render(drawn(cart({ at: 'away', loaded: ['tulips', 'bread'] })));
    expect(container.childElementCount).toBe(0);
  });

  it('drives off with what it was loaded with, is gone, and drives back with its bundle', () => {
    const { rerender, container } = render(drawn(cart()));
    rerender(drawn(cart({ at: 'away', loaded: ['tulips', 'bread'] })));
    expect(screen.queryByTestId('garden-place-cart')).toBeNull();
    expect(screen.getByTestId('garden-cart-off')).toBeTruthy();
    expect(screen.getByTestId('garden-over-good-bread')).toBeTruthy();
    expect(onWay).toHaveBeenLastCalledWith(true);
    act(() => arrive!());
    expect(container.childElementCount).toBe(0);
    expect(onWay).toHaveBeenLastCalledWith(false);

    rerender(drawn(cart({ at: 'back', loaded: ['tulips', 'bread'] })));
    expect(screen.getByTestId('garden-cart-back')).toBeTruthy();
    expect(onWay).toHaveBeenLastCalledWith(true);
    act(() => arrive!());
    expect(screen.getByTestId('garden-place-cart')).toBeTruthy();
    expect(screen.getByTestId('garden-over-cart-bundle')).toBeTruthy();
    expect(onWay).toHaveBeenLastCalledWith(false);
  });

  it('only fades for a learner who asks for less motion', () => {
    reduced = true;
    const { rerender, container } = render(drawn(cart()));
    rerender(drawn(cart({ at: 'away', loaded: ['tulips', 'bread'] })));
    expect(screen.getByTestId('garden-place-cart')).toBeTruthy();
    expect(screen.queryByTestId('garden-cart-off')).toBeNull();
    act(() => arrive!());
    expect(container.childElementCount).toBe(0);
  });
});
