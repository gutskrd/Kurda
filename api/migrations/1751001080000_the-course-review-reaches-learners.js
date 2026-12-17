/**
 * The course review's corrections, put into the published road lessons: "Roj baş" is "Good day", the animal is *ajal*,
 * a few wrong options and glosses are put right, more right answers are accepted, the family words say whose uncle or
 * aunt they are, and one lesson title and three tip lines follow. A published lesson never follows its file again
 * (content/road-seed.ts), so each changed field is set in place here, as in 1751001005000, and progress and recordings
 * stay with their lessons. The lesson catalogues already hold the new English, so every language follows.
 *
 * A field changes only while it still holds the file's earlier text, and an added answer goes in only where the list
 * still ends there, so an editor's own change is never undone and a second run changes nothing. The unit 3 listening item
 * now asks for "Ez ajal im!"; until the audio studio has that line it is put off like any item with nothing to play.
 */

// [unit, skill, lesson, exercise, path in the payload, the earlier text (null: a new answer at the end), the text now]
const EDITS = [
  [1, 4, 3, 1, ['options', 1], 'Good morning!', 'Good day!'],
  [1, 4, 3, 3, ['new', 0, 'en'], 'Good morning!', 'Good day!'],
  [1, 4, 3, 3, ['options', 0], 'Good morning!', 'Good day!'],
  [1, 4, 3, 8, ['lines', 0, 'en'], 'Good morning! How are you?', 'Good day! How are you?'],
  [1, 4, 3, 8, ['lines', 1, 'en'], 'Good morning! I’m fine, thanks.', 'Good day! I’m fine, thanks.'],
  [1, 4, 4, 1, ['options', 0], 'Good morning!', 'Good day!'],
  [1, 4, 4, 16, ['pairs', 0, 'right'], 'Good morning!', 'Good day!'],
  [2, 1, 3, 3, ['new', 0, 'ku'], 'ajel', 'ajal'],
  [2, 1, 3, 3, ['prompt'], 'Ez ajel im!', 'Ez ajal im!'],
  [2, 1, 3, 3, ['say'], 'Ez ajel im!', 'Ez ajal im!'],
  [2, 1, 3, 5, ['lines', 2, 'text'], 'Ez ajel im!', 'Ez ajal im!'],
  [2, 1, 3, 5, ['prompt'], 'Kî ajel e?', 'Kî ajal e?'],
  [2, 1, 3, 9, ['options', 2], 'Ez ajel im.', 'Ez ajal im.'],
  [2, 1, 3, 15, ['prompt'], 'Ez ajel im!', 'Ez ajal im!'],
  [2, 1, 3, 15, ['say'], 'Ez ajel im!', 'Ez ajal im!'],
  [2, 1, 3, 16, ['accepted', 0], 'Ez ajel im!', 'Ez ajal im!'],
  [2, 1, 4, 2, ['accepted', 0], 'Ez ajel im!', 'Ez ajal im!'],
  [3, 1, 1, 13, ['prompt'], 'Ez ajel im!', 'Ez ajal im!'],
  [3, 1, 1, 13, ['say'], 'Ez ajel im!', 'Ez ajal im!'],
  [3, 2, 2, 14, ['accepted', 0], 'Ez ajel im!', 'Ez ajal im!'],
  [3, 4, 3, 11, ['lines', 5, 'en'], 'To town? Great!', 'In town? Great!'],
  [5, 1, 4, 5, ['pairs', 5, 'right'], 'nobody', 'person; anyone'],
  [5, 4, 3, 11, ['options', 1], 'Carinan? Na! Bawer bikin, soza min soz e!', 'Carinan? Na! Bawer bike, soza min ne soz e!'],
  [5, 4, 4, 10, ['options', 1], 'Carinan? Na! Bawer bikin, soza min soz e!', 'Carinan? Na! Bawer bike, soza min ne soz e!'],
  [5, 4, 4, 13, ['options', 1], 'Baş e. Kerem bikin, em berî otobûsê çay vedixwin!', 'Baş e. Kerem bike, em berî otobûsê av vedixwin!'],
  [6, 1, 1, 3, ['options', 1], 'bilêt', 'bilêtên'],
  [6, 1, 2, 12, ['accepted', 5], null, 'Rasterast herin, kolan li rastê ye.'],
  [6, 1, 2, 15, ['accepted', 1], null, 'Li çepê here!'],
  [6, 1, 4, 4, ['options', 1], 'bilêt', 'bilêtên'],
  [
    6, 2, 1, 2, ['new', 0, 'en'],
    'uncle; xalo is also how you call an older man warmly',
    'uncle (mother’s brother); xalo is also how you call an older man warmly',
  ],
  [6, 2, 1, 7, ['accepted', 1], null, 'Were hundir, rûne!'],
  [6, 2, 2, 1, ['new', 0, 'en'], 'uncle', 'uncle (father’s brother)'],
  [6, 2, 2, 1, ['new', 1, 'en'], 'aunt', 'aunt (father’s sister)'],
  [6, 2, 2, 10, ['accepted', 1], null, 'Bibêjin, çay an av?'],
  [6, 2, 2, 14, ['accepted', 1], null, 'Xalê min û meta min tên.'],
  [6, 2, 2, 16, ['accepted', 2], null, 'Mala me mala te ye!'],
  [6, 2, 3, 16, ['accepted', 2], null, 'Ji Şêro netirsin! Ew tiştekî nake.'],
  [6, 2, 4, 4, ['accepted', 1], null, 'Mala me mala te ye!'],
  [6, 3, 1, 1, ['new', 2, 'en'], 'aunt', 'aunt (mother’s sister)'],
  [6, 3, 1, 10, ['accepted', 4], null, 'Divê ez biçim cem meta xwe.'],
  [6, 3, 1, 10, ['accepted', 5], null, 'Divê ez biçim mala meta xwe.'],
  [6, 3, 2, 3, ['options', 1], 'firax', 'sêvan'],
  [6, 3, 2, 6, ['options', 1], 'alîkarî', 'alîkariyên'],
  [6, 3, 4, 7, ['options', 1], 'alîkarî', 'alîkariyên'],
  [6, 4, 2, 1, ['new', 0, 'en'], 'how much, how far', 'how much, how many'],
  [6, 4, 2, 2, ['options', 1], 'how much, how far', 'how much, how many'],
  [7, 1, 1, 1, ['new', 1, 'en'], 'to fall', 'to fall (of rain or snow)'],
  [7, 2, 3, 11, ['options', 1], 'Kawa li serên çiyayan agir çêdike, û bihar vedigere.', 'Kawa li ser çiyayan agir çêdikin, û bihar vedigere.'],
  [7, 2, 4, 5, ['options', 1], 'Kawa li serên çiyayan agir çêdike, û bihar vedigere.', 'Kawa li ser çiyayan agir çêdikin, û bihar vedigere.'],
  [7, 3, 3, 13, ['accepted', 1], null, 'Ev çira ya kê ye?'],
  [9, 3, 2, 1, ['new', 1, 'en'], 'all on own', 'all on one’s own'],
  [10, 3, 1, 5, ['options', 0], 'She used to swim in the lake every afternoon.', 'She used to swim in the lake every day at noon.'],
  [10, 3, 1, 5, ['options', 1], 'She used to fish in the lake every afternoon.', 'She used to fish in the lake every day at noon.'],
  [10, 3, 1, 10, ['prompt'], 'She used to swim in the lake every afternoon.', 'She used to swim in the lake every day at noon.'],
  [10, 3, 1, 13, ['accepted', 0], 'She used to swim in the lake every afternoon.', 'She used to swim in the lake every day at noon.'],
  [10, 3, 1, 13, ['accepted', 1], null, 'She used to swim in the lake every noon.'],
  [10, 3, 4, 10, ['options', 1], 'Nozdeh havînan dayika wê lorî jê re digotin.', 'Nozdeh zivistanan dayika wê lorî jê re digot.'],
  [10, 3, 4, 11, ['accepted', 0], 'She used to swim in the lake every afternoon.', 'She used to swim in the lake every day at noon.'],
  [10, 3, 4, 11, ['accepted', 1], null, 'She used to swim in the lake every noon.'],
  [11, 1, 3, 13, ['options', 1], 'pêşniyar', 'pêşniyarên'],
  [11, 1, 4, 3, ['options', 1], 'pêşniyar', 'pêşniyarên'],
  [11, 2, 1, 1, ['new', 0, 'en'], 'has …ed', 'has / have …ed'],
  [11, 2, 1, 1, ['new', 0, 'ku'], '-iye / -ye (çûne)', '-iye / -ye, -ine / -ne (çûne)'],
  [11, 4, 4, 16, ['accepted', 1], null, 'Ji nişka ve tiştek qewimî.'],
  [12, 1, 2, 2, ['new', 0, 'en'], 'be; I am', 'be: (if) I am, you are, he/she is, they are'],
];

// [unit, skill, lesson, the English title before, the title now]
const TITLE = [1, 4, 4, 'Good morning, Sêvan!', 'Good day, Sêvan!'];

// [unit, skill, the tip line before, the line now]
const TIPS = [
  [
    3, 1,
    '**Xezo:** With a “he” word, it’s *-î* instead of *-ê*.',
    '**Xezo:** With a “he” word, *ev* turns into *vî*, and the word can take *-î* instead of *-ê*.',
  ],
  [6, 1, '- **Li baj==ê==r? Aferîn!** To town? Great!', '- **Li baj==ê==r? Aferîn!** In town? Great!'],
  [
    10, 3,
    '- **==Wê== her nîvro li golê avjenî ==di==kir.** She used to swim in the lake every afternoon.',
    '- **==Wê== her nîvro li golê avjenî ==di==kir.** She used to swim in the lake every day at noon.',
  ],
];

// The game sentences drawn from these lessons: [Kurdish before, Kurdish now, English before, English now].
const GAME_LINES = [
  ['Roj baş! Tu çawa yî?', 'Roj baş! Tu çawa yî?', 'Good morning! How are you?', 'Good day! How are you?'],
  ['Roj baş! Ez baş im, spas.', 'Roj baş! Ez baş im, spas.', 'Good morning! I’m fine, thanks.', 'Good day! I’m fine, thanks.'],
  ['Ez ajel im!', 'Ez ajal im!', 'I’m an animal!', 'I’m an animal!'],
  ['Li bajêr? Aferîn!', 'Li bajêr? Aferîn!', 'To town? Great!', 'In town? Great!'],
  [
    'Wê her nîvro li golê avjenî dikir.',
    'Wê her nîvro li golê avjenî dikir.',
    'She used to swim in the lake every afternoon.',
    'She used to swim in the lake every day at noon.',
  ],
];

// The road's published lesson at a place; drafts follow their files or their editors, and old versions are not shown.
const AT = `SELECT l.id FROM lessons l
              JOIN skills s ON s.id = l.skill_id
              JOIN units u ON u.id = s.unit_id
              JOIN courses c ON c.id = u.course_id
             WHERE c.slug = 'kurmanji-road' AND u.position = $1 AND s.position = $2 AND l.position = $3 AND l.status = 'published'`;

export const up = async (pgm) => {
  await pgm.db.query('ALTER TABLE exercises DISABLE TRIGGER exercises_no_published_rewrite');
  for (const [unit, skill, lesson, position, path, before, now] of EDITS) {
    const at = path.map(String);
    // A new answer is set one past the end of its list, which appends it.
    await pgm.db.query(
      `UPDATE exercises e SET payload = jsonb_set(e.payload, $5::text[], to_jsonb($7::text), true)
        WHERE e.position = $4 AND e.lesson_id IN (${AT})
          AND CASE WHEN $6::text IS NULL THEN jsonb_array_length(e.payload #> $8::text[]) = $9::int ELSE e.payload #>> $5::text[] = $6::text END`,
      [unit, skill, lesson, position, at, before, now, at.slice(0, -1), before === null ? path[path.length - 1] : null],
    );
  }
  await pgm.db.query('ALTER TABLE exercises ENABLE TRIGGER exercises_no_published_rewrite');

  const [unit, skill, lesson, before, now] = TITLE;
  await pgm.db.query('ALTER TABLE lessons DISABLE TRIGGER lessons_no_published_rewrite');
  await pgm.db.query(`UPDATE lessons SET title_en = $5 WHERE id IN (${AT}) AND title_en = $4`, [unit, skill, lesson, before, now]);
  await pgm.db.query('ALTER TABLE lessons ENABLE TRIGGER lessons_no_published_rewrite');

  for (const [unit, skill, before, now] of TIPS) {
    await pgm.db.query(
      `UPDATE skills s SET grammar_md = replace(s.grammar_md, $3, $4)
         FROM units u JOIN courses c ON c.id = u.course_id
        WHERE s.unit_id = u.id AND c.slug = 'kurmanji-road' AND u.position = $1 AND s.position = $2
          AND strpos(s.grammar_md, $3) > 0`,
      [unit, skill, before, now],
    );
  }

  // The lines are plain text inside JSON strings, so they can be swapped in the serialised payload safely.
  for (const [kuBefore, kuNow, enBefore, enNow] of GAME_LINES) {
    await pgm.db.query(
      `UPDATE game_content SET payload = replace(replace(payload::text, $1, $2), $3, $4)::jsonb
        WHERE strpos(payload::text, $1) > 0`,
      [kuBefore, kuNow, enBefore, enNow],
    );
  }
};

// The earlier texts were the mistakes the review found, so there is nothing to put back.
export const down = () => {};
