/**
 * Stickers people make themselves (api/src/stickers/own.ts), each with an upload of its own as its picture. `status` is
 * 'removed' while a ban's takedown or a moderator's removal holds it; whether the picture may be shown is asked of the
 * upload. Wherever one is stuck or sent it is named `own:` and its id, in the columns that hold the app's own by name.
 */
const TAKEN_BEFORE = [
  'library_post', 'image_post', 'library_comment', 'image_comment', 'group_message', 'dm_message', 'letter', 'profile', 'group_photo', 'picture',
  'roj', 'roj_face',
];
const takenCheck = (pgm, types) => {
  pgm.dropConstraint('ban_takedown_items', 'ban_takedown_items_item_type_check');
  pgm.addConstraint('ban_takedown_items', 'ban_takedown_items_item_type_check', { check: `item_type IN (${types.map((t) => `'${t}'`).join(',')})` });
};

export const up = (pgm) => {
  pgm.createTable('own_stickers', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    picture_key: { type: 'text', notNull: true },
    status: { type: 'text', notNull: true, default: 'published', check: "status IN ('published','removed')" },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('own_stickers', 'own_stickers_picture_uniq', { unique: ['picture_key'] });
  pgm.createIndex('own_stickers', ['user_id', { name: 'created_at', sort: 'DESC' }], { name: 'own_stickers_user_idx' });
  takenCheck(pgm, [...TAKEN_BEFORE, 'own_sticker']);
};

export const down = (pgm) => {
  pgm.sql(`DELETE FROM ban_takedown_items WHERE item_type = 'own_sticker'`);
  takenCheck(pgm, TAKEN_BEFORE);
  pgm.dropTable('own_stickers');
};
