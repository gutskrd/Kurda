// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, screen } from '@testing-library/react';
import { Animated } from 'react-native';
import { LETTER_PLAY, LETTER_PLAY_BESIDE, LETTER_VIEW_LEAVE, LETTER_VIEW_SEND, PIGEON_FLIGHT, letterPlayShadow, letterPlayShows, type LetterWindowScene } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { STOOD_MS } from '../theme/useStood';
import { LetterWindow, brushOf } from './LetterWindow';

const IDLE = { poses: letterPlayShows(LETTER_PLAY.idle).length, shapes: letterPlayShadow(LETTER_PLAY.idle).shapes.length };
const home: LetterWindowScene = { own: { kind: 'home', bird: 2 }, visitor: { kind: 'none' }, sky: [] };

const drawings = (): number => screen.getByTestId('letter-pigeon-home').querySelectorAll('svg').length;
/** The rounds of an idle pigeon that were begun; clouds and leaves go through longer or shorter ones. */
const begun = (timing: { mock: { calls: unknown[][] } }): number => timing.mock.calls.filter(([, how]) => (how as { duration: number }).duration === LETTER_PLAY.idle.ms).length;

beforeEach(() => {
  // By day, when it is awake.
  vi.useFakeTimers({ now: new Date(2026, 5, 1, 12) });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a pigeon at the window', () => {
  it('wears its brushwork in every pose it takes, also while it blinks', () => {
    const { idle, turn, after } = LETTER_PLAY;
    const plays = [idle, turn, after, LETTER_VIEW_SEND, ...Object.values(LETTER_PLAY_BESIDE), ...Object.values(LETTER_VIEW_LEAVE)];
    const poses = plays.flatMap((play) => letterPlayShows(play).map(({ pose, letter }) => ({ pose, letter })));
    const bare = [...poses, { pose: 'sleep' as const, letter: false }, ...PIGEON_FLIGHT.map((pose) => ({ pose, letter: true }))].filter(({ pose, letter }) => !brushOf(pose, letter));
    expect(bare).toEqual([]);
    expect(poses.some(({ pose }) => pose === 'blink')).toBe(true);
  });

  it('stands there with one picture, gets the others one by one, and moves once all are there', async () => {
    patchReactNativeWeb({ reduceMotion: false });
    const timing = vi.spyOn(Animated, 'timing');
    renderWithProviders(<LetterWindow scene={home} size={390} height={360} />);
    await act(async () => void vi.advanceTimersByTime(STOOD_MS - 50));
    expect(drawings()).toBe(2);
    for (let i = 0; i < 3; i++) await act(async () => void vi.advanceTimersByTime(80));
    expect(drawings()).toBeGreaterThan(2);
    expect(drawings()).toBeLessThan(IDLE.poses + IDLE.shapes);
    expect(begun(timing)).toBe(0);
    for (let i = 0; i < IDLE.poses; i++) await act(async () => void vi.advanceTimersByTime(80));
    expect(drawings()).toBe(IDLE.poses + IDLE.shapes);
    // Every picture and shape begins its round in the same moment, and so do the pigeon and its shadow as a whole.
    expect(begun(timing)).toBe(IDLE.poses + IDLE.shapes + 2);
  });

  it('keeps to its one picture under Reduce Motion', async () => {
    patchReactNativeWeb({ reduceMotion: true });
    renderWithProviders(<LetterWindow scene={home} size={390} height={360} />);
    for (let i = 0; i < 30; i++) await act(async () => void vi.advanceTimersByTime(100));
    expect(drawings()).toBe(2);
  });
});
