import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { isPrivileged, normalizeKurdish, type AccountCorrection, type AccountDetailsView, type EmailMove } from '@kurda/shared';
import { z } from 'zod';
import { isDisposableEmail } from '../auth/disposable-domains.js';
import { emailAddress } from '../auth/email-address.js';
import { createEmailToken, emailTokenLink } from '../auth/email-tokens.js';
import { allowVerificationEmail, UNCONFIRMED_SIGNUP } from '../auth/pending-signups.js';
import { emailLocaleFor } from '../email/templates.js';
import { lowerUuid } from '../http/ids.js';
import { sendEmailJob } from '../jobs/email.js';
import type { JobQueue } from '../jobs/queue.js';
import { isBannedEmail } from '../moderation/ban-registry.js';
import { afterCommit, inTransaction } from '../moderation/tx.js';
import type { ProgressNotices } from '../notifications/progress-notices.js';
import { maskEmail } from '../observability/redact.js';
import { requireAuth } from '../plugins/auth.js';
import { AppError } from '../plugins/errors.js';
import { zodRoutes } from '../plugins/zod-provider.js';
import { noticeText } from '../push/texts.js';
import { cleanDisplayName, DISPLAY_NAME_MAX } from '../users/display-name.js';
import { isHeldOrTaken, renameWithin } from '../users/username-change.js';
import { invalidUsername, validateUsername } from '../users/username.js';
import { requestAccess, requirePermission } from './permissions.js';
import { requireStepUp } from './routes.js';
import type { AdminTotpService } from './totp-service.js';

/** What the person is told in the app; the app and the push say it in their own language from the kind. */
export const DETAILS_NOTICE = { category: 'events', ...noticeText({ kind: 'details_corrected' }), data: { kind: 'details_corrected' } } as const;
export const MOVING_NOTICE = { category: 'events', ...noticeText({ kind: 'email_moving' }), data: { kind: 'email_moving' } } as const;

interface Person {
  id: string;
  kind: string;
  guest: boolean;
  roles: string[];
  username: string;
  display_name: string | null;
  email: string | null;
  confirmed: boolean;
  locale: string;
}

interface Deps {
  notices: Pick<ProgressNotices, 'push'>;
  jobs?: JobQueue | null;
  appBaseUrl: string;
  log?: { warn: (obj: unknown, msg: string) => void };
}

/** The open link that moves an account, newest first: an older one is spent when another is sent. */
const MOVING_SQL = `SELECT new_email AS email, created_at, expires_at FROM email_tokens
  WHERE user_id = $1 AND purpose = 'move_email' AND used_at IS NULL AND expires_at > now() ORDER BY created_at DESC LIMIT 1`;
const STOP_MOVING_SQL = `UPDATE email_tokens SET used_at = now() WHERE user_id = $1 AND purpose = 'move_email' AND used_at IS NULL AND expires_at > now()`;

/**
 * The team corrects a person's name, username or email address, when they ask for it or it is wrong. Every correction has
 * a reason their history keeps, and they are told in the app and by email what was corrected, never the reason.
 *
 * An address is never simply replaced, or whoever talks a member of staff into it would have the account. The new one is
 * sent a link that asks for a new password, and only using it moves the account and ends every session. The old address
 * is told at once, and resetting or changing the password in the meantime stops the move (auth/service.ts).
 *
 * A member of staff's details are the owner's to correct: whoever holds their mailbox could sign in as them.
 */
export class AccountDetails {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: Deps,
  ) {}

  async view(userId: string): Promise<AccountDetailsView> {
    const found = await this.pool.query<{ email: string; created_at: Date; expires_at: Date }>(MOVING_SQL, [userId]);
    const row = found.rows[0];
    const moving: EmailMove | null = row ? { email: row.email, at: row.created_at.toISOString(), until: row.expires_at.toISOString() } : null;
    return { moving };
  }

  async correct(staff: { id: string; owner: boolean }, userId: string, asked: AccountCorrection): Promise<void> {
    await inTransaction(this.pool, async (client) => {
      const person = await this.theirs(client, staff, userId);
      const meta: Record<string, { from: string | null; to: string | null }> = {};

      const name = asked.displayName === undefined ? person.display_name : cleanDisplayName(asked.displayName);
      if (name !== person.display_name) {
        await client.query(`UPDATE users SET display_name = $2 WHERE id = $1`, [userId, name]);
        meta.name = { from: person.display_name, to: name };
      }

      const username = asked.username === undefined ? person.username : await this.rename(client, person, asked.username);
      if (username !== person.username) meta.username = { from: person.username, to: username };
      const corrected = Object.keys(meta).length > 0;

      const address = asked.email === undefined ? null : normalizeKurdish(asked.email);
      const moves = address !== null && (address.toLowerCase() !== person.email?.toLowerCase() || !person.confirmed);
      // the history keeps no address in full: it outlives the account
      if (moves) meta.email = { from: person.email === null ? null : maskEmail(person.email), to: maskEmail(address) };

      if (!corrected && !moves) throw new AppError('NOTHING_TO_CORRECT', 400, 'that is what the account already says');
      await client.query(`INSERT INTO admin_actions (target_user_id, admin_id, action, reason, meta) VALUES ($1, $2, 'details_correct', $3, $4)`, [
        userId,
        staff.id,
        asked.reason,
        JSON.stringify(meta),
      ]);
      if (moves) await this.move(client, { ...person, username }, address);
      if (corrected) afterCommit(client, () => this.tellCorrected({ ...person, username, display_name: name }));
      if (moves) afterCommit(client, () => this.tellMoving({ ...person, username }, address));
    });
  }

  /** Takes back a link sent to a new address, such as one with a typing mistake; false when none was waiting. */
  async stopMoving(staff: { id: string; owner: boolean }, userId: string): Promise<boolean> {
    return inTransaction(this.pool, async (client) => {
      await this.theirs(client, staff, userId);
      return ((await client.query(STOP_MOVING_SQL, [userId])).rowCount ?? 0) > 0;
    });
  }

  /** The person, locked, when this member of staff may correct their details. */
  private async theirs(client: pg.PoolClient, staff: { id: string; owner: boolean }, userId: string): Promise<Person> {
    const found = await client.query<Person>(
      `SELECT id, kind, guest, roles, username, display_name, email, email_verified_at IS NOT NULL AS confirmed, locale
         FROM users WHERE id = $1 AND deleted_at IS NULL FOR UPDATE`,
      [userId],
    );
    const person = found.rows[0];
    if (!person) throw new AppError('NOT_FOUND', 404, 'no such user');
    // A guest has a made-up name and no address until they make an account, and a child's details are their parent's.
    if (person.guest || person.kind === 'child') throw new AppError('NOT_THEIR_DETAILS', 409, 'a guest or a child’s profile has no details of its own to correct');
    if (!staff.owner && (staff.id === userId || isPrivileged(person.roles))) {
      throw new AppError('STAFF_DETAILS', 403, 'only the owner corrects the details of someone on the team');
    }
    return person;
  }

  /** Gives the account another username, without spending a free change or its wait. */
  private async rename(client: pg.PoolClient, person: Person, raw: string): Promise<string> {
    const checked = validateUsername(raw);
    if (!checked.ok) throw invalidUsername(checked);
    if (checked.value === person.username) return person.username;
    try {
      await renameWithin(client, person.id, person.username, checked.value);
    } catch (err) {
      if (isHeldOrTaken(err)) throw new AppError('USERNAME_TAKEN', 409, 'username already in use');
      throw err;
    }
    return checked.value;
  }

  /** Sends the new address the link that moves the account, instead of any sent before. */
  private async move(client: pg.PoolClient, person: Person, address: string): Promise<void> {
    if (isDisposableEmail(address) || (await isBannedEmail(client, address, person.id))) {
      throw new AppError('EMAIL_REFUSED', 409, 'an account cannot use that email address');
    }
    // one that a sign-up nobody confirmed gave is free to whoever opens its mailbox
    const taken = await client.query(`SELECT 1 FROM users u WHERE u.email = $1 AND u.id <> $2 AND u.deleted_at IS NULL AND NOT (${UNCONFIRMED_SIGNUP})`, [address, person.id]);
    if (taken.rowCount) throw new AppError('EMAIL_TAKEN', 409, 'another account has that email address');
    if (!(await allowVerificationEmail(client, person.id, address))) throw new AppError('EMAIL_LIMIT', 409, 'that address has been sent enough emails for today; try again tomorrow');
    await client.query(STOP_MOVING_SQL, [person.id]);
    const token = await createEmailToken(client, person.id, 'move_email', address);
    const link = emailTokenLink(this.deps.appBaseUrl, '/reset-password', token);
    try {
      if (!this.deps.jobs) throw new Error('no job queue');
      await this.deps.jobs.enqueue(sendEmailJob, { to: address, template: 'email-move', vars: { username: person.username, link }, locale: emailLocaleFor(person.locale) });
    } catch (err) {
      this.deps.log?.warn({ err, userId: person.id }, 'the link that moves an account to a new address was not sent');
      throw new AppError('EMAIL_NOT_SENT', 409, 'the email could not be sent, so nothing was changed; try again later');
    }
  }

  private async tellCorrected(person: Person): Promise<void> {
    await this.deps.notices.push(person.id, { ...DETAILS_NOTICE, data: { ...DETAILS_NOTICE.data } });
    await this.mail(person, 'details-corrected', { username: person.username, name: person.display_name ?? person.username });
  }

  private async tellMoving(person: Person, address: string): Promise<void> {
    await this.deps.notices.push(person.id, { ...MOVING_NOTICE, data: { ...MOVING_NOTICE.data } });
    await this.mail(person, 'email-moving', { username: person.username, address: maskEmail(address) });
  }

  /** To the address the account has, once it is known to be theirs; best-effort. */
  private async mail(person: Person, template: 'details-corrected' | 'email-moving', vars: Record<string, string>): Promise<void> {
    if (!this.deps.jobs || person.email === null || !person.confirmed) return;
    try {
      await this.deps.jobs.enqueue(sendEmailJob, { to: person.email, template, vars, locale: emailLocaleFor(person.locale) });
    } catch (err) {
      this.deps.log?.warn({ err, userId: person.id, template }, 'failed to queue the news of a correction');
    }
  }
}

const byId = z.object({ id: lowerUuid() });
const correction = z.object({
  displayName: z.string().max(DISPLAY_NAME_MAX).nullable().optional(),
  username: z.string().max(60).optional(),
  email: emailAddress.optional(),
  reason: z.string().trim().min(1).max(500),
});

/** The console's "Name, username and email" on a person's page: the correction, and an address still waiting to be confirmed. */
export function registerAccountDetailsRoutes(server: FastifyInstance, details: AccountDetails, totp: AdminTotpService): void {
  const app = zodRoutes(server);
  const readers = [requireAuth, requirePermission('users.view'), requirePermission('users.details')];
  const correctors = [...readers, requireStepUp(totp)];
  const rateLimit = { max: 20, windowMs: 60_000, per: 'user-or-ip' as const };

  app.get('/admin/users/:id/details', { schema: { params: byId }, preHandler: readers }, (req) => details.view(req.params.id));

  app.put('/admin/users/:id/details', { schema: { params: byId, body: correction }, config: { rateLimit }, preHandler: correctors }, async (req) => {
    const { displayName, username, email, reason } = req.body;
    await details.correct({ id: req.user!.id, owner: (await requestAccess(req)).owner }, req.params.id, {
      reason,
      ...(displayName !== undefined ? { displayName } : {}),
      ...(username !== undefined ? { username } : {}),
      ...(email !== undefined ? { email } : {}),
    });
    return details.view(req.params.id);
  });

  app.delete('/admin/users/:id/details/email', { schema: { params: byId }, config: { rateLimit }, preHandler: correctors }, async (req) => {
    await details.stopMoving({ id: req.user!.id, owner: (await requestAccess(req)).owner }, req.params.id);
    return details.view(req.params.id);
  });
}
