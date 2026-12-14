/**
 * Polls, who may answer a post, and quotes (@kurda/shared post-poll.ts and post-replies.ts). A poll's choices and its
 * closing time are kept beside its post, and each vote once per person, so counts are read from the votes themselves
 * and a deleted account's votes leave with it. A quote points at the post it quotes and loses the pointer when that post
 * is deleted outright; one taken down is still pointed at, and readers are told it is gone.
 */

export const up = (pgm) => {
  pgm.addColumns('library_posts', {
    reply_rule: { type: 'text', notNull: true, default: 'anyone', check: "reply_rule IN ('anyone', 'friends', 'author')" },
    quote_of: { type: 'uuid', references: 'library_posts', onDelete: 'SET NULL' },
  });
  // Deleting a post clears the quotes of it, which finds them here rather than reading every post.
  pgm.createIndex('library_posts', 'quote_of', { where: 'quote_of IS NOT NULL' });

  pgm.createTable(
    'post_polls',
    {
      post_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'library_posts', onDelete: 'CASCADE' },
      choices: { type: 'text[]', notNull: true },
      ends_at: { type: 'timestamptz', notNull: true },
      created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    },
    { constraints: { check: 'cardinality(choices) BETWEEN 2 AND 4' } },
  );

  pgm.createTable('post_poll_votes', {
    post_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'post_polls', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', notNull: true, primaryKey: true, references: 'users', onDelete: 'CASCADE' },
    choice: { type: 'smallint', notNull: true, check: 'choice BETWEEN 0 AND 3' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  // Counting a poll's votes per choice reads only this index.
  pgm.createIndex('post_poll_votes', ['post_id', 'choice']);
  // A person's own votes, for their data export.
  pgm.createIndex('post_poll_votes', 'user_id');
};

export const down = (pgm) => {
  pgm.dropTable('post_poll_votes');
  pgm.dropTable('post_polls');
  pgm.dropIndex('library_posts', 'quote_of', { where: 'quote_of IS NOT NULL' });
  pgm.dropColumns('library_posts', ['reply_rule', 'quote_of']);
};
