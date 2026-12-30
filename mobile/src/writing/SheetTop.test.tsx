// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-notifications', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
import { cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { SheetTop } from './SheetTop';

afterEach(cleanup);

/** The ends of the path that paints the screen's colour round the curve, across and up. */
function painted(): { left: number; right: number; top: number } {
  const d = screen.getByTestId('writing-sheet-top').querySelector('path')?.getAttribute('d') ?? '';
  const [, left, top, right] = /^M(-?[\d.]+) (-?[\d.]+)H(-?[\d.]+)V/.exec(d)?.map(Number) ?? [];
  return { left: left!, right: right!, top: top! };
}

describe('the curved top of a sheet', () => {
  it.each([360, 372.95, 411.43])('paints the screen’s colour past the edge of a sheet %s points wide, so no hair of paper stands beside the curve', (width) => {
    renderWithProviders(<SheetTop width={width} tall={520} edge="#cccccc" />);
    const { left, right, top } = painted();
    expect(left).toBeLessThanOrEqual(-1);
    expect(top).toBeLessThanOrEqual(-1);
    expect(right).toBeGreaterThanOrEqual(width + 1);
  });

  it('ends with a sheet shorter than the curve, so no line of it hangs under the paper', () => {
    renderWithProviders(<SheetTop width={402} tall={90} edge="#cccccc" deep />);
    const { top, height, overflowY } = getComputedStyle(screen.getByTestId('writing-sheet-top'));
    expect(Number.parseFloat(top) + Number.parseFloat(height)).toBe(90);
    expect(overflowY).toBe('hidden');
  });
});
