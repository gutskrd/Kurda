/**
 * A chat message can answer another one, and a reaction to one can carry a face.
 *
 * `reply_to_id` is the answered message, of the same chat; when that row is deleted the answer stays as a message of its own.
 * `face_id` is the face a reaction was given with (roj_faces), as on days and posts; without it the emoji stands alone.
 * The two surprised emoji become the one that has a face.
 */
const MESSAGES = ['dm_messages', 'group_messages'];
const REACTIONS = ['dm_message_reactions', 'group_message_reactions'];

export const up = (pgm) => {
  for (const table of MESSAGES) {
    pgm.addColumns(table, { reply_to_id: { type: 'uuid', references: table, onDelete: 'SET NULL' } });
    // so deleting a message finds its answers without a scan
    pgm.createIndex(table, ['reply_to_id'], { where: 'reply_to_id IS NOT NULL' });
  }
  for (const table of REACTIONS) {
    pgm.addColumns(table, { face_id: { type: 'uuid', references: 'roj_faces', onDelete: 'SET NULL' } });
    pgm.createIndex(table, ['face_id'], { where: 'face_id IS NOT NULL' });
    pgm.sql(`UPDATE ${table} SET emoji = '😲' WHERE emoji = '😮'`);
  }
};

export const down = (pgm) => {
  for (const table of REACTIONS) {
    pgm.sql(`DELETE FROM ${table} WHERE emoji = 'now'`);
    pgm.sql(`UPDATE ${table} SET emoji = '😮' WHERE emoji = '😲'`);
    pgm.dropColumns(table, ['face_id']);
  }
  for (const table of MESSAGES) pgm.dropColumns(table, ['reply_to_id']);
};
