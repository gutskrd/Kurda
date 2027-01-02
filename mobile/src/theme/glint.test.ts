import { describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
import { glintRounds, shineRound } from './glint';
import { stepsOf } from './round';

describe('a glint', () => {
  it('shows its still frames one after another, and nothing while it waits and rests', () => {
    const rounds = glintRounds(3, { waitMs: 1000, stepMs: 100, restMs: 2500 });
    const shownAt = (ms: number): number[] => rounds.map((round) => round.at(ms / round.ms).opacity!);
    expect(rounds.map((round) => round.ms)).toEqual([4000, 4000, 4000]);
    expect(shownAt(900)).toEqual([0, 0, 0]);
    expect(shownAt(1100).map((light) => light > 0.99)).toEqual([true, false, false]);
    expect(shownAt(1300).map((light) => light > 0.99)).toEqual([false, false, true]);
    expect(shownAt(1600)).toEqual([0, 0, 0]);
  });

  it('crosses a thing as a band of light, unseen at either side of it', () => {
    const round = shineRound({ waitMs: 1000, crossMs: 1000, from: -50, to: 150, strength: 0.4 });
    const { times, poses } = stepsOf(round);
    expect([times[0], times[times.length - 1]]).toEqual([0, 1]);
    expect(poses[0]).toMatchObject({ x: -50, opacity: 0 });
    expect(poses[poses.length - 1]).toMatchObject({ x: 150, opacity: 0 });
    expect(round.at(0.4)).toMatchObject({ x: -50, opacity: 0 });
    expect(round.at(0.75).x).toBeCloseTo(50);
    expect(round.at(0.75).opacity).toBeCloseTo(0.4);
  });
});
