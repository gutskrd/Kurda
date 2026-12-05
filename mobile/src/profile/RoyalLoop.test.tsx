// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo, Animated, StyleSheet } from 'react-native';
import { ROYAL_LOOP_SKU, royalLoopPicture } from '@kurda/shared';
import type { ProfileBackground } from './types';
import { CosmeticBackground } from './cosmetic-parts';

/** A picture loader that has every picture at once, except those it is told are missing. */
function pictures(missing: (uri: string) => boolean = () => false): void {
  vi.stubGlobal(
    'Image',
    class {
      onload: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      set src(uri: string) {
        setTimeout(() => (missing(uri) ? this.onerror?.({}) : this.onload?.({})), 0);
      }
    },
  );
}

/**
 * Lays the banner out as a phone would: react-native-web reports layout only through a ResizeObserver, which the test
 * page lacks, so the overlay's layout handler is called directly.
 */
function layOut(width: number, height: number): void {
  const el = screen.getByTestId('royal-loop') as unknown as { __reactLayoutHandler?: (e: unknown) => void };
  act(() => el.__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width, height } } }));
}

beforeEach(() => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ROYAL: ProfileBackground = { sku: ROYAL_LOOP_SKU, assetKey: 'backgrounds/plus-qedife.webp', type: 'image', url: '/cosmetics/backgrounds/plus-qedife.webp', giftedBy: null };
const KILIM: ProfileBackground = { sku: 'bg-made-kilima-sor', assetKey: 'backgrounds/made-21-kilima-sor.webp', type: 'image', url: '/cosmetics/backgrounds/made-21-kilima-sor.webp', giftedBy: null };
const opacityOf = (el: HTMLElement): string => getComputedStyle(el).opacity;

describe('the royal velvet’s living round on the phone', () => {
  it('lies over the still once the banner has its size, hidden from screen readers, and plays on the native driver once every part is in', async () => {
    pictures();
    const loops = vi.spyOn(Animated, 'loop');
    const timings = vi.spyOn(Animated, 'timing');
    render(<CosmeticBackground background={ROYAL} style={StyleSheet.absoluteFill} />);
    const overlay = screen.getByTestId('royal-loop');
    expect(overlay.getAttribute('aria-hidden')).toBe('true');
    expect(screen.queryByTestId('royal-loop-parts')).toBeNull();
    layOut(390, 128);
    const parts = screen.getByTestId('royal-loop-parts');
    const picture = royalLoopPicture(`https://hevalo.app${ROYAL.url}`)!;
    expect([...parts.querySelectorAll('img')].map((img) => img.getAttribute('src'))).toEqual(picture.layers.map((l) => l.src));
    expect(opacityOf(parts)).toBe('0');
    await waitFor(() => expect(opacityOf(screen.getByTestId('royal-loop-parts'))).not.toBe('0'));
    await waitFor(() => expect(loops).toHaveBeenCalled());
    for (const [, config] of timings.mock.calls) expect(config).toMatchObject({ toValue: 1, useNativeDriver: true });
  });

  it('leaves the still alone when a part cannot be had', async () => {
    const parts = new Set(royalLoopPicture(`https://hevalo.app${ROYAL.url}`)!.layers.map((l) => l.src));
    pictures((uri) => parts.has(uri));
    const loops = vi.spyOn(Animated, 'loop');
    render(<CosmeticBackground background={ROYAL} style={StyleSheet.absoluteFill} />);
    layOut(390, 128);
    await waitFor(() => expect(screen.queryByTestId('royal-loop-parts')).toBeNull());
    expect(loops).not.toHaveBeenCalled();
  });

  it('is not there under Reduce Motion or over any other background', async () => {
    pictures();
    render(<CosmeticBackground background={KILIM} style={StyleSheet.absoluteFill} />);
    expect(screen.queryByTestId('royal-loop')).toBeNull();
    cleanup();
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    render(<CosmeticBackground background={ROYAL} style={StyleSheet.absoluteFill} />);
    await waitFor(() => expect(screen.queryByTestId('royal-loop')).toBeNull());
  });
});
