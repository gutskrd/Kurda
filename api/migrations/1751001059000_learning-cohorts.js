/**
 * Whether new learners come back to learn, in totals: for everyone who started on a day, how many reached each early
 * learning mark (analytics/dashboards.ts `LEARNING_MEASURES`). Counts only, worked out from the learning the server
 * already keeps, so they cover the whole history and stay after an account is deleted. Children's profiles are left out.
 */

export const up = (pgm) => {
  pgm.createTable('analytics_learning', {
    cohort_day: { type: 'date', notNull: true },
    measure: { type: 'text', notNull: true },
    cohort_size: { type: 'integer', notNull: true },
    reached: { type: 'integer', notNull: true },
  });
  pgm.addConstraint('analytics_learning', 'analytics_learning_pkey', { primaryKey: ['cohort_day', 'measure'] });
  pgm.addConstraint('analytics_learning', 'analytics_learning_counts_check', { check: 'reached >= 0 AND reached <= cohort_size' });
};

export const down = (pgm) => {
  pgm.dropTable('analytics_learning');
};
