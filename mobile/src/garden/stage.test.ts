import { describe, expect, it } from 'vitest';
import { GARDEN_PLACES_LAID, LANDING_ORDER, gardenCamera, isOpen, squareCorners, type GardenLevel } from '@kurda/shared';
import { layStage } from './stage';

/*
 * Where the hill lies on its page, over phones from the smallest to a tablet: the land, what grows on it and the places
 * on the meadow keep clear of what floats over the page, and a square stays in sight over the tray it is chosen from.
 */

const HEAD = 148;
const FOOT = 246;
const PHONES: ReadonlyArray<readonly [number, number]> = [
  [393, 852],
  [430, 932],
  [390, 844],
  [360, 740],
];
const LEVELS: readonly GardenLevel[] = [1, 2, 3];

/** Where a height of the painting is on the page. */
const onPage = (y: number, level: GardenLevel, stage: { side: number; top: number }): number => {
  const view = gardenCamera(level);
  return stage.top + ((y - view.top) * stage.side) / view.width;
};
const corners = (level: GardenLevel): number[] => LANDING_ORDER.filter(([u, v]) => isOpen(u, v, level)).flatMap(([u, v]) => squareCorners(u, v).map(([, y]) => y));

describe('the garden on its page', () => {
  it('stands as wide as a phone, with its land under the header and its meadow over the buttons', () => {
    for (const [width, height] of PHONES) {
      for (const level of LEVELS) {
        const stage = layStage({ width, height, head: HEAD, foot: FOOT, tray: null, level });
        expect(stage.side).toBeCloseTo(width);
        expect(onPage(Math.min(...corners(level)), level, stage)).toBeGreaterThan(HEAD);
        const meadow = Math.max(...GARDEN_PLACES_LAID.map((p) => p.box.top + p.box.height));
        expect(onPage(meadow, level, stage)).toBeLessThan(height - FOOT + 60);
      }
    }
  });

  it('keeps every open square over a tray, and slides no further than the tray asks', () => {
    for (const [width, height] of [...PHONES, [375, 667], [320, 568]] as const) {
      for (const level of LEVELS) {
        const rest = layStage({ width, height, head: HEAD, foot: FOOT, tray: null, level });
        const low = layStage({ width, height, head: HEAD, foot: FOOT, tray: 120, level });
        const high = layStage({ width, height, head: HEAD, foot: FOOT, tray: 260, level });
        expect(onPage(Math.max(...corners(level)), level, high)).toBeLessThanOrEqual(height - 260);
        expect(low.top).toBeLessThanOrEqual(rest.top + 0.001);
        if (low.side === high.side) expect(high.top).toBeLessThanOrEqual(low.top);
      }
    }
  });

  it('never grows past the page nor shrinks to nothing', () => {
    for (const [width, height] of [
      [320, 480],
      [820, 1180],
      [1366, 1024],
    ] as const) {
      const { side } = layStage({ width, height, head: HEAD, foot: FOOT, tray: 300, level: 1 });
      expect(side).toBeLessThanOrEqual(width + 0.001);
      expect(side).toBeGreaterThanOrEqual(200);
    }
  });
});
