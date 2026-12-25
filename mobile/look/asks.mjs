/**
 * Puts a flower in bloom in the learner's garden, and has Hevalo ask for it with one stone missing from the clay oven.
 * Its first week is over, three animals have come, the tortoise waits at the edge for a cabbage, and a pigeon has brought
 * a third postcard.
 */
import pg from 'pg';

const database = new pg.Client({ connectionString: process.env.LOOK_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54329/postgres' });
await database.connect();
const asking = { asked: 8, waiting: [{ n: 8, wants: ['tulips'], given: [] }], lately: ['tulips'], stones: 7, making: {}, goods: {} };
const cards = { kept: [{ card: 'cranes', on: '2026-11-20' }, { card: 'olives', on: '2026-11-28' }], waiting: 'village', brought: 25 };
const { rows } = await database.query(
  `UPDATE gardens SET asking = $1, visitors = $2, cards = $3, learned_days = 8, gift_at = now()
   WHERE user_id = (SELECT id FROM users WHERE username = 'rojda.look') RETURNING user_id`,
  [asking, JSON.stringify(['butterflies', 'hare', 'cat']), cards],
);
if (rows.length === 0) throw new Error('The garden has not been opened yet.');
await database.query(
  "INSERT INTO garden_things (user_id, kind, u, v, growth, source) VALUES ($1, 'tulips', 2, 4, 12, 'bought') ON CONFLICT DO NOTHING",
  [rows[0].user_id],
);
await database.end();
