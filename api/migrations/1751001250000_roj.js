/**
 * Roj: what someone shares of their day with their friends (shared/src/roj.ts, api/src/roj).
 *
 * - `roj_items`: one Roj. `picture_key` is the photo or the view, `face_key` the second picture of a Rûbirû; words stand
 *   on a `ground` and have neither. `status` is 'held' while a person checks a picture and 'removed' once moderation took
 *   it down. Friends see it until `expires_at`; the row stays longer for its owner to keep (roj/cleanup.ts).
 * - `roj_seen`: which friend opened it, for its owner, with their reaction.
 * - `roj_memories` and `roj_memory_items`: days kept on a profile under a name, in the owner's order.
 * - `roj_day_counts`: how many a person shared on a UTC day, so deleting one does not make room for another.
 * - `dm_messages.roj_id`: the Roj a message answers. No foreign key, since the message still says it answered one after
 *   the Roj is gone.
 *
 * Reports can point at a Roj, and a ban's takedown can hold one, so both checks are widened.
 */
const TARGETS_BEFORE = [
  'user', 'dm_message', 'group_message', 'group', 'library_post', 'library_comment', 'image_post', 'image_comment', 'game_player', 'letter',
];
const TAKEN_BEFORE = [
  'library_post', 'image_post', 'library_comment', 'image_comment', 'group_message', 'dm_message', 'letter', 'profile', 'group_photo', 'picture',
];
const list = (values) => values.map((v) => `'${v}'`).join(',');

const targetCheck = (pgm, targets) => {
  pgm.dropConstraint('reports', 'reports_target_type_check');
  pgm.addConstraint('reports', 'reports_target_type_check', { check: `target_type IN (${list(targets)})` });
};
const takenCheck = (pgm, types) => {
  pgm.dropConstraint('ban_takedown_items', 'ban_takedown_items_item_type_check');
  pgm.addConstraint('ban_takedown_items', 'ban_takedown_items_item_type_check', { check: `item_type IN (${list(types)})` });
};

export const up = (pgm) => {
  pgm.createTable('roj_items', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    author_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    kind: { type: 'text', notNull: true, check: "kind IN ('photo','rubiru','words')" },
    picture_key: { type: 'text' },
    face_key: { type: 'text' },
    ground: { type: 'text', check: "ground IN ('meadow','dawn','tea','clay','sky','night')" },
    layers: { type: 'jsonb', notNull: true, default: '{}' },
    status: { type: 'text', notNull: true, default: 'published', check: "status IN ('published','held','removed')" },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    expires_at: { type: 'timestamptz', notNull: true },
  });
  pgm.addConstraint('roj_items', 'roj_items_shape', {
    check: `CASE kind
      WHEN 'photo' THEN picture_key IS NOT NULL AND face_key IS NULL AND ground IS NULL
      WHEN 'rubiru' THEN picture_key IS NOT NULL AND face_key IS NOT NULL AND face_key <> picture_key AND ground IS NULL
      ELSE picture_key IS NULL AND face_key IS NULL AND ground IS NOT NULL END`,
  });
  pgm.addConstraint('roj_items', 'roj_items_expiry', { check: 'expires_at > created_at' });
  // one upload is one Roj's, and the picture checks ask which Roj a picture is on
  pgm.createIndex('roj_items', 'picture_key', { name: 'roj_items_picture_uniq', unique: true, where: 'picture_key IS NOT NULL' });
  pgm.createIndex('roj_items', 'face_key', { name: 'roj_items_face_uniq', unique: true, where: 'face_key IS NOT NULL' });
  // a friend's live ones for the tray, and a person's own for their kept days, export and erasure
  pgm.createIndex('roj_items', ['author_id', 'expires_at'], { name: 'roj_items_author_idx' });
  pgm.createIndex('roj_items', 'created_at', { name: 'roj_items_created_idx' });

  pgm.createTable('roj_seen', {
    roj_id: { type: 'uuid', notNull: true, references: 'roj_items', onDelete: 'CASCADE' },
    viewer_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    seen_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    reaction: { type: 'text' },
  });
  pgm.addConstraint('roj_seen', 'roj_seen_pkey', { primaryKey: ['roj_id', 'viewer_id'] });
  pgm.createIndex('roj_seen', 'viewer_id');

  pgm.createTable('roj_memories', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    title: { type: 'text', notNull: true, check: 'char_length(title) BETWEEN 1 AND 24' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.createIndex('roj_memories', ['user_id', 'created_at'], { name: 'roj_memories_user_idx' });

  pgm.createTable('roj_memory_items', {
    memory_id: { type: 'uuid', notNull: true, references: 'roj_memories', onDelete: 'CASCADE' },
    roj_id: { type: 'uuid', notNull: true, references: 'roj_items', onDelete: 'CASCADE' },
    position: { type: 'smallint', notNull: true },
  });
  pgm.addConstraint('roj_memory_items', 'roj_memory_items_pkey', { primaryKey: ['memory_id', 'roj_id'] });
  pgm.createIndex('roj_memory_items', 'roj_id');

  pgm.createTable('roj_day_counts', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    day: { type: 'date', notNull: true },
    made: { type: 'smallint', notNull: true, default: 1 },
  });
  pgm.addConstraint('roj_day_counts', 'roj_day_counts_pkey', { primaryKey: ['user_id', 'day'] });

  pgm.addColumns('dm_messages', { roj_id: { type: 'uuid' } });

  targetCheck(pgm, [...TARGETS_BEFORE, 'roj']);
  takenCheck(pgm, [...TAKEN_BEFORE, 'roj']);
};

export const down = (pgm) => {
  pgm.sql(`DELETE FROM ban_takedown_items WHERE item_type = 'roj'`);
  takenCheck(pgm, TAKEN_BEFORE);
  pgm.sql(`DELETE FROM reports WHERE target_type = 'roj'`);
  targetCheck(pgm, TARGETS_BEFORE);
  pgm.dropColumns('dm_messages', ['roj_id']);
  pgm.dropTable('roj_day_counts');
  pgm.dropTable('roj_memory_items');
  pgm.dropTable('roj_memories');
  pgm.dropTable('roj_seen');
  pgm.dropTable('roj_items');
};
