import { describe, expect, it } from 'vitest';
import { carried, rested, settledTurn, shortWay, takenAt, type Fingers, type Limits, type Pose } from './holding';

const LIMITS: Limits = { x: [0, 1000], y: [0, 1400], size: [80, 320], turn: [-45, 45] };
const FREE: Limits = { ...LIMITS, turn: null };
const STILL: Fingers = { x: 0, y: 0, scale: 1, turn: 0 };
const POSE: Pose = { x: 500, y: 700, size: 200, turn: 0 };

/** Where a point of the thing, told from its middle at its first size and upright, is seen. */
const pointOf = (pose: Pose, point: { x: number; y: number }): { x: number; y: number } => {
  const k = pose.size / POSE.size;
  const a = (pose.turn * Math.PI) / 180;
  return { x: pose.x + k * (point.x * Math.cos(a) - point.y * Math.sin(a)), y: pose.y + k * (point.x * Math.sin(a) + point.y * Math.cos(a)) };
};

describe('a thing held by fingers', () => {
  it('goes with one finger, and nowhere else', () => {
    const grip = takenAt(POSE, LIMITS, STILL, 530, 690);
    expect(carried(grip, { ...STILL, x: 40, y: -25 }, LIMITS).seen).toEqual({ ...POSE, x: 540, y: 675 });
  });

  it('keeps the point between two fingers between them, also when it is as large and as far round as it goes', () => {
    const grip = takenAt(POSE, LIMITS, STILL, 540, 670);
    for (const by of [
      { x: 30, y: 12, scale: 1.4, turn: 20 },
      { x: -60, y: 80, scale: 5, turn: 130 },
    ]) {
      const { seen } = carried(grip, by, LIMITS);
      const point = pointOf(seen, { x: 40, y: -30 });
      expect(point.x).toBeCloseTo(540 + by.x);
      expect(point.y).toBeCloseTo(670 + by.y);
    }
  });

  it('goes on from where it is when a finger comes or goes', () => {
    const by = { x: 20, y: 0, scale: 1.3, turn: 10 };
    const first = takenAt(POSE, LIMITS, STILL, 560, 700);
    const then = { ...carried(first, by, LIMITS), by, x: 610, y: 720 };
    expect(carried(then, by, LIMITS).seen).toEqual(carried(first, by, LIMITS).seen);
    expect(carried(then, { ...by, x: 25 }, LIMITS).seen.x).toBeCloseTo(carried(first, by, LIMITS).seen.x + 5);
  });

  it('gives past each limit, less and less, and rests inside it', () => {
    const grip = takenAt(POSE, LIMITS, STILL, 500, 700);
    const { seen } = carried(grip, { x: 800, y: 0, scale: 3, turn: 80 }, LIMITS);
    expect(seen.x).toBeGreaterThan(1000);
    expect(seen.x).toBeLessThan(1300);
    expect(seen.size).toBeGreaterThan(320);
    expect(seen.size).toBeLessThan(600);
    expect(seen.turn).toBeGreaterThan(45);
    expect(seen.turn).toBeLessThan(80);
    expect(rested(seen, LIMITS)).toEqual({ x: 1000, y: 700, size: 320, turn: 45 });
  });

  it('does not jump when it is caught on its way back from past a limit', () => {
    const out = { x: 1120, y: -40, size: 60, turn: -51 };
    const { seen } = carried(takenAt(out, LIMITS, STILL, 900, 0), STILL, LIMITS);
    for (const part of ['x', 'y', 'size', 'turn'] as const) expect(seen[part]).toBeCloseTo(out[part]);
  });

  it('has no give in what it has no room for', () => {
    const word: Limits = { ...LIMITS, size: [1, 1], turn: [0, 0] };
    const grip = takenAt({ x: 300, y: 300, size: 1, turn: 0 }, word, STILL, 300, 300);
    expect(carried(grip, { x: 0, y: 0, scale: 3, turn: 70 }, word).seen).toEqual({ x: 300, y: 300, size: 1, turn: 0 });
  });

  it('straightens what is nearly straight and takes the short way round', () => {
    expect(settledTurn(3)).toBe(0);
    expect(settledTurn(-94)).toBe(-90);
    expect(settledTurn(20)).toBe(20);
    expect(settledTurn(350)).toBe(-10);
    const grip = takenAt({ ...POSE, turn: 80 }, FREE, STILL, 500, 700);
    expect([4, 8, 14, 30].map((turn) => carried(grip, { ...STILL, turn }, FREE).seen.turn)).toEqual([84, 90, 90, 110]);
    expect(shortWay(-170, 175)).toBe(190);
    expect(shortWay(20, 35)).toBe(20);
  });
});
