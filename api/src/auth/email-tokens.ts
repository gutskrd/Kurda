import { createHash, randomBytes } from 'node:crypto';
import type pg from 'pg';

/** `move_email`: the team moves an account to the address the link went to, once a new password is chosen with it. */
export type EmailTokenPurpose = 'verify_email' | 'password_reset' | 'move_email';

export const EMAIL_TOKEN_TTL_HOURS: Record<EmailTokenPurpose, number> = {
  verify_email: 24,
  password_reset: 1,
  move_email: 72,
};

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

/** The website's address for an emailed token: the API and the website are different origins. */
export function emailTokenLink(baseUrl: string, path: string, token: string): string {
  return `${baseUrl.replace(/\/$/, '')}${path}?token=${encodeURIComponent(token)}`;
}

/** Creates a single-use token; the raw value exists only in the email. `newEmail` is where a `move_email` takes the account. */
export async function createEmailToken(
  pool: Pick<pg.Pool, 'query'>,
  userId: string,
  purpose: EmailTokenPurpose,
  newEmail: string | null = null,
): Promise<string> {
  const raw = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + EMAIL_TOKEN_TTL_HOURS[purpose] * 3_600_000);
  await pool.query(
    `INSERT INTO email_tokens (user_id, token_hash, purpose, expires_at, new_email) VALUES ($1, $2, $3, $4, $5)`,
    [userId, hashToken(raw), purpose, expiresAt, newEmail],
  );
  return raw;
}

/**
 * Atomically consume a token: mark it used and return the owner's id, or null if unknown, expired or used. The
 * conditional UPDATE enforces single use, so two racing consumers cannot both succeed.
 */
export async function consumeEmailToken(
  pool: Pick<pg.Pool, 'query'>,
  raw: string,
  purpose: EmailTokenPurpose,
): Promise<string | null> {
  const result = await pool.query<{ user_id: string }>(
    `UPDATE email_tokens
     SET used_at = now()
     WHERE token_hash = $1 AND purpose = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [hashToken(raw), purpose],
  );
  return result.rows[0]?.user_id ?? null;
}

/**
 * Spends a link that sets a new password: a reset, or a move, whose address comes with it. Every other such link sent to
 * the account dies with it, since a second one left in a mailbox would set the password again, and a reset from the old
 * mailbox stops a move its owner never asked for.
 */
export async function consumePasswordLink(pool: Pick<pg.Pool, 'query'>, raw: string): Promise<{ userId: string; newEmail: string | null } | null> {
  const spent = await pool.query<{ user_id: string; new_email: string | null }>(
    `UPDATE email_tokens SET used_at = now()
      WHERE token_hash = $1 AND purpose IN ('password_reset', 'move_email') AND used_at IS NULL AND expires_at > now()
      RETURNING user_id, new_email`,
    [hashToken(raw)],
  );
  const link = spent.rows[0];
  if (!link) return null;
  await spendPasswordLinks(pool, link.user_id);
  return { userId: link.user_id, newEmail: link.new_email };
}

/** Ends every link that could still set this account's password. */
export async function spendPasswordLinks(pool: Pick<pg.Pool, 'query'>, userId: string): Promise<void> {
  await pool.query(`UPDATE email_tokens SET used_at = now() WHERE user_id = $1 AND purpose IN ('password_reset', 'move_email') AND used_at IS NULL`, [userId]);
}
