import { describe, expect, it } from 'vitest';
import { mapOf, posesOf, sideToSide, STEPS, thereAndBack, through, type Pose, type Round } from './round';

/** Where a map takes a point. */
const taken = (pose: Pose, [x, y]: readonly [number, number]): number[] => {
  const [a, b, c, d, tx, ty] = mapOf(pose);
  return [a * x + c * y + tx, b * x + d * y + ty];
};
const near = (got: readonly number[], want: readonly number[]): void => want.forEach((value, i) => expect(got[i]).toBeCloseTo(value, 9));

describe('a round of an endless movement', () => {
  const round: Round = { ms: 1000, at: (moment) => ({ y: 10 * moment }) };

  it('is laid out from its first moment to its last', () => {
    const poses = posesOf(round);
    expect(poses).toHaveLength(STEPS + 1);
    near([poses[0]!.y!, poses[STEPS / 2]!.y!, poses[STEPS]!.y!], [0, 5, 10]);
  });

  it('goes straight from key to key, and stays at the last one', () => {
    const keys = [[0, 2], [0.5, 6], [0.5, 1], [0.75, 0]] as const;
    near([0, 0.25, 0.625, 0.75, 1].map((moment) => through(keys, moment)), [2, 4, 0.5, 0, 0]);
  });

  it('goes there and back, and from side to side, without a jolt at either end', () => {
    near([0, 0.5, 1].map(thereAndBack), [0, 1, 0]);
    near([0, 0.25, 0.5, 0.75].map(sideToSide), [0, 1, 0, -1]);
    expect(thereAndBack(0.01)).toBeLessThan(0.001);
  });
});

describe('a pose as the phone’s own map', () => {
  it('leaves a part that does nothing as it was laid out', () => {
    near(mapOf({}), [1, 0, 0, 1, 0, 0]);
  });

  it('turns to the right as the app’s own styles do, leans by its height, and grows along each side', () => {
    near(taken({ turn: 90 }, [1, 0]), [0, 1]);
    near(taken({ lean: 45 }, [0, 2]), [2, 2]);
    near(taken({ scaleX: 2, scaleY: 3 }, [1, 1]), [2, 3]);
    near(taken({ x: 4, y: -5 }, [1, 1]), [5, -4]);
  });

  it('scales first, then leans, then turns, and moves last', () => {
    const pose: Pose = { x: 7, y: -2, turn: 30, lean: 12, scaleX: 1.2, scaleY: 0.8 };
    const from = [3, 5] as const;
    const grown = taken({ scaleX: 1.2, scaleY: 0.8 }, from) as [number, number];
    const leaned = taken({ lean: 12 }, grown) as [number, number];
    const turned = taken({ turn: 30 }, leaned) as [number, number];
    near(taken(pose, from), taken({ x: 7, y: -2 }, turned));
  });
});
