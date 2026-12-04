/**
 * A notice on the `session_changed` channel, carrying the account's id, whenever something the sign-in check reads
 * about it changes: the account's roles, version, ban, deletion, confirmation, guest or child status, birth year or
 * hold; a session revoked or removed; a parent link made, ended or removed. The api keeps what it read for a few
 * seconds (auth/session-cache.ts) and drops it on the notice, so a sign-out, ban or password change applies to the
 * next request. Triggers rather than a line beside each write, so a write added later, or made by hand, is covered too.
 * A truncate sends '*', which drops everything.
 */

export const up = (pgm) => {
  pgm.sql(`
    CREATE FUNCTION session_changed_notify() RETURNS trigger AS $$
    BEGIN
      IF TG_LEVEL = 'STATEMENT' THEN
        PERFORM pg_notify('session_changed', '*');
      ELSIF TG_TABLE_NAME = 'users' THEN
        PERFORM pg_notify('session_changed', OLD.id::text);
      ELSIF TG_TABLE_NAME = 'refresh_tokens' THEN
        PERFORM pg_notify('session_changed', OLD.user_id::text);
        IF TG_OP = 'UPDATE' AND NEW.user_id IS DISTINCT FROM OLD.user_id THEN
          PERFORM pg_notify('session_changed', NEW.user_id::text);
        END IF;
      ELSE
        IF TG_OP <> 'INSERT' THEN PERFORM pg_notify('session_changed', OLD.teen_id::text); END IF;
        IF TG_OP <> 'DELETE' THEN PERFORM pg_notify('session_changed', NEW.teen_id::text); END IF;
      END IF;
      RETURN NULL;
    END;
    $$ LANGUAGE plpgsql;
  `);
  // No column list: a column changed by a BEFORE trigger would not fire one.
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
  pgm.sql(`CREATE TRIGGER users_deleted_session_changed AFTER DELETE ON users FOR EACH ROW EXECUTE FUNCTION session_changed_notify()`);
  pgm.sql(`
    CREATE TRIGGER refresh_tokens_session_changed
      AFTER UPDATE ON refresh_tokens
      FOR EACH ROW WHEN (
        OLD.revoked_at IS DISTINCT FROM NEW.revoked_at OR OLD.user_id IS DISTINCT FROM NEW.user_id
        OR OLD.family_id IS DISTINCT FROM NEW.family_id)
      EXECUTE FUNCTION session_changed_notify();
  `);
  pgm.sql(`
    CREATE TRIGGER refresh_tokens_deleted_session_changed
      AFTER DELETE ON refresh_tokens
      FOR EACH ROW WHEN (OLD.revoked_at IS NULL)
      EXECUTE FUNCTION session_changed_notify();
  `);
  pgm.sql(`CREATE TRIGGER parental_links_session_changed AFTER INSERT OR DELETE ON parental_links FOR EACH ROW EXECUTE FUNCTION session_changed_notify()`);
  pgm.sql(`
    CREATE TRIGGER parental_links_updated_session_changed
      AFTER UPDATE ON parental_links
      FOR EACH ROW WHEN (OLD.ended_at IS DISTINCT FROM NEW.ended_at OR OLD.teen_id IS DISTINCT FROM NEW.teen_id)
      EXECUTE FUNCTION session_changed_notify();
  `);
  for (const table of ['users', 'refresh_tokens', 'parental_links']) {
    pgm.sql(`CREATE TRIGGER ${table}_truncated_session_changed AFTER TRUNCATE ON ${table} FOR EACH STATEMENT EXECUTE FUNCTION session_changed_notify()`);
  }
};

export const down = (pgm) => {
  for (const table of ['users', 'refresh_tokens', 'parental_links']) pgm.sql(`DROP TRIGGER ${table}_truncated_session_changed ON ${table}`);
  pgm.sql(`DROP TRIGGER parental_links_updated_session_changed ON parental_links`);
  pgm.sql(`DROP TRIGGER parental_links_session_changed ON parental_links`);
  pgm.sql(`DROP TRIGGER refresh_tokens_deleted_session_changed ON refresh_tokens`);
  pgm.sql(`DROP TRIGGER refresh_tokens_session_changed ON refresh_tokens`);
  pgm.sql(`DROP TRIGGER users_deleted_session_changed ON users`);
  pgm.sql(`DROP TRIGGER users_session_changed ON users`);
  pgm.sql(`DROP FUNCTION session_changed_notify()`);
};
