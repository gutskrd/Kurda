/** Puts the road's first chapter online with one of its lessons finished yesterday, whose spoken line has a voice to compare with. */
import { readFile } from 'node:fs/promises';
import pg from 'pg';

const LINE = 'Erê, spas!';
const STORE = `http://127.0.0.1:${process.env.LOOK_STORE_PORT ?? 9455}/media/`;
const database = new pg.Client({ connectionString: process.env.LOOK_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54329/postgres' });
await database.connect();
const first = `SELECT l.id FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id JOIN courses c ON c.id = u.course_id
                WHERE c.slug = 'kurmanji-road' AND u.position = 1`;
await database.query(`UPDATE lessons SET status = 'published', published_at = now() WHERE id IN (${first} AND l.version = 1) AND status <> 'published'`);
await database.query(
  `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, correct_count, started_at, expires_at, completed_at)
   SELECT me.id, e.lesson_id, count(*), count(*), now() - interval '20 hours', now(), now() - interval '20 hours'
     FROM exercises e, users me
    WHERE me.username = 'rojda.look' AND e.lesson_id IN (${first})
      AND e.lesson_id IN (SELECT lesson_id FROM exercises WHERE type = 'speaking' AND payload->>'prompt' = $1)
    GROUP BY 1, 2`,
  [LINE],
);
// Any sound will do for its voice: the one of the video on a friend's day.
const key = 'lesson-audio/look-said.mp4';
await fetch(STORE + key, { method: 'PUT', headers: { 'content-type': 'video/mp4' }, body: await readFile(new URL('./day.mp4', import.meta.url)) });
await database.query(
  `INSERT INTO lesson_audio (key, text, media_key, url, content_type, duration_ms, speaker) VALUES ('erê spas', $1, $2, $3, 'audio/mp4', 14000, 'hamo')
   ON CONFLICT (key) DO UPDATE SET media_key = EXCLUDED.media_key, url = EXCLUDED.url`,
  [LINE, key, STORE + key],
);
await database.end();
