import { describe, expect, it } from 'vitest';
import { beginning, finely, keyed, mapOf, sideToSide, STEPS, stepsOf, thereAndBack, through, type Plane, type Pose, type Round } from './round';

/** Where a map takes a point. */
const taken = (pose: Pose, [x, y]: readonly [number, number], plane?: Plane): [number, number] => {
  const [a, b, c, d, tx, ty] = mapOf(pose, plane);
  return [a * x + c * y + tx, b * x + d * y + ty];
};
const near = (got: readonly number[], want: readonly number[], digits = 9): void => {
  expect(got).toHaveLength(want.length);
  want.forEach((value, i) => expect(got[i]).toBeCloseTo(value, digits));
};

describe('a round of an endless movement', () => {
  const round: Round = { ms: 1000, at: (moment) => ({ y: 10 * moment }) };

  it('is laid out from its first moment to its last', () => {
    const { times, poses } = stepsOf(round);
    expect(poses).toHaveLength(STEPS + 1);
    near([times[0]!, times[STEPS / 2]!, times[STEPS]!], [0, 0.5, 1]);
    near([poses[0]!.y!, poses[STEPS / 2]!.y!, poses[STEPS]!.y!], [0, 5, 10]);
  });

  it('starts partway in and comes back to the same place, its own end and beginning a moment apart', () => {
    const { times, poses } = stepsOf({ ...round, moments: [0, 0.5, 1] }, 0.25);
    near(times, [0, 0.25, 0.75, 0.75, 1], 4);
    near(poses.map((pose) => pose.y!), [2.5, 5, 10, 0, 2.5]);
    expect(times[3]).toBeGreaterThan(times[2]!);
  });

  it('starts on one of its own moments without going over it twice', () => {
    const { times, poses } = stepsOf({ ...round, moments: [0, 0.5, 1] }, 0.5);
    near(times, [0, 0.5, 0.5, 1], 4);
    near(poses.map((pose) => pose.y!), [5, 10, 0, 5]);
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

describe('a round told by its keys', () => {
  it('moves only what changes, and stands as its first key says', () => {
    const round = keyed(800, [{ at: 0, x: 0, y: 3, opacity: 1 }, { at: 1, x: 0, y: 7, opacity: 1 }]);
    expect(round.at(0)).toEqual({ y: 3 });
    expect(round.at(0.25)).toEqual({ y: 4 });
    expect(beginning(round)).toEqual({ transformOrigin: ['50%', '50%', 0], transform: [{ translateY: 3 }] });
  });

  it('jumps where two keys share a moment', () => {
    const { times, poses } = stepsOf(keyed(800, [{ at: 0, opacity: 1 }, { at: 0.5, opacity: 1 }, { at: 0.5, opacity: 0 }, { at: 1, opacity: 0 }]));
    near(times, [0, 0.5, 0.5, 1], 4);
    expect(times[2]).toBeGreaterThan(times[1]!);
    near(poses.map((pose) => pose.opacity!), [1, 1, 0, 0]);
  });

  it('eases its way from key to key, and stays still where nothing changes', () => {
    const round = keyed(800, [{ at: 0, y: 0 }, { at: 0.6, y: 6 }, { at: 1, y: 6 }], { ease: (share) => share * share });
    near(round.moments!, [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 1]);
    near(round.moments!.map((moment) => round.at(moment).y!), [0, 1, 4, 9, 16, 25, 36, 36].map((share) => share / 6));
  });

  it('holds its first key before it and its last one after it', () => {
    const { times, poses } = stepsOf(keyed(800, [{ at: 0.2, y: 2 }, { at: 0.8, y: 4 }]));
    near(times, [0, 0.2, 0.8, 1]);
    near(poses.map((pose) => pose.y!), [2, 2, 4, 4]);
  });

  it('gets moments in between for a phone that goes from map to map, so that a whole turn is one', () => {
    const turning = keyed(800, [{ at: 0, turn: 0 }, { at: 0.5001, turn: 180 }, { at: 1, turn: 360 }]);
    const { times, poses } = stepsOf(finely(turning));
    expect(times).toHaveLength(STEPS + 2);
    expect([...times].sort((one, other) => one - other)).toEqual(times);
    expect(Math.max(...poses.slice(1).map((pose, i) => pose.turn! - poses[i]!.turn!))).toBeLessThan(8);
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
    const grown = taken({ scaleX: 1.2, scaleY: 0.8 }, from);
    const leaned = taken({ lean: 12 }, grown);
    const turned = taken({ turn: 30 }, leaned);
    near(taken(pose, from), taken({ x: 7, y: -2 }, turned));
  });

  it('turns within a tipped plane as a disc seen from the side does', () => {
    near(taken({ turn: 90 }, [2, 0], { tilt: 0, squash: 0.5 }), [0, 1]);
    near(taken({ turn: 180 }, [2, 1], { tilt: 20, squash: 0.5 }), [-2, -1]);
    near(taken({ turn: 360, x: 1 }, [2, 1], { tilt: 20, squash: 0.5 }), [3, 1]);
  });
});
