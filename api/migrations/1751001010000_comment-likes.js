/**
 * Hearts on comments. A like points at a comment under a story or poem, or at one under a picture, through a foreign
 * key to whichever it is, so a comment that goes takes its hearts with it and nothing is left behind to sweep.
 */

export const up = (pgm) => {
  pgm.createTable('comment_likes', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    library_comment_id: { type: 'uuid', references: 'library_comments', onDelete: 'CASCADE' },
    image_comment_id: { type: 'uuid', references: 'image_comments', onDelete: 'CASCADE' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('comment_likes', 'comment_likes_one_comment', { check: 'num_nonnulls(library_comment_id, image_comment_id) = 1' });

  // one heart per person per comment, and the count for a page of comments read by comment
  pgm.createIndex('comment_likes', ['library_comment_id', 'user_id'], { unique: true, where: 'library_comment_id IS NOT NULL' });
  pgm.createIndex('comment_likes', ['image_comment_id', 'user_id'], { unique: true, where: 'image_comment_id IS NOT NULL' });
  // a person's own hearts, newest first, so the oldest can go past what is kept
  pgm.createIndex('comment_likes', ['user_id', 'created_at']);
};

export const down = (pgm) => {
  pgm.dropTable('comment_likes');
};
