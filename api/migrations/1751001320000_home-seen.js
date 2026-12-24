/**
 * What Home has shown each reader (api/src/feed/homeSeen.ts), so nothing is shown twice: one row per reader per day,
 * holding the posts first shown to them that day, kept for thirty days. `added` says how many posts at the end of the
 * list the row's last write put there, which is how that write learns which were new to this reader. `seen_by_adults`
 * counts, per post, the grown-ups Home has shown it to, which orders a grown-up's Home (api/src/feed/homeOrder.ts).
 */
export const shorthands = undefined;

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const up = (pgm) => {
  pgm.createTable('home_seen', {
    user_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'users', onDelete: 'CASCADE' },
    day: { type: 'date', notNull: true, primaryKey: true },
    posts: { type: 'uuid[]', notNull: true },
    added: { type: 'integer', notNull: true },
  });
  // The daily retention sweep looks for old days alone.
  pgm.createIndex('home_seen', 'day');
  for (const table of ['library_posts', 'image_posts']) pgm.addColumn(table, { seen_by_adults: { type: 'integer', notNull: true, default: 0 } });
  // Home counts each post's "not interested" marks; the table's other indexes all start with the reader.
  pgm.createIndex('posts_not_interested', 'target_id');
};

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const down = (pgm) => {
  pgm.dropIndex('posts_not_interested', 'target_id');
  for (const table of ['library_posts', 'image_posts']) pgm.dropColumn(table, 'seen_by_adults');
  pgm.dropTable('home_seen');
};
