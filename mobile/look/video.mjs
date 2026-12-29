/**
 * Puts a video on a friend's day, as the only one of theirs the learner has not seen, and makes the learner a member, who
 * may record one. The server would need a minute and a program of its own to make one ready, so it goes straight in.
 */
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const STORE = `http://127.0.0.1:${process.env.LOOK_STORE_PORT ?? 9455}/media/`;
const database = new pg.Client({ connectionString: process.env.LOOK_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54329/postgres' });
await database.connect();
const { rows } = await database.query("SELECT id, username FROM users WHERE username IN ('rojda.look', 'baran.look')");
const [me, friend] = ['rojda.look', 'baran.look'].map((name) => rows.find((row) => row.username === name).id);
await database.query("UPDATE users SET premium_until = now() + interval '30 days' WHERE id = $1", [me]);

const keep = async (file, type, kind, ms = null) => {
  const body = await readFile(new URL(file, import.meta.url));
  const key = `roj-video/${crypto.randomUUID()}.${file.split('.').at(-1)}`;
  await fetch(STORE + key, { method: 'PUT', headers: { 'content-type': type }, body });
  await database.query(
    `INSERT INTO media_uploads (key, content_type, content_length, confirmed_at, scan_status, uploader_id, kind, width, height, sound_ms)
     VALUES ($1, $2, $3, now(), 'cleared', $4, $5, 360, 640, $6)`,
    [key, type, body.length, friend, kind, ms],
  );
  return key;
};
const video = await keep('./day.mp4', 'video/mp4', 'roj-video', 14_000);
const picture = await keep('./day.jpg', 'image/jpeg', 'roj-video-poster');
await database.query('INSERT INTO roj_seen (roj_id, viewer_id) SELECT id, $1 FROM roj_items WHERE author_id = $2 ON CONFLICT DO NOTHING', [me, friend]);
await database.query(
  `INSERT INTO roj_items (author_id, kind, picture_key, video_key, layers, expires_at, audience, answers)
   VALUES ($1, 'video', $2, $3, '{"texts":[],"stickers":[]}', now() + interval '1 day', 'everyone', 'everyone')`,
  [friend, picture, video],
);
await database.end();
