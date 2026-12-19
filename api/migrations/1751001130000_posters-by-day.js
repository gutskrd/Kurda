/**
 * The people who posted or commented each day, counted back to the first post, so the admin console can set learning
 * beside posting for the whole time Hevalo has run rather than only from today. Days the daily job has counted already
 * are kept as they are; children's profiles are never counted.
 */

export const up = (pgm) => {
  pgm.sql(`
    INSERT INTO analytics_daily_metrics (day, metric, value)
    SELECT (w.created_at AT TIME ZONE 'UTC')::date, 'posters', COUNT(DISTINCT w.author_id)::int
      FROM (
        SELECT author_id, created_at FROM library_posts WHERE status <> 'draft'
        UNION ALL SELECT author_id, created_at FROM image_posts
        UNION ALL SELECT author_id, created_at FROM library_comments
        UNION ALL SELECT author_id, created_at FROM image_comments
      ) w
      JOIN users u ON u.id = w.author_id
     WHERE u.kind <> 'child' AND w.created_at < date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
     GROUP BY 1
    ON CONFLICT (day, metric) DO NOTHING
  `);
};

export const down = (pgm) => {
  pgm.sql(`DELETE FROM analytics_daily_metrics WHERE metric = 'posters'`);
};
