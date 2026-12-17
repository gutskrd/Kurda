/**
 * *qet*, the Kurdish word for "at all" and "never", where the road had *hîç*, a word Kurmancî shares with Turkish and
 * Persian. The files say *qet* already; a published lesson never follows its file again (content/road-seed.ts), so each
 * field is set here as in 1751001080000, and unit 4's tip follows. Detective cases and stories follow their files on
 * the next start.
 *
 * A field changes only while it still holds the earlier text, so an editor's own change is kept and a second run changes
 * nothing. Listening items saying the new lines wait for their recordings, like any item with nothing to play.
 */

// [unit, skill, lesson, exercise, path in the payload, the earlier text, the text now]
const EDITS = [
  [4, 4, 1, 3, ['say'], 'Ez nizanim! Ez hîç nizanim!', 'Ez nizanim! Ez qet nizanim!'],
  [4, 4, 1, 3, ['prompt'], 'Ez nizanim! Ez hîç nizanim!', 'Ez nizanim! Ez qet nizanim!'],
  [4, 4, 1, 3, ['new', 0, 'ku'], 'hîç', 'qet'],
  [4, 4, 1, 5, ['say'], 'Ez nizanim! Ez hîç nizanim!', 'Ez nizanim! Ez qet nizanim!'],
  [4, 4, 1, 5, ['options', 0], 'hîç', 'qet'],
  [4, 4, 1, 9, ['prompt'], 'Ez nizanim! Ez hîç nizanim!', 'Ez nizanim! Ez qet nizanim!'],
  [4, 4, 1, 9, ['reference'], 'Ez nizanim! Ez hîç nizanim!', 'Ez nizanim! Ez qet nizanim!'],
  [4, 4, 1, 16, ['say'], 'Ez nizanim! Ez hîç nizanim!', 'Ez nizanim! Ez qet nizanim!'],
  [4, 4, 1, 16, ['prompt'], 'Ez nizanim! Ez hîç nizanim!', 'Ez nizanim! Ez qet nizanim!'],
  [4, 4, 2, 10, ['accepted', 0], 'Ez nizanim! Ez hîç nizanim!', 'Ez nizanim! Ez qet nizanim!'],
  [4, 4, 3, 4, ['say'], 'Na! Hevalo hîç sêvan naxwe. Ew ji sêvan hez nake!', 'Na! Hevalo qet sêvan naxwe. Ew ji sêvan hez nake!'],
  [4, 4, 3, 4, ['prompt'], 'Na! Hevalo hîç sêvan naxwe. Ew ji sêvan hez nake!', 'Na! Hevalo qet sêvan naxwe. Ew ji sêvan hez nake!'],
  [4, 4, 3, 11, ['lines', 2, 'text'], 'Na! Hevalo hîç sêvan naxwe. Ew ji sêvan hez nake!', 'Na! Hevalo qet sêvan naxwe. Ew ji sêvan hez nake!'],
  [4, 4, 3, 14, ['options', 0], 'Na! Hevalo hîç sêvan naxwe. Ew ji sêvan hez nake!', 'Na! Hevalo qet sêvan naxwe. Ew ji sêvan hez nake!'],
  [4, 4, 3, 14, ['options', 1], 'Na! Hevalo hîç sêvan naxivim. Ew ji sêvan hez nake!', 'Na! Hevalo qet sêvan naxivim. Ew ji sêvan hez nake!'],
  [4, 4, 3, 14, ['options', 2], 'Na! Hamo hîç sêvan naxwe. Ew ji sêvan hez nake!', 'Na! Hamo qet sêvan naxwe. Ew ji sêvan hez nake!'],
  [4, 4, 4, 1, ['say'], 'Na! Hevalo hîç sêvan naxwe. Ew ji sêvan hez nake!', 'Na! Hevalo qet sêvan naxwe. Ew ji sêvan hez nake!'],
  [4, 4, 4, 1, ['prompt'], 'Na! Hevalo hîç sêvan naxwe. Ew ji sêvan hez nake!', 'Na! Hevalo qet sêvan naxwe. Ew ji sêvan hez nake!'],
  [4, 4, 4, 7, ['say'], 'Ez nizanim! Ez hîç nizanim!', 'Ez nizanim! Ez qet nizanim!'],
  [4, 4, 4, 7, ['options', 0], 'hîç', 'qet'],
  [5, 1, 1, 13, ['options', 2], 'hîç', 'qet'],
  [5, 2, 3, 5, ['options', 2], 'hîç', 'qet'],
  [7, 4, 1, 8, ['say'], 'Ez hîç natirsim, ez ji ser agir baz didim!', 'Ez qet natirsim, ez ji ser agir baz didim!'],
  [7, 4, 1, 8, ['prompt'], 'Ez hîç natirsim, ez ji ser agir baz didim!', 'Ez qet natirsim, ez ji ser agir baz didim!'],
  [7, 4, 1, 11, ['say'], 'Ez hîç natirsim, ez ji ser agir baz didim!', 'Ez qet natirsim, ez ji ser agir baz didim!'],
  [7, 4, 1, 11, ['prompt'], 'Ez hîç natirsim, ez ji ser agir ___ didim!', 'Ez qet natirsim, ez ji ser agir ___ didim!'],
  [7, 4, 1, 12, ['options', 2], 'Ez hîç natirsim, ez ji ser agir baz didim!', 'Ez qet natirsim, ez ji ser agir baz didim!'],
  [7, 4, 1, 15, ['prompt'], 'Ez hîç natirsim, ez ji ser agir baz didim!', 'Ez qet natirsim, ez ji ser agir baz didim!'],
  [7, 4, 1, 15, ['reference'], 'Ez hîç natirsim, ez ji ser agir baz didim!', 'Ez qet natirsim, ez ji ser agir baz didim!'],
  [7, 4, 4, 2, ['options', 0], 'Ez hîç natirsim, ez ji ser agir baz didim!', 'Ez qet natirsim, ez ji ser agir baz didim!'],
  [7, 4, 4, 2, ['options', 1], 'Ez hîç natirse, ez ji ser agir baz didim!', 'Ez qet natirse, ez ji ser agir baz didim!'],
  [8, 4, 1, 10, ['accepted', 0], 'Ez hîç natirsim, ez ji ser agir baz didim!', 'Ez qet natirsim, ez ji ser agir baz didim!'],
];

// The unit 4, skill 4 tip's two example lines.
const TIPS = [
  [4, 4, 'Na! Hevalo hîç sêvan ==na==xwe.', 'Na! Hevalo qet sêvan ==na==xwe.'],
  [4, 4, 'Ez hîç nizanim!', 'Ez qet nizanim!'],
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

  for (const [unit, skill, before, now] of TIPS) {
    await pgm.db.query(
      `UPDATE skills s SET grammar_md = replace(s.grammar_md, $3, $4)
         FROM units u JOIN courses c ON c.id = u.course_id
        WHERE s.unit_id = u.id AND c.slug = 'kurmanji-road' AND u.position = $1 AND s.position = $2
          AND strpos(s.grammar_md, $3) > 0`,
      [unit, skill, before, now],
    );
  }
};

// Both words are good Kurmancî, so there is nothing to put back.
export const down = () => {};
