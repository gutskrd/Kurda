/**
 * Peyvok in both dialects: each game and each day's scheduled word belongs to a dialect, so a learner of Soranî gets a
 * Soranî daily word of their own beside the Kurmancî one, the same for everyone that day.
 *
 * Every game and schedule row so far was Kurmancî, which is what the default says. The one-daily-per-difficulty rule
 * now holds per dialect: a player may play the Kurmancî and the Soranî daily at each difficulty on the same day.
 */

export const up = (pgm) => {
  pgm.addColumn('wordle_games', {
    dialect: { type: 'text', notNull: true, default: 'kmr', check: `dialect IN ('kmr', 'ckb')` },
  });
  pgm.dropIndex('wordle_games', ['user_id', 'day_index', 'difficulty'], { name: 'wordle_games_one_daily_per_difficulty' });
  pgm.createIndex('wordle_games', ['user_id', 'day_index', 'difficulty', 'dialect'], {
    name: 'wordle_games_one_daily_per_difficulty',
    unique: true,
    where: `mode = 'daily'`,
  });

  pgm.addColumn('wordle_daily', {
    dialect: { type: 'text', notNull: true, default: 'kmr', check: `dialect IN ('kmr', 'ckb')` },
  });
  pgm.dropConstraint('wordle_daily', 'wordle_daily_pkey');
  pgm.addConstraint('wordle_daily', 'wordle_daily_pkey', { primaryKey: ['day_index', 'difficulty', 'dialect'] });
};

/** Back to Kurmancî only: the Soranî games and schedule rows go, since the older tables cannot tell them apart. */
export const down = (pgm) => {
  pgm.sql(`DELETE FROM wordle_daily WHERE dialect <> 'kmr'`);
  pgm.dropConstraint('wordle_daily', 'wordle_daily_pkey');
  pgm.addConstraint('wordle_daily', 'wordle_daily_pkey', { primaryKey: ['day_index', 'difficulty'] });
  pgm.dropColumn('wordle_daily', 'dialect');

  pgm.sql(`DELETE FROM wordle_games WHERE dialect <> 'kmr'`);
  pgm.dropIndex('wordle_games', ['user_id', 'day_index', 'difficulty', 'dialect'], { name: 'wordle_games_one_daily_per_difficulty' });
  pgm.createIndex('wordle_games', ['user_id', 'day_index', 'difficulty'], {
    name: 'wordle_games_one_daily_per_difficulty',
    unique: true,
    where: `mode = 'daily'`,
  });
  pgm.dropColumn('wordle_games', 'dialect');
};
