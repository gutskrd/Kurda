/**
 * Posts several people make together (src/joint, shared/src/joint.ts).
 *
 * `joint_boards` is one such post while it is made; `seq` numbers its changes and `laid` the things put on it. A person is
 * asked until `joined_at`, and `ready_at` is their word that it may go out as it now is. `joint_things` holds what lies on
 * its pages, one row a thing, each one person's; `seq` is the change it was last touched in, so a phone that was away asks
 * for the rows after its own number, and a thing taken away stays as an empty row to say so. `points` counts a line's
 * points, to hold a page's limit without reading its drawing. A person's row has an id of its own, which is what somebody
 * else on the board reports when what that person laid there is wrong.
 *
 * Once posted the board stays beside its post, so that somebody can still take their part out of it. `made_with` on a post
 * is everyone in it but its author, who started it: each has it on their profile, and only whoever all of them let read
 * them is shown it.
 */
const TARGETS_BEFORE = [
  'user', 'dm_message', 'group_message', 'group', 'library_post', 'library_comment', 'image_post', 'image_comment', 'game_player', 'letter', 'roj', 'roj_face',
  'chat_background',
];
const targetCheck = (pgm, targets) => {
  pgm.dropConstraint('reports', 'reports_target_type_check');
  pgm.addConstraint('reports', 'reports_target_type_check', { check: `target_type IN (${targets.map((t) => `'${t}'`).join(',')})` });
};

export const up = (pgm) => {
  pgm.createTable('joint_boards', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    starter_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    status: { type: 'text', notNull: true, default: 'open', check: "status IN ('open', 'posted')" },
    paper: { type: 'jsonb', notNull: true },
    seq: { type: 'integer', notNull: true, default: 0 },
    laid: { type: 'integer', notNull: true, default: 0 },
    post_id: { type: 'uuid', references: 'library_posts', onDelete: 'CASCADE' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.createIndex('joint_boards', 'starter_id');
  pgm.createIndex('joint_boards', 'post_id', { unique: true, where: 'post_id IS NOT NULL' });
  pgm.createIndex('joint_boards', 'updated_at', { name: 'joint_boards_quiet', where: "status = 'open'" });

  pgm.createTable('joint_people', {
    board_id: { type: 'uuid', notNull: true, references: 'joint_boards', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    asked_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    joined_at: { type: 'timestamptz' },
    ready_at: { type: 'timestamptz' },
    id: { type: 'uuid', notNull: true, unique: true, default: pgm.func('gen_random_uuid()') },
  });
  pgm.addConstraint('joint_people', 'joint_people_pkey', { primaryKey: ['board_id', 'user_id'] });
  pgm.createIndex('joint_people', 'user_id');

  pgm.createTable('joint_pages', {
    board_id: { type: 'uuid', notNull: true, references: 'joint_boards', onDelete: 'CASCADE' },
    id: { type: 'uuid', notNull: true },
    added_by: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    place: { type: 'integer', notNull: true },
  });
  pgm.addConstraint('joint_pages', 'joint_pages_pkey', { primaryKey: ['board_id', 'id'] });

  pgm.createTable('joint_things', {
    board_id: { type: 'uuid', notNull: true, references: 'joint_boards', onDelete: 'CASCADE' },
    id: { type: 'uuid', notNull: true },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    page_id: { type: 'uuid', notNull: true },
    kind: { type: 'text', notNull: true, check: "kind IN ('line', 'note', 'sticker', 'photo')" },
    data: { type: 'jsonb' },
    media_key: { type: 'text' },
    points: { type: 'integer', notNull: true, default: 0 },
    n: { type: 'integer', notNull: true },
    seq: { type: 'integer', notNull: true },
    gone: { type: 'boolean', notNull: true, default: false },
  });
  pgm.addConstraint('joint_things', 'joint_things_pkey', { primaryKey: ['board_id', 'id'] });
  pgm.addConstraint('joint_things', 'joint_things_whole', { check: 'gone = (data IS NULL)' });
  pgm.createIndex('joint_things', ['board_id', 'seq']);
  pgm.createIndex('joint_things', 'user_id');
  pgm.createIndex('joint_things', 'media_key', { where: 'media_key IS NOT NULL' });

  pgm.addColumns('library_posts', { made_with: { type: 'uuid[]' } });
  pgm.createIndex('library_posts', 'made_with', { method: 'gin', where: 'made_with IS NOT NULL' });
  targetCheck(pgm, [...TARGETS_BEFORE, 'joint_part']);
};

export const down = (pgm) => {
  pgm.sql(`DELETE FROM reports WHERE target_type = 'joint_part'`);
  targetCheck(pgm, TARGETS_BEFORE);
  pgm.dropIndex('library_posts', 'made_with');
  pgm.dropColumns('library_posts', ['made_with']);
  pgm.dropTable('joint_things');
  pgm.dropTable('joint_pages');
  pgm.dropTable('joint_people');
  pgm.dropTable('joint_boards');
};
