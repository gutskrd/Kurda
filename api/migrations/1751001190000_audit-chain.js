/**
 * Makes the staff audit trail tamper-evident and says where each entry came from. Every entry gets a place in one
 * chain (`chain_seq`) and a SHA-256 fingerprint of its own fields plus the fingerprint of the entry before it, worked
 * out by the database as the row goes in, so changing, removing or reordering any entry breaks every fingerprint after
 * it (admin/audit-chain.ts checks the chain). Entries also keep the session family, network fingerprint, country and
 * browser of the request that wrote them. Existing entries are chained in the order they were written. A nightly seal
 * notes the newest entry's place and fingerprint, so entries cut from either end of the chain show too.
 */

const LOCK = `hashtext('admin_audit_log:chain')`;

/** One field as `length:value`, or `-` for none, so no two different rows can spell the same text. */
const FIELD = `SELECT CASE WHEN value IS NULL THEN '-' ELSE length(value)::text || ':' || value END`;

/** The text an entry's fingerprint covers: every field it was written with, in a fixed order. */
const ENTRY_TEXT = `SELECT concat_ws(chr(31),
         admin_audit_field(a.chain_seq::text), admin_audit_field(a.id::text), admin_audit_field(a.admin_id::text),
         admin_audit_field(a.action), admin_audit_field(a.target_type), admin_audit_field(a.target_id),
         admin_audit_field(a.before::text), admin_audit_field(a.after::text), admin_audit_field(a.reason),
         admin_audit_field(a.request_id), admin_audit_field(a.family_id::text), admin_audit_field(a.network_hash),
         admin_audit_field(a.country), admin_audit_field(a.device),
         admin_audit_field(to_char(a.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US')))`;

/**
 * Links a new entry to the last one. The lock makes entries join the chain one at a time; at read committed each
 * statement here sees entries committed while it waited, which a stricter isolation level would hide, so those are
 * refused rather than allowed to fork the chain.
 */
const CHAIN = `DECLARE
         last_seq bigint;
         last_hash bytea;
       BEGIN
         IF current_setting('transaction_isolation') <> 'read committed' THEN
           RAISE EXCEPTION 'admin_audit_log entries are written at read committed, so each one links to the entry before it';
         END IF;
         PERFORM pg_advisory_xact_lock(${LOCK});
         SELECT chain_seq, row_hash INTO last_seq, last_hash FROM admin_audit_log ORDER BY chain_seq DESC LIMIT 1;
         NEW.chain_seq := coalesce(last_seq, 0) + 1;
         NEW.prev_hash := last_hash;
         NEW.row_hash := sha256(coalesce(last_hash, ''::bytea) || convert_to(admin_audit_entry_text(NEW), 'UTF8'));
         RETURN NEW;
       END;`;

/** Seals are kept as long as the entries they point at, and never changed. */
const SEALS_IMMUTABLE = `BEGIN
         IF TG_OP = 'DELETE' AND OLD.entry_at < now() - interval '2 years' THEN
           RETURN OLD;
         END IF;
         RAISE EXCEPTION 'admin_audit_seals is append-only and cannot be modified or deleted';
       END;`;

export const up = (pgm) => {
  pgm.addColumns('admin_audit_log', {
    chain_seq: { type: 'bigint' },
    prev_hash: { type: 'bytea' },
    row_hash: { type: 'bytea' },
    family_id: { type: 'uuid' },
    network_hash: { type: 'text' },
    country: { type: 'text' },
    device: { type: 'text' },
  });
  pgm.createFunction('admin_audit_field', [{ name: 'value', type: 'text' }], { returns: 'text', language: 'sql', replace: true, behavior: 'IMMUTABLE' }, FIELD);
  pgm.createFunction('admin_audit_entry_text', [{ name: 'a', type: 'admin_audit_log' }], { returns: 'text', language: 'sql', replace: true, behavior: 'STABLE' }, ENTRY_TEXT);

  // The entries written so far join the chain in the order they were written. Rows can never be updated, so the guard
  // steps aside for this one statement inside the migration's own transaction.
  pgm.sql(`ALTER TABLE admin_audit_log DISABLE TRIGGER admin_audit_log_no_rewrite`);
  pgm.sql(`DO $$
    DECLARE
      r record;
      n bigint := 0;
      last_hash bytea := NULL;
      text_of text;
    BEGIN
      FOR r IN SELECT id FROM admin_audit_log ORDER BY created_at, id LOOP
        n := n + 1;
        UPDATE admin_audit_log SET chain_seq = n WHERE id = r.id;
        SELECT admin_audit_entry_text(a) INTO text_of FROM admin_audit_log a WHERE a.id = r.id;
        UPDATE admin_audit_log
           SET prev_hash = last_hash, row_hash = sha256(coalesce(last_hash, ''::bytea) || convert_to(text_of, 'UTF8'))
         WHERE id = r.id
         RETURNING row_hash INTO last_hash;
      END LOOP;
    END $$`);
  pgm.sql(`ALTER TABLE admin_audit_log ENABLE TRIGGER admin_audit_log_no_rewrite`);

  pgm.alterColumn('admin_audit_log', 'chain_seq', { notNull: true });
  pgm.alterColumn('admin_audit_log', 'row_hash', { notNull: true });
  pgm.addConstraint('admin_audit_log', 'admin_audit_log_chain_seq_key', { unique: 'chain_seq' });

  pgm.createFunction('admin_audit_log_chain', [], { returns: 'trigger', language: 'plpgsql', replace: true }, CHAIN);
  pgm.createTrigger('admin_audit_log', 'admin_audit_log_chain', {
    when: 'BEFORE',
    operation: 'INSERT',
    level: 'ROW',
    function: 'admin_audit_log_chain',
  });

  pgm.createTable('admin_audit_seals', {
    seq: { type: 'bigint', primaryKey: true },
    row_hash: { type: 'bytea', notNull: true },
    entry_at: { type: 'timestamptz', notNull: true },
    entries: { type: 'integer', notNull: true },
    sealed_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
  });
  pgm.createFunction('admin_audit_seals_immutable', [], { returns: 'trigger', language: 'plpgsql', replace: true }, SEALS_IMMUTABLE);
  pgm.createTrigger('admin_audit_seals', 'admin_audit_seals_no_rewrite', {
    when: 'BEFORE',
    operation: ['UPDATE', 'DELETE'],
    level: 'ROW',
    function: 'admin_audit_seals_immutable',
  });
  pgm.createTrigger('admin_audit_seals', 'admin_audit_seals_no_truncate', {
    when: 'BEFORE',
    operation: 'TRUNCATE',
    level: 'STATEMENT',
    function: 'append_only_no_truncate',
  });
};

export const down = (pgm) => {
  pgm.dropTable('admin_audit_seals');
  pgm.dropFunction('admin_audit_seals_immutable', []);
  pgm.dropTrigger('admin_audit_log', 'admin_audit_log_chain');
  pgm.dropFunction('admin_audit_log_chain', []);
  pgm.dropConstraint('admin_audit_log', 'admin_audit_log_chain_seq_key');
  pgm.dropFunction('admin_audit_entry_text', [{ name: 'a', type: 'admin_audit_log' }]);
  pgm.dropFunction('admin_audit_field', [{ name: 'value', type: 'text' }]);
  pgm.dropColumns('admin_audit_log', ['chain_seq', 'prev_hash', 'row_hash', 'family_id', 'network_hash', 'country', 'device']);
};
