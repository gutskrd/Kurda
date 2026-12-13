/**
 * Whether Home shows the day's row over the wall (the streak, today's quests and one button). Hiding it keeps the fire
 * by Home's title, so the day stays one press away; the choice is the account's, so every device follows it.
 */

export const up = (pgm) => {
  pgm.addColumn('users', {
    home_today: { type: 'boolean', notNull: true, default: true },
  });
};

export const down = (pgm) => {
  pgm.dropColumn('users', 'home_today');
};
