// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { GardenPurse, type Flight, type Reward } from './GardenPurse';

/* The purse over the garden with motion on: a chip counts up to what is held, and one held for a reward in the air is let go. */

patchReactNativeWeb({ reduceMotion: false });
afterEach(cleanup);

const NONE: Record<Reward, number | null> = { gem: null, water: null };
const number = (n: number): string => String(n);

describe('the purse over the garden', () => {
  it('counts a chip up to what is held, saying the new amount to a screen reader at once', async () => {
    const { rerender } = renderWithProviders(<GardenPurse water={4} gems={10} zer={null} held={NONE} number={number} flights={[]} onLanded={() => undefined} />);
    const purse = screen.getByTestId('garden-purse');
    expect(within(purse).getByLabelText('Gems: 10').textContent).toBe('10');
    rerender(<GardenPurse water={4} gems={15} zer={null} held={NONE} number={number} flights={[]} onLanded={() => undefined} />);
    const gems = within(purse).getByLabelText('Gems: 15');
    await waitFor(() => expect(gems.textContent).toBe('15'));
    // Spent, it shows the smaller amount at once.
    rerender(<GardenPurse water={4} gems={5} zer={null} held={NONE} number={number} flights={[]} onLanded={() => undefined} />);
    expect(within(purse).getByLabelText('Gems: 5').textContent).toBe('5');
  });

  it('keeps a chip at what it showed while its reward is held, and lets a flight with nowhere to land go at once', async () => {
    const landed: Flight[] = [];
    const flight: Flight = { key: 1, kind: 'gem', count: 4, from: { x: 120, y: 200 } };
    renderWithProviders(<GardenPurse water={4} gems={15} zer={null} held={{ gem: 10, water: null }} number={number} flights={[flight]} onLanded={(f) => landed.push(f)} />);
    expect(within(screen.getByTestId('garden-purse')).getByLabelText('Gems: 15').textContent).toBe('10');
    // Its chip was never laid out here, so nothing flies and the chip is not kept waiting.
    await waitFor(() => expect(landed).toEqual([flight]));
    expect(screen.queryByTestId('garden-flier-gem')).toBeNull();
  });
});
