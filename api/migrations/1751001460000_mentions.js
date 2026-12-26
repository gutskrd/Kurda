/**
 * Mentions: "@name" in a bio, a post, a comment or a chat message, and whom each name stood for when it was written, so it
 * stays theirs after they change their name.
 *
 * A row belongs to exactly one place and goes with it. `gone_at` is set when the person took their name out of that place,
 * and stays through edits, so a name taken out is not put back by writing it again. `told_at` is when they were told of
 * it, once a place.
 *
 * `mention_rule` is who may mention somebody at all.
 */
const PLACES = {
  bio_of: 'users',
  post_id: 'library_posts',
  image_id: 'image_posts',
  comment_id: 'library_comments',
  image_comment_id: 'image_comments',
  message_id: 'dm_messages',
  group_message_id: 'group_messages',
};

export const up = (pgm) => {
  const columns = Object.keys(PLACES);
  pgm.createTable('mentions', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    ...Object.fromEntries(columns.map((c) => [c, { type: 'uuid', references: PLACES[c], onDelete: 'CASCADE' }])),
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    by_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    name: { type: 'text', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    told_at: { type: 'timestamptz' },
    gone_at: { type: 'timestamptz' },
  });
  pgm.addConstraint('mentions', 'mentions_one_place', { check: `num_nonnulls(${columns.join(', ')}) = 1` });
  for (const c of columns) pgm.createIndex('mentions', [c, 'user_id'], { unique: true, where: `${c} IS NOT NULL` });
  pgm.createIndex('mentions', ['user_id']);
  pgm.createIndex('mentions', ['by_id', 'user_id']);
  pgm.addColumns('users', {
    mention_rule: { type: 'text', notNull: true, default: 'everyone', check: `mention_rule IN ('everyone', 'friends', 'nobody')` },
  });
};

export const down = (pgm) => {
  pgm.dropColumns('users', ['mention_rule']);
  pgm.dropTable('mentions');
};
