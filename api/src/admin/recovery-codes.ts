import { createHmac, hkdfSync, randomInt } from 'node:crypto';
import type pg from 'pg';

/**
 * One-time recovery codes for a staff account that has lost its passkey or authenticator. Each is shown once and kept
 * only as a keyed hash, so a copy of the database cannot be used to sign in. A set replaces the whole previous set.
 *
 * A code is sixteen letters and digits of an alphabet without look-alikes (no I, L, O or U), about 80 bits, so guessing
 * is hopeless even before the route's rate limit; how it is typed (case, spaces, dashes, a 0 for an O) does not matter.
 */

export const RECOVERY_CODE_COUNT = 10;
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LENGTH = 16;

/** How a code is written: four groups of four, as the console shows and the person writes it down. */
export function formatRecoveryCode(raw: string): string {
  return raw.match(/.{1,4}/g)!.join('-');
}

/** A typed code in the one spelling the hash is made of, or null when it cannot be one. */
export function normalizeRecoveryCode(typed: string): string | null {
  const plain = typed
    .toUpperCase()
    .replace(/[\s-]/g, '')
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1');
  return plain.length === LENGTH && [...plain].every((c) => ALPHABET.includes(c)) ? plain : null;
}

export class RecoveryCodes {
  private readonly key: Buffer;

  constructor(
    private readonly pool: pg.Pool,
    secret: string,
  ) {
    this.key = Buffer.from(hkdfSync('sha256', secret, '', 'hevalo-staff-recovery-codes-v1', 32));
  }

  private hash(userId: string, code: string): string {
    return createHmac('sha256', this.key).update(`${userId}:${code}`).digest('base64url');
  }

  /** Make a new set, ending every code of the old one; the codes are returned this once. */
  async replace(userId: string): Promise<string[]> {
    const codes = Array.from({ length: RECOVERY_CODE_COUNT }, () => Array.from({ length: LENGTH }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''));
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`DELETE FROM admin_recovery_codes WHERE user_id = $1`, [userId]);
      await client.query(
        `INSERT INTO admin_recovery_codes (user_id, code_hash) SELECT $1, unnest($2::text[])`,
        [userId, codes.map((c) => this.hash(userId, c))],
      );
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    return codes.map(formatRecoveryCode);
  }

  /** How many codes of the current set are still unused. */
  async left(userId: string): Promise<number> {
    const res = await this.pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM admin_recovery_codes WHERE user_id = $1 AND used_at IS NULL`, [userId]);
    return res.rows[0]?.n ?? 0;
  }

  /** Spend one code; true when it was an unused code of this account. Two racing uses of one code: only one wins. */
  async spend(userId: string, typed: string): Promise<boolean> {
    const code = normalizeRecoveryCode(typed);
    if (!code) return false;
    const res = await this.pool.query(
      `UPDATE admin_recovery_codes SET used_at = now() WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL`,
      [userId, this.hash(userId, code)],
    );
    return (res.rowCount ?? 0) > 0;
  }
}
