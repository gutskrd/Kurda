// @vitest-environment jsdom
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));

const { renderWithProviders } = await import('../reports/testing/harness');
const { Reacted } = await import('./Reacted');

afterEach(cleanup);

/** How large the number on a pile of `count` in rounds of 32 is written. */
async function written(count: number): Promise<number> {
  renderWithProviders(<Reacted count={count} latest={[{ reaction: '👍', face: null, faceId: null }]} size={32} />);
  return parseFloat((await screen.findByText(new RegExp(`\\+${count - 1}`))).style.fontSize);
}

describe('a pile of reactions', () => {
  it('writes how many more there are small enough to be read whole', async () => {
    expect(await written(6)).toBe(17);
    cleanup();
    const two = await written(46);
    expect(two).toBeLessThan(15);
    expect(two).toBeGreaterThan(12);
  });
});
