/**
 * An account that never gives its birth month is closed a week after it was made, against real Postgres: a provider
 * sign-in that never answered goes through the same erase as any closing account, and nothing else does (an answered
 * one, a newer one, a guest, a child's profile, staff). A guest who became an account by a provider sign-in has the
 * week from then.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SignJWT, generateKeyPair, type JWTVerifyGetKey } from 'jose';
import pg from 'pg';
import { loadConfig } from '../config/env.js';
import { OAuthService } from '../auth/oauth.js';
import { bornYearsAgo } from '../test/age.js';
import { GdprService, NO_BIRTH_MONTH_DAYS } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;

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

  /** As if the account had been made `days` ago. */
  const madeAgo = (id: string, days: number) => pool.query(`UPDATE users SET created_at = now() - make_interval(days => $2) WHERE id = $1`, [id, days]);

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
    for (const id of [silent, answered, staff, guest, childId]) await madeAgo(id, NO_BIRTH_MONTH_DAYS + 1);
    await madeAgo(recent, NO_BIRTH_MONTH_DAYS - 1);
    expect((await state(silent)).sessions).toBeGreaterThan(0);

    expect(await gdpr.purgeAgelessAccounts()).toBeGreaterThanOrEqual(1);

    // closed as any account is: address scrubbed, the provider unlinked, every session ended
    const gone = await state(silent);
    expect(gone.closed).toBe(true);
    expect(gone.email).not.toBe(`al_silent_${suffix}@example.com`);
    expect(gone.identities).toBe(0);
    expect(gone.sessions).toBe(0);
    for (const kept of [answered, recent, staff, guest, childId]) expect((await state(kept)).closed, kept).toBe(false);

    // run again, nothing more of these goes
    await gdpr.purgeAgelessAccounts();
    for (const kept of [answered, recent, staff, guest, childId]) expect((await state(kept)).closed, kept).toBe(false);
  });

  it('gives a guest who became an account by a provider sign-in the week from then', async () => {
    const guest = await guestRow('claim');
    await madeAgo(guest, 30);
    expect(await provider('claim', guest)).toBe(guest);

    await gdpr.purgeAgelessAccounts();
    expect((await state(guest)).closed).toBe(false);

    await pool.query(`UPDATE users SET claimed_from_guest_at = now() - make_interval(days => $2) WHERE id = $1`, [guest, NO_BIRTH_MONTH_DAYS + 1]);
    await gdpr.purgeAgelessAccounts();
    expect((await state(guest)).closed).toBe(true);
  });
});
