/**
 * Indexes for the daily bot scoring (antibot/service.ts), which reads the last week of lesson and review answers by
 * when their session began. Neither sessions table had an index that starts with its time, so each run would scan
 * every session ever held.
 */

export const up = (pgm) => {
  pgm.createIndex('lesson_sessions', 'started_at', { name: 'lesson_sessions_started_at_idx' });
  pgm.createIndex('practice_sessions', 'created_at', { name: 'practice_sessions_created_at_idx' });
};

export const down = (pgm) => {
  pgm.dropIndex('practice_sessions', 'created_at', { name: 'practice_sessions_created_at_idx' });
  pgm.dropIndex('lesson_sessions', 'started_at', { name: 'lesson_sessions_started_at_idx' });
};
