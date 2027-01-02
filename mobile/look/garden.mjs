/** Gives the learner a garden that has been tended for weeks: a square full of plants, its paths, and water in the well. */
import pg from 'pg';

const database = new pg.Client({ connectionString: process.env.LOOK_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54329/postgres' });
await database.connect();
const { id } = (await database.query("SELECT id FROM users WHERE username = 'rojda.look'")).rows[0];
/** What grows or stands on which square, how far it has grown, and its level. */
const THINGS = [
  ['apple', 1, 1, 40, 2], ['lavender', 2, 1, 16, 3], ['irises', 4, 1, 16, 3], ['behiv', 5, 1, 40, 2],
  ['beehive', 1, 2, 0, 2], ['tulips', 2, 2, 16, 3], ['sunflowers', 4, 2, 20, 3], ['narcissus', 5, 2, 16, 3],
  ['well', 3, 3, 0, 2],
  ['roses', 1, 4, 20, 3], ['poppies', 2, 4, 16, 3], ['tomatoes', 4, 4, 16, 3], ['pumpkin', 5, 4, 36, 2],
  ['hinar', 1, 5, 40, 2], ['daisies', 2, 5, 12, 3], ['cabbage', 4, 5, 24, 2], ['bench', 5, 5, 0, 1],
];
await database.query('BEGIN');
await database.query('INSERT INTO gardens (user_id) VALUES ($1) ON CONFLICT DO NOTHING', [id]);
await database.query('UPDATE gardens SET level = 2, water = 6, poured = 60, learned_days = 40, fetched_at = now(), tended_on = NULL WHERE user_id = $1', [id]);
await database.query('DELETE FROM garden_things WHERE user_id = $1', [id]);
await database.query('DELETE FROM garden_tiles WHERE user_id = $1', [id]);
for (const [kind, u, v, growth, level] of THINGS) {
  await database.query("INSERT INTO garden_things (user_id, kind, u, v, growth, source, level) VALUES ($1, $2, $3, $4, $5, 'bought', $6)", [id, kind, u, v, growth, level]);
}
for (const at of [1, 2, 4, 5]) {
  await database.query("INSERT INTO garden_tiles (user_id, u, v, kind) VALUES ($1, $2, 3, 'flagstones'), ($1, 3, $2, 'flagstones')", [id, at]);
}
await database.query('COMMIT');
await database.end();
