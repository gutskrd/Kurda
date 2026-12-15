/**
 * Which Kurdish the learner asked for when they built their road (shared/src/road-plan.ts): Kurmancî, Soranî or not sure.
 * Roads sealed before the question was asked have none. It is kept with the road, so it is in the data export and
 * wiped with it, and it is how Soranî learners can be told when Soranî lessons arrive.
 */

export const up = (pgm) => {
  pgm.addColumns('users', {
    road_dialect: { type: 'text', check: `road_dialect IN ('kmr', 'ckb', 'unsure')` },
  });
  pgm.addConstraint('users', 'users_road_dialect_sealed', { check: 'road_dialect IS NULL OR road_sealed_at IS NOT NULL' });
};

export const down = (pgm) => {
  pgm.dropConstraint('users', 'users_road_dialect_sealed');
  pgm.dropColumns('users', ['road_dialect']);
};
