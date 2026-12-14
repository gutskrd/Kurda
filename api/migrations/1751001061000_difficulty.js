/**
 * The difficulty model (shared difficulty.ts): how hard each exercise has proved and how able each learner is in each
 * course, both nudged after every graded first answer. An exercise's row starts from a guess made of its features; a
 * learner's from the middle of the scale. Answers and right first answers are kept beside the estimate for authors.
 */

export const up = (pgm) => {
  pgm.createTable('exercise_difficulty', {
    exercise_id: { type: 'uuid', primaryKey: true, references: 'exercises', onDelete: 'CASCADE' },
    difficulty: { type: 'real', notNull: true },
    answers: { type: 'integer', notNull: true, default: 0 },
    right_first: { type: 'integer', notNull: true, default: 0 },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.createTable('learner_ability', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    course_id: { type: 'uuid', notNull: true, references: 'courses', onDelete: 'CASCADE' },
    ability: { type: 'real', notNull: true, default: 0 },
    answers: { type: 'integer', notNull: true, default: 0 },
    updated_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.addConstraint('learner_ability', 'learner_ability_pkey', { primaryKey: ['user_id', 'course_id'] });
};

export const down = (pgm) => {
  pgm.dropTable('learner_ability');
  pgm.dropTable('exercise_difficulty');
};
