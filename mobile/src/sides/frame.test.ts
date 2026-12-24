import { describe, expect, it } from 'vitest';
import { ROJ_CORNERS } from '@kurda/shared';
import { awayFrom, cornerBeside, cornerNear, coverBox, insideCover, isUnder, sidesFrame, smallBox } from './frame';

const small = { width: 110, height: 146, radius: 18, edge: 3 };
const frameOf = (width: number, height: number): ReturnType<typeof sidesFrame> =>
  sidesFrame({
    width,
    height,
    small,
    spots: { 'top-left': { x: 16, y: 120 }, 'top-right': { x: width - 126, y: 120 }, 'bottom-left': { x: 16, y: height - 300 }, 'bottom-right': { x: width - 126, y: height - 300 } },
  });

describe('two sides in one frame', () => {
  it('covers a tall frame, a wide one and a square one when the small side has grown, its edge outside', () => {
    for (const frame of [frameOf(393, 852), frameOf(900, 620), frameOf(361, 361)]) {
      const box = coverBox(frame);
      expect(box.width - 2 * box.borderWidth).toBeGreaterThanOrEqual(frame.width - 0.01);
      expect(box.height - 2 * box.borderWidth).toBeGreaterThanOrEqual(frame.height - 0.01);
      // What is drawn at the frame's own size stands exactly on it.
      const inside = insideCover(frame);
      expect(box.left + box.borderWidth + inside.left).toBeCloseTo(0);
      expect(box.top + box.borderWidth + inside.top).toBeCloseTo(0);
      expect(inside).toMatchObject({ width: frame.width, height: frame.height });
    }
  });

  it('shrinks the large one onto the small one’s place, and leaves it be once it has grown', () => {
    const frame = frameOf(393, 852);
    const [x, y, size] = awayFrom(16, 120, 0, frame);
    const box = coverBox(frame);
    // The middle of the shrunk frame is the middle of the small one, and its size is the small one's.
    expect(box.left + box.width / 2 + x.translateX).toBeCloseTo(16 + small.width / 2);
    expect(box.top + box.height / 2 + y.translateY).toBeCloseTo(120 + small.height / 2);
    expect(box.width * size.scale).toBeCloseTo(smallBox(frame).width);
    const [toX, toY, full] = awayFrom(16, 120, 1, frame);
    expect(toX.translateX).toBeCloseTo(0);
    expect(toY.translateY).toBeCloseTo(0);
    expect(full.scale).toBe(1);
  });

  it('lands in the corner it was let go nearest that is not shut', () => {
    const frame = frameOf(393, 852);
    for (const corner of ROJ_CORNERS) {
      const middle = { x: frame.spots[corner].x + small.width / 2, y: frame.spots[corner].y + small.height / 2 };
      expect(cornerNear(middle, frame)).toBe(corner);
      expect(cornerNear(middle, frame, [corner])).not.toBe(corner);
    }
  });

  it('steps from corner to corner, and stays at the edge', () => {
    expect(cornerBeside('top-left', 'right')).toBe('top-right');
    expect(cornerBeside('top-right', 'down')).toBe('bottom-right');
    expect(cornerBeside('top-left', 'up')).toBe('top-left');
    expect(cornerBeside('top-left', 'left')).toBe('top-left');
  });

  it('knows whether what is beside the small one stands under it', () => {
    expect(isUnder('top-right')).toBe(true);
    expect(isUnder('bottom-left')).toBe(false);
    expect(isUnder(null)).toBe(true);
  });
});
