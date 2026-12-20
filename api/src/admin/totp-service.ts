import type pg from 'pg';
import { lockDurationMinutes } from '../auth/lockout.js';
import { seal, unseal } from '../security/at-rest.js';
import { StaffPasskeys } from './passkeys.js';
import { RecoveryCodes } from './recovery-codes.js';
import { generateSecret, matchTotpStep, otpauthUri } from './totp.js';
import type { RelyingParty } from './webauthn.js';

/** How long a session stays 2FA-verified before a code is asked for again. */
export const VERIFICATION_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * A console left this long without anyone using it locks, and asks for the passkey or code again. Calls the console
 * makes on its own (counts refreshing in the background) do not count as use.
 */
export const IDLE_LOCK_MS = 30 * 60 * 1000;

/** How recent a proof of the second factor must be for a sensitive action (step-up), like a bank asking again. */
export const STEP_UP_WINDOW_MS = 10 * 60 * 1000;

/** The purpose the code secrets are sealed under (security/at-rest.ts), so a copy of the database holds no usable secret. */
const SEAL_PURPOSE = 'admin-totp-secret';

/** Wrong codes, inside the window below, that lock the second factor. */
export const TOTP_MAX_FAILURES = 5;
/** Wrong codes older than this no longer count toward a lock. */
export const TOTP_FAILURE_WINDOW_MINUTES = 15;

/**
 * The result of checking a code. `locked` carries how long, for the client; a wrong code and a reused code are both
 * `invalid`.
 */
export type CodeCheck = { ok: true } | { ok: false; reason: 'invalid' } | { ok: false; reason: 'locked'; retryAfterSec: number };

interface CodeRow {
  secret: string;
  confirmed_at: Date | null;
  last_used_step: string | null;
  failed_attempts: number;
  last_failed_at: Date | null;
  lock_level: number;
  locked_until: Date | null;
}

const secondsUntil = (when: Date): number => Math.max(1, Math.ceil((when.getTime() - Date.now()) / 1000));

/** What the gate needs to know about one session. */
export interface TotpState {
  /** a second factor is set up: a confirmed code secret, or a passkey */
  enrolled: boolean;
  /** THIS login session passed its second factor recently, on this network, and has not sat idle since */
  verified: boolean;
  /** the session was opened by the console's own sign-in; only such a session can clear the gate */
  console: boolean;
  /** how many passkeys the account has; with any, codes from an authenticator app are no longer accepted */
  passkeys: number;
}

/**
 * The staff second factor: authenticator codes, passkeys (`passkeys`) and one-time recovery codes (`recovery`), and
 * which login session has passed it. A code secret counts only once confirmed with a live code; a passkey counts as
 * soon as it is made, and from then on codes are refused.
 *
 * Passing is recorded per refresh-token family, so verifying on one device does not admit another session with the
 * same password.
 */
export class AdminTotpService {
  readonly passkeys: StaffPasskeys;
  readonly recovery: RecoveryCodes;

  constructor(
    private readonly pool: pg.Pool,
    /** the server secret the code secrets are sealed under, and the recovery codes and passkey ids keyed by */
    private readonly sealKey: string,
    /** the console passkeys are made for (passkeys.ts `consoleRelyingParty`) */
    rp: RelyingParty,
  ) {
    this.passkeys = new StaffPasskeys(pool, rp, sealKey);
    this.recovery = new RecoveryCodes(pool, sealKey);
  }

  /**
   * Generate a new unconfirmed secret and return it with the provisioning URI. An existing wrong-code lock stays: a new
   * secret is no way around it. Only the sealed secret is stored; this answer is the one time it is seen.
   */
  async enroll(userId: string): Promise<{ secret: string; otpauthUri: string }> {
    const secret = generateSecret();
    const label = await this.label(userId);
    await this.pool.query(
      `INSERT INTO admin_totp (user_id, secret, confirmed_at)
       VALUES ($1, $2, NULL)
       ON CONFLICT (user_id) DO UPDATE SET secret = EXCLUDED.secret, confirmed_at = NULL, created_at = now(),
         last_used_step = NULL`,
      [userId, seal(this.sealKey, SEAL_PURPOSE, secret)],
    );
    return { secret, otpauthUri: otpauthUri(secret, label) };
  }

  /**
   * Seal any code secret still kept in the clear from before sealing, so none stays readable in the database. Run once
   * as the server starts; a secret that cannot be read back after sealing is left as it was.
   */
  async sealLegacySecrets(): Promise<number> {
    const rows = await this.pool.query<{ user_id: string; secret: string }>(`SELECT user_id, secret FROM admin_totp WHERE secret NOT LIKE 'v1.%'`);
    let sealed = 0;
    for (const row of rows.rows) {
      const next = seal(this.sealKey, SEAL_PURPOSE, row.secret);
      if (unseal(this.sealKey, SEAL_PURPOSE, next) !== row.secret) continue;
      const res = await this.pool.query(`UPDATE admin_totp SET secret = $3 WHERE user_id = $1 AND secret = $2`, [row.user_id, row.secret, next]);
      sealed += res.rowCount ?? 0;
    }
    return sealed;
  }

  /** The code secret as stored: sealed, or in the clear from before sealing. Null when it cannot be read. */
  private openSecret(stored: string): string | null {
    return stored.startsWith('v1.') ? unseal(this.sealKey, SEAL_PURPOSE, stored) : stored;
  }

  /**
   * Confirm enrollment with a live code, making the secret usable. It also marks this session verified, so the same
   * code cannot be entered again.
   */
  async confirm(userId: string, code: string, familyId?: string, network: string | null = null): Promise<CodeCheck> {
    const res = await this.checkCode(userId, code, { confirming: true });
    if (res.ok) await this.markVerified(userId, familyId, network);
    return res;
  }

  /**
   * Enrollment and this session's verification in one round trip. A session without a family id can never be recorded
   * as verified, so it reports unverified and fails closed. The code holds only in the neighbourhood it was entered in
   * (`network`, from consoleNetworkHashOf), so a copied session key used from anywhere else must pass the code again.
   */
  async state(userId: string, familyId: string | undefined, network: string | null = null): Promise<TotpState> {
    const res = await this.pool.query<{ code: boolean; passkeys: number; verified: boolean; console: boolean }>(
      `SELECT
         EXISTS (SELECT 1 FROM admin_totp WHERE user_id = $1 AND confirmed_at IS NOT NULL) AS code,
         (SELECT count(*)::int FROM admin_passkeys WHERE user_id = $1) AS passkeys,
         EXISTS (SELECT 1 FROM admin_totp_verifications
                  WHERE user_id = $1 AND family_id = $2::uuid AND verified_at > now() - ($3 || ' milliseconds')::interval
                    AND network_hash IS NOT DISTINCT FROM $4
                    AND COALESCE(seen_at, verified_at) > now() - ($5 || ' milliseconds')::interval)
           AS verified,
         EXISTS (SELECT 1 FROM refresh_tokens
                  WHERE user_id = $1 AND family_id = $2::uuid AND console AND revoked_at IS NULL) AS console`,
      [userId, familyId ?? null, String(VERIFICATION_TTL_MS), network, String(IDLE_LOCK_MS)],
    );
    const row = res.rows[0];
    const isConsole = (row?.console ?? false) && Boolean(familyId);
    return {
      enrolled: (row?.code ?? false) || (row?.passkeys ?? 0) > 0,
      verified: (row?.verified ?? false) && isConsole,
      console: isConsole,
      passkeys: row?.passkeys ?? 0,
    };
  }

  /**
   * Note that someone used the console in this session, so it does not lock as idle. At most one write a minute per
   * session, whatever the number of calls.
   */
  async touch(userId: string, familyId: string | undefined): Promise<void> {
    if (!familyId) return;
    await this.pool.query(
      `UPDATE admin_totp_verifications SET seen_at = now()
        WHERE user_id = $1 AND family_id = $2::uuid AND (seen_at IS NULL OR seen_at < now() - interval '1 minute')`,
      [userId, familyId],
    );
  }

  /** Whether this session proved its second factor within the step-up window, on this network. */
  async provedRecently(userId: string, familyId: string | undefined, network: string | null): Promise<boolean> {
    if (!familyId) return false;
    const res = await this.pool.query(
      `SELECT 1 FROM admin_totp_verifications
        WHERE user_id = $1 AND family_id = $2::uuid AND network_hash IS NOT DISTINCT FROM $3
          AND proved_at > now() - ($4 || ' milliseconds')::interval`,
      [userId, familyId, network, String(STEP_UP_WINDOW_MS)],
    );
    return (res.rowCount ?? 0) > 0;
  }

  /** Record a fresh proof in a session that is already verified (step-up); false when there is no such session. */
  async markProved(userId: string, familyId: string | undefined, network: string | null): Promise<boolean> {
    if (!familyId) return false;
    const res = await this.pool.query(
      `UPDATE admin_totp_verifications SET proved_at = now(), seen_at = now()
        WHERE user_id = $1 AND family_id = $2::uuid AND network_hash IS NOT DISTINCT FROM $3`,
      [userId, familyId, network],
    );
    return (res.rowCount ?? 0) > 0;
  }

  /**
   * A fresh proof with a code for a sensitive action (step-up) in a session that has already passed, with the same
   * wrong-code count and lock as signing in.
   */
  async proveWithCode(userId: string, code: string, familyId: string | undefined, network: string | null): Promise<CodeCheck> {
    const res = await this.checkCode(userId, code, { confirming: false });
    if (res.ok && !(await this.markProved(userId, familyId, network))) return { ok: false, reason: 'invalid' };
    return res;
  }

  /** Forget the code secret once the account has a passkey: codes are refused from then on, so it is only a liability. */
  async dropCodes(userId: string): Promise<void> {
    await this.pool.query(`DELETE FROM admin_totp WHERE user_id = $1`, [userId]);
  }

  /** Forget every session's verification but this one, so a changed sign-in method ends what an intruder may hold. */
  async clearOtherVerifications(userId: string, keepFamilyId: string | undefined): Promise<void> {
    await this.pool.query(`DELETE FROM admin_totp_verifications WHERE user_id = $1 AND family_id IS DISTINCT FROM $2::uuid`, [userId, keepFamilyId ?? null]);
  }

  /** Forget this session's verification (used on sign-out of the admin panel). */
  async clearVerification(userId: string, familyId: string | undefined): Promise<void> {
    if (!familyId) return;
    await this.pool.query(
      `DELETE FROM admin_totp_verifications WHERE user_id = $1 AND family_id = $2::uuid`,
      [userId, familyId],
    );
  }

  /** Whether the account has a second factor at all: a confirmed code secret or a passkey. */
  async isConfirmed(userId: string): Promise<boolean> {
    const res = await this.pool.query(
      `SELECT 1 FROM admin_totp WHERE user_id = $1 AND confirmed_at IS NOT NULL
       UNION ALL SELECT 1 FROM admin_passkeys WHERE user_id = $1 LIMIT 1`,
      [userId],
    );
    return (res.rowCount ?? 0) > 0;
  }

  /**
   * Verify a login code against the confirmed secret and on success mark this session verified. `invalid` for a wrong
   * or reused code or an unenrolled admin; `locked` after too many wrong ones.
   */
  async verify(userId: string, code: string, familyId?: string, network: string | null = null): Promise<CodeCheck> {
    const res = await this.checkCode(userId, code, { confirming: false });
    if (res.ok) await this.markVerified(userId, familyId, network);
    return res;
  }

  /**
   * Check a code under a row lock so racing requests share one count.
   *
   * A code works once: its time step must be later than the last accepted, so an overheard or logged code cannot be
   * replayed while still current. TOTP_MAX_FAILURES wrong codes inside the window lock the second factor for fifteen
   * minutes, doubling each time after (the sign-in lockout ladder). A right code clears both.
   *
   * An account with a passkey takes no codes at all: a code can be relayed by a look-alike site and a passkey cannot,
   * so keeping codes would leave the weaker way in open beside the stronger one.
   */
  private async checkCode(userId: string, code: string, opts: { confirming: boolean }): Promise<CodeCheck> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<CodeRow & { has_passkey: boolean }>(
        `SELECT secret, confirmed_at, last_used_step, failed_attempts, last_failed_at, lock_level, locked_until,
                EXISTS (SELECT 1 FROM admin_passkeys p WHERE p.user_id = admin_totp.user_id) AS has_passkey
           FROM admin_totp WHERE user_id = $1 FOR UPDATE`,
        [userId],
      );
      const row = found.rows[0];
      // nothing to check against: there is no secret to guess either
      if (!row || (!opts.confirming && !row.confirmed_at) || row.has_passkey) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'invalid' };
      }
      if (row.locked_until && row.locked_until.getTime() > Date.now()) {
        await client.query('ROLLBACK');
        return { ok: false, reason: 'locked', retryAfterSec: secondsUntil(row.locked_until) };
      }

      const secret = this.openSecret(row.secret);
      const step = secret === null ? null : matchTotpStep(secret, code);
      const lastUsed = row.last_used_step === null ? null : Number(row.last_used_step);
      if (step === null || (lastUsed !== null && step <= lastUsed)) {
        const recent =
          row.last_failed_at !== null && Date.now() - row.last_failed_at.getTime() < TOTP_FAILURE_WINDOW_MINUTES * 60_000;
        const failures = (recent ? row.failed_attempts : 0) + 1;
        if (failures >= TOTP_MAX_FAILURES) {
          const level = row.lock_level + 1;
          const locked = await client.query<{ locked_until: Date }>(
            `UPDATE admin_totp
                SET failed_attempts = 0, last_failed_at = now(), lock_level = $2,
                    locked_until = now() + ($3 || ' minutes')::interval
              WHERE user_id = $1
              RETURNING locked_until`,
            [userId, level, String(lockDurationMinutes(level))],
          );
          await client.query('COMMIT');
          return { ok: false, reason: 'locked', retryAfterSec: secondsUntil(locked.rows[0]!.locked_until) };
        }
        await client.query(`UPDATE admin_totp SET failed_attempts = $2, last_failed_at = now() WHERE user_id = $1`, [
          userId,
          failures,
        ]);
        await client.query('COMMIT');
        return { ok: false, reason: 'invalid' };
      }

      await client.query(
        `UPDATE admin_totp
            SET last_used_step = $2, failed_attempts = 0, last_failed_at = NULL, lock_level = 0, locked_until = NULL,
                confirmed_at = CASE WHEN $3 THEN COALESCE(confirmed_at, now()) ELSE confirmed_at END
          WHERE user_id = $1`,
        [userId, step, opts.confirming],
      );
      await client.query('COMMIT');
      return { ok: true };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Record that this login session passed its second factor (a code, a passkey or a recovery code), and on which
   * network. Passing is also a fresh proof for step-up, and use that keeps the console from locking.
   */
  async markVerified(userId: string, familyId: string | undefined, network: string | null): Promise<void> {
    if (familyId) {
      await this.pool.query(
        `INSERT INTO admin_totp_verifications (user_id, family_id, verified_at, network_hash, proved_at, seen_at)
         VALUES ($1, $2::uuid, now(), $3, now(), now())
         ON CONFLICT (user_id, family_id) DO UPDATE
           SET verified_at = now(), network_hash = EXCLUDED.network_hash, proved_at = now(), seen_at = now()`,
        [userId, familyId, network],
      );
      // opportunistic sweep: expired rows are dead weight and nothing else
      // would ever remove them
      await this.pool
        .query(
          `DELETE FROM admin_totp_verifications WHERE verified_at < now() - ($1 || ' milliseconds')::interval`,
          [String(VERIFICATION_TTL_MS)],
        )
        .catch(() => undefined);
    }
  }

  private async label(userId: string): Promise<string> {
    const res = await this.pool.query<{ email: string }>(`SELECT email FROM users WHERE id = $1`, [userId]);
    return res.rows[0]?.email ?? userId;
  }
}
