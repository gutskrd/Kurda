/**
 * What Hevalo asks for in a learner's garden (shared garden-asks.ts): the asks that wait, the stones laid for him, and
 * what the clay oven and the water mill are making and have ready. One document on the garden's row, since it is always
 * read and written whole, under that row's lock.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.addColumn('gardens', { asking: { type: 'jsonb', notNull: true, default: '{}', check: `jsonb_typeof(asking) = 'object'` } });
};

exports.down = (pgm) => {
  pgm.dropColumns('gardens', ['asking']);
};
