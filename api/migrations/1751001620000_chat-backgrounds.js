/**
 * The background of a chat (shared/src/chat-backgrounds.ts, api/src/chat/backgrounds.ts), seen by everybody in it: one for a
 * chat of two, named by its pair as `dm_messages` does, or for a group. `look` names a ready-made one, or is 'photo' with
 * the upload it shows. Reports can point at one, so their check is widened.
 */
const TARGETS_BEFORE = [
  'user', 'dm_message', 'group_message', 'group', 'library_post', 'library_comment', 'image_post', 'image_comment', 'game_player', 'letter', 'roj', 'roj_face',
];
const targetCheck = (pgm, targets) => {
  pgm.dropConstraint('reports', 'reports_target_type_check');
  pgm.addConstraint('reports', 'reports_target_type_check', { check: `target_type IN (${targets.map((t) => `'${t}'`).join(',')})` });
};

export const up = (pgm) => {
  pgm.createTable('chat_backgrounds', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    user_lo: { type: 'uuid', references: 'users', onDelete: 'CASCADE' },
    user_hi: { type: 'uuid', references: 'users', onDelete: 'CASCADE' },
    group_id: { type: 'uuid', references: 'groups', onDelete: 'CASCADE' },
    set_by: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    look: { type: 'text', notNull: true, check: 'char_length(look) BETWEEN 1 AND 40' },
    photo_key: { type: 'text' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('chat_backgrounds', 'chat_backgrounds_one_chat', {
    check: '(group_id IS NULL AND user_lo IS NOT NULL AND user_hi IS NOT NULL AND user_lo < user_hi) OR (group_id IS NOT NULL AND user_lo IS NULL AND user_hi IS NULL)',
  });
  pgm.addConstraint('chat_backgrounds', 'chat_backgrounds_photo', { check: "(look = 'photo') = (photo_key IS NOT NULL)" });
  // one upload is one background's
  pgm.addConstraint('chat_backgrounds', 'chat_backgrounds_photo_uniq', { unique: ['photo_key'] });
  pgm.createIndex('chat_backgrounds', ['user_lo', 'user_hi'], { name: 'chat_backgrounds_pair', unique: true, where: 'group_id IS NULL' });
  pgm.createIndex('chat_backgrounds', 'group_id', { name: 'chat_backgrounds_group', unique: true, where: 'group_id IS NOT NULL' });
  // whose they are, counted on every new one and followed when an account goes
  pgm.createIndex('chat_backgrounds', 'set_by', { name: 'chat_backgrounds_set_by' });
  pgm.createIndex('chat_backgrounds', 'user_hi', { name: 'chat_backgrounds_user_hi', where: 'user_hi IS NOT NULL' });

  targetCheck(pgm, [...TARGETS_BEFORE, 'chat_background']);
};

export const down = (pgm) => {
  pgm.sql(`DELETE FROM reports WHERE target_type = 'chat_background'`);
  targetCheck(pgm, TARGETS_BEFORE);
  pgm.dropTable('chat_backgrounds');
};
