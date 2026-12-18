/**
 * The country rules for younger teens (shared/src/country-rules.ts) against real Postgres: the account takes the
 * country its requests come from, the parts a country keeps from its age answer CLOSED_HERE and its writing and name
 * leave everyone else's view, a parent's link lifts a rule that allows it, and a country's later sign-up age refuses
 * an account below it.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { linkParent } from '../test/parental.js';
import { closedHereSql, shownToSql, writtenForSql } from '../users/age.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('country rules for younger teens (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  let ipCounter = 0;
  const ip = (): string => {
    ipCounter += 1;
    return `10.191.${Math.floor(ipCounter / 250)}.${(ipCounter % 250) + 1}`;
  };
  const from = (country: string | null): Record<string, string> => (country ? { 'cf-ipcountry': country } : {});

  interface Account {
    id: string;
    token: string;
  }

  const register = (tag: string, years: number, country: string | null = null) =>
    app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `cr_${tag}_${suffix}@it.kurda.app`,
        username: `cr_${tag}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        ...bornYearsAgo(years),
      },
      headers: from(country),
      remoteAddress: ip(),
    });

  const signUp = async (tag: string, years: number): Promise<Account> => {
    const res = await register(tag, years);
    if (res.statusCode !== 201) throw new Error(`register ${tag}: ${res.statusCode} ${res.body}`);
    await activate(app, pool, res);
    return { id: res.json().user.id, token: res.json().tokens.accessToken };
  };

  const call = (who: Account, method: 'GET' | 'POST', url: string, country: string | null, payload?: Record<string, unknown>) =>
    app.inject({ method, url, payload, headers: { authorization: `Bearer ${who.token}`, ...from(country) }, remoteAddress: ip() });

  const hereOf = async (who: Account, country: string | null) => (await call(who, 'GET', '/me', country)).json().user.here;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
    await pool.end();
    await app.close();
  });

  it('takes the country the requests come from, and keeps it when a request says none', async () => {
    const teen = await signUp('where', 14);
    expect((await hereOf(teen, 'TR')).country).toBe('TR');
    expect((await pool.query(`SELECT seen_country FROM users WHERE id = $1`, [teen.id])).rows[0].seen_country).toBe('TR');
    expect((await hereOf(teen, null)).country).toBe('TR');
    // an edge's "unknown" and the onion network's code are not countries, and leave the last one in place
    expect((await hereOf(teen, 'XX')).country).toBe('TR');
    expect((await hereOf(teen, 'NL')).country).toBe('NL');
  });

  it('closes the social parts for a 14-year-old in Turkey and opens them at 15', async () => {
    const young = await signUp('tr14', 14);
    const older = await signUp('tr15', 15);
    const adult = await signUp('tradult', 30);

    const here = await hereOf(young, 'TR');
    expect(here.social).toMatchObject({ country: 'TR', opensAt: 15, parentOpens: false, feedEnds: false });
    expect(here.social.closes).toEqual(expect.arrayContaining(['chat', 'letters', 'posts', 'games', 'friends']));
    expect((await hereOf(older, 'TR')).social).toBeNull();

    const ask = await call(young, 'POST', '/friends/requests', 'TR', { userId: adult.id });
    expect(ask.statusCode).toBe(403);
    expect(ask.json()).toMatchObject({ code: 'CLOSED_HERE', details: { control: 'friends', country: 'TR', opensAt: 15, parentOpens: false } });
    expect((await call(young, 'GET', '/users/search?q=crtr', 'TR')).json().code).toBe('CLOSED_HERE');
    expect((await call(young, 'GET', '/friends/suggestions', 'TR')).json().suggestions).toEqual([]);

    // the same teen on a trip elsewhere is under that country's rules instead
    expect((await call(young, 'GET', '/users/search?q=crtr', 'NL')).statusCode).toBe(200);
  });

  it('keeps a closed teen’s profile, name and writing to themself, and others’ writing from them', async () => {
    const teen = await signUp('ae16', 16);
    const adult = await signUp('aeadult', 30);
    await hereOf(teen, 'AE');
    await hereOf(adult, 'NL');

    const seen = (await call(adult, 'GET', `/users/${teen.id}`, 'NL')).json();
    expect(seen.private).toBe(true);
    const theirs = (await call(teen, 'GET', `/users/${adult.id}`, 'AE')).json();
    expect(theirs.private).toBe(true);
    expect((await call(teen, 'GET', `/users/${teen.id}`, 'AE')).json().private).toBe(false);

    const q = await pool.query<{ teen_named: boolean; teen_writing: boolean; adult_writing_to_teen: boolean; own: boolean; closed: boolean }>(
      `SELECT ${shownToSql('t', '$2::uuid')} AS teen_named,
              ${writtenForSql('$1::uuid', '$2::uuid')} AS teen_writing,
              ${writtenForSql('$2::uuid', '$1::uuid')} AS adult_writing_to_teen,
              ${writtenForSql('$1::uuid', '$1::uuid')} AS own,
              ${closedHereSql('t', 'posts')} AS closed
         FROM users t WHERE t.id = $1`,
      [teen.id, adult.id],
    );
    expect(q.rows[0]).toEqual({ teen_named: false, teen_writing: false, adult_writing_to_teen: false, own: true, closed: true });
  });

  it('reads an account with no country or birth month on record as open, never as unknown', async () => {
    const teen = await signUp('nowhere', 14);
    await pool.query(`UPDATE users SET seen_country = NULL WHERE id = $1`, [teen.id]);
    const r = await pool.query<{ closed: boolean | null; unaged: boolean | null }>(
      `SELECT ${closedHereSql('u', 'friends')} AS closed,
              (SELECT ${closedHereSql('x', 'friends')} FROM (SELECT u.id, u.kind, 'TR'::text AS seen_country, NULL::int AS birth_year,
                                                                      NULL::int AS birth_month) x) AS unaged
         FROM users u WHERE u.id = $1`,
      [teen.id],
    );
    expect(r.rows[0]).toEqual({ closed: false, unaged: false });
  });

  it('lets a linked parent open what Korea keeps from a 13-year-old', async () => {
    const teen = await signUp('kr13', 13);
    const parent = await signUp('krparent', 40);
    expect((await hereOf(teen, 'KR')).social).toMatchObject({ country: 'KR', opensAt: 14, parentOpens: true });
    await linkParent(pool, parent.id, teen.id);
    expect((await hereOf(teen, 'KR')).social).toBeNull();
  });

  it('ends an Australian 14-year-old’s wall at the last days, newest first, and keeps letters closed', async () => {
    const teen = await signUp('au14', 14);
    const here = await hereOf(teen, 'AU');
    expect(here.social).toMatchObject({ country: 'AU', opensAt: 16, feedEnds: true, closes: ['letters'] });
    const wall = await call(teen, 'GET', '/feed?sort=foryou', 'AU');
    expect(wall.statusCode).toBe(200);
    expect(wall.json().olderFrom).toBeNull();
    // what Australia does not close stays open: finding people works
    expect((await call(teen, 'GET', '/users/search?q=crau', 'AU')).statusCode).toBe(200);
  });

  it('refuses a 13-year-old’s own account from Korea, saying the age there, and takes one from elsewhere', async () => {
    const refused = await register('krsign', 13, 'KR');
    expect(refused.statusCode).toBe(403);
    expect(refused.json()).toMatchObject({ code: 'UNDER_MINIMUM_AGE', details: { minimumAge: 14, country: 'KR' } });
    expect((await register('krsign14', 14, 'KR')).statusCode).toBe(201);
    expect((await register('nlsign13', 13, 'NL')).statusCode).toBe(201);
    const under = await register('nlsign12', 12, 'NL');
    expect(under.json()).toMatchObject({ code: 'UNDER_MINIMUM_AGE', details: { minimumAge: 13, country: null } });
  });

  it('tells parents in Korea and Canada they may make a child’s profile until 14', async () => {
    const parent = await signUp('caparent', 40);
    expect(await hereOf(parent, 'CA')).toMatchObject({ country: 'CA', signupAge: 14, childProfileUntil: 14, social: null });
    expect(await hereOf(parent, 'NL')).toMatchObject({ signupAge: 13, childProfileUntil: 13 });
  });
});
