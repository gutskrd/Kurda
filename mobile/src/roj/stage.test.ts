import { describe, expect, it } from 'vitest';
import { stageFor, stepped, tapStep } from './stage';

describe('where a Roj stands', () => {
  it('fills the width of a tall phone, with room for an answer under it', () => {
    const s = stageFor({ width: 390, height: 844 }, 47);
    expect(s.width).toBe(390);
    expect(s.height).toBeCloseTo(693.4, 1);
    expect(s.below).toBeGreaterThan(80);
    expect(s.scale).toBeCloseTo(0.39);
  });

  it('keeps its whole height on a short one', () => {
    const s = stageFor({ width: 375, height: 667 }, 20);
    expect(s.height).toBeLessThanOrEqual(647);
    expect(s.left).toBeGreaterThan(0);
  });
});

describe('what comes next', () => {
  const days = [{ items: [1, 2] }, { items: [3] }] as never;
  const first = () => 0;

  it('goes through a person’s day, then to the next person, then is over', () => {
    expect(stepped(days, { day: 0, item: 0 }, 1, first)).toEqual({ day: 0, item: 1 });
    expect(stepped(days, { day: 0, item: 1 }, 1, first)).toEqual({ day: 1, item: 0 });
    expect(stepped(days, { day: 1, item: 0 }, 1, first)).toBeNull();
  });

  it('goes back the same way, and stays at the very first', () => {
    expect(stepped(days, { day: 1, item: 0 }, -1, () => 1)).toEqual({ day: 0, item: 1 });
    expect(stepped(days, { day: 0, item: 0 }, -1, first)).toEqual({ day: 0, item: 0 });
  });

  it('goes back from the side where reading starts', () => {
    expect(tapStep(40, 390, false)).toBe(-1);
    expect(tapStep(200, 390, false)).toBe(1);
    expect(tapStep(350, 390, true)).toBe(-1);
    expect(tapStep(40, 390, true)).toBe(1);
  });
});
