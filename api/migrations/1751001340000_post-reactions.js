/**
 * Reactions with one's own face on posts (shared/src/post-reactions.ts, api/src/social/post-reactions.ts).
 *
 * A reaction is the row a like always was, so counts, the order of Home and older apps read on unchanged. `reaction` says
 * which of the six it is, or 'now' for a face taken on the spot; empty is a like from before, or from an app that knows only
 * likes, and stands for the first of the six. `face_id` is the face behind it, empty for the emoji alone. A save or a repost
 * has neither.
 */
const MARKS = ['😍', '✌️', '👍', '😃', '😲', '😂', 'now'].map((v) => `'${v}'`).join(',');

export const up = (pgm) => {
  pgm.addColumns('post_engagements', {
    reaction: { type: 'text' },
    face_id: { type: 'uuid', references: 'roj_faces', onDelete: 'SET NULL' },
  });
  pgm.addConstraint('post_engagements', 'post_engagements_reaction_check', {
    check: `reaction IS NULL OR (kind = 'like' AND reaction IN (${MARKS}))`,
  });
  pgm.addConstraint('post_engagements', 'post_engagements_face_check', { check: 'face_id IS NULL OR reaction IS NOT NULL' });
  pgm.createIndex('post_engagements', 'face_id', { name: 'post_engagements_face_idx', where: 'face_id IS NOT NULL' });
};

export const down = (pgm) => {
  pgm.dropConstraint('post_engagements', 'post_engagements_face_check');
  pgm.dropConstraint('post_engagements', 'post_engagements_reaction_check');
  pgm.dropColumns('post_engagements', ['reaction', 'face_id']);
};
