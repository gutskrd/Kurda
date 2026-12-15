/**
 * Learning together (shared `together.ts`). `learning_weeks` keeps each learner's learning days and finished sessions
 * per league week, written as a lesson or practice is finished, so a circle's goal is a few row reads; the last four
 * weeks are filled from the sessions already finished, counted by UTC day, so shares start from real weeks. Circles hold
 * two to five people who were asked and joined; a claim records one person's gems for one week, once. Milestones are
 * what friends and family may cheer, each cheer the one warm word a person gave, and `cheer_told_days` holds the push
 * to once a day.
 */

export const up = (pgm) => {
  pgm.createTable('learning_weeks', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    week: { type: 'date', notNull: true },
    days: { type: 'smallint', notNull: true, default: 0, check: 'days >= 0' },
    sessions: { type: 'integer', notNull: true, default: 0, check: 'sessions >= 0' },
    last_day: { type: 'date' },
  });
  pgm.addConstraint('learning_weeks', 'learning_weeks_pkey', { primaryKey: ['user_id', 'week'] });
  pgm.sql(`
    WITH since AS (SELECT (date_trunc('week', now() AT TIME ZONE 'UTC') - interval '21 days') AT TIME ZONE 'UTC' AS at),
    done AS (
      SELECT user_id, completed_at FROM lesson_sessions, since WHERE completed_at >= since.at
      UNION ALL
      SELECT user_id, completed_at FROM practice_sessions, since WHERE completed_at >= since.at
    )
    INSERT INTO learning_weeks (user_id, week, days, sessions, last_day)
    SELECT user_id, date_trunc('week', completed_at AT TIME ZONE 'UTC')::date,
           count(DISTINCT (completed_at AT TIME ZONE 'UTC')::date), count(*), max((completed_at AT TIME ZONE 'UTC')::date)
      FROM done GROUP BY 1, 2`);

  pgm.createTable('together_circles', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    created_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    /** the week whose goal the circle was last told it reached, so each week's news goes out once */
    reached_week: { type: 'date' },
  });

  pgm.createTable('together_members', {
    circle_id: { type: 'uuid', notNull: true, references: 'together_circles', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    asked_by: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    asked_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    /** null while asked and not answered */
    joined_at: { type: 'timestamptz' },
  });
  pgm.addConstraint('together_members', 'together_members_pkey', { primaryKey: ['circle_id', 'user_id'] });
  pgm.createIndex('together_members', 'user_id');

  pgm.createTable('together_claims', {
    circle_id: { type: 'uuid', notNull: true, references: 'together_circles', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    week: { type: 'date', notNull: true },
    gems: { type: 'integer', notNull: true, check: 'gems >= 0' },
    claimed_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('together_claims', 'together_claims_pkey', { primaryKey: ['circle_id', 'user_id', 'week'] });
  pgm.createIndex('together_claims', 'user_id');

  pgm.createTable('friend_milestones', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    kind: { type: 'text', notNull: true, check: "kind IN ('days', 'chapter', 'road', 'story')" },
    value: { type: 'integer', notNull: true, check: 'value > 0' },
    at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('friend_milestones', 'friend_milestones_once', { unique: ['user_id', 'kind', 'value'] });
  pgm.createIndex('friend_milestones', ['user_id', { name: 'at', sort: 'DESC' }]);

  pgm.createTable('milestone_cheers', {
    milestone_id: { type: 'uuid', notNull: true, references: 'friend_milestones', onDelete: 'CASCADE' },
    from_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    cheer: { type: 'text', notNull: true, check: "cheer IN ('aferin', 'piroz', 'biji', 'destxwes')" },
    at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('milestone_cheers', 'milestone_cheers_pkey', { primaryKey: ['milestone_id', 'from_id'] });
  pgm.createIndex('milestone_cheers', 'from_id');

  pgm.createTable('cheer_told_days', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    day: { type: 'date', notNull: true },
  });
  pgm.addConstraint('cheer_told_days', 'cheer_told_days_pkey', { primaryKey: ['user_id', 'day'] });
};

export const down = (pgm) => {
  pgm.dropTable('cheer_told_days');
  pgm.dropTable('milestone_cheers');
  pgm.dropTable('friend_milestones');
  pgm.dropTable('together_claims');
  pgm.dropTable('together_members');
  pgm.dropTable('together_circles');
  pgm.dropTable('learning_weeks');
};
