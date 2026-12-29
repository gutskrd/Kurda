/**
 * Finding a post by its words.
 *
 * `search_key` is what a text is compared by: lowercase, without accents, apostrophes or invisible marks, everything that is
 * not a letter or a digit a single space. It forgives what a keyboard without Kurdish letters leaves out, in both scripts:
 * ê î û ç ş are read as e i u c s, and ێ ۆ ڕ ڵ ە as ی و ر ل ه. What is kept and what is looked for go through this one function,
 * so they cannot disagree.
 *
 * `words_key` keeps a post's title and the opening of its words so, with a space on either side for a short word to be looked
 * for as a whole word. It is kept beside the post since working it out for every post a common word is in takes seconds. The
 * indexes split it into three-letter pieces (pg_trgm, already installed by 1751000203000), which finds a word by any part of
 * it, and hold only published posts.
 */

/** Read as the same letter; each row is one letter and everything that stands for it. */
const SAME = [
  ['a', 'áàâäåã'],
  ['c', 'ç'],
  ['e', 'êéèë'],
  ['g', 'ğ'],
  ['h', 'ḧ'],
  ['i', 'ıîíìï'],
  ['l', 'ł'],
  ['n', 'ñ'],
  ['o', 'óòôöõø'],
  ['r', 'řŕ'],
  ['s', 'şšș'],
  ['u', 'ûúùü'],
  ['x', 'ẍ'],
  ['ا', 'أإآٱ'],
  ['و', 'ۆؤۊ'],
  ['ی', 'يىېےۍێ'],
  ['ک', 'كڪ'],
  ['ه', 'ەةھہۀ'],
  ['ر', 'ڕڒ'],
  ['ل', 'ڵ'],
  ...Array.from({ length: 10 }, (_, digit) => [String(digit), String.fromCharCode(0x0660 + digit, 0x06f0 + digit)]),
];
/** With their capitals, which some databases do not lower outside the plain alphabet. */
const EVERY = SAME.map(([letter, others]) => [letter, [...new Set([...others, ...others.toUpperCase()])]]);
const FROM = EVERY.map(([, others]) => others.join('')).join('');
const TO = EVERY.map(([letter, others]) => letter.repeat(others.length)).join('');

/** Apostrophes and marks that are written inside a word: the word goes on without them. */
const INSIDE = `[''’‘ʼ\`´ـ\\u064B-\\u0652\\u0670\\u0300-\\u036F\\u200B-\\u200F\\u202A-\\u202E\\u2060-\\u2069\\uFEFF]`;
/** What stands between two words. */
const BETWEEN = `[\\s\\x21-\\x2F\\x3A-\\x40\\x5B-\\x60\\x7B-\\x7E\\u00A0-\\u00BF\\u2010-\\u205E،؛؟٪٫٬۔]+`;

const KEPT = [
  ['library_posts', `COALESCE(title, '') || ' ' || left(body, 1000)`],
  ['image_posts', `left(caption, 1000)`],
];
const indexOf = (table) => `${table}_words_trgm_idx`;

export const up = (pgm) => {
  pgm.noTransaction();
  // The large dotted İ is taken first: lowered, it would be an i with a dot of its own.
  pgm.sql(`
    CREATE OR REPLACE FUNCTION search_key(words text) RETURNS text LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $key$
      SELECT btrim(regexp_replace(
        translate(regexp_replace(lower(translate(normalize(COALESCE(words, ''), NFKC), 'İ', 'I')), '${INSIDE}', '', 'g'), '${FROM}', '${TO}'),
        '${BETWEEN}', ' ', 'g'))
    $key$`);
  for (const [table, words] of KEPT) {
    pgm.sql(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS words_key text GENERATED ALWAYS AS (' ' || search_key(${words}) || ' ') STORED`);
    pgm.sql(`DROP INDEX CONCURRENTLY IF EXISTS ${indexOf(table)}`);
    pgm.sql(`CREATE INDEX CONCURRENTLY ${indexOf(table)} ON ${table} USING gin (words_key gin_trgm_ops) WHERE status = 'published'`);
    pgm.sql(`ANALYZE ${table}`);
  }
};

export const down = (pgm) => {
  pgm.noTransaction();
  for (const [table] of KEPT) {
    pgm.sql(`DROP INDEX CONCURRENTLY IF EXISTS ${indexOf(table)}`);
    pgm.sql(`ALTER TABLE ${table} DROP COLUMN IF EXISTS words_key`);
  }
  pgm.sql('DROP FUNCTION IF EXISTS search_key(text)');
};
