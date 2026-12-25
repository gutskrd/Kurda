/**
 * People a reader asked to see less of (api/src/feed/quiet.ts): softer than a mute, undone in settings, and never told
 * to them. Read only for the reader who asked.
 */

export const up = (pgm) => {
  pgm.createTable(
    'less_from',
    {
      user_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'users', onDelete: 'CASCADE' },
      author_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'users', onDelete: 'CASCADE' },
      created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    },
    { constraints: { check: 'user_id <> author_id' } },
  );
  // Found by the author when their account goes.
  pgm.createIndex('less_from', 'author_id');
};

export const down = (pgm) => {
  pgm.dropTable('less_from');
};
