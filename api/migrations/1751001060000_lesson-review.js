/**
 * Review inside a lesson: the due items a lesson session drew from the learner's earlier lessons when it started, in
 * the order they are played among the lesson's own (shared lesson-review.ts). Kept with the session so a resumed lesson
 * shows the same items and only they can be answered in it; their answers are the session's like any other.
 */

export const up = (pgm) => {
  pgm.createTable('lesson_session_reviews', {
    session_id: { type: 'uuid', notNull: true, references: 'lesson_sessions', onDelete: 'CASCADE' },
    exercise_id: { type: 'uuid', notNull: true, references: 'exercises', onDelete: 'CASCADE' },
    turn: { type: 'integer', notNull: true },
  });
  pgm.addConstraint('lesson_session_reviews', 'lesson_session_reviews_pkey', { primaryKey: ['session_id', 'exercise_id'] });
};

export const down = (pgm) => {
  pgm.dropTable('lesson_session_reviews');
};
