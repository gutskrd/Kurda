/**
 * Hevalo+ billing reminders against real Postgres: a free week told days before it ends, a yearly or six-month plan
 * days before it renews and a plan paid by the month once a year, once a period however often and however many sweeps
 * run, in the notices always and by email to a confirmed address only; the months between a monthly plan's yearly notes,
 * a plan not set to renew and a period already told are left alone.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { FAMILY_MONTHLY_STORE_ID, PLUS_PLANS, PLUS_RENEW_REMIND_DAYS, PLUS_TRIAL_REMIND_DAYS, type PlusPlanId } from '@kurda/shared';
import type { SendEmailPayload } from '../jobs/email.js';
import { InboxService } from '../notifications/inbox-service.js';
import { removeLearners } from '../test/progress.js';
import { PlusReminders, STORE_SUBSCRIPTIONS_URL } from './reminders.js';

const DATABASE_URL = process.env.DATABASE_URL;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe.skipIf(!DATABASE_URL)('Hevalo+ billing reminders (integration)', () => {
  let pool: pg.Pool;
  let reminders: PlusReminders;
  const sent: SendEmailPayload[] = [];
  const keys: string[] = [];
  const pushed: Array<{ userId: string; kind: string | undefined; key: string }> = [];
  const suffix = Date.now().toString(36);
  let n = 0;

  interface Member {
    id: string;
    email: string;
  }

  const member = async (opts: { verified?: boolean; locale?: string; timezone?: string } = {}): Promise<Member> => {
    const tag = `rem${n++}_${suffix}`;
    const email = `${tag}@it.kurda.app`;
    const r = await pool.query<{ id: string }>(
      `INSERT INTO users (email, username, email_verified_at, locale, timezone)
       VALUES ($1, $2, CASE WHEN $3::boolean THEN now() END, $4, $5) RETURNING id`,
      [email, tag, opts.verified ?? true, opts.locale ?? 'en', opts.timezone ?? 'UTC'],
    );
    return { id: r.rows[0]!.id, email };
  };

  interface Plan {
    /** when the period ends */
    ends: Date;
    plan?: PlusPlanId;
    product?: string;
    trial?: boolean;
    state?: string;
    autoRenews?: boolean;
    platform?: 'apple' | 'google';
    environment?: 'production' | 'sandbox';
    remindedAt?: Date;
    /** when the subscription began; now unless given */
    createdAt?: Date;
  }

  const subscribe = async (who: Member, p: Plan): Promise<string> => {
    const plan = p.plan ?? 'yearly';
    const r = await pool.query<{ id: string }>(
      `INSERT INTO plus_subscriptions (user_id, platform, subscription_key, product_id, plan, environment, state, auto_renews, expires_at, trial, reminded_expires_at, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, COALESCE($12::timestamptz, now())) RETURNING id`,
      [
        who.id,
        p.platform ?? 'apple',
        `rem-${suffix}-${n++}`,
        p.product ?? PLUS_PLANS.find((x) => x.id === plan)!.storeId,
        plan,
        p.environment ?? 'production',
        p.state ?? 'active',
        p.autoRenews ?? true,
        p.ends,
        p.trial ?? false,
        p.remindedAt ?? null,
        p.createdAt ?? null,
      ],
    );
    return r.rows[0]!.id;
  };

  /** A moment this long from now. */
  const inDays = (days: number): Date => new Date(Date.now() + days * DAY);
  const notices = async (who: Member) =>
    (
      await pool.query<{ category: string; title: string; body: string; data: Record<string, string> }>(
        `SELECT category, title, body, data FROM notifications WHERE user_id = $1 ORDER BY created_at`,
        [who.id],
      )
    ).rows;
  const mailTo = (who: Member) => sent.filter((email) => email.to === who.email);
  const remindedOf = async (id: string) =>
    (await pool.query<{ reminded_expires_at: Date | null }>(`SELECT reminded_expires_at FROM plus_subscriptions WHERE id = $1`, [id])).rows[0]!
      .reminded_expires_at;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    reminders = new PlusReminders(pool, {
      inbox: new InboxService(pool),
      mail: async (email, key) => {
        sent.push(email);
        keys.push(key);
      },
      push: async (userId, notification, _delayMs, key) => {
        pushed.push({ userId, kind: notification.data?.kind, key });
      },
    });
  });

  afterAll(async () => {
    await removeLearners(pool, `rem%_${suffix}@it.kurda.app`);
    await pool.end();
  });

  it('tells a free week ending in two days once and only once, however often and however many sweeps run', async () => {
    const who = await member();
    const ends = inDays(PLUS_TRIAL_REMIND_DAYS - 0.1);
    const id = await subscribe(who, { plan: 'monthly', trial: true, ends });
    // a free week with more than two days left is told later, not now
    const later = await member();
    await subscribe(later, { plan: 'yearly', trial: true, ends: inDays(PLUS_TRIAL_REMIND_DAYS + 0.5) });

    await reminders.runDue();
    await reminders.runDue();
    await Promise.all([reminders.runDue(), reminders.runDue(), reminders.runDue()]);

    const told = await notices(who);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({
      category: 'events',
      data: { kind: 'plus_trial_ends', at: ends.toISOString(), plan: 'monthly', platform: 'ios' },
    });
    expect(told[0]!.title).toMatch(/^Your free week ends on \d{1,2} \w+ \d{4}$/);
    expect(told[0]!.body).toBe('Staying with Hevalo+? There’s nothing to do. Not staying? Cancel in your phone’s app store before then and you won’t pay.');
    expect(mailTo(who)).toEqual([
      { to: who.email, template: 'plus-trial-ends', vars: { username: expect.any(String), date: expect.any(String), link: STORE_SUBSCRIPTIONS_URL.apple }, locale: 'en' },
    ]);
    expect(keys).toContain(`plus-reminder-${id}-${ends.getTime()}`);
    expect(pushed.filter((p) => p.userId === who.id)).toEqual([{ userId: who.id, kind: 'plus_trial_ends', key: `plus-reminder-${id}-${ends.getTime()}-push` }]);
    expect((await remindedOf(id))?.getTime()).toBe(ends.getTime());
    expect(await notices(later)).toEqual([]);
    expect(mailTo(later)).toEqual([]);
  });

  it('tells a six-month plan renewing in ten days, in its own words and its own email', async () => {
    const who = await member();
    const ends = inDays(PLUS_RENEW_REMIND_DAYS - 1);
    await subscribe(who, { plan: 'halfyear', ends });

    await reminders.runDue();
    const told = await notices(who);
    expect(told).toEqual([
      expect.objectContaining({ title: 'Your six-month Hevalo+ renews soon', data: { kind: 'plus_renews', at: ends.toISOString(), plan: 'halfyear', platform: 'ios' } }),
    ]);
    expect(told[0]!.body).toMatch(/^Your six-month Hevalo\+ renews on \d{1,2} \w+ \d{4}\. Nothing to do if you’re staying\./);
    expect(mailTo(who)).toEqual([expect.objectContaining({ template: 'plus-renews-half', vars: expect.objectContaining({ link: STORE_SUBSCRIPTIONS_URL.apple }) })]);
  });

  it('tells a plan paid by the month once a year, before the renewal nearest its anniversary, and not in the months between', async () => {
    // a plan that began this month, and one that began eleven months ago: neither renewal is near a year on
    const fresh = await member();
    await subscribe(fresh, { plan: 'monthly', ends: inDays(1) });
    const young = await member();
    await subscribe(young, { plan: 'monthly', ends: inDays(5), createdAt: inDays(5 - 334) });
    // a plan that began a year ago, renewing for the twelfth time in five days
    const who = await member();
    const ends = inDays(5);
    const id = await subscribe(who, { plan: 'monthly', platform: 'google', ends, createdAt: inDays(5 - 365) });
    // a family plan paid by the month, whose free week was told a year before this renewal
    const family = await member();
    const familyEnds = inDays(PLUS_RENEW_REMIND_DAYS - 1);
    await subscribe(family, { plan: 'family', product: FAMILY_MONTHLY_STORE_ID, ends: familyEnds, createdAt: inDays(-400), remindedAt: inDays(PLUS_RENEW_REMIND_DAYS - 1 - 365) });

    await reminders.runDue();
    await reminders.runDue();

    expect(await notices(fresh)).toEqual([]);
    expect(await notices(young)).toEqual([]);
    expect(mailTo(young)).toEqual([]);
    const told = await notices(who);
    expect(told).toEqual([
      expect.objectContaining({
        category: 'events',
        title: 'Your Hevalo+ renews every month',
        data: { kind: 'plus_anniversary', at: ends.toISOString(), plan: 'monthly', platform: 'android' },
      }),
    ]);
    expect(told[0]!.body).toMatch(/^A once-a-year note, so no charge comes as a surprise: your Hevalo\+ renews every month, next on \d{1,2} \w+ \d{4}\./);
    expect(mailTo(who)).toEqual([expect.objectContaining({ template: 'plus-anniversary', vars: expect.objectContaining({ link: STORE_SUBSCRIPTIONS_URL.google }) })]);
    expect((await notices(family)).map((x) => x.data)).toEqual([expect.objectContaining({ kind: 'plus_anniversary', plan: 'family', at: familyEnds.toISOString() })]);

    // the next month renews and is left alone; the renewal a year on is told again
    const next = new Date(ends.getTime() + 30 * DAY);
    await pool.query(`UPDATE plus_subscriptions SET expires_at = $2 WHERE id = $1`, [id, next]);
    await reminders.runDue(new Date(next.getTime() - 5 * DAY));
    expect(await notices(who)).toHaveLength(1);
    const yearOn = new Date(ends.getTime() + 365 * DAY);
    await pool.query(`UPDATE plus_subscriptions SET expires_at = $2 WHERE id = $1`, [id, yearOn]);
    await reminders.runDue(new Date(yearOn.getTime() - 5 * DAY));
    expect((await notices(who)).map((x) => x.data.at)).toEqual([ends.toISOString(), yearOn.toISOString()]);
    expect(mailTo(who)).toHaveLength(2);
  });

  it('tells a yearly plan renewing in ten days, a family’s year too, with the store’s own page', async () => {
    const who = await member();
    const ends = inDays(PLUS_RENEW_REMIND_DAYS - 0.1);
    await subscribe(who, { plan: 'yearly', platform: 'google', ends });
    const family = await member();
    await subscribe(family, { plan: 'family', ends: inDays(PLUS_RENEW_REMIND_DAYS - 3) });
    // a year renewing in eleven days is told tomorrow, not now
    const later = await member();
    await subscribe(later, { plan: 'yearly', ends: inDays(PLUS_RENEW_REMIND_DAYS + 1) });

    await reminders.runDue();

    const told = await notices(who);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({
      category: 'events',
      title: 'Your yearly Hevalo+ renews soon',
      data: { kind: 'plus_renews', at: ends.toISOString(), plan: 'yearly', platform: 'android' },
    });
    expect(told[0]!.body).toContain('Thank you for keeping Hevalo going.');
    expect(mailTo(who)).toEqual([expect.objectContaining({ template: 'plus-renews', vars: expect.objectContaining({ link: STORE_SUBSCRIPTIONS_URL.google }) })]);
    expect((await notices(family)).map((x) => x.data)).toEqual([expect.objectContaining({ kind: 'plus_renews', plan: 'family', platform: 'ios' })]);
    expect(mailTo(family)).toHaveLength(1);
    expect(await notices(later)).toEqual([]);
  });

  it('leaves a period already told alone, and tells the next one once a renewal moves its end', async () => {
    const who = await member();
    const ends = inDays(PLUS_RENEW_REMIND_DAYS - 2);
    const id = await subscribe(who, { plan: 'yearly', ends, remindedAt: ends });
    await reminders.runDue();
    expect(await notices(who)).toEqual([]);

    // the store renews it for a year: the new period is told ten days before it ends in turn
    const next = new Date(ends.getTime() + 365 * DAY);
    await pool.query(`UPDATE plus_subscriptions SET expires_at = $2 WHERE id = $1`, [id, next]);
    await reminders.runDue();
    expect(await notices(who)).toEqual([]);
    const tenDaysBefore = new Date(next.getTime() - (PLUS_RENEW_REMIND_DAYS - 1) * DAY);
    await reminders.runDue(tenDaysBefore);
    await reminders.runDue(tenDaysBefore);
    expect((await notices(who)).map((x) => x.data)).toEqual([expect.objectContaining({ kind: 'plus_renews', at: next.toISOString() })]);
    expect(mailTo(who)).toHaveLength(1);
    expect((await remindedOf(id))?.getTime()).toBe(next.getTime());
  });

  it('skips a canceled plan, one not set to renew, one in grace or on hold, a period already over and a test purchase', async () => {
    const who = await member();
    const soon = inDays(1);
    await subscribe(who, { state: 'canceled', autoRenews: false, ends: soon });
    await subscribe(who, { autoRenews: false, ends: soon });
    await subscribe(who, { trial: true, autoRenews: false, ends: soon });
    await subscribe(who, { state: 'grace', ends: soon });
    await subscribe(who, { state: 'on_hold', ends: soon });
    await subscribe(who, { state: 'expired', ends: soon });
    await subscribe(who, { trial: true, ends: new Date(Date.now() - HOUR) });
    await subscribe(who, { ends: new Date(Date.now() - HOUR) });
    await subscribe(who, { environment: 'sandbox', ends: soon });

    await reminders.runDue();
    expect(await notices(who)).toEqual([]);
    expect(mailTo(who)).toEqual([]);
  });

  it('tells a member whose address is not confirmed in the app, and writes them no email', async () => {
    const who = await member({ verified: false });
    const id = await subscribe(who, { trial: true, ends: inDays(1) });

    await reminders.runDue();
    await reminders.runDue();
    expect((await notices(who)).map((x) => x.data.kind)).toEqual(['plus_trial_ends']);
    expect(mailTo(who)).toEqual([]);
    expect(await remindedOf(id)).not.toBeNull();
  });

  it('writes the day as it is where the member is, in their language', async () => {
    // 20:00 UTC on 15 January is the morning of the 16th in Auckland
    const ends = new Date('2031-01-15T20:00:00Z');
    const now = new Date(ends.getTime() - DAY);
    const de = await member({ locale: 'de', timezone: 'Pacific/Auckland' });
    await subscribe(de, { trial: true, ends });
    const ku = await member({ locale: 'ku', timezone: 'Pacific/Auckland' });
    await subscribe(ku, { trial: true, ends });

    await reminders.runDue(now);
    expect(mailTo(de)).toEqual([expect.objectContaining({ locale: 'de', vars: expect.objectContaining({ date: '16. Januar 2031' }) })]);
    expect(mailTo(ku)).toEqual([expect.objectContaining({ locale: 'ku', vars: expect.objectContaining({ date: '16.01.2031' }) })]);
    expect((await notices(de))[0]!.title).toBe('Your free week ends on 16 January 2031');
  });

  it('gives a reminder that reached nobody back to the next run', async () => {
    const who = await member({ verified: false });
    const id = await subscribe(who, { trial: true, ends: inDays(1) });
    const broken = new PlusReminders(pool, {
      inbox: {
        record: async () => {
          throw new Error('the notices are down');
        },
      },
      mail: null,
    });

    await broken.runDue();
    expect(await remindedOf(id)).toBeNull();
    await reminders.runDue();
    expect(await notices(who)).toHaveLength(1);
    expect(await remindedOf(id)).not.toBeNull();
  });
});
