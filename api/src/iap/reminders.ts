/**
 * Billing reminders for Hevalo+ bought in the phone stores, so no charge comes as a surprise: a free week is told
 * PLUS_TRIAL_REMIND_DAYS before it ends, a yearly or six-month plan PLUS_RENEW_REMIND_DAYS before it renews, and a plan
 * paid by the month once a year, before the renewal nearest its anniversary, since a small monthly charge is the one
 * most easily forgotten. Each goes once a period, by email to a confirmed address and in the in-app notices. A free week's
 * reminder also goes as a push, in the member's daytime, but never instead of those two: pushes can be switched off and
 * are held to a few a day, and a reminder of a charge must depend on neither. Only our own table is read, so the
 * reminders go whether or not the stores can be asked.
 */
import type pg from 'pg';
import { FAMILY_MONTHLY_STORE_ID, PLUS_PLANS, PLUS_RENEW_REMIND_DAYS, PLUS_TRIAL_REMIND_DAYS, safeTimeZone, type PlusPlanId } from '@kurda/shared';
import { emailDay } from '../email/dates.js';
import { emailLocaleFor } from '../email/templates.js';
import type { SendEmailPayload } from '../jobs/email.js';
import type { Notification } from '../push/service.js';
import type { IapPlatform } from './verifier.js';

/** What a reminder is about: a free week ending, a yearly or six-month plan renewing, or a monthly plan's yearly note. */
export type PlusReminderKind = 'plus_trial_ends' | 'plus_renews' | 'plus_anniversary';

/** Each store's own page for its subscriptions, where a plan is changed or cancelled. */
export const STORE_SUBSCRIPTIONS_URL: Record<IapPlatform, string> = {
  apple: 'https://apps.apple.com/account/subscriptions',
  google: 'https://play.google.com/store/account/subscriptions',
};

/** The phone a store is on, as the apps name it. */
const PHONE: Record<IapPlatform, 'ios' | 'android'> = { apple: 'ios', google: 'android' };

/** The plans that renew by the half-year or the year; the family plan the stores also sell by the month is told apart by its product. */
const LONG_PLANS: readonly PlusPlanId[] = PLUS_PLANS.filter((plan) => plan.months >= 6).map((plan) => plan.id);

/** Whether a subscription renews by the half-year or the year, as the claim below decides it too. */
function renewsLong(plan: PlusPlanId, productId: string): boolean {
  return LONG_PLANS.includes(plan) && productId !== FAMILY_MONTHLY_STORE_ID;
}

/** Subscriptions claimed at a time; a run claims batches until none is left. */
const BATCH = 200;

/** A subscription claimed for its reminder, with what its owner's notice and email need. */
export interface DueReminder {
  id: string;
  userId: string;
  platform: IapPlatform;
  plan: PlusPlanId;
  kind: PlusReminderKind;
  /** the end of the period: when the free week ends or the plan next renews */
  at: Date;
  email: string | null;
  emailVerified: boolean;
  username: string;
  locale: string | null;
  timezone: string | null;
}

interface ClaimedRow {
  id: string;
  user_id: string;
  platform: IapPlatform;
  plan: PlusPlanId;
  product_id: string;
  trial: boolean;
  expires_at: Date;
  email: string | null;
  email_verified: boolean;
  username: string;
  locale: string | null;
  timezone: string | null;
}

/**
 * The in-app notice, in English like every notice, with the facts in `data` for the apps to word. Its category only
 * picks the list's glyph: a dated happening, as events are, and nothing that a switch or the day's cap would hold back.
 */
export function plusReminderNotice(r: Pick<DueReminder, 'kind' | 'at' | 'plan' | 'platform' | 'timezone'>): Notification {
  const day = emailDay(r.at, 'en', safeTimeZone(r.timezone));
  const data = { kind: r.kind, at: r.at.toISOString(), plan: r.plan, platform: PHONE[r.platform] };
  if (r.kind === 'plus_trial_ends') {
    return {
      category: 'events',
      title: `Your free week ends on ${day}`,
      body: 'Staying with Hevalo+? There’s nothing to do. Not staying? Cancel in your phone’s app store before then and you won’t pay.',
      data,
    };
  }
  if (r.kind === 'plus_anniversary') {
    return {
      category: 'events',
      title: 'Your Hevalo+ renews every month',
      body: `A once-a-year note, so no charge comes as a surprise: your Hevalo+ renews every month, next on ${day}. Nothing to do if you’re staying. To change or cancel, open your phone’s app store. Thank you for keeping Hevalo going.`,
      data,
    };
  }
  const length = r.plan === 'halfyear' ? 'six-month' : 'yearly';
  return {
    category: 'events',
    title: `Your ${length} Hevalo+ renews soon`,
    body: `Your ${length} Hevalo+ renews on ${day}. Nothing to do if you’re staying. To change or cancel, open your phone’s app store before then. Thank you for keeping Hevalo going.`,
    data,
  };
}

/** Which email tells a reminder: the half-year has its own, since its payment covers six months, not a year. */
function reminderTemplate(r: Pick<DueReminder, 'kind' | 'plan'>): SendEmailPayload['template'] {
  if (r.kind === 'plus_trial_ends') return 'plus-trial-ends';
  if (r.kind === 'plus_anniversary') return 'plus-anniversary';
  return r.plan === 'halfyear' ? 'plus-renews-half' : 'plus-renews';
}

/** The email, in the reader's language with the day as it is where they are, or null without a confirmed address. */
export function plusReminderEmail(r: DueReminder): SendEmailPayload | null {
  if (!r.email || !r.emailVerified) return null;
  const locale = emailLocaleFor(r.locale);
  return {
    to: r.email,
    template: reminderTemplate(r),
    vars: { username: r.username, date: emailDay(r.at, locale, safeTimeZone(r.timezone)), link: STORE_SUBSCRIPTIONS_URL[r.platform] },
    locale,
  };
}

/** The hours of the member's own day a free week's push may arrive in, from the first to before the second. */
export const PUSH_DAY_HOURS = [9, 21] as const;

/**
 * How long a free week's push waits so it arrives in the member's daytime: nothing by day, else until the next morning
 * where they are. The reminder is claimed days before the week ends, so a night's wait still comes well before then.
 */
export function daytimeDelayMs(now: Date, timeZone: string | null): number {
  const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: safeTimeZone(timeZone) }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const [from, to] = PUSH_DAY_HOURS;
  if (hour >= from && hour < to) return 0;
  const hoursToMorning = hour < from ? from - hour : 24 - hour + from;
  return (hoursToMorning * 60 - minute) * 60_000;
}

/** One period's reminder by name, so the same reminder queued twice is one email. */
function reminderKey(r: Pick<DueReminder, 'id' | 'at'>): string {
  return `plus-reminder-${r.id}-${r.at.getTime()}`;
}

export interface PlusReminderDeps {
  inbox: { record(userId: string, notification: Notification): Promise<void> };
  /** Queues or sends one email under `key`; null where no email can go. */
  mail: ((email: SendEmailPayload, key: string) => Promise<void>) | null;
  /** Pushes a notice already in the inbox, after `delayMs`, once under `key`; absent where nothing can be pushed. */
  push?: (userId: string, notification: Notification, delayMs: number, key: string) => Promise<void>;
  log?: { warn: (obj: unknown, msg?: string) => void };
}

export class PlusReminders {
  constructor(
    private readonly pool: pg.Pool,
    private readonly deps: PlusReminderDeps,
  ) {}

  /**
   * Claims the subscriptions due a reminder, a batch at a time, and tells each owner. A run stops at a reminder that
   * reached nobody, which waits for the next run rather than being claimed again at once.
   */
  async runDue(now: Date = new Date()): Promise<{ reminded: number }> {
    let reminded = 0;
    for (;;) {
      const due = await this.claim(now);
      let missed = 0;
      for (const r of due) {
        if (await this.tell(r, now)) reminded++;
        else missed++;
      }
      if (due.length < BATCH || missed > 0) return { reminded };
    }
  }

  /**
   * Marks each due period reminded and returns it, in one statement before anything is sent, so replicas running at
   * once never tell a period twice. Due: a free week, or a paid period within its reminder days and not yet ended, of a
   * live subscription that is active and set to renew. A monthly period is due only once it ends a year or more after
   * the last one told, or after the subscription began, with a few days' slack for how the stores date a renewal; the
   * eleventh month falls weeks short of that. Grace is left out, since there the period has ended and the store is
   * already retrying the payment; test purchases renew within minutes and are left out too.
   */
  private async claim(now: Date): Promise<DueReminder[]> {
    const r = await this.pool.query<ClaimedRow>(
      `UPDATE plus_subscriptions s SET reminded_expires_at = s.expires_at
         FROM users u
        WHERE u.id = s.user_id AND s.reminded_expires_at IS DISTINCT FROM s.expires_at
          AND s.id IN (
            SELECT d.id FROM plus_subscriptions d
             WHERE d.state = 'active' AND d.auto_renews AND d.environment = 'production'
               AND d.expires_at > $1::timestamptz
               AND d.reminded_expires_at IS DISTINCT FROM d.expires_at
               AND CASE WHEN d.trial THEN d.expires_at <= $1::timestamptz + make_interval(days => $2::int)
                        ELSE d.expires_at <= $1::timestamptz + make_interval(days => $3::int)
                             AND (d.plan = ANY($4::text[]) AND d.product_id <> $5
                                  OR d.expires_at >= COALESCE(d.reminded_expires_at, d.created_at) + interval '1 year' - make_interval(days => $3::int)) END
               AND EXISTS (SELECT 1 FROM users du WHERE du.id = d.user_id AND du.deleted_at IS NULL)
             ORDER BY d.expires_at LIMIT $6
             FOR UPDATE OF d SKIP LOCKED)
        RETURNING s.id, s.user_id, s.platform, s.plan, s.product_id, s.trial, s.expires_at, u.email, u.email_verified_at IS NOT NULL AS email_verified,
                  u.username, u.locale, u.timezone`,
      [now, PLUS_TRIAL_REMIND_DAYS, PLUS_RENEW_REMIND_DAYS, LONG_PLANS, FAMILY_MONTHLY_STORE_ID, BATCH],
    );
    return r.rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      platform: row.platform,
      plan: row.plan,
      kind: row.trial ? 'plus_trial_ends' : renewsLong(row.plan, row.product_id) ? 'plus_renews' : 'plus_anniversary',
      at: row.expires_at,
      email: row.email,
      emailVerified: row.email_verified,
      username: row.username,
      locale: row.locale,
      timezone: row.timezone,
    }));
  }

  /**
   * Tells one owner in the notices and, with a confirmed address, by email, and a free week's owner by push as well.
   * Once the notice or the email has gone the period stays reminded; a reminder that reached them by neither gives its
   * claim back for the next run, whatever became of the push.
   */
  private async tell(r: DueReminder, now: Date): Promise<boolean> {
    const warn = (msg: string) => (err: unknown) => {
      this.deps.log?.warn({ err, subscription: r.id }, msg);
      return false;
    };
    const notice = plusReminderNotice(r);
    const noticed = await this.deps.inbox.record(r.userId, notice).then(() => true, warn('a Hevalo+ reminder notice could not be recorded'));
    const mail = this.deps.mail;
    const email = mail ? plusReminderEmail(r) : null;
    const mailed = mail && email ? await mail(email, reminderKey(r)).then(() => true, warn('a Hevalo+ reminder email could not be sent')) : false;
    if (noticed || mailed) {
      const push = this.deps.push;
      if (push && r.kind === 'plus_trial_ends') {
        await push(r.userId, notice, daytimeDelayMs(now, r.timezone), `${reminderKey(r)}-push`).catch(warn('a Hevalo+ reminder push could not be queued'));
      }
      return true;
    }
    await this.pool
      .query(`UPDATE plus_subscriptions SET reminded_expires_at = NULL WHERE id = $1 AND reminded_expires_at = $2`, [r.id, r.at])
      .catch(warn('a Hevalo+ reminder could not be given back'));
    return false;
  }
}
