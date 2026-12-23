/**
 * How each learner has done in each game played alone, per variety and difficulty: their best round, the rounds they
 * finished and the ones they won. Rounds themselves are deleted after a while (games/solo.ts `housekeeping`); this one
 * small row per game stays, so a best is never lost.
 */
export const shorthands = undefined;

export const up = (pgm) => {
  pgm.createTable('game_records', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    game: { type: 'text', notNull: true },
    dialect: { type: 'text', notNull: true },
    difficulty: { type: 'text', notNull: true },
    /** the most items right on the first try in one round, and how many that round had */
    best: { type: 'smallint', notNull: true },
    best_of: { type: 'smallint', notNull: true },
    rounds: { type: 'integer', notNull: true, default: 1 },
    won: { type: 'integer', notNull: true, default: 0 },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('game_records', 'game_records_pkey', { primaryKey: ['user_id', 'game', 'dialect', 'difficulty'] });
  pgm.addConstraint('game_records', 'game_records_dialect_check', { check: "dialect IN ('kmr', 'ckb')" });
  pgm.addConstraint('game_records', 'game_records_difficulty_check', { check: "difficulty IN ('beginner', 'intermediate', 'advanced')" });
  pgm.addConstraint('game_records', 'game_records_best_check', { check: 'best BETWEEN 0 AND best_of' });
  // the rounds still kept count towards it
  pgm.sql(`
    INSERT INTO game_records (user_id, game, dialect, difficulty, best, best_of, rounds, won)
    SELECT DISTINCT ON (user_id, game, dialect, difficulty) user_id, game, dialect, difficulty, first_try_count, total_count,
           count(*) OVER whole, count(*) FILTER (WHERE CASE WHEN game = 'detective' THEN results->'items'->-1->>'correct' = 'true' ELSE first_try_count = total_count END) OVER whole
      FROM game_sessions WHERE finished_at IS NOT NULL AND total_count > 0
    WINDOW whole AS (PARTITION BY user_id, game, dialect, difficulty)
     ORDER BY user_id, game, dialect, difficulty, first_try_count DESC, finished_at DESC;`);
};

export const down = (pgm) => {
  pgm.dropTable('game_records');
};
