/**
 * Sign-ups from a country Hevalo is not offered in (shared/src/regions.ts), against real Postgres: no account, no guest
 * and no claimed guest is made from one, the refusal says why and is logged, and an existing account still signs in
 * there, as a learner on a trip would.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { REGION_UNAVAILABLE } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('sign-ups from a closed country (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const made: string[] = [];

  // the sign-up routes are limited per network, so every call comes from its own
  let ipCounter = 0;
  const ip = (): string => {
    ipCounter += 1;
    return `10.189.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  };
  const from = (country: string | null): Record<string, string> => (country ? { 'cf-ipcountry': country } : {});

  const register = (tag: string, country: string | null) =>
    app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `r_${tag}_${suffix}@it.kurda.app`,
        username: `r_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      headers: from(country),
      remoteAddress: ip(),
    });

  const startGuest = (device: string, country: string | null) =>
    app.inject({ method: 'POST', url: '/auth/guest', payload: {}, headers: { 'x-device-id': device, ...from(country) }, remoteAddress: ip() });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    if (made.length > 0) await pool.query(`DELETE FROM users WHERE id = ANY($1)`, [made]);
    await pool.end();
    await app.close();
  });

  it('makes no account from the United Kingdom, says why and logs it', async () => {
    const res = await register('gb', 'GB');
    expect(res.statusCode).toBe(451);
    expect(res.json().code).toBe(REGION_UNAVAILABLE);
    const rows = await pool.query(`SELECT 1 FROM users WHERE email = $1`, [`r_gb_${suffix}@it.kurda.app`]);
    expect(rows.rowCount).toBe(0);
    const logged = await pool.query(
      `SELECT details FROM security_events WHERE kind = 'signup.rejected' AND details->>'why' = 'country not offered' AND occurred_at > now() - interval '1 minute'`,
    );
    expect(logged.rows.some((r: { details: { country?: string } }) => r.details.country === 'GB')).toBe(true);
  });

  it('refuses a UK sign-up before even reading its birth month', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `r_young_${suffix}@it.kurda.app`,
        username: `r_young_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: new Date().getUTCFullYear() - 8,
        birthMonth: 1,
      },
      headers: from('GB'),
      remoteAddress: ip(),
    });
    expect(res.statusCode).toBe(451);
  });

  it('signs up from elsewhere, and when the edge names no country', async () => {
    for (const [tag, country] of [['nl', 'NL'], ['none', null]] as const) {
      const res = await register(tag, country);
      expect(res.statusCode).toBe(201);
      made.push(res.json().user.id);
    }
  });

  it('starts no guest from the United Kingdom', async () => {
    const res = await startGuest(`device-gb-${suffix}`, 'GB');
    expect(res.statusCode).toBe(451);
    expect(res.json().code).toBe(REGION_UNAVAILABLE);
  });

  it('lets no guest become an account from the United Kingdom', async () => {
    const started = await startGuest(`device-trip-${suffix}`, 'NL');
    expect(started.statusCode).toBe(201);
    const guest = started.json();
    made.push(guest.user.id);
    const claim = await app.inject({
      method: 'POST',
      url: '/auth/claim',
      payload: { email: `r_claim_${suffix}@it.kurda.app`, password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      headers: { authorization: `Bearer ${guest.tokens.accessToken}`, ...from('GB') },
      remoteAddress: ip(),
    });
    expect(claim.statusCode).toBe(451);
    const row = await pool.query(`SELECT guest, email FROM users WHERE id = $1`, [guest.user.id]);
    expect(row.rows[0]).toMatchObject({ guest: true });
  });

  it('still signs an existing account in from the United Kingdom', async () => {
    const res = await register('trip', 'NL');
    expect(res.statusCode).toBe(201);
    made.push(res.json().user.id);
    await activate(app, pool, res);
    const login = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: `r_trip_${suffix}@it.kurda.app`, password: 'a-strong-password1' },
      headers: from('GB'),
      remoteAddress: ip(),
    });
    expect(login.statusCode).toBe(200);
  });
});
