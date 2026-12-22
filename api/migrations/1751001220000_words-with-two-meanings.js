/**
 * One English word can stand for two Kurdish ones: "spring" for *kanî* and *bihar*, "uncle" for *xal* and *mam*, "you" for
 * *tu* and *hûn*. A lesson's translations are found by its English, so both Kurdish words got the same translation, and
 * *bihar* read as a source of water. The files now name each apart. A published lesson never follows its file again
 * (content/road-seed.ts), so each field is set here as in 1751001100000.
 *
 * A field changes only while it still holds the earlier text, so an editor's own change is kept and a second run changes
 * nothing.
 */

// [unit, skill, lesson, exercise, path in the payload, the earlier text, the text now]
const EDITS = [
  [1, 1, 3, 1, ['new', 0, 'en'], 'you', 'you (one person)'],
  [1, 1, 3, 1, ['new', 1, 'en'], 'are', 'are (with tu)'],
  [1, 3, 1, 2, ['new', 0, 'en'], 'your; you', 'your; you (one person)'],
  [2, 1, 2, 1, ['new', 0, 'en'], 'are', 'are (several)'],
  [2, 1, 2, 1, ['new', 1, 'en'], 'you', 'you (several people)'],
  [6, 2, 1, 2, ['options', 0], 'uncle', 'uncle (mother’s brother)'],
  [6, 2, 1, 10, ['pairs', 0, 'right'], 'uncle', 'uncle (mother’s brother)'],
  [6, 2, 2, 2, ['options', 0], 'uncle', 'uncle (father’s brother)'],
  [6, 2, 2, 2, ['options', 1], 'aunt', 'aunt (father’s sister)'],
  [6, 2, 2, 7, ['new', 0, 'en'], 'your; you', 'your; you (several people)'],
  [6, 2, 4, 10, ['pairs', 0, 'right'], 'uncle', 'uncle (father’s brother)'],
  [6, 3, 1, 6, ['pairs', 1, 'right'], 'aunt', 'aunt (mother’s sister)'],
  [6, 3, 4, 11, ['pairs', 3, 'right'], 'aunt', 'aunt (mother’s sister)'],
  [6, 3, 4, 11, ['pairs', 4, 'right'], 'uncle', 'uncle (father’s brother)'],
  [6, 4, 1, 16, ['pairs', 4, 'right'], 'aunt', 'aunt (mother’s sister)'],
  [7, 1, 1, 4, ['new', 1, 'en'], 'cold', 'the cold'],
  [7, 1, 2, 3, ['new', 0, 'en'], 'spring', 'spring (the season)'],
  [7, 1, 2, 4, ['options', 1], 'spring', 'spring (the season)'],
  [7, 2, 4, 10, ['pairs', 4, 'right'], 'uncle', 'uncle (mother’s brother)'],
  [7, 3, 1, 11, ['pairs', 3, 'right'], 'uncle', 'uncle (father’s brother)'],
  [8, 1, 1, 10, ['pairs', 5, 'right'], 'aunt', 'aunt (mother’s sister)'],
  [9, 1, 1, 7, ['pairs', 0, 'right'], 'before', 'before, earlier'],
  [9, 1, 4, 13, ['pairs', 1, 'right'], 'before', 'before, earlier'],
  [9, 2, 4, 7, ['pairs', 5, 'right'], 'uncle', 'uncle (father’s brother)'],
  [9, 3, 1, 4, ['new', 0, 'en'], 'first', 'first, to begin with'],
  [9, 3, 1, 10, ['pairs', 1, 'right'], 'before', 'before, earlier'],
];

const AT = `SELECT l.id FROM lessons l
              JOIN skills s ON s.id = l.skill_id
              JOIN units u ON u.id = s.unit_id
              JOIN courses c ON c.id = u.course_id
             WHERE c.slug = 'kurmanji-road' AND u.position = $1 AND s.position = $2 AND l.position = $3 AND l.status = 'published'`;

export const up = async (pgm) => {
  await pgm.db.query('ALTER TABLE exercises DISABLE TRIGGER exercises_no_published_rewrite');
  for (const [unit, skill, lesson, position, path, before, now] of EDITS) {
    await pgm.db.query(
      `UPDATE exercises e SET payload = jsonb_set(e.payload, $5::text[], to_jsonb($7::text), false)
        WHERE e.position = $4 AND e.lesson_id IN (${AT}) AND e.payload #>> $5::text[] = $6::text`,
      [unit, skill, lesson, position, path.map(String), before, now],
    );
  }
  await pgm.db.query('ALTER TABLE exercises ENABLE TRIGGER exercises_no_published_rewrite');
};

// The earlier labels were unclear, so there is nothing to put back.
export const down = () => {};
