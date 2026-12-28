// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
/** The phone's text size, 1 at its usual. */
const phone = vi.hoisted(() => ({ fontScale: 1 }));
vi.mock('react-native', async () => ({
  ...(await import('react-native-web')),
  useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: phone.fontScale }),
  PixelRatio: { get: () => 2, getFontScale: () => phone.fontScale, roundToNearestPixel: (n: number) => n },
}));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { cleanup } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { Icon } from './Icon';
import { titleCap } from './Text';
import { fontScaleCap, typography } from './tokens';

const letters = (scale: number): void => void (phone.fontScale = scale);

beforeEach(() => patchReactNativeWeb());
afterEach(() => {
  letters(1);
  cleanup();
});

describe('large letters', () => {
  it('hold a title to its cap, and leave the words under it to grow', () => {
    letters(2);
    expect(titleCap({ fontSize: typography.sizes.title }, undefined)).toBe(fontScaleCap.title);
    expect(titleCap([{ fontSize: typography.sizes.text }, null], undefined)).toBeUndefined();
    expect(titleCap({ fontSize: typography.sizes.title }, fontScaleCap.fixedBox)).toBe(fontScaleCap.fixedBox);
  });

  it('take the icon beside words with them, never past its row', () => {
    const drawn = (scale: number, grows?: boolean): number => {
      letters(scale);
      const { container } = renderWithProviders(<Icon name="lock" size={20} grows={grows} />);
      const width = Number(container.querySelector('svg')?.getAttribute('width'));
      cleanup();
      return width;
    };
    expect(drawn(1, true)).toBe(20);
    expect(drawn(1.5, true)).toBe(30);
    expect(drawn(3, true)).toBe(32);
    expect(drawn(3)).toBe(20);
  });
});
