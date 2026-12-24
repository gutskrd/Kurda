/**
 * The day's words someone has met (shared/src/day-word.ts, api/src/dictionary/day-words.ts): the day they opened its
 * window, how many times running they have known it since, and the day it was last asked. One row a word, so the list
 * can never outgrow the words there are.
 */
export const up = (pgm) => {
  pgm.createTable('user_day_words', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    word: { type: 'text', notNull: true, check: 'char_length(word) BETWEEN 1 AND 40' },
    met_on: { type: 'date', notNull: true },
    known: { type: 'smallint', notNull: true, default: 0, check: 'known >= 0' },
    asked_on: { type: 'date' },
  });
  pgm.addConstraint('user_day_words', 'user_day_words_pkey', { primaryKey: ['user_id', 'word'] });
};

export const down = (pgm) => {
  pgm.dropTable('user_day_words');
};
