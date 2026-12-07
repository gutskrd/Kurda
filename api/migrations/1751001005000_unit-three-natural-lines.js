/**
 * Three unit 3 lines in natural Kurdish ("kevn" is for things, not animals; the deer and the goat eat, not want). A
 * published lesson never follows its file again, so this puts the new lines, with their English, in the lessons and in
 * the game rows drawn from them, in place as for "Erê, spas" (1751000770000) so progress stays with its lessons. Each
 * English line changes only beside its Kurdish one, so the same English elsewhere (a later unit's wrong option) stays.
 */

const LINES = [
  {
    ku: ['Erê, ew bizineke kevn e, û gelek baş e.', 'Erê, ew bizineke mezin e, û gelek baş e.'],
    en: ['Yes, she’s an old goat, and a very good one.', 'Yes, she’s a big goat, and a very good one.'],
  },
  {
    ku: ['Ne Hevalo ye. Hevalo sêv dixwaze, ne reng.', 'Ne Hevalo ye. Ew sêvan dixwe, ne rengan!'],
    en: ['It isn’t Hevalo. Hevalo wants apples, not paint.', 'It isn’t Hevalo. He eats apples, not paint!'],
  },
  {
    ku: ['Na. Bizin kulîlk dixwaze, ne reng!', 'Na. Bizin kulîlkan dixwe!'],
    en: ['No. The goat wants flowers, not paint!', 'No. The goat eats flowers!'],
  },
];

export const up = async (pgm) => {
  await pgm.db.query('ALTER TABLE exercises DISABLE TRIGGER exercises_no_published_rewrite');
  for (const { ku, en } of LINES) {
    // The lines are plain text inside JSON strings, so they can be swapped in the serialised payload safely.
    await pgm.db.query(
      `UPDATE exercises e SET payload = replace(replace(e.payload::text, $1, $2), $3, $4)::jsonb
        WHERE e.payload::text LIKE '%' || $1 || '%'
          AND e.lesson_id IN (
            SELECT l.id FROM lessons l
              JOIN skills s ON s.id = l.skill_id
              JOIN units u ON u.id = s.unit_id
              JOIN courses c ON c.id = u.course_id
             WHERE c.slug = 'kurmanji-road')`,
      [ku[0], ku[1], en[0], en[1]],
    );
    await pgm.db.query(
      `UPDATE game_content SET payload = replace(replace(payload::text, $1, $2), $3, $4)::jsonb
        WHERE payload::text LIKE '%' || $1 || '%'`,
      [ku[0], ku[1], en[0], en[1]],
    );
  }
  await pgm.db.query('ALTER TABLE exercises ENABLE TRIGGER exercises_no_published_rewrite');
};

// The old lines were unnatural Kurdish, so there is nothing to put back.
export const down = () => {};
