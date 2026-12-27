/**
 * Pushes for what friends share and for reactions to one's own posts and days (social/friend-news.ts).
 *
 * `notification_prefs.posts` is their own setting. NULL is "never chosen": on for a known adult who has people's news on
 * (`friends`), off for everybody else, for whom it is their own choice.
 */
export const up = (pgm) => {
  pgm.addColumns('notification_prefs', { posts: { type: 'boolean' } });
};

export const down = (pgm) => {
  pgm.dropColumns('notification_prefs', ['posts']);
};
