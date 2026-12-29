/**
 * Hevalo's logo on its own days, against real Postgres: the console sets each face's days, shows one by hand or tries
 * one on the reader's own phone, and every account is told of the times to come.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { addDays, logoOn, type LogoTime } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { pass2fa } from '../test/admin-2fa.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('Hevalo’s logo on its own days (integration)', { timeout: 30_000 }, () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal', CORS_ORIGINS: 'https://hevalo.app' });
  const today = new Date().toISOString().slice(0, 10);
  let app: FastifyInstance;
  let pool: pg.Pool;
  let staff = { id: '', token: '' };
  let member = { id: '', token: '' };
  let before: Record<string, unknown>[] = [];
  let n = 0;
  const ip = (): string => `10.234.0.${(++n % 250) + 1}`;
  const call = (who: { token: string }, method: 'GET' | 'PUT', url: string, payload?: object) =>
    app.inject({ method, url, headers: { authorization: `Bearer ${who.token}` }, payload, remoteAddress: ip() });
  const told = async (who: { token: string }): Promise<LogoTime[]> => (await call(who, 'GET', '/me')).json().user.logo;
  const faces = async (who: { token: string }): Promise<string[]> => (await told(who)).map((t) => t.mood);

  async function person(tag: string): Promise<{ id: string; token: string }> {
    const name = `${tag}_${Date.now().toString(36)}`;
    const payload = { email: `${name}@it.kurda.app`, username: name, password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 5 };
    const res = await app.inject({ method: 'POST', url: '/auth/register', payload, remoteAddress: ip() });
    await activate(app, pool, res);
    return { id: res.json().user.id, token: res.json().tokens.accessToken };
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    staff = await person('logostaff');
    member = await person('logomember');
    await pool.query(`UPDATE users SET roles = '{admin,superadmin}' WHERE id = $1`, [staff.id]);
    await pass2fa(app, staff.token, ip());
    before = (await pool.query('SELECT mood, starts, ends, active FROM logo_days')).rows;
  });
  const reset = async () => {
    for (const r of before) {
      await pool.query(
        `UPDATE logo_days SET starts = $2, ends = $3, active = $4, shown_from = NULL, shown_until = NULL, tried_by = NULL, tried_until = NULL, updated_by = NULL WHERE mood = $1`,
        [r.mood, r.starts, r.ends, r.active],
      );
    }
    // The console's page reads afresh, and so clears what is kept for a minute.
    await call(staff, 'GET', '/admin/logo-days');
  };
  beforeEach(reset);
  afterAll(async () => {
    await reset();
    await app.close();
    await pool.end();
  });

  it('starts with the four days of the year, and tells every account of them', async () => {
    expect((await faces(member)).sort()).toEqual(['ala', 'newroz', 'yelda', 'ziman']);
    for (const t of await told(member)) expect(t.until >= addDays(today, -1) && t.from <= addDays(today, 367)).toBe(true);
    const page = (await call(staff, 'GET', '/admin/logo-days')).json();
    expect(page.days).toHaveLength(8);
    expect(page.days[0]).toEqual({ mood: 'newroz', starts: '03-20', ends: '03-21', active: true, shownFrom: null, shownUntil: null });
    expect(page.tried).toBeNull();
  });

  it('moves a face’s days and switches it off and on', async () => {
    const res = await call(staff, 'PUT', '/admin/logo-days/newroz', { starts: '03-18', ends: '03-22', active: true });
    expect(res.statusCode).toBe(200);
    expect((await told(member)).find((t) => t.mood === 'newroz')!.from.slice(5)).toBe('03-18');
    await call(staff, 'PUT', '/admin/logo-days/newroz', { starts: '03-18', ends: '03-22', active: false });
    expect(await faces(member)).not.toContain('newroz');
    expect((await call(staff, 'PUT', '/admin/logo-days/xew', { starts: null, ends: null, active: true })).statusCode).toBe(422);
    expect((await call(staff, 'PUT', '/admin/logo-days/xew', { starts: '02-01', ends: null, active: false })).statusCode).toBe(422);
    expect((await call(staff, 'PUT', '/admin/logo-days/xew', { starts: '02-31', ends: '03-01', active: true })).statusCode).toBe(400);
    expect((await call(staff, 'PUT', '/admin/logo-days/comet', { starts: '02-01', ends: '03-01', active: true })).statusCode).toBe(400);
  });

  it('shows one by hand in place of any other, one at a time, until its last day or until it is taken back', async () => {
    const until = addDays(today, 3);
    expect((await call(staff, 'PUT', '/admin/logo-days/shown', { mood: 'xew', until })).statusCode).toBe(200);
    expect((await told(member))[0]).toEqual({ mood: 'xew', from: today, until });
    const res = await call(staff, 'PUT', '/admin/logo-days/shown', { mood: 'sev', until });
    expect(res.json().days.filter((d: { shownUntil: string | null }) => d.shownUntil).map((d: { mood: string }) => d.mood)).toEqual(['sev']);
    expect(logoOn(await told(member), today)).toBe('sev');
    await call(staff, 'PUT', '/admin/logo-days/shown', { mood: null, until: null });
    expect(await faces(member)).not.toContain('sev');
    for (const wrong of [null, addDays(today, -1), addDays(today, 61)]) {
      expect((await call(staff, 'PUT', '/admin/logo-days/shown', { mood: 'sev', until: wrong })).statusCode).toBe(422);
    }
  });

  it('puts one on the phone of whoever tries it and on nobody else’s', async () => {
    const res = await call(staff, 'PUT', '/admin/logo-days/tried', { mood: 'yelda' });
    expect(res.json().tried).toBe('yelda');
    expect(logoOn(await told(staff), today)).toBe('yelda');
    expect((await told(member)).filter((t) => t.mood === 'yelda')).toHaveLength(1);
    await call(staff, 'PUT', '/admin/logo-days/tried', { mood: 'berf' });
    expect((await told(staff))[0]!.mood).toBe('berf');
    await call(staff, 'PUT', '/admin/logo-days/tried', { mood: null });
    expect(await faces(staff)).not.toContain('berf');
  });

  it('is hidden from everyone but staff who may change it', async () => {
    expect((await call(member, 'GET', '/admin/logo-days')).statusCode).toBe(404);
    expect((await call(member, 'PUT', '/admin/logo-days/shown', { mood: 'xew', until: today })).statusCode).toBe(404);
  });
});
