// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
vi.mock('./Bubble', () => ({ Bubble: () => null }));
vi.mock('./Emphasis', () => ({ useSerif: () => false }));
import { cleanup, screen } from '@testing-library/react';
import { GOAL_OPTIONS } from '@kurda/shared';
import { onHaptic } from '../feedback/haptics';
import { renderWithProviders } from '../reports/testing/harness';
import { drag } from '../testing/finger';
import { GoalDeck } from './SkyParts';

afterEach(cleanup);

/** From one card to the next. */
const STEP = 168;

describe('the daily goal’s cards', () => {
  it('has the first goal chosen before anything is touched', () => {
    const chosen = vi.fn();
    renderWithProviders(<GoalDeck value={null} onChange={chosen} />);
    expect(chosen).toHaveBeenCalledWith(GOAL_OPTIONS[0]);
  });

  it('follows a finger, ticks at each card and keeps the one it settles on', async () => {
    const chosen = vi.fn();
    const felt: string[] = [];
    const stop = onHaptic((event) => void felt.push(event));
    renderWithProviders(<GoalDeck value={GOAL_OPTIONS[0]!} onChange={chosen} />);
    const deck = screen.getByTestId('goal-deck').firstElementChild!;
    await drag(deck, [-STEP * 2, 0], { pace: 40 });
    expect(chosen.mock.calls).toEqual([[GOAL_OPTIONS[2]]]);
    expect(felt.filter((event) => event === 'select')).toHaveLength(2);
    stop();
  });

  it('gives a little past the last card and comes back to it', async () => {
    const chosen = vi.fn();
    renderWithProviders(<GoalDeck value={GOAL_OPTIONS[3]!} onChange={chosen} />);
    await drag(screen.getByTestId('goal-deck').firstElementChild!, [-300, 0]);
    expect(chosen).toHaveBeenLastCalledWith(GOAL_OPTIONS[3]);
  });
});
