/**
 * When in their day the learner plans to learn (shared/src/road-plan.ts): after breakfast, after school or work, after
 * dinner or before bed. It is kept with the road, so it is in the data export and wiped with it, and the daily reminder
 * comes at its hour until the learner's own usual hour is known.
 */

export const up = (pgm) => {
  pgm.addColumns('users', {
    road_when: { type: 'text', check: `road_when IN ('breakfast', 'afternoon', 'dinner', 'bed')` },
  });
  pgm.addConstraint('users', 'users_road_when_sealed', { check: 'road_when IS NULL OR road_sealed_at IS NOT NULL' });
};

export const down = (pgm) => {
  pgm.dropConstraint('users', 'users_road_when_sealed');
  pgm.dropColumns('users', ['road_when']);
};
