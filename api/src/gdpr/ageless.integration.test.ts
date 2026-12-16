/**
 * An account that never gives its birth month is closed a week after it was made, against real Postgres: a provider
 * sign-in that never answered goes through the same erase as any closing account, and nothing else does (an answered
 * one, a newer one, a guest, a child's profile, staff). A guest who became an account by a provider sign-in has the
 * week from then, and an account whose week began before the rule waits for its grace to end. The rule's dates are
 * staged years back, with the accounts' times set to match, so no run can sweep another test's accounts.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SignJWT, generateKeyPair, type JWTVerifyGetKey } from 'jose';
import pg from 'pg';
import { loadConfig } from '../config/env.js';
import { OAuthService } from '../auth/oauth.js';
import { bornYearsAgo } from '../test/age.js';
import { GdprService, NO_BIRTH_MONTH_DAYS, NO_BIRTH_MONTH_LEGACY } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;
// The real rule's month of grace, moved to a time before any other test's account was made.
const RULE_START = new Date('2010-03-01T00:00:00Z');
const GRACE_END = new Date(RULE_START.getTime() + (NO_BIRTH_MONTH_LEGACY.until.getTime() - NO_BIRTH_MONTH_LEGACY.before.getTime()));
const LEGACY = { before: RULE_START, until: GRACE_END };
/** `days` (and `minutes`) after `from`. */
const after = (from: Date, days: number, minutes = 0): Date => new Date(from.getTime() + days * 86_400_000 + minutes * 60_000);

describe.skipIf(!DATABASE_URL)('accounts that never give a birth month (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal', GOOGLE_CLIENT_IDS: 'hevalo-web' });
  let pool: pg.Pool;
  let oauth: OAuthService;
  let gdpr: GdprService;
  let privateKey: CryptoKey;
  const suffix = Date.now().toString(36);
  // closing scrubs the names and addresses a cleanup would find them by
  const made: string[] = [];

  beforeAll(async () => {
    const pair = await generateKeyPair('RS256');
    privateKey = pair.privateKey as CryptoKey;
    const getKey: JWTVerifyGetKey = async () => pair.publicKey;
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    oauth = new OAuthService(config, pool, () => getKey);
    gdpr = new GdprService(pool);
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [made]);
    await pool.end();
  });

  const token = (tag: string): Promise<string> =>
    new SignJWT({ email: `al_${tag}_${suffix}@example.com`, email_verified: true, name: `Al ${tag}` })
      .setProtectedHeader({ alg: 'RS256' })
      .setSubject(`al-${tag}-${suffix}`)
      .setIssuer('https://accounts.google.com')
      .setAudience('hevalo-web')
      .setExpirationTime('1h')
      .sign(privateKey);

  /** An account made by a provider sign-in, which asks no age. */
  const provider = async (tag: string, guestId: string | null = null): Promise<string> => {
    const id = (await oauth.signIn('google', await token(tag), undefined, null, {}, guestId)).user.id;
    made.push(id);
    return id;
  };

  const guestRow = async (tag: string): Promise<string> => {
    const id = (await pool.query<{ id: string }>(`INSERT INTO users (username, guest) VALUES ($1, true) RETURNING id`, [`al_${tag}_${suffix}`])).rows[0]!.id;
    made.push(id);
    return id;
  };

  /** As if the account had been made at `at`. */
  const madeAt = (id: string, at: Date) => pool.query(`UPDATE users SET created_at = $2 WHERE id = $1`, [id, at]);

  const state = async (id: string) =>
    (
      await pool.query<{ closed: boolean; email: string | null; identities: number; sessions: number }>(
        `SELECT u.deleted_at IS NOT NULL AS closed, u.email,
                (SELECT count(*)::int FROM oauth_identities oi WHERE oi.user_id = u.id) AS identities,
                (SELECT count(*)::int FROM refresh_tokens rt WHERE rt.user_id = u.id AND rt.revoked_at IS NULL) AS sessions
           FROM users u WHERE u.id = $1`,
        [id],
      )
    ).rows[0]!;

  it('closes a provider sign-in that went a week without one, and nothing else', async () => {
    const silent = await provider('silent');
    const answered = await provider('answered');
    const recent = await provider('recent');
    const adult = bornYearsAgo(30);
    await pool.query(`UPDATE users SET birth_year = $2, birth_month = $3 WHERE id = $1`, [answered, adult.birthYear, adult.birthMonth]);
    const staff = await provider('staff');
    await pool.query(`UPDATE users SET roles = '{moderator}' WHERE id = $1`, [staff]);
    const guest = await guestRow('guest');
    const child = bornYearsAgo(9);
    const childId = (
      await pool.query<{ id: string }>(`INSERT INTO users (username, kind, birth_year, birth_month) VALUES ($1, 'child', $2, $3) RETURNING id`, [
        `al_child_${suffix}`,
        child.birthYear,
        child.birthMonth,
      ])
    ).rows[0]!.id;
    made.push(childId);
    for (const id of [silent, answered, staff, guest, childId]) await madeAt(id, RULE_START);
    await madeAt(recent, after(RULE_START, 2));
    expect((await state(silent)).sessions).toBeGreaterThan(0);

    const now = after(RULE_START, NO_BIRTH_MONTH_DAYS + 1);
    expect(await gdpr.purgeAgelessAccounts(now, LEGACY)).toBeGreaterThanOrEqual(1);

    // closed as any account is: address scrubbed, the provider unlinked, every session ended
    const gone = await state(silent);
    expect(gone.closed).toBe(true);
    expect(gone.email).not.toBe(`al_silent_${suffix}@example.com`);
    expect(gone.identities).toBe(0);
    expect(gone.sessions).toBe(0);
    for (const kept of [answered, recent, staff, guest, childId]) expect((await state(kept)).closed, kept).toBe(false);

    // run again, nothing more of these goes
    await gdpr.purgeAgelessAccounts(now, LEGACY);
    for (const kept of [answered, recent, staff, guest, childId]) expect((await state(kept)).closed, kept).toBe(false);
  });

  it('gives a guest who became an account by a provider sign-in the week from then', async () => {
    const guest = await guestRow('claim');
    expect(await provider('claim', guest)).toBe(guest);
    const claim = await pool.query<{ claimed: boolean }>(`SELECT claimed_from_guest_at IS NOT NULL AS claimed FROM users WHERE id = $1`, [guest]);
    expect(claim.rows[0]!.claimed).toBe(true);
    // a guest for a month, then claimed a day after the rule began
    const claimedAt = after(RULE_START, 1);
    await pool.query(`UPDATE users SET created_at = $2, claimed_from_guest_at = $3 WHERE id = $1`, [guest, after(claimedAt, -30), claimedAt]);

    await gdpr.purgeAgelessAccounts(after(claimedAt, NO_BIRTH_MONTH_DAYS - 1), LEGACY);
    expect((await state(guest)).closed).toBe(false);

    await gdpr.purgeAgelessAccounts(after(claimedAt, NO_BIRTH_MONTH_DAYS + 1), LEGACY);
    expect((await state(guest)).closed).toBe(true);
  });

  it('closes an account from before the rule only once its grace is over, and a newer one after its week', async () => {
    const legacy = await provider('legacy');
    await madeAt(legacy, after(RULE_START, -30));
    // its week would have begun a minute before the rule
    const lastOld = await provider('lastold');
    await madeAt(lastOld, after(RULE_START, 0, -1));
    // the first minute of the rule has the week alone
    const first = await provider('first');
    await madeAt(first, RULE_START);

    await gdpr.purgeAgelessAccounts(after(RULE_START, NO_BIRTH_MONTH_DAYS, -1), LEGACY);
    for (const id of [legacy, lastOld, first]) expect((await state(id)).closed, id).toBe(false);

    await gdpr.purgeAgelessAccounts(after(RULE_START, NO_BIRTH_MONTH_DAYS, 1), LEGACY);
    expect((await state(first)).closed).toBe(true);
    for (const id of [legacy, lastOld]) expect((await state(id)).closed, id).toBe(false);

    await gdpr.purgeAgelessAccounts(after(GRACE_END, 0, -1), LEGACY);
    for (const id of [legacy, lastOld]) expect((await state(id)).closed, id).toBe(false);

    await gdpr.purgeAgelessAccounts(GRACE_END, LEGACY);
    for (const id of [legacy, lastOld]) expect((await state(id)).closed, id).toBe(true);
  });
});
