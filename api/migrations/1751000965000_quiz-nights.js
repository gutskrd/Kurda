/**
 * Quiz nights (Şeva Pirsan) join the multiplayer learning games (api/src/mp).
 *
 * - The lists of games the database keeps take 'quiz': the generic lobbies'
 *   own, every list the play layer keeps and the chats' game cards. Each list
 *   is widened from what it holds when this runs, and the chats' checks keep
 *   every other kind of message they allow now. The wider checks are added NOT
 *   VALID: every row already there passes them, and nothing is scanned.
 * - A lobby may seat up to 51: a member's room of fifty players and its host,
 *   who presents. Other games keep their own smaller limits in code.
 */

const NEW_GAMES = ['quiz'];

/** The tables whose `game` column is checked against a list, with the check's name. */
const GAME_CHECKS = [
  ['game_lobbies', 'game_lobbies_game_check'],
  ['play_invites', 'play_invites_game_check'],
  ['play_rematches', 'play_rematches_game_check'],
  ['game_ratings', 'game_ratings_game_check'],
  ['rated_games', 'rated_games_game_check'],
  ['rating_events', 'rating_events_game_check'],
  ['rated_leaves', 'rated_leaves_game_check'],
  ['rank_preferences', 'rank_preferences_game_check'],
  ['rating_pair_signals', 'rating_pair_signals_game_check'],
  ['rank_season_results', 'rank_season_results_game_check'],
];

/** The chat tables, whose `kind` check names the games a game card may be for. */
const MESSAGE_TABLES = ['dm_messages', 'group_messages'];

/** The most seats a lobby may have, before and after this migration. */
const SEATS_BEFORE = 12;
const SEATS_AFTER = 51;

const list = (games) => `(${games.map((g) => `'${g}'`).join(',')})`;
const literals = (text) => [...text.matchAll(/'([a-z][a-z0-9-]*)'/g)].map((m) => m[1]);
const union = (a, b) => [...new Set([...a, ...b])];
const without = (a, b) => a.filter((g) => !b.includes(g));

async function definition(pgm, table, name) {
  const res = await pgm.db.query(
    `SELECT pg_get_constraintdef(c.oid) AS def FROM pg_constraint c WHERE c.conrelid = to_regclass($1) AND c.conname = $2`,
    [table, name],
  );
  if (!res.rows[0]) throw new Error(`no check ${name} on ${table}`);
  return res.rows[0].def;
}

/** The games list inside a chat table's `kind = 'game'` branch, as Postgres prints it. */
const CARD_GAMES = /game\s*=\s*ANY\s*\(\s*ARRAY\[([^\]]*)\]\s*\)/i;

/** A chat table's kind check with its game cards' list changed and every other branch kept as it is. */
async function rebuildCards(pgm, table, change) {
  const name = `${table}_kind_check`;
  const def = await definition(pgm, table, name);
  const inside = def.match(CARD_GAMES);
  if (!inside) throw new Error(`cannot read the games in ${name}`);
  const body = def
    .replace(/\s+NOT VALID\s*$/i, '')
    .replace(/^CHECK\s*/i, '')
    .replace(CARD_GAMES, `game IN ${list(change(literals(inside[1])))}`);
  pgm.sql(`ALTER TABLE ${table} DROP CONSTRAINT ${name}`);
  pgm.sql(`ALTER TABLE ${table} ADD CONSTRAINT ${name} CHECK ${body} NOT VALID`);
}

const seatsCheck = (most) => `CHECK (min_players BETWEEN 1 AND max_players AND max_players <= ${most})`;

export const up = async (pgm) => {
  for (const [table, name] of GAME_CHECKS) {
    const games = union(literals(await definition(pgm, table, name)), NEW_GAMES);
    pgm.sql(`ALTER TABLE ${table} DROP CONSTRAINT ${name}`);
    pgm.sql(`ALTER TABLE ${table} ADD CONSTRAINT ${name} CHECK (game IN ${list(games)}) NOT VALID`);
  }
  for (const table of MESSAGE_TABLES) await rebuildCards(pgm, table, (games) => union(games, NEW_GAMES));
  pgm.sql(`ALTER TABLE game_lobbies DROP CONSTRAINT game_lobbies_players_range`);
  pgm.sql(`ALTER TABLE game_lobbies ADD CONSTRAINT game_lobbies_players_range ${seatsCheck(SEATS_AFTER)} NOT VALID`);
};

export const down = async (pgm) => {
  const gone = list(NEW_GAMES);
  for (const table of MESSAGE_TABLES) {
    pgm.sql(`DELETE FROM ${table} WHERE kind = 'game' AND game IN ${gone}`);
    await rebuildCards(pgm, table, (games) => without(games, NEW_GAMES));
  }
  // the lobbies last: deleting them takes their seats, moves and invites with them
  for (const [table, name] of [...GAME_CHECKS.slice(1), GAME_CHECKS[0]]) {
    const games = without(literals(await definition(pgm, table, name)), NEW_GAMES);
    pgm.sql(`DELETE FROM ${table} WHERE game IN ${gone}`);
    pgm.sql(`ALTER TABLE ${table} DROP CONSTRAINT ${name}`);
    pgm.sql(`ALTER TABLE ${table} ADD CONSTRAINT ${name} CHECK (game IN ${list(games)}) NOT VALID`);
  }
  pgm.sql(`ALTER TABLE game_lobbies DROP CONSTRAINT game_lobbies_players_range`);
  pgm.sql(`ALTER TABLE game_lobbies ADD CONSTRAINT game_lobbies_players_range ${seatsCheck(SEATS_BEFORE)} NOT VALID`);
};
