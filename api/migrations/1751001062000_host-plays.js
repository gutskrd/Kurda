/**
 * Whether a lobby's host plays too or only runs the game. A host who sits out keeps the controls and watches, and the
 * room seats one more so the players keep their places. Quiz-night hosts have always presented, so their rooms say so.
 */

export const up = (pgm) => {
  pgm.addColumns('game_lobbies', { host_plays: { type: 'boolean', notNull: true, default: true } });
  pgm.sql(`UPDATE game_lobbies SET host_plays = false WHERE game = 'quiz'`);
};

export const down = (pgm) => {
  pgm.dropColumns('game_lobbies', ['host_plays']);
};
