import { createHmac, hkdfSync, randomBytes } from 'node:crypto';
import type pg from 'pg';
import { z } from 'zod';
import type { AppConfig } from '../config/env.js';
import {
  assertionOptions,
  challengeOf,
  registrationOptions,
  verifyAssertion,
  verifyRegistration,
  WebAuthnError,
  type AssertionAnswer,
  type RegistrationAnswer,
  type RelyingParty,
} from './webauthn.js';

/**
 * Staff passkeys: making one, signing in with one (as the second step after the password, or alone), proving it again
 * before a sensitive action, and the list a staff member keeps. The checks themselves are in webauthn.ts; this keeps
 * the challenges and the stored keys.
 *
 * A challenge is handed out for one purpose, to one account (or, for a sign-in with the passkey alone, to nobody yet),
 * lives five minutes and is used once: it is deleted in the same statement that reads it.
 */

/** Most passkeys one account may keep: a phone, a computer, a spare key, and room to replace them. */
export const MAX_PASSKEYS = 10;
const CHALLENGE_TTL_MINUTES = 5;

export type ChallengePurpose = 'register' | 'second-factor' | 'sign-in' | 'step-up';

/** A passkey as the console lists it. */
export interface PasskeySummary {
  id: string;
  name: string;
  /** kept in a password manager or the phone's keychain and synced to the person's other devices */
  synced: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

interface PasskeyRow {
  id: string;
  user_id: string;
  credential_id: string;
  public_key: Buffer;
  algorithm: number;
  user_handle: Buffer;
  sign_count: string;
  transports: string[];
}

const b64url = (max: number) => z.string().max(max).regex(/^[A-Za-z0-9_-]*$/);
/** Transport hints a browser may name; anything else is dropped rather than refused. */
const TRANSPORTS = ['usb', 'nfc', 'ble', 'internal', 'hybrid', 'smart-card'];

/** A new passkey as the browser sends it, size-capped before any decoding (webauthn.ts checks the rest). */
export const registrationAnswerSchema = z.object({
  id: b64url(1400),
  rawId: b64url(1400),
  type: z.string().max(32),
  response: z.object({
    clientDataJSON: b64url(4096),
    attestationObject: b64url(16384),
    transports: z
      .array(z.string().max(32))
      .max(8)
      .optional()
      .transform((list) => list?.filter((t) => TRANSPORTS.includes(t))),
  }),
});

/** A passkey's answer to a sign-in or step-up, size-capped the same way. */
export const assertionAnswerSchema = z.object({
  id: b64url(1400),
  rawId: b64url(1400),
  type: z.string().max(32),
  response: z.object({
    clientDataJSON: b64url(4096),
    authenticatorData: b64url(2048),
    signature: b64url(2048),
    userHandle: b64url(256).nullable().optional(),
  }),
});

/** What a person calls a passkey ("Work laptop"), trimmed; control characters are refused. */
export const passkeyNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(60)
  .regex(/^[^\p{Cc}]+$/u);

/** The console the passkeys are made for: its host is the relying-party id, and answers may come only from its origin. */
export function consoleRelyingParty(config: Pick<AppConfig, 'ADMIN_BASE_URL' | 'NODE_ENV'>): RelyingParty {
  const base = config.ADMIN_BASE_URL ?? (config.NODE_ENV === 'production' ? 'https://admin.hevalo.app' : 'http://localhost:5173');
  const url = new URL(base);
  return { id: url.hostname, name: 'Hevalo Admin', origins: [url.origin] };
}

export class PasskeyError extends Error {
  constructor(
    readonly code: 'PASSKEY_INVALID' | 'PASSKEY_LIMIT' | 'PASSKEY_LAST' | 'PASSKEY_NOT_FOUND',
    readonly reason: string,
  ) {
    super(reason);
  }
}

export class StaffPasskeys {
  private readonly handleKey: Buffer;

  constructor(
    private readonly pool: pg.Pool,
    private readonly rp: RelyingParty,
    secret: string,
  ) {
    this.handleKey = Buffer.from(hkdfSync('sha256', secret, '', 'hevalo-webauthn-user-handle-v1', 32));
  }

  /** The id passkeys know this account by: stable, so a second passkey in the same keychain replaces nothing, and free of anything personal. */
  private handleFor(userId: string): Buffer {
    return createHmac('sha256', this.handleKey).update(userId).digest();
  }

  private async issueChallenge(purpose: ChallengePurpose, userId: string | null, familyId: string | null): Promise<string> {
    const challenge = randomBytes(32).toString('base64url');
    await this.pool.query(
      `INSERT INTO admin_webauthn_challenges (challenge, purpose, user_id, family_id, expires_at)
       VALUES ($1, $2, $3, $4::uuid, now() + make_interval(mins => $5))`,
      [challenge, purpose, userId, familyId, CHALLENGE_TTL_MINUTES],
    );
    // Expired challenges are dead weight; sweeping a few on each issue keeps the table small without a job.
    await this.pool.query(`DELETE FROM admin_webauthn_challenges WHERE expires_at < now() - interval '1 hour'`).catch(() => undefined);
    return challenge;
  }

  /**
   * Take the challenge an answer signed, if this server issued it for this purpose and account and it is still live.
   * It is gone afterwards whatever the answer turns out to be, so a refused answer cannot be tried again.
   */
  private async takeChallenge(clientDataJSON: unknown, purpose: ChallengePurpose, userId: string | null): Promise<{ challenge: string; userId: string | null }> {
    const challenge = challengeOf(clientDataJSON);
    if (!challenge) throw new PasskeyError('PASSKEY_INVALID', 'no challenge in the answer');
    const res = await this.pool.query<{ user_id: string | null }>(
      `DELETE FROM admin_webauthn_challenges
        WHERE challenge = $1 AND purpose = $2 AND expires_at > now() AND user_id IS NOT DISTINCT FROM $3
        RETURNING user_id`,
      [challenge, purpose, userId],
    );
    if (!res.rowCount) throw new PasskeyError('PASSKEY_INVALID', 'challenge unknown, used or expired');
    return { challenge, userId: res.rows[0]!.user_id };
  }

  private async credentials(userId: string): Promise<{ credentialId: string; transports: string[] }[]> {
    const res = await this.pool.query<{ credential_id: string; transports: string[] }>(
      `SELECT credential_id, transports FROM admin_passkeys WHERE user_id = $1 ORDER BY created_at`,
      [userId],
    );
    return res.rows.map((r) => ({ credentialId: r.credential_id, transports: r.transports }));
  }

  async count(userId: string): Promise<number> {
    const res = await this.pool.query<{ n: number }>(`SELECT count(*)::int AS n FROM admin_passkeys WHERE user_id = $1`, [userId]);
    return res.rows[0]?.n ?? 0;
  }

  /** Options to make a new passkey for this account, refusing past MAX_PASSKEYS. */
  async startRegistration(user: { id: string; email: string; username: string }, familyId: string | null): Promise<Record<string, unknown>> {
    const existing = await this.credentials(user.id);
    if (existing.length >= MAX_PASSKEYS) throw new PasskeyError('PASSKEY_LIMIT', 'too many passkeys');
    const challenge = await this.issueChallenge('register', user.id, familyId);
    return registrationOptions(this.rp, { handle: this.handleFor(user.id), name: user.email, displayName: user.username }, challenge, existing);
  }

  /** Keep the passkey an answer made, under the name given (or one from the device). */
  async finishRegistration(userId: string, answer: RegistrationAnswer, name: string): Promise<PasskeySummary> {
    const { challenge } = await this.takeChallenge(answer?.response?.clientDataJSON, 'register', userId);
    let made;
    try {
      made = verifyRegistration(this.rp, challenge, answer);
    } catch (err) {
      throw new PasskeyError('PASSKEY_INVALID', err instanceof WebAuthnError ? err.reason : 'answer unreadable');
    }
    if ((await this.count(userId)) >= MAX_PASSKEYS) throw new PasskeyError('PASSKEY_LIMIT', 'too many passkeys');
    const res = await this.pool.query<{ id: string; created_at: Date }>(
      `INSERT INTO admin_passkeys (user_id, credential_id, public_key, algorithm, user_handle, sign_count, transports, aaguid,
                                   backup_eligible, backed_up, name)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (credential_id) DO NOTHING
       RETURNING id, created_at`,
      [
        userId,
        made.credentialId,
        made.publicKey,
        made.algorithm,
        this.handleFor(userId),
        made.signCount,
        made.transports,
        made.aaguid,
        made.backupEligible,
        made.backedUp,
        name,
      ],
    );
    const row = res.rows[0];
    if (!row) throw new PasskeyError('PASSKEY_INVALID', 'that passkey is already kept');
    return { id: row.id, name, synced: made.backedUp, createdAt: row.created_at.toISOString(), lastUsedAt: null };
  }

  /**
   * Options to sign in or prove it is you. With an account, its passkeys are listed so the browser goes straight to
   * them; without one (a sign-in with the passkey alone), the browser offers whichever this site's passkeys it holds.
   */
  async startAssertion(purpose: Exclude<ChallengePurpose, 'register'>, userId: string | null, familyId: string | null): Promise<Record<string, unknown>> {
    const allow = userId ? await this.credentials(userId) : [];
    const challenge = await this.issueChallenge(purpose, userId, familyId);
    return assertionOptions(this.rp, challenge, allow);
  }

  /**
   * Check an answer against the challenge for `purpose` and the passkey it names; returns whose passkey it was. For a
   * second step or a step-up, `userId` must own it; for a sign-in with the passkey alone the passkey says whose it is.
   */
  async finishAssertion(purpose: Exclude<ChallengePurpose, 'register'>, userId: string | null, answer: AssertionAnswer): Promise<{ userId: string; passkeyId: string }> {
    const { challenge } = await this.takeChallenge(answer?.response?.clientDataJSON, purpose, userId);
    const found = await this.pool.query<PasskeyRow>(`SELECT * FROM admin_passkeys WHERE credential_id = $1`, [typeof answer?.rawId === 'string' ? answer.rawId : '']);
    const row = found.rows[0];
    if (!row || (userId !== null && row.user_id !== userId)) throw new PasskeyError('PASSKEY_INVALID', 'passkey not kept for this account');
    let checked;
    try {
      checked = verifyAssertion(
        this.rp,
        challenge,
        { credentialId: row.credential_id, publicKey: row.public_key, algorithm: row.algorithm, signCount: Number(row.sign_count), userHandle: row.user_handle },
        answer,
      );
    } catch (err) {
      throw new PasskeyError('PASSKEY_INVALID', err instanceof WebAuthnError ? err.reason : 'answer unreadable');
    }
    await this.pool.query(`UPDATE admin_passkeys SET sign_count = $2, backed_up = $3, last_used_at = now() WHERE id = $1`, [
      row.id,
      checked.signCount,
      checked.backedUp,
    ]);
    return { userId: row.user_id, passkeyId: row.id };
  }

  async list(userId: string): Promise<PasskeySummary[]> {
    const res = await this.pool.query<{ id: string; name: string; backed_up: boolean; created_at: Date; last_used_at: Date | null }>(
      `SELECT id, name, backed_up, created_at, last_used_at FROM admin_passkeys WHERE user_id = $1 ORDER BY created_at`,
      [userId],
    );
    return res.rows.map((r) => ({
      id: r.id,
      name: r.name,
      synced: r.backed_up,
      createdAt: r.created_at.toISOString(),
      lastUsedAt: r.last_used_at?.toISOString() ?? null,
    }));
  }

  async rename(userId: string, id: string, name: string): Promise<void> {
    const res = await this.pool.query(`UPDATE admin_passkeys SET name = $3 WHERE id = $2 AND user_id = $1`, [userId, id, name]);
    if (!res.rowCount) throw new PasskeyError('PASSKEY_NOT_FOUND', 'no such passkey');
  }

  /**
   * Remove one passkey; never the last, because codes are off once an account has a passkey and the account would be
   * left with no way in but its recovery codes. To replace the last one, add the new one first.
   */
  async remove(userId: string, id: string): Promise<{ name: string }> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const all = await client.query<{ id: string; name: string }>(`SELECT id, name FROM admin_passkeys WHERE user_id = $1 FOR UPDATE`, [userId]);
      const target = all.rows.find((r) => r.id === id);
      if (!target) throw new PasskeyError('PASSKEY_NOT_FOUND', 'no such passkey');
      if (all.rows.length <= 1) throw new PasskeyError('PASSKEY_LAST', 'the last passkey cannot be removed');
      await client.query(`DELETE FROM admin_passkeys WHERE id = $1`, [id]);
      await client.query('COMMIT');
      return { name: target.name };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}

