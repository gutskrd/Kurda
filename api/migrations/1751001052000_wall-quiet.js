/**
 * Quieting the wall without a block (api/src/feed/quiet.ts). `muted_users` keeps a person's posts off your wall while
 * you stay friends, and they are never told. `posts_not_interested` keeps one post off your wall; its author, noted as
 * it is marked, tells For you that you want fewer like it. Both are read only for the reader who made them.
 */

export const up = (pgm) => {
  pgm.createTable(
    'muted_users',
    {
      user_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'users', onDelete: 'CASCADE' },
      muted_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'users', onDelete: 'CASCADE' },
      created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    },
    { constraints: { check: 'user_id <> muted_id' } },
  );

  pgm.createTable('posts_not_interested', {
    user_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'users', onDelete: 'CASCADE' },
    target_type: { type: 'text', notNull: true, primaryKey: true, check: "target_type IN ('library', 'image')" },
    target_id: { type: 'uuid', notNull: true, primaryKey: true },
    author_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  // For you reads a reader's recent marks per author.
  pgm.createIndex('posts_not_interested', ['user_id', 'author_id', 'created_at']);
};

export const down = (pgm) => {
  pgm.dropTable('posts_not_interested');
  pgm.dropTable('muted_users');
};
