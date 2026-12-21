/**
 * Staff sign-in that a look-alike site cannot relay, and a way back in after a lost phone.
 *
 * - admin_passkeys: a staff member's passkeys (admin/webauthn.ts). The public key is kept as SPKI DER; the user handle
 *   is kept per passkey so the server's secret can change without stranding passkeys made before.
 * - admin_webauthn_challenges: each challenge the server hands out, used once and only for its purpose, for five minutes.
 * - admin_recovery_codes: single-use codes, kept only as keyed hashes, for when every passkey is out of reach.
 * - admin_totp_verifications.proved_at and seen_at: when this session last proved its second factor (a fresh proof is
 *   what a sensitive action asks for), and when it was last used (a console left idle locks).
 * - refresh_tokens.console: the session was opened by the console's own sign-in. Only such a session can clear the
 *   console's gate, so a staff account signed in on the website or the phone app never reaches staff routes. Sessions
 *   that already cleared the gate before this are marked so nobody is signed out by the change.
 */

export const up = (pgm) => {
  pgm.createTable('admin_passkeys', {
    id: { type: 'uuid', primaryKey: true, default: pgm.func('gen_random_uuid()') },
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    credential_id: { type: 'text', notNull: true, unique: true },
    public_key: { type: 'bytea', notNull: true },
    algorithm: { type: 'integer', notNull: true },
    user_handle: { type: 'bytea', notNull: true },
    sign_count: { type: 'bigint', notNull: true, default: 0 },
    transports: { type: 'text[]', notNull: true, default: '{}' },
    aaguid: { type: 'uuid' },
    backup_eligible: { type: 'boolean', notNull: true, default: false },
    backed_up: { type: 'boolean', notNull: true, default: false },
    name: { type: 'text', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    last_used_at: { type: 'timestamptz' },
  });
  pgm.addConstraint('admin_passkeys', 'admin_passkeys_name_length', { check: 'char_length(name) BETWEEN 1 AND 60' });
  pgm.addConstraint('admin_passkeys', 'admin_passkeys_algorithm', { check: 'algorithm IN (-7, -8, -257)' });
  pgm.createIndex('admin_passkeys', 'user_id');

  pgm.createTable('admin_webauthn_challenges', {
    challenge: { type: 'text', primaryKey: true },
    purpose: { type: 'text', notNull: true },
    user_id: { type: 'uuid', references: 'users', onDelete: 'CASCADE' },
    family_id: { type: 'uuid' },
    expires_at: { type: 'timestamptz', notNull: true },
  });
  pgm.addConstraint('admin_webauthn_challenges', 'admin_webauthn_challenges_purpose', {
    check: "purpose IN ('register', 'second-factor', 'sign-in', 'step-up')",
  });
  pgm.createIndex('admin_webauthn_challenges', 'expires_at');

  pgm.createTable('admin_recovery_codes', {
    user_id: { type: 'uuid', notNull: true, references: 'users', onDelete: 'CASCADE' },
    code_hash: { type: 'text', notNull: true },
    created_at: { type: 'timestamptz', notNull: true, default: pgm.func('now()') },
    used_at: { type: 'timestamptz' },
  });
  pgm.addConstraint('admin_recovery_codes', 'admin_recovery_codes_pkey', { primaryKey: ['user_id', 'code_hash'] });

  pgm.addColumns('admin_totp_verifications', {
    proved_at: { type: 'timestamptz' },
    seen_at: { type: 'timestamptz' },
  });
  pgm.sql(`UPDATE admin_totp_verifications SET proved_at = verified_at, seen_at = verified_at`);

  pgm.addColumns('refresh_tokens', { console: { type: 'boolean', notNull: true, default: false } });
  pgm.sql(`
    UPDATE refresh_tokens rt SET console = true
     WHERE rt.revoked_at IS NULL
       AND EXISTS (SELECT 1 FROM admin_totp_verifications v WHERE v.user_id = rt.user_id AND v.family_id = rt.family_id)
  `);
};

export const down = (pgm) => {
  pgm.dropColumns('refresh_tokens', ['console']);
  pgm.dropColumns('admin_totp_verifications', ['proved_at', 'seen_at']);
  pgm.dropTable('admin_recovery_codes');
  pgm.dropTable('admin_webauthn_challenges');
  pgm.dropTable('admin_passkeys');
};
