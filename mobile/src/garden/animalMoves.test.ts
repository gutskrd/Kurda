import { describe, expect, it } from 'vitest';
import { GARDEN_VISITORS } from '@kurda/shared';
import { ALONE_MS, ANIMAL_MOVES } from './animalMoves';

/* The animals’ small moves: each starts and ends as the animal stands, so none jumps, and stays a small move. */

describe('an animal’s move', () => {
  it('begins and ends standing still, and moves in between', () => {
    for (const kind of GARDEN_VISITORS) {
      const { poses } = ANIMAL_MOVES[kind];
      for (const end of [poses[0]!, poses.at(-1)!]) {
        expect(end.x, kind).toBeCloseTo(0, 3);
        expect(end.y, kind).toBeCloseTo(0, 3);
        expect(end.turn, kind).toBeCloseTo(0, 3);
        expect(end.tall, kind).toBeCloseTo(1, 3);
      }
      expect(poses.some((p) => Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.turn) / 45 + Math.abs(p.tall - 1) > 0.05), kind).toBe(true);
    }
  });

  it('never goes below the grass, nor far from its square, and is over long before the next', () => {
    for (const kind of GARDEN_VISITORS) {
      const { ms, poses } = ANIMAL_MOVES[kind];
      for (const p of poses) {
        expect(p.y, kind).toBeLessThan(0.02);
        expect(Math.hypot(p.x, p.y), kind).toBeLessThan(0.3);
        expect(Math.abs(p.turn), kind).toBeLessThan(15);
      }
      expect(ms, kind).toBeLessThan(ALONE_MS.least / 3);
    }
  });
});
