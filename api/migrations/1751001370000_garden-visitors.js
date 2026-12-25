/**
 * The animals that came to a learner's garden, in the order they did (shared garden-visitors.ts). They came by the
 * garden's beauty before and come for what they like now: null is a garden whose animals were never written down, which
 * is read by its beauty once more and written with its next lesson.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.addColumn('gardens', { visitors: { type: 'jsonb', check: `jsonb_typeof(visitors) = 'array'` } });
};

exports.down = (pgm) => {
  pgm.dropColumns('gardens', ['visitors']);
};
