/**
 * What a circle builds together (shared `circle-works.ts`). A row of `together_works` is one thing, made when the first
 * piece is laid or the first choice made: the two on offer, the one chosen once the circle has settled, and the pieces it
 * takes. A choice is one person's until then; a piece is one learning day of one person, and stays laid when they leave
 * or their account goes. Everyone in the circle as a work is finished is a builder of it, and `taken_at` says when they
 * took theirs home; a circle that ends keeps its finished works for those who have not yet.
 */
export const up = (pgm) => {
  pgm.createTable('together_works', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    circle_id: { type: 'uuid', references: 'together_circles', onDelete: 'SET NULL' },
    n: { type: 'integer', notNull: true, check: 'n > 0' },
    offers: { type: 'text[]', notNull: true, check: 'cardinality(offers) = 2' },
    kind: { type: 'text' },
    needs: { type: 'smallint', notNull: true, check: 'needs > 0' },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    finished_at: { type: 'timestamptz' },
    /** the league week it was finished in, whose gems it brings */
    finished_week: { type: 'date' },
  });
  pgm.addConstraint('together_works', 'together_works_once', { unique: ['circle_id', 'n'] });
  pgm.addConstraint('together_works', 'together_works_finished', { check: '(finished_at IS NULL) = (finished_week IS NULL) AND (finished_at IS NULL OR kind IS NOT NULL)' });

  pgm.createTable('together_choices', {
    work_id: { type: 'uuid', notNull: true, references: 'together_works', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    kind: { type: 'text', notNull: true },
    at: { type: 'timestamptz', notNull: true },
  });
  pgm.addConstraint('together_choices', 'together_choices_pkey', { primaryKey: ['work_id', 'user_id'] });
  pgm.createIndex('together_choices', 'user_id');

  pgm.createTable('together_pieces', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    work_id: { type: 'uuid', notNull: true, references: 'together_works', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', references: 'users', onDelete: 'SET NULL' },
    /** the day in the learner's own time zone */
    day: { type: 'date', notNull: true },
  });
  pgm.addConstraint('together_pieces', 'together_pieces_once', { unique: ['work_id', 'user_id', 'day'] });
  pgm.createIndex('together_pieces', ['user_id', 'day']);

  pgm.createTable('together_builders', {
    work_id: { type: 'uuid', notNull: true, references: 'together_works', onDelete: 'CASCADE' },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    taken_at: { type: 'timestamptz' },
  });
  pgm.addConstraint('together_builders', 'together_builders_pkey', { primaryKey: ['work_id', 'user_id'] });
  pgm.createIndex('together_builders', 'user_id');
};

export const down = (pgm) => {
  pgm.dropTable('together_builders');
  pgm.dropTable('together_pieces');
  pgm.dropTable('together_choices');
  pgm.dropTable('together_works');
};
