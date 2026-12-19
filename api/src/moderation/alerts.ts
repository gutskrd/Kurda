import type pg from 'pg';
import { emailLocaleFor, type EmailLocale } from '../email/templates.js';
import { availableSql } from './availability.js';
import { inTransaction } from './tx.js';

/**
 * Alerting moderators when something cannot wait. A P0 case (a child at risk, possible self-harm, a threat) emails
 * every moderation admin at once. After an alert, cases that come in during the next few minutes wait for the sweep
 * and go out together in one email, so a burst of urgent reports cannot flood the moderators or use up the day's email.
 * The claim on `alert_sent_at` is taken under one lock, so simultaneous reports send one email; a round that reached
 * nobody releases its claims for the five-minute sweep, while one that reached some keeps them (at most one email each).
 *
 * The email never contains the content, people or category, only that an urgent report is waiting and a link to the
 * panel: email is not a safe place for report contents.
 */

export interface ModerationMailer {
  send(to: string, vars: { link: string }, locale: EmailLocale): Promise<void>;
}

/** How long after one urgent email the next one waits; whatever came in meanwhile goes out together. */
export const URGENT_ALERT_GAP_MINUTES = 10;

const OPEN = `status IN ('open','in_review','needs_second_approval','escalated')`;

export class ModerationAlerts {
  private readonly gapMinutes: number;

  constructor(
    private readonly pool: pg.Pool,
    private readonly mailer: ModerationMailer,
    /** the admin panel's origin, when known; the email says where to go either way */
    private readonly adminBaseUrl: string | undefined,
    /** tests set 0 to send every alert at once */
    opts: { gapMinutes?: number } = {},
  ) {
    this.gapMinutes = opts.gapMinutes ?? URGENT_ALERT_GAP_MINUTES;
  }

  /** Alert about one case if it is P0, open, not alerted yet and no alert went out just now. Returns how many emails went. */
  async caseUrgent(caseId: string): Promise<number> {
    return this.announce(`id = $2`, [caseId]);
  }

  /** The sweep's half: every open P0 case nobody was told about yet, in one email. */
  async sendMissed(): Promise<number> {
    return this.announce(`id IN (SELECT id FROM moderation_cases WHERE priority = 0 AND alert_sent_at IS NULL AND ${OPEN}
                                  ORDER BY first_reported_at LIMIT 50)`, []);
  }

  private async announce(which: string, params: unknown[]): Promise<number> {
    const claimed = await inTransaction(this.pool, async (client) => {
      // one claim at a time, so reports filed together cannot each find the gap open
      await client.query(`SELECT pg_advisory_xact_lock(hashtext('moderation-urgent-alert'))`);
      const r = await client.query<{ id: string }>(
        `UPDATE moderation_cases SET alert_sent_at = now()
          WHERE ${which} AND priority = 0 AND alert_sent_at IS NULL AND ${OPEN}
            AND NOT EXISTS (SELECT 1 FROM moderation_cases c WHERE c.alert_sent_at > now() - make_interval(mins => $1))
          RETURNING id`,
        [this.gapMinutes, ...params],
      );
      return r.rows.map((row) => row.id);
    });
    if (!claimed.length) return 0;
    let sent = 0;
    let failure: unknown = null;
    try {
      const admins = await this.pool.query<{ email: string; locale: string }>(
        `SELECT email, locale FROM users
          WHERE deleted_at IS NULL AND email_verified_at IS NOT NULL
            AND roles && ARRAY['moderator','superadmin','admin']::text[]
            AND ${availableSql('users')}`,
      );
      // one case opens that case; several open the queue, where they are at the top
      const base = this.adminBaseUrl?.replace(/\/$/, '');
      const link = base
        ? `${base}/#/moderation${claimed.length === 1 ? `/${claimed[0]}` : ''}`
        : 'the Moderation page of the Hevalo admin panel';
      for (const admin of admins.rows) {
        // one address failing never keeps the others from being told
        try {
          await this.mailer.send(admin.email, { link }, emailLocaleFor(admin.locale));
          sent++;
        } catch (err) {
          failure ??= err;
        }
      }
    } catch (err) {
      failure ??= err;
    }
    // Nobody was told: give the claims back so the sweep tries again — a P0 is
    // never left unannounced. Someone was: keep them, so nobody gets it twice.
    if (failure !== null && sent === 0) {
      await this.pool.query(`UPDATE moderation_cases SET alert_sent_at = NULL WHERE id = ANY($1::uuid[])`, [claimed]).catch(() => undefined);
      throw failure;
    }
    return sent;
  }
}
