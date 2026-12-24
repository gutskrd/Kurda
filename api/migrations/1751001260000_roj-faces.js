/**
 * Face reactions on a friend's day (shared/src/roj-faces.ts, api/src/roj/faces.ts).
 *
 * - `roj_faces`: a picture of someone making one of the six reactions, kept and used again, at most one for each. 'now' is
 *   a face taken on the spot, which belongs to one reaction and goes with it (roj/cleanup.ts). `status` is 'removed' while
 *   a ban's takedown holds it; whether its picture may be shown is asked of the upload.
 * - `roj_seen.face_id`: the face behind a reaction, empty for the emoji alone. `reacted_at` orders reactions for the owner.
 *
 * Reports can point at a face, and a ban's takedown can hold one, so both checks are widened.
 */
const SIX = ['😍', '✌️', '👍', '😃', '😲', '😂'];
const TARGETS_BEFORE = [
  'user', 'dm_message', 'group_message', 'group', 'library_post', 'library_comment', 'image_post', 'image_comment', 'game_player', 'letter', 'roj',
];
const TAKEN_BEFORE = [
  'library_post', 'image_post', 'library_comment', 'image_comment', 'group_message', 'dm_message', 'letter', 'profile', 'group_photo', 'picture', 'roj',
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
  pgm.createTable('roj_faces', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    reaction: { type: 'text', notNull: true, check: `reaction IN (${list([...SIX, 'now'])})` },
    picture_key: { type: 'text', notNull: true },
    status: { type: 'text', notNull: true, default: 'published', check: "status IN ('published','removed')" },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  // one upload is one face's
  pgm.addConstraint('roj_faces', 'roj_faces_picture_uniq', { unique: ['picture_key'] });
  pgm.createIndex('roj_faces', ['user_id', 'reaction'], { name: 'roj_faces_kept_uniq', unique: true, where: "reaction <> 'now'" });
  pgm.createIndex('roj_faces', 'user_id', { name: 'roj_faces_user_idx' });

  pgm.addColumns('roj_seen', {
    face_id: { type: 'uuid', references: 'roj_faces', onDelete: 'SET NULL' },
    reacted_at: { type: 'timestamptz' },
  });
  pgm.createIndex('roj_seen', 'face_id', { name: 'roj_seen_face_idx', where: 'face_id IS NOT NULL' });
  // the reactions on offer were others before anyone could use them
  pgm.sql(`UPDATE roj_seen SET reaction = NULL WHERE reaction NOT IN (${list(SIX)})`);
  pgm.sql(`UPDATE roj_seen SET reacted_at = seen_at WHERE reaction IS NOT NULL`);
  pgm.addConstraint('roj_seen', 'roj_seen_reaction_check', { check: `reaction IN (${list([...SIX, 'now'])})` });
  pgm.addConstraint('roj_seen', 'roj_seen_face_check', { check: 'face_id IS NULL OR reaction IS NOT NULL' });

  targetCheck(pgm, [...TARGETS_BEFORE, 'roj_face']);
  takenCheck(pgm, [...TAKEN_BEFORE, 'roj_face']);
};

export const down = (pgm) => {
  pgm.sql(`DELETE FROM ban_takedown_items WHERE item_type = 'roj_face'`);
  takenCheck(pgm, TAKEN_BEFORE);
  pgm.sql(`DELETE FROM reports WHERE target_type = 'roj_face'`);
  targetCheck(pgm, TARGETS_BEFORE);
  pgm.dropConstraint('roj_seen', 'roj_seen_face_check');
  pgm.dropConstraint('roj_seen', 'roj_seen_reaction_check');
  pgm.dropColumns('roj_seen', ['face_id', 'reacted_at']);
  pgm.sql(`UPDATE roj_seen SET reaction = NULL WHERE reaction = 'now'`);
  pgm.dropTable('roj_faces');
};
