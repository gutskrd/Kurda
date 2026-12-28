/** Puts the road's first chapter online and makes the learner a member, so that the Hevalo book can be opened and read. */
import pg from 'pg';

const database = new pg.Client({ connectionString: process.env.LOOK_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54329/postgres' });
await database.connect();
await database.query(
  `UPDATE lessons SET status = 'published', published_at = now()
   WHERE id IN (SELECT l.id FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id JOIN courses c ON c.id = u.course_id
                WHERE c.slug = 'kurmanji-road' AND u.position = 1 AND l.version = 1 AND l.status <> 'published')`,
);
await database.query("UPDATE users SET premium_until = now() + interval '30 days' WHERE username = 'rojda.look'");
await database.end();
