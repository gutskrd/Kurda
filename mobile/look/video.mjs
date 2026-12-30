/**
 * Puts a video on a friend's day, as the only one of theirs the learner has not seen, and makes the learner a member, who
 * may record one. The server would need a minute and a program of its own to make one ready, so it goes straight in. Another
 * lies on the day of somebody the learner does not follow, for Home to show between the posts.
 */
import { readFile } from 'node:fs/promises';
import { Redis } from 'ioredis';
import pg from 'pg';

const STORE = `http://127.0.0.1:${process.env.LOOK_STORE_PORT ?? 9455}/media/`;
const database = new pg.Client({ connectionString: process.env.LOOK_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54329/postgres' });
await database.connect();
const { rows } = await database.query("SELECT id, username FROM users WHERE username IN ('rojda.look', 'baran.look')");
const [me, friend] = ['rojda.look', 'baran.look'].map((name) => rows.find((row) => row.username === name).id);
await database.query("UPDATE users SET premium_until = now() + interval '30 days' WHERE id = $1", [me]);

const keep = async (of, file, type, kind, ms = null) => {
  const body = await readFile(new URL(file, import.meta.url));
  const key = `roj-video/${crypto.randomUUID()}.${file.split('.').at(-1)}`;
  await fetch(STORE + key, { method: 'PUT', headers: { 'content-type': type }, body });
  await database.query(
    `INSERT INTO media_uploads (key, content_type, content_length, confirmed_at, scan_status, uploader_id, kind, width, height, sound_ms)
     VALUES ($1, $2, $3, now(), 'cleared', $4, $5, 360, 640, $6)`,
    [key, type, body.length, of, kind, ms],
  );
  return key;
};
const share = async (of) => {
  const video = await keep(of, './day.mp4', 'video/mp4', 'roj-video', 14_000);
  const picture = await keep(of, './day.jpg', 'image/jpeg', 'roj-video-poster');
  await database.query(
    `INSERT INTO roj_items (author_id, kind, picture_key, video_key, layers, expires_at, audience, answers)
     VALUES ($1, 'video', $2, $3, '{"texts":[],"stickers":[]}', now() + interval '1 day', 'everyone', 'everyone')`,
    [of, picture, video],
  );
};
await database.query('INSERT INTO roj_seen (roj_id, viewer_id) SELECT id, $1 FROM roj_items WHERE author_id = $2 ON CONFLICT DO NOTHING', [me, friend]);
await share(friend);
await database.query(
  `INSERT INTO users (email, username, display_name, birth_year, birth_month, email_verified_at, created_at)
   SELECT 'narin.look@example.com', 'narin.look', 'Narîn', 1994, 5, now(), now() - interval '200 days'
    WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = 'narin.look')`,
);
const { rows: [passing] } = await database.query("SELECT id FROM users WHERE username = 'narin.look'");
await share(passing.id);
await database.end();

// The server keeps the days that may come by for a minute.
const redis = new Redis(process.env.LOOK_REDIS_URL ?? 'redis://127.0.0.1:63799');
const kept = await redis.keys('*home*days*');
if (kept.length > 0) await redis.del(kept);
await redis.quit();
