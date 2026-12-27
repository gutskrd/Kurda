/**
 * Swedish joins the languages the apps speak: the tables that name their languages take 'sv' too. The lists are written
 * out here, as in the migrations before, so this one keeps its meaning when a further language comes.
 */

const LESSON_LANGS = ['en', 'de', 'nl', 'fr', 'es', 'tr', 'ar', 'ckb', 'fa'];
const APP_LOCALES = ['ku', 'ckb', 'en', 'nl', 'de', 'es', 'fr', 'tr', 'ar', 'fa'];

/** table, constraint, column and the languages it knew before */
const CHECKS = [
  ['users', 'users_lesson_locale_known', 'lesson_locale', LESSON_LANGS],
  ['lesson_sessions', 'lesson_sessions_lesson_lang_known', 'lesson_lang', LESSON_LANGS],
  ['practice_sessions', 'practice_sessions_lesson_lang_known', 'lesson_lang', LESSON_LANGS],
  ['placement_sessions', 'placement_sessions_lesson_lang_known', 'lesson_lang', LESSON_LANGS],
  ['certificates', 'certificates_locale_check', 'locale', APP_LOCALES],
  ['game_content_translations', 'game_content_translations_locale_check', 'locale', APP_LOCALES],
];

const known = (column, langs) => `${column} IN (${langs.map((l) => `'${l}'`).join(', ')})`;

export const up = (pgm) => {
  for (const [table, name, column, langs] of CHECKS) {
    pgm.dropConstraint(table, name);
    pgm.addConstraint(table, name, { check: known(column, [...langs, 'sv']) });
  }
};

/** NOT VALID: Swedish rows written meanwhile stay (a printed certificate may not change), and new ones are refused. */
export const down = (pgm) => {
  for (const [table, name, column, langs] of CHECKS) {
    pgm.dropConstraint(table, name);
    pgm.sql(`ALTER TABLE ${table} ADD CONSTRAINT ${name} CHECK (${known(column, langs)}) NOT VALID`);
  }
};
