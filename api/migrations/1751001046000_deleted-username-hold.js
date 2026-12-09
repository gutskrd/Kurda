/**
 * A deleted account's username stays held for 60 days, so nobody can take the name its friends knew and pose as it.
 *
 * Until now a hold lapsed when its account was deleted, and the account's own name was free the moment it was
 * erased. Now the erasure of an account its owner deleted (gdpr/service.ts `anonymize`) writes its last name into
 * `username_history` with no account, and the names it gave up whose holds still run lose their account too, so the
 * holds no longer point at the anonymous learning history left behind. A row with no account holds its name for
 * everybody until `held_until`, and the daily retention sweep deletes it once that has passed. A row that still has
 * an account behaves as before.
 */
const HELD = `
    CREATE OR REPLACE FUNCTION users_username_not_held() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM username_history h LEFT JOIN users u ON u.id = h.user_id
         WHERE h.username = NEW.username AND h.held_until > now()
           AND (h.user_id IS NULL OR (h.user_id <> NEW.id AND u.deleted_at IS NULL))
      ) THEN
        RAISE EXCEPTION 'username is held for the account that had it'
          USING ERRCODE = 'unique_violation', CONSTRAINT = 'users_username_held';
      END IF;
      RETURN NULL;
    END $$;
`;

const BEFORE = `
    CREATE OR REPLACE FUNCTION users_username_not_held() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM username_history h JOIN users u ON u.id = h.user_id
         WHERE h.username = NEW.username AND h.held_until > now() AND h.user_id <> NEW.id AND u.deleted_at IS NULL
      ) THEN
        RAISE EXCEPTION 'username is held for the account that had it'
          USING ERRCODE = 'unique_violation', CONSTRAINT = 'users_username_held';
      END IF;
      RETURN NULL;
    END $$;
`;

export const up = (pgm) => {
  pgm.alterColumn('username_history', 'user_id', { notNull: false });
  pgm.createIndex('username_history', 'held_until', { name: 'username_history_released_idx', where: 'user_id IS NULL' });
  pgm.sql(HELD);
};

export const down = (pgm) => {
  pgm.sql(BEFORE);
  pgm.dropIndex('username_history', 'held_until', { name: 'username_history_released_idx' });
  pgm.sql(`DELETE FROM username_history WHERE user_id IS NULL`);
  pgm.alterColumn('username_history', 'user_id', { notNull: true });
};
