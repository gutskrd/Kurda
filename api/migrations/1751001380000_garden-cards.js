/**
 * The postcards the pigeon brought to a learner's garden (shared garden-postcards.ts): those opened with their day, the
 * one still waiting, and the learning day the last came on. Null is a garden that has had none.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.addColumn('gardens', { cards: { type: 'jsonb', check: `jsonb_typeof(cards) = 'object'` } });
};

exports.down = (pgm) => {
  pgm.dropColumns('gardens', ['cards']);
};
