/**
 * For the speed test: puts the road's first chapter online, takes back what the learner has begun of its first lesson, so
 * that it opens on its first question, and prints the name that lesson is opened by. A chapter once online stays online.
 */
import pg from 'pg';

const database = new pg.Client({ connectionString: process.env.LOOK_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54329/postgres' });
await database.connect();
const { rows: lessons } = await database.query(
  `SELECT l.id, l.status FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id JOIN courses c ON c.id = u.course_id
   WHERE c.slug = 'kurmanji-road' AND u.position = 1 AND l.version = 1 ORDER BY s.position, l.position`,
);
const waiting = lessons.filter((l) => l.status !== 'published').map((l) => l.id);
await database.query("UPDATE lessons SET status = 'published', published_at = now() WHERE id = ANY($1)", [waiting]);
await database.query("DELETE FROM lesson_sessions WHERE lesson_id = $1 AND user_id = (SELECT id FROM users WHERE username = 'rojda.look')", [lessons[0].id]);
await database.end();
console.log(lessons[0].id);
