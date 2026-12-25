/** Has Home forget what it has shown the made-up people, so each walk that reads it meets every post. */
import pg from 'pg';

const database = new pg.Client({ connectionString: 'postgres://postgres@127.0.0.1:54329/postgres' });
await database.connect();
await database.query("DELETE FROM home_seen WHERE user_id IN (SELECT id FROM users WHERE username LIKE '%.look')");
await database.end();
