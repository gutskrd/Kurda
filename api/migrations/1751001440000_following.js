/**
 * People follow each other without asking, and two who do are friends. The rows stay as they are: a waiting friend
 * request says that one person follows the other, and an accepted one that both do.
 *
 * `followers_seen_at` is when a person last looked at who follows them; those since then are new. Requests that waited for
 * an answer stay new, so nobody who asked is lost on the way.
 */
export const shorthands = undefined;

export const up = (pgm) => {
  pgm.addColumns('users', { followers_seen_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') } });
  pgm.sql(`
    UPDATE users u SET followers_seen_at = w.first - interval '1 second'
      FROM (SELECT CASE WHEN f.requested_by = f.user_lo THEN f.user_hi ELSE f.user_lo END AS id, min(f.created_at) AS first
              FROM friendships f WHERE f.status = 'pending' GROUP BY 1) w
     WHERE w.id = u.id`);
};

export const down = (pgm) => {
  pgm.dropColumns('users', ['followers_seen_at']);
};
