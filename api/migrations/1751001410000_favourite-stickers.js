/**
 * The stickers a person keeps at hand (api/src/letters/favourite-stickers.ts), by their names in shared's list. Read only
 * for the person who keeps them.
 */

export const up = (pgm) => {
  pgm.createTable('favourite_stickers', {
    user_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'users', onDelete: 'CASCADE' },
    kind: { type: 'text', notNull: true, primaryKey: true, check: 'char_length(kind) BETWEEN 1 AND 40' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
};

export const down = (pgm) => {
  pgm.dropTable('favourite_stickers');
};
