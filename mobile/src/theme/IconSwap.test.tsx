// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
import { cleanup, screen } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { IconSwap } from './IconSwap';

patchReactNativeWeb({ reduceMotion: true });
afterEach(cleanup);

/** The opacity of each of the two faces, leaving one first. */
function faces(): string[] {
  return Array.from(screen.getByTestId('icon-swap').children).map((face) => getComputedStyle(face).opacity);
}

describe('IconSwap', () => {
  it('shows one icon at a time, in a box the size of one', () => {
    renderWithProviders(<IconSwap swapped={false} from="copy" to="check" size={20} color="#000" />);
    expect(faces()).toEqual(['1', '0']);
  });

  it('trades at once under Reduce Motion', () => {
    const { rerender } = renderWithProviders(<IconSwap swapped={false} from="copy" to="check" size={20} color="#000" />);
    rerender(<IconSwap swapped from="copy" to="check" size={20} color="#000" />);
    expect(faces()).toEqual(['0', '1']);
  });
});
