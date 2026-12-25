/**
 * Finer looks in place of many small levels (shared garden.ts, `lookLevelsOf`): a thing now goes from look to look, so a
 * level that stood between two looks goes up to the next one's and nobody loses gems, water or beauty. `worn` is a look
 * the learner chose to show instead of the finest reached, null for the finest.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 */
exports.up = (pgm) => {
  pgm.addColumn('garden_things', { worn: { type: 'smallint', check: 'worn BETWEEN 1 AND 24 AND worn < level' } });
  pgm.sql(`UPDATE garden_things
              SET level = CASE WHEN level <= 7 THEN 7 WHEN level <= 13 THEN 13 WHEN level <= 19 THEN 19 ELSE 24 END
            WHERE kind = 'well' AND level > 1 AND level NOT IN (7, 13, 19, 24)`);
  pgm.sql(`UPDATE garden_things SET level = LEAST(17, 1 + 4 * CEIL((level - 1) / 4.0)::int)
            WHERE kind <> 'well' AND level > 1 AND level NOT IN (5, 9, 13, 17)`);
};

/** The levels stay where they were raised to: each is one the many levels had too. */
exports.down = (pgm) => {
  pgm.dropColumns('garden_things', ['worn']);
};
