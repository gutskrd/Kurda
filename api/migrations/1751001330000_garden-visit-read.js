/**
 * When the owner of a garden read one friend's visit. `gardens.seen_visits_at` marks every visit read at once; this marks
 * one friend's, so visiting that friend back leaves the other visitors to be read (api/src/garden/service.ts).
 */
export const shorthands = undefined;

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const up = (pgm) => {
  pgm.addColumns('garden_visits', { seen_at: { type: 'timestamptz' } });
};

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const down = (pgm) => {
  pgm.dropColumns('garden_visits', ['seen_at']);
};
