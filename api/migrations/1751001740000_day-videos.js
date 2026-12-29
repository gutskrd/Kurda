/**
 * Videos on somebody's day (shared/src/roj-video.ts, api/src/roj/videos.ts).
 *
 * - `roj_items.video_key`: its upload. `picture_key` is its first frame, missing until the server has taken it out.
 * - `roj_items.team_saw_at` and `team_saw_by`: when somebody of the team watched it on the console's Videos page.
 * - `roj_seen.watched_ms` and `ended`: how far a viewer got, which says more about a video than that it was opened.
 * - `roj_shares`: who passed a day on in a chat, once each, for its numbers and for the order of For You.
 * - `video_settings`: one row, who may share a video.
 * - `image_scans.surface`: a video's pictures are checked as any other picture is.
 */
const KINDS = ['photo', 'rubiru', 'words', 'card'];
const SURFACES = ['feed', 'profile', 'post', 'profile_photo', 'group_photo', 'letter', 'voice'];
const PICTURES = `WHEN 'photo' THEN picture_key IS NOT NULL AND face_key IS NULL AND ground IS NULL
      WHEN 'rubiru' THEN picture_key IS NOT NULL AND face_key IS NOT NULL AND face_key <> picture_key AND ground IS NULL
      WHEN 'words' THEN picture_key IS NULL AND face_key IS NULL AND ground IS NOT NULL`;

const oneOf = (pgm, table, column, values) => {
  pgm.dropConstraint(table, `${table}_${column}_check`);
  pgm.addConstraint(table, `${table}_${column}_check`, { check: `${column} IN (${values.map((v) => `'${v}'`).join(',')})` });
};

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const up = (pgm) => {
  pgm.addColumns('roj_items', {
    video_key: { type: 'text' },
    team_saw_at: { type: 'timestamptz' },
    team_saw_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
  });
  pgm.dropConstraint('roj_items', 'roj_items_shape');
  oneOf(pgm, 'roj_items', 'kind', [...KINDS, 'video']);
  pgm.addConstraint('roj_items', 'roj_items_shape', {
    check: `(card IS NOT NULL) = (kind = 'card') AND (video_key IS NOT NULL) = (kind = 'video') AND CASE kind
      ${PICTURES}
      WHEN 'video' THEN face_key IS NULL AND ground IS NULL
      ELSE picture_key IS NULL AND face_key IS NULL AND ground IS NULL END`,
  });
  pgm.createIndex('roj_items', 'video_key', { name: 'roj_items_video_uniq', unique: true, where: 'video_key IS NOT NULL' });
  // those whose first picture is still missing, which a sweep asks for every few minutes
  pgm.createIndex('roj_items', 'updated_at', { name: 'roj_items_video_waiting_idx', where: "kind = 'video' AND picture_key IS NULL" });
  pgm.createIndex('roj_items', 'team_saw_by', { name: 'roj_items_team_saw_by_idx', where: 'team_saw_by IS NOT NULL' });

  pgm.addColumns('roj_seen', {
    watched_ms: { type: 'integer', check: 'watched_ms >= 0' },
    ended: { type: 'boolean', notNull: true, default: false },
  });

  pgm.createTable('roj_shares', {
    roj_id: { type: 'uuid', notNull: true, references: 'roj_items', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    shared_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('roj_shares', 'roj_shares_pkey', { primaryKey: ['roj_id', 'user_id'] });
  pgm.createIndex('roj_shares', 'user_id', { name: 'roj_shares_user_idx' });

  pgm.createTable('video_settings', {
    one: { type: 'boolean', primaryKey: true, default: true, check: 'one' },
    posted_by: { type: 'text', notNull: true, default: 'plus', check: "posted_by IN ('nobody','plus','everyone')" },
    updated_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.sql(`INSERT INTO video_settings DEFAULT VALUES`);

  oneOf(pgm, 'image_scans', 'surface', [...SURFACES, 'video']);
};

/** @param {import('node-pg-migrate').MigrationBuilder} pgm */
export const down = (pgm) => {
  pgm.sql(`DELETE FROM image_scans WHERE surface = 'video'`);
  oneOf(pgm, 'image_scans', 'surface', SURFACES);
  pgm.dropTable('video_settings');
  pgm.dropTable('roj_shares');
  pgm.dropColumns('roj_seen', ['watched_ms', 'ended']);
  pgm.sql(`DELETE FROM roj_items WHERE kind = 'video'`);
  pgm.dropIndex('roj_items', 'updated_at', { name: 'roj_items_video_waiting_idx' });
  pgm.dropConstraint('roj_items', 'roj_items_shape');
  oneOf(pgm, 'roj_items', 'kind', KINDS);
  pgm.addConstraint('roj_items', 'roj_items_shape', {
    check: `(card IS NOT NULL) = (kind = 'card') AND CASE kind
      ${PICTURES}
      ELSE picture_key IS NULL AND face_key IS NULL AND ground IS NULL END`,
  });
  pgm.dropColumns('roj_items', ['video_key', 'team_saw_at', 'team_saw_by']);
};
