import { randomUUID } from 'node:crypto';
import type pg from 'pg';
import { USERNAME_CHANGE_WAIT_DAYS, USERNAME_CHANGE_ZER, USERNAME_HOLD_DAYS, usernameChangeWay, type UsernameStatus } from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { verifyPassword } from '../auth/service.js';
import { emailLocaleFor } from '../email/templates.js';
import { sendEmailJob } from '../jobs/email.js';
import type { JobQueue } from '../jobs/queue.js';
import type { SecurityRecorder } from '../security/log.js';
import type { WalletService } from '../wallet/service.js';
import { isKnownAdultRow, type BirthColumns } from './age.js';
import { invalidUsername, validateUsername, type UsernameError } from './username.js';

/**
 * Changing a username (POST /me/username), and what a person is told first (GET /me/username, GET
 * /me/username/available). A username is how others find and recognise an account, so changing it is an account
 * change:
 *
 * - the current password is asked again, so an unlocked phone is not enough to become someone else to their friends;
 *   an account that signs in only through another service has no password, and the other limits stand in;
 * - the first change is free, and later ones cost a known adult Zêr and anyone else a wait, unless the team gave a ticket
 *   (shared `usernameChangeWay`); usernames are lowercase (shared/src/username.ts), so one's own name in capitals is no
 *   change and spends nothing;
 * - the name given up is held for its last owner for USERNAME_HOLD_DAYS, enforced by the database for every way a
 *   username is set (migration username-history);
 * - every change and every wrong password on the way is in the security log, and the owner is emailed at their
 *   confirmed address with the old name and what to do if it was not them.
 *
 * A taken name and a held name are not told apart: both answer TAKEN.
 */
/** The ledger's reason for a paid change. */
export const USERNAME_CHANGE_REASON = 'username_change';

/** Whether a name could be taken now, and if not why, in terms a form can show (for disallowed characters, which ones). */
export type UsernameAvailability =
  | { available: true; username: string }
  | { available: false; reason: UsernameError | 'taken' | 'same'; chars?: string[] };

interface Deps {
  /** takes the Zêr a change costs; without one no paid change is made */
  wallet?: WalletService | null;
  jobs?: JobQueue | null;
  security?: SecurityRecorder | null;
  log?: { warn: (obj: unknown, msg: string) => void };
}

interface NameRow extends BirthColumns {
  username: string;
  username_changed_at: Date | null;
  /** an unused ticket is there */
  ticket: boolean;
}

interface AccountRow extends NameRow {
  password_hash: string | null;
  email: string | null;
  email_verified_at: Date | null;
  locale: string;
  zer: number;
}

const NAME_COLUMNS = `username, username_changed_at, birth_year, birth_month,
  EXISTS (SELECT 1 FROM username_tickets t WHERE t.user_id = users.id AND t.used_at IS NULL) AS ticket`;
const ACCOUNT_SQL = `SELECT ${NAME_COLUMNS}, password_hash, email, email_verified_at, locale,
  COALESCE((SELECT balance FROM wallet_balances w WHERE w.user_id = users.id AND w.currency = 'zer'), 0)::int AS zer
  FROM users WHERE id = $1 AND deleted_at IS NULL`;

const wayOf = (row: NameRow) => usernameChangeWay({ changedAt: row.username_changed_at, knownAdult: isKnownAdultRow(row), ticket: row.ticket });

/**
 * Gives an account another username and holds the old one for it, inside the caller's transaction. Taking back one's own
 * earlier name makes it current again, not a former one. A name somebody else has or holds fails: `isHeldOrTaken`.
 */
export async function renameWithin(client: Pick<pg.PoolClient, 'query'>, userId: string, previous: string, next: string): Promise<void> {
  await client.query(`UPDATE users SET username = $2 WHERE id = $1`, [userId, next]);
  await client.query(`DELETE FROM username_history WHERE user_id = $1 AND username = $2`, [userId, next]);
  await client.query(`INSERT INTO username_history (user_id, username, held_until) VALUES ($1, $2, now() + make_interval(days => $3))`, [
    userId,
    previous,
    USERNAME_HOLD_DAYS,
  ]);
}

export const isHeldOrTaken = (err: unknown): boolean => {
  const constraint = (err as { constraint?: string }).constraint;
  return constraint === 'users_username_active_uniq' || constraint === 'users_username_held';
};

export class UsernameChangeService {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: Deps = {},
  ) {}

  async status(userId: string): Promise<UsernameStatus> {
    const found = await this.pool.query<AccountRow>(ACCOUNT_SQL, [userId]);
    const row = found.rows[0];
    if (!row) throw new AppError('UNAUTHORIZED', 401, 'authentication required');
    const held = await this.pool.query<{ username: string; held_until: Date }>(
      `SELECT username, held_until FROM username_history WHERE user_id = $1 AND held_until > now() ORDER BY changed_at DESC LIMIT 10`,
      [userId],
    );
    const { way, availableAt } = wayOf(row);
    return {
      username: row.username,
      needsPassword: row.password_hash !== null,
      way,
      price: way === 'zer' ? USERNAME_CHANGE_ZER : 0,
      zer: row.zer,
      nextPrice: isKnownAdultRow(row) ? USERNAME_CHANGE_ZER : null,
      availableAt: availableAt?.toISOString() ?? null,
      waitDays: USERNAME_CHANGE_WAIT_DAYS,
      holdDays: USERNAME_HOLD_DAYS,
      held: held.rows.map((h) => ({ username: h.username, heldUntil: new Date(h.held_until).toISOString() })),
    };
  }

  /** Whether `raw` could be this account's username now, or a new one's (null): well formed, not in use and not held for someone else. */
  async available(userId: string | null, raw: string): Promise<UsernameAvailability> {
    const checked = validateUsername(raw);
    if (!checked.ok) return { available: false, reason: checked.reason, ...(checked.reason === 'invalid-chars' ? { chars: checked.chars } : {}) };
    if (userId) {
      const mine = await this.pool.query<{ username: string }>(`SELECT username FROM users WHERE id = $1 AND deleted_at IS NULL`, [userId]);
      if (mine.rows[0]?.username === checked.value) return { available: false, reason: 'same' };
    }
    const taken = await this.pool.query(
      `SELECT 1 FROM users WHERE username = $1 AND deleted_at IS NULL AND id IS DISTINCT FROM $2::uuid
       UNION ALL
       SELECT 1 FROM username_history h LEFT JOIN users u ON u.id = h.user_id
        WHERE h.username = $1 AND h.held_until > now() AND (h.user_id IS NULL OR (h.user_id IS DISTINCT FROM $2::uuid AND u.deleted_at IS NULL))
       LIMIT 1`,
      [checked.value, userId],
    );
    return (taken.rowCount ?? 0) > 0 ? { available: false, reason: 'taken' } : { available: true, username: checked.value };
  }

  /**
   * The change: returns the username afterwards and whether it changed. The password is checked before anything is
   * locked. What the change takes is read on the locked row, and the ticket or the Zêr go in the same transaction as the
   * name: of two concurrent requests for one name the second finds it already changed and pays nothing.
   *
   * `pay` is the price the person agreed to. A change that costs anything else is refused (409 USERNAME_COSTS, with the
   * price), so nobody pays a price they were not shown.
   */
  async change(
    userId: string,
    raw: string,
    { currentPassword, pay = 0 }: { currentPassword?: string | undefined; pay?: number | undefined } = {},
  ): Promise<{ username: string; changed: boolean }> {
    const checked = validateUsername(raw);
    if (!checked.ok) throw invalidUsername(checked);
    const next = checked.value;

    const found = await this.pool.query<AccountRow>(ACCOUNT_SQL, [userId]);
    const account = found.rows[0];
    if (!account) throw new AppError('UNAUTHORIZED', 401, 'authentication required');
    if (account.password_hash !== null) {
      if (!currentPassword) throw new AppError('PASSWORD_REQUIRED', 400, 'the current password is needed to change a username');
      if (!(await verifyPassword(account.password_hash, currentPassword))) {
        await this.deps.security?.record('username.change_failed', { userId });
        throw new AppError('WRONG_PASSWORD', 400, 'the current password is not correct');
      }
    }

    const client = await this.pool.connect();
    let previous: string;
    try {
      await client.query('BEGIN');
      await client.query(`SELECT 1 FROM users WHERE id = $1 FOR UPDATE`, [userId]);
      const row = (await client.query<NameRow>(`SELECT ${NAME_COLUMNS} FROM users WHERE id = $1 AND deleted_at IS NULL`, [userId])).rows[0];
      if (!row) throw new AppError('UNAUTHORIZED', 401, 'authentication required');
      previous = row.username;
      if (previous === next) {
        await client.query('ROLLBACK');
        return { username: previous, changed: false };
      }
      const { way, availableAt } = wayOf(row);
      if (availableAt) {
        throw new AppError('USERNAME_CHANGE_COOLDOWN', 429, `You can change your username again on ${availableAt.toISOString().slice(0, 10)}.`, {
          availableAt: availableAt.toISOString(),
          waitDays: USERNAME_CHANGE_WAIT_DAYS,
          retryAfterSec: Math.ceil((availableAt.getTime() - Date.now()) / 1_000),
        });
      }
      if (way === 'ticket') await client.query(`UPDATE username_tickets SET used_at = now() WHERE user_id = $1 AND used_at IS NULL`, [userId]);
      if (way === 'zer') {
        if (pay !== USERNAME_CHANGE_ZER || !this.deps.wallet) {
          throw new AppError('USERNAME_COSTS', 409, `changing your username costs ${USERNAME_CHANGE_ZER} Zêr`, { price: USERNAME_CHANGE_ZER });
        }
        await this.deps.wallet.debitWithin(client, {
          userId,
          currency: 'zer',
          amount: USERNAME_CHANGE_ZER,
          reason: USERNAME_CHANGE_REASON,
          idempotencyKey: `username:${userId}:${randomUUID()}`,
        });
      }
      await renameWithin(client, userId, previous, next);
      await client.query(`UPDATE users SET username_changed_at = now() WHERE id = $1`, [userId]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      if (isHeldOrTaken(err)) throw new AppError('USERNAME_TAKEN', 409, 'username already in use');
      throw err;
    } finally {
      client.release();
    }

    await this.deps.security?.record('username.changed', { userId, details: { from: previous, to: next } });
    await this.notify(account, previous, next);
    return { username: next, changed: true };
  }

  /** Tells the owner at their confirmed address; best-effort, so the change does not wait on the mail. */
  private async notify(account: AccountRow, previous: string, next: string): Promise<void> {
    if (!this.deps.jobs || account.email === null || account.email_verified_at === null) return;
    try {
      await this.deps.jobs.enqueue(sendEmailJob, {
        to: account.email,
        template: 'username-changed',
        vars: {
          username: next,
          previous,
          holdDays: String(USERNAME_HOLD_DAYS),
          time: `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
        },
        locale: emailLocaleFor(account.locale),
      });
    } catch (err) {
      this.deps.log?.warn({ err }, 'failed to queue the notice of a username change');
    }
  }
}
