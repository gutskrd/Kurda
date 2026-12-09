/**
 * The course is called the Kurmanji Path, as both apps call the learning path. A course row and a published lesson never
 * follow their files again, so this renames the course's English title and that of its last lesson, which is named after
 * it. The lesson catalogues are keyed by the new English, so every language follows.
 */

const OLD = 'The Kurmanji Road';
const NEW = 'The Kurmanji Path';

async function rename(pgm, from, to) {
  await pgm.db.query(`UPDATE courses SET title_en = $2 WHERE slug = 'kurmanji-road' AND title_en = $1`, [from, to]);
  await pgm.db.query('ALTER TABLE lessons DISABLE TRIGGER lessons_no_published_rewrite');
  await pgm.db.query(
    `UPDATE lessons l SET title_en = $2
       FROM skills s
       JOIN units u ON u.id = s.unit_id
       JOIN courses c ON c.id = u.course_id
      WHERE l.skill_id = s.id AND c.slug = 'kurmanji-road' AND l.title_en = $1`,
    [from, to],
  );
  await pgm.db.query('ALTER TABLE lessons ENABLE TRIGGER lessons_no_published_rewrite');
}

export const up = (pgm) => rename(pgm, OLD, NEW);

export const down = (pgm) => rename(pgm, NEW, OLD);
