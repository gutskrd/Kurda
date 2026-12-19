/**
 * The state within a country an account was last used from, kept only where a country rule names one (the US states
 * that keep every social part from people of any age, shared/src/country-rules.ts) and null everywhere else. The
 * sign-in check reads it with the country, so the trigger that tells the api's session cache to read an account again
 * names it too, alongside everything it named before (1751001110000_seen-country).
 */

export const up = (pgm) => {
  pgm.addColumns('users', { seen_subdivision: { type: 'text' } });
  pgm.addConstraint('users', 'users_seen_subdivision_iso', { check: "seen_subdivision IS NULL OR seen_subdivision ~ '^[A-Z]{2}-[A-Z0-9]{1,3}$'" });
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
        OR OLD.held_at IS DISTINCT FROM NEW.held_at OR OLD.seen_country IS DISTINCT FROM NEW.seen_country
        OR OLD.seen_subdivision IS DISTINCT FROM NEW.seen_subdivision)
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
        OR OLD.birth_year IS DISTINCT FROM NEW.birth_year OR OLD.birth_month IS DISTINCT FROM NEW.birth_month
        OR OLD.held_at IS DISTINCT FROM NEW.held_at OR OLD.seen_country IS DISTINCT FROM NEW.seen_country)
      EXECUTE FUNCTION session_changed_notify();
  `);
  pgm.dropConstraint('users', 'users_seen_subdivision_iso');
  pgm.dropColumns('users', ['seen_subdivision']);
};
