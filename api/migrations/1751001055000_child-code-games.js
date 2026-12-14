/**
 * Whether a parent lets their child's profile join games nobody types in with a code from someone outside the family.
 * Off until the parent says yes, so a child meets no stranger's game by default.
 */

export const up = (pgm) => {
  pgm.addColumn('child_profiles', {
    code_games_allowed: { type: 'boolean', notNull: true, default: false },
  });
};

export const down = (pgm) => {
  pgm.dropColumn('child_profiles', 'code_games_allowed');
};
