// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ fontScale: 1 }));
vi.mock('react-native', async () => ({
  ...(await import('react-native-web')),
  useWindowDimensions: () => ({ width: 390, height: 844, scale: 2, fontScale: phone.fontScale }),
}));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
import { renderWithProviders } from '../reports/testing/harness';
import { CountDisc } from './CountDisc';
import { fontScaleCap } from './tokens';

afterEach(() => {
  phone.fontScale = 1;
  localStorage.clear();
  cleanup();
});

const shown = (count: number, most?: number): HTMLElement => {
  renderWithProviders(<CountDisc count={count} most={most} testID="disc" />);
  return screen.getByTestId('disc');
};

describe('the disc that says how many wait', () => {
  it('grows with its number, as far as the number does', () => {
    const height = (fontScale: number): number => {
      phone.fontScale = fontScale;
      const tall = parseFloat(getComputedStyle(shown(2)).height);
      cleanup();
      return tall;
    };
    expect([height(1), height(0.85)]).toEqual([20, 20]);
    expect([height(1.1), height(2)]).toEqual([22, Math.round(20 * fontScaleCap.fixedBox)]);
  });

  it('says no more than it has room for, in the reader’s digits', async () => {
    expect(shown(100).textContent).toBe('99+');
    cleanup();
    expect(shown(10, 9).textContent).toBe('9+');
    cleanup();
    localStorage.setItem('kurda_locale_v1', 'ckb');
    shown(12);
    expect(await screen.findByText('١٢')).toBeTruthy();
  });
});
