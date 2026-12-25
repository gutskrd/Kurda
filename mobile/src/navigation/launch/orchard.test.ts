import { describe, expect, it, vi } from 'vitest';

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));

import { BOUGH_LEAVES } from '@kurda/shared';
import { ACTOR, ORCHARD, orchardOf, orchardTracks, pose, type Orchard } from './orchard';
import type { Track } from './track';

/*
 * The opening's scene, worked out without a screen: it fits every phone, he bites the apple at one moment, and everything
 * has come to rest as it ends.
 */

const PHONES: [string, number, number][] = [
  ['a small phone', 320, 568],
  ['a phone with a home button', 375, 667],
  ['a long phone', 393, 852],
  ['a wide page', 600, 960],
];
const at = (track: Track, t: number): number => {
  const i = track.inputRange.findIndex((from) => from >= t);
  if (i < 0) return track.outputRange.at(-1)!;
  if (i === 0) return track.outputRange[0]!;
  const [a, b] = [track.inputRange[i - 1]!, track.inputRange[i]!];
  return track.outputRange[i - 1]! + ((t - a) / (b - a)) * (track.outputRange[i]! - track.outputRange[i - 1]!);
};
const everyTrack = (page: Orchard): Track[] => {
  const o = orchardTracks(page);
  return [
    o.splash, o.tile.scale, o.tile.deer.x, o.tile.deer.y, o.him.x, o.him.y, o.him.lean, o.him.stretch, o.bough.x, o.bough.turn, o.twig, o.whole, o.bitten, o.name.y, o.name.seen,
    ...o.leaves,
    ...o.crumbs.flatMap((c) => [c.x, c.y, c.turn, c.seen]),
    ...o.falling.flatMap((l) => [l.x, l.y, l.turn, l.flip, l.seen]),
  ];
};

describe.each(PHONES)('the opening on %s', (_name, width, height) => {
  const page = orchardOf(width, height, 129);

  it('stands whole on the page, the name and the line under it included', () => {
    expect(page.top).toBeGreaterThan(0);
    expect(page.line + page.size * 0.26 + 22).toBeLessThan(height);
  });

  it('runs on tracks a native interpolation takes: times that only go up, and a number at each', () => {
    for (const { inputRange, outputRange } of everyTrack(page)) {
      expect(inputRange.length).toBe(outputRange.length);
      expect(inputRange.every((t, i) => i === 0 || t > inputRange[i - 1]!)).toBe(true);
      expect(outputRange.every(Number.isFinite)).toBe(true);
    }
  });

  it('shows one apple at a time, bitten from the bite on, and the name from then', () => {
    const o = orchardTracks(page);
    expect([at(o.whole, ORCHARD.bite - 20), at(o.bitten, ORCHARD.bite - 20), at(o.name.seen, ORCHARD.bite)]).toEqual([1, 0, 0]);
    expect([at(o.whole, ORCHARD.bite), at(o.bitten, ORCHARD.bite)]).toEqual([0, 1]);
    expect(at(o.name.seen, ORCHARD.told)).toBe(1);
  });
});

describe('Hevalo in the opening', () => {
  it('is off the page until he peeks, and leans at the apple when his teeth close on it', () => {
    expect(ACTOR.x + pose(ORCHARD.peek).x).toBeLessThan(-70);
    const biting = pose(ORCHARD.bite);
    expect(Math.abs(biting.x)).toBeLessThan(3);
    expect(Math.abs(biting.lean - ACTOR.lean)).toBeLessThan(6);
  });

  it('has come to rest when the scene ends', () => {
    const before = pose(ORCHARD.end - 60);
    const end = pose(ORCHARD.end);
    for (const k of ['x', 'y', 'lean', 'stretch'] as const) expect(Math.abs(end[k] - before[k])).toBeLessThan(0.2);
  });

  it('has stems with a leaf each on the bough', () => {
    expect(orchardTracks(orchardOf(393, 852, 129)).leaves).toHaveLength(BOUGH_LEAVES.length);
  });
});
