/**
 * Lessons Hevalo+ members download to do offline (api/src/offline). A download keeps which lessons it served and in
 * which language, so answers sent back later are graded again against exactly what the learner saw. An attempt is one
 * lesson played offline, under the id the phone gave it, and the lesson session it became: sending it twice finds the
 * same session, so it is counted once.
 */

export const up = (pgm) => {
  pgm.createTable('offline_downloads', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    unit_id: { type: 'uuid', notNull: true, references: 'units', onDelete: 'CASCADE' },
    lesson_ids: { type: 'uuid[]', notNull: true },
    lesson_lang: { type: 'text', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.createIndex('offline_downloads', ['user_id', 'created_at']);

  pgm.createTable('offline_attempts', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    id: { type: 'uuid', notNull: true },
    download_id: { type: 'uuid', notNull: true, references: 'offline_downloads', onDelete: 'CASCADE' },
    lesson_id: { type: 'uuid', notNull: true },
    session_id: { type: 'uuid', notNull: true, references: 'lesson_sessions', onDelete: 'CASCADE' },
    started_at: { type: 'timestamptz', notNull: true },
    finished_at: { type: 'timestamptz', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('offline_attempts', 'offline_attempts_pkey', { primaryKey: ['user_id', 'id'] });
  pgm.createIndex('offline_attempts', 'download_id');
};

export const down = (pgm) => {
  pgm.dropTable('offline_attempts');
  pgm.dropTable('offline_downloads');
};
