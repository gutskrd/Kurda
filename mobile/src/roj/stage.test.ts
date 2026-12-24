import { describe, expect, it } from 'vitest';
import { ROJ_CORNERS, ROJ_H, ROJ_W } from '@kurda/shared';
import { SMALL, cornerAt, cornerBeside, smallAt, stageFor, stepped, tapStep } from './stage';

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

describe('a Rûbirû’s small picture', () => {
  it('stands inside the frame in all four corners, and lands in the one it was let go nearest', () => {
    for (const corner of ROJ_CORNERS) {
      const { x, y } = smallAt(corner);
      expect(x).toBeGreaterThan(0);
      expect(x + SMALL.width).toBeLessThan(ROJ_W);
      expect(y).toBeGreaterThan(0);
      expect(y + SMALL.height).toBeLessThan(ROJ_H);
      expect(cornerAt({ x: x + SMALL.width / 2, y: y + SMALL.height / 2 })).toBe(corner);
      expect(cornerAt({ x: x + SMALL.width / 2, y: y + SMALL.height / 2 }, [corner])).not.toBe(corner);
    }
  });

  it('steps from corner to corner, and stays at the edge', () => {
    expect(cornerBeside('top-left', 'right')).toBe('top-right');
    expect(cornerBeside('top-right', 'down')).toBe('bottom-right');
    expect(cornerBeside('top-left', 'up')).toBe('top-left');
    expect(cornerBeside('top-left', 'left')).toBe('top-left');
  });
});
