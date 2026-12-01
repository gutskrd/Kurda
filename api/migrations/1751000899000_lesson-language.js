/**
 * The language a learner's Kurmancî lessons explain themselves in (shared lesson-langs.ts). `users.lesson_locale` is the
 * learner's own choice, null to follow the app's language; a session keeps the language it was last shown in, so a
 * typed meaning is graded in the language it was asked in. Null on a session is English, as every session was before.
 */

const LANGS = ['en', 'de', 'nl', 'fr', 'es', 'tr', 'ar', 'ckb'];
const known = (column) => `${column} IN (${LANGS.map((l) => `'${l}'`).join(', ')})`;
const SESSIONS = ['lesson_sessions', 'practice_sessions', 'placement_sessions'];

export const up = (pgm) => {
  pgm.addColumn('users', { lesson_locale: { type: 'text' } });
  pgm.addConstraint('users', 'users_lesson_locale_known', { check: known('lesson_locale') });
  for (const table of SESSIONS) {
    pgm.addColumn(table, { lesson_lang: { type: 'text' } });
    pgm.addConstraint(table, `${table}_lesson_lang_known`, { check: known('lesson_lang') });
  }
};

export const down = (pgm) => {
  for (const table of SESSIONS) {
    pgm.dropConstraint(table, `${table}_lesson_lang_known`);
    pgm.dropColumn(table, 'lesson_lang');
  }
  pgm.dropConstraint('users', 'users_lesson_locale_known');
  pgm.dropColumn('users', 'lesson_locale');
};
