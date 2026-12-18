/**
 * The country an account was last used from, as the network edge stamped its requests: what the country rules for
 * younger teens (shared/src/country-rules.ts) are read against, for the account itself and for queries that decide
 * about many people at once. Never the profile's flag, which a member chooses. The sign-in check reads it with the
 * birth month, so the trigger that tells the api's session cache to read an account again now names both, alongside
 * everything it named before (1751000935000_session-change-notices).
 */

export const up = (pgm) => {
  pgm.addColumns('users', { seen_country: { type: 'text' } });
  pgm.addConstraint('users', 'users_seen_country_alpha2', { check: "seen_country IS NULL OR seen_country ~ '^[A-Z]{2}$'" });
  pgm.sql(`DROP TRIGGER users_session_changed ON users`);
  pgm.sql(`
    CREATE TRIGGER users_session_changed
      AFTER UPDATE ON users
      FOR EACH ROW WHEN (
        OLD.roles IS DISTINCT FROM NEW.roles OR OLD.token_version IS DISTINCT FROM NEW.token_version
        OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at OR OLD.banned_at IS DISTINCT FROM NEW.banned_at
        OR OLD.banned_until IS DISTINCT FROM NEW.banned_until OR OLD.email_verified_at IS DISTINCT FROM NEW.email_verified_at
        OR OLD.guest IS DISTINCT FROM NEW.guest OR OLD.kind IS DISTINCT FROM NEW.kind
        OR OLD.birth_year IS DISTINCT FROM NEW.birth_year OR OLD.birth_month IS DISTINCT FROM NEW.birth_month
        OR OLD.held_at IS DISTINCT FROM NEW.held_at OR OLD.seen_country IS DISTINCT FROM NEW.seen_country)
      EXECUTE FUNCTION session_changed_notify();
  `);
};

export const down = (pgm) => {
  pgm.sql(`DROP TRIGGER users_session_changed ON users`);
  pgm.sql(`
    CREATE TRIGGER users_session_changed
      AFTER UPDATE ON users
      FOR EACH ROW WHEN (
        OLD.roles IS DISTINCT FROM NEW.roles OR OLD.token_version IS DISTINCT FROM NEW.token_version
        OR OLD.deleted_at IS DISTINCT FROM NEW.deleted_at OR OLD.banned_at IS DISTINCT FROM NEW.banned_at
        OR OLD.banned_until IS DISTINCT FROM NEW.banned_until OR OLD.email_verified_at IS DISTINCT FROM NEW.email_verified_at
        OR OLD.guest IS DISTINCT FROM NEW.guest OR OLD.kind IS DISTINCT FROM NEW.kind
        OR OLD.birth_year IS DISTINCT FROM NEW.birth_year OR OLD.held_at IS DISTINCT FROM NEW.held_at)
      EXECUTE FUNCTION session_changed_notify();
  `);
  pgm.dropConstraint('users', 'users_seen_country_alpha2');
  pgm.dropColumns('users', ['seen_country']);
};
