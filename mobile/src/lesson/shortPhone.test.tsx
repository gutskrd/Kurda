// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, renderHook } from '@testing-library/react';

const window = { height: 0 };
const insets = { top: 0, bottom: 0, left: 0, right: 0 };
vi.mock('react-native', () => ({ useWindowDimensions: () => ({ width: 390, height: window.height, scale: 2, fontScale: 1 }) }));
vi.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => insets }));

const { useShortPhone } = await import('./shortPhone');

describe('a short phone', () => {
  afterEach(cleanup);
  const short = (height: number, top: number, bottom: number): boolean => {
    Object.assign(window, { height });
    Object.assign(insets, { top, bottom });
    return renderHook(() => useShortPhone()).result.current;
  };

  it('is one with little room between the status bar and the home indicator', () => {
    expect(short(640, 24, 24)).toBe(true);
    expect(short(667, 20, 0)).toBe(true);
    expect(short(812, 50, 34)).toBe(false);
    expect(short(852, 59, 34)).toBe(false);
  });

  it('is not a window that is not measured yet', () => {
    expect(short(0, 0, 0)).toBe(false);
  });
});
