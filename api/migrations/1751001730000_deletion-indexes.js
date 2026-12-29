/**
 * Deleting a post, a comment or a pair of pen pals makes the database look for rows that still point at it. These links had
 * no index, so each deleted post read every member and each deleted comment every comment, which an account's deletion does
 * once for all it wrote. The indexes hold only the few rows that point at something. Built CONCURRENTLY, outside a transaction.
 */

const INDEXES = [
  ['library_comments_parent_idx', 'library_comments', 'parent_comment_id'],
  ['image_comments_parent_idx', 'image_comments', 'parent_comment_id'],
  ['users_favorite_poem_idx', 'users', 'favorite_poem_id'],
  ['users_favorite_story_idx', 'users', 'favorite_story_id'],
  ['letter_visits_thread_idx', 'letter_visits', 'thread_id'],
];

export const up = (pgm) => {
  pgm.noTransaction();
  for (const [name, table, column] of INDEXES) {
    // One left half built by a deploy that was cut off is not used, and IF NOT EXISTS would keep it.
    pgm.sql(`DROP INDEX CONCURRENTLY IF EXISTS ${name}`);
    pgm.sql(`CREATE INDEX CONCURRENTLY ${name} ON ${table} (${column}) WHERE ${column} IS NOT NULL`);
  }
};

export const down = (pgm) => {
  pgm.noTransaction();
  for (const [name] of INDEXES) pgm.sql(`DROP INDEX CONCURRENTLY IF EXISTS ${name}`);
};
