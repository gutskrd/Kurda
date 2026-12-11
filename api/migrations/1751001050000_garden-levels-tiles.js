/**
 * Raised harvest things and the garden's floor (@kurda/shared garden.ts and garden-tiles.ts, api/src/garden).
 *
 * A thing's `level` is 1 as bought and rises to its kind's top, 24 at most, as gems raise it. `gardens.rain_on` is the
 * last day a shower of rain greeted the learner back after a week away. `garden_tiles` holds the tile laid on each square,
 * and `garden_tile_stock` the tiles taken up and kept to lay again, by kind. Tile kinds are checked in code, as a
 * thing's kind is, so a new tile needs no migration; everything goes with the garden.
 */

export const up = (pgm) => {
  pgm.addColumns('garden_things', {
    level: { type: 'smallint', notNull: true, default: 1, check: 'level BETWEEN 1 AND 24' },
  });
  pgm.addColumns('gardens', { rain_on: { type: 'date' } });

  pgm.createTable('garden_tiles', {
    user_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'gardens', onDelete: 'CASCADE' },
    u: { type: 'smallint', notNull: true, primaryKey: true, check: 'u BETWEEN 0 AND 6' },
    v: { type: 'smallint', notNull: true, primaryKey: true, check: 'v BETWEEN 0 AND 6' },
    kind: { type: 'text', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });

  pgm.createTable('garden_tile_stock', {
    user_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'gardens', onDelete: 'CASCADE' },
    kind: { type: 'text', notNull: true, primaryKey: true },
    count: { type: 'integer', notNull: true, check: 'count >= 0' },
  });
};

export const down = (pgm) => {
  pgm.dropTable('garden_tile_stock');
  pgm.dropTable('garden_tiles');
  pgm.dropColumns('gardens', ['rain_on']);
  pgm.dropColumns('garden_things', ['level']);
};
