/**
 * The season's XP board, and the end of the Zêr board.
 *
 * `users.season_xp` is the league-counted XP of the season in `users.xp_season` ('2026-Q4', shared leagues.ts), kept
 * beside `users.xp` by every award (api/src/xp/service.ts); summing a quarter of the ledger each time the board is built
 * would grow with every lesson anyone finishes. It is filled in here from the ledger for the season under way, which
 * opens on the first Monday of its quarter. The index holds a season's positive totals highest first, ties by id the
 * way a sorted set breaks them, so a build stops once it has the board.
 *
 * Built CONCURRENTLY, so the old server keeps paying XP while the new one migrates; that cannot run inside a
 * transaction, hence noTransaction(), and every step can be run a second time.
 */

export const up = (pgm) => {
  pgm.noTransaction();
  pgm.sql('ALTER TABLE users ADD COLUMN IF NOT EXISTS season_xp integer NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS xp_season text');
  pgm.sql(`
    WITH season AS (
      SELECT to_char(week, 'YYYY-"Q"Q') AS key, quarter + (8 - extract(isodow FROM quarter)::int) % 7 AS opens
        FROM (SELECT week, date_trunc('quarter', week)::date AS quarter
                FROM (SELECT date_trunc('week', now() AT TIME ZONE 'UTC') AS week) w) q
    ), earned AS (
      SELECT l.user_id, SUM(COALESCE(l.counted, l.amount))::int AS xp
        FROM xp_ledger l, season
       WHERE l.amount > 0 AND l.created_at >= (season.opens::timestamp AT TIME ZONE 'UTC')
       GROUP BY l.user_id
    )
    UPDATE users u SET season_xp = earned.xp, xp_season = season.key FROM earned, season WHERE u.id = earned.user_id`);
  pgm.sql('DROP INDEX CONCURRENTLY IF EXISTS users_season_xp_board_idx');
  pgm.sql('CREATE INDEX CONCURRENTLY users_season_xp_board_idx ON users (xp_season, season_xp DESC, id DESC) WHERE season_xp > 0');
  pgm.sql('DROP INDEX CONCURRENTLY IF EXISTS wallet_balances_board_idx');
};

export const down = (pgm) => {
  pgm.noTransaction();
  pgm.sql('DROP INDEX CONCURRENTLY IF EXISTS wallet_balances_board_idx');
  pgm.sql('CREATE INDEX CONCURRENTLY wallet_balances_board_idx ON wallet_balances (currency, balance DESC, user_id DESC) WHERE balance > 0');
  pgm.sql('DROP INDEX CONCURRENTLY IF EXISTS users_season_xp_board_idx');
  pgm.sql('ALTER TABLE users DROP COLUMN IF EXISTS season_xp, DROP COLUMN IF EXISTS xp_season');
};
