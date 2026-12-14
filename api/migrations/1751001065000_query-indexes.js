/**
 * Indexes for reads that walked a whole table or a learner's whole history: finished lessons and practice by learner
 * (the home strip, streaks, quests, the course map), letters waiting to be announced (every five minutes), and the
 * retention, deletion, photo and recording sweeps, which looked rows up by columns no index held.
 */

const INDEXES = [
  ['lesson_sessions', ['user_id', 'completed_at'], 'lesson_sessions_user_completed_idx', 'completed_at IS NOT NULL'],
  ['practice_sessions', ['user_id', 'completed_at'], 'practice_sessions_user_completed_idx', 'completed_at IS NOT NULL'],
  ['letters', ['released_at'], 'letters_released_idx', "released_at IS NOT NULL AND status = 'delivered'"],
  ['users', ['created_at'], 'users_created_at_idx', null],
  ['users', ['deletion_requested_at'], 'users_deletion_due_idx', 'deletion_requested_at IS NOT NULL AND deleted_at IS NULL'],
  ['users', ['profile_photo_key'], 'users_profile_photo_key_idx', 'profile_photo_key IS NOT NULL'],
  ['users', ['pending_profile_photo_key'], 'users_pending_photo_key_idx', 'pending_profile_photo_key IS NOT NULL'],
  ['library_posts', ['audio_media_id'], 'library_posts_audio_media_idx', 'audio_media_id IS NOT NULL'],
  ['library_comments', ['audio_media_id'], 'library_comments_audio_media_idx', 'audio_media_id IS NOT NULL'],
  ['network_sightings', ['day'], 'network_sightings_day_idx', null],
  ['game_sessions', ['finished_at'], 'game_sessions_finished_at_idx', 'finished_at IS NOT NULL'],
];

export const up = (pgm) => {
  for (const [table, columns, name, where] of INDEXES) pgm.createIndex(table, columns, { name, ifNotExists: true, ...(where ? { where } : {}) });
};

export const down = (pgm) => {
  for (const [table, , name] of INDEXES) pgm.dropIndex(table, [], { name, ifExists: true });
};
