/**
 * Mandatory admin 2FA against real Postgres, checked from the outside with real requests and tokens rather than
 * trusting every route to opt in.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { totpCode } from './totp.js';
import { activate } from '../test/activate.js';
import { markConsole } from '../test/admin-2fa.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('admin 2FA gate (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  let adminId = '';
  let adminToken = '';
  let plainToken = '';

  async function register(name: string, ip: string): Promise<{ id: string; token: string }> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `${name}_${suffix}@it.kurda.app`,
        username: `${name}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        birthYear: 1990,
        birthMonth: 6,
      },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    return { id: res.json().user.id, token: res.json().tokens.accessToken };
  }

  const call = (method: 'GET' | 'POST', url: string, token: string, payload?: unknown, ip = '10.99.7.7') =>
    app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${token}` },
      payload: payload as object,
      remoteAddress: ip,
    });

  /** Enroll and confirm, returning the secret so later codes can be generated. */
  async function enrollAndConfirm(token: string): Promise<string> {
    const enrolled = await call('POST', '/admin/2fa/enroll', token);
    const secret = enrolled.json().secret as string;
    const confirmed = await call('POST', '/admin/2fa/confirm', token, { code: totpCode(secret) });
    expect(confirmed.statusCode).toBe(200);
    return secret;
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const admin = await register('gateAdmin', '10.99.0.1');
    adminId = admin.id;
    adminToken = admin.token;
    plainToken = (await register('gatePlain', '10.99.0.2')).token;
    await pool.query(`UPDATE users SET roles = '{admin,superadmin}' WHERE id = $1`, [adminId]);
    // signed up through the app, so marked as the console's own sign-in would have opened it
    await markConsole(app, adminToken);
  });

  /** A new sign-in on the console's own page: its own session, not yet past 2FA. */
  async function consoleLogin(ip: string): Promise<string> {
    const res = await app.inject({
      method: 'POST',
      url: '/admin/auth/login',
      payload: { email: `gateAdmin_${suffix}@it.kurda.app`, password: 'a-strong-password1' },
      remoteAddress: ip,
    });
    expect(res.statusCode).toBe(200);
    return res.json().tokens.accessToken as string;
  }

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
    await pool.end();
    await app.close();
  });

  it('blocks an admin who has not set up 2FA — everywhere, not just the guarded routes', async () => {
    // these are the routes that used requireRoles('admin') and never checked 2FA
    for (const url of [
      '/admin/economy/supply?currency=zer',
      '/admin/analytics/activity',
      '/admin/dictionary',
      '/admin/moderation/queue',
      '/admin/me',
    ]) {
      const res = await call('GET', url, adminToken);
      expect(res.statusCode, `${url} should be gated`).toBe(403);
      expect(res.json().code, `${url} should say why`).toBe('TOTP_ENROLLMENT_REQUIRED');
    }
  });

  it('blocks the staff routes that do not live under /admin either', async () => {
    // Staff routes outside /admin: each asks for an admin role, so the gate must cover them by role, not by prefix.
    // Validation runs before preHandler hooks, so every payload here must be valid or a 400 would pass the test vacuously.
    const uuid = '11111111-2222-4333-8444-555555555555';
    const cases: [ "GET" | "POST", string, unknown?][] = [
      ['POST', '/shop/items', { sku: 'gate-probe', name: 'Gate probe', currency: 'zer', price: 1 }],
      ['POST', '/iap/packs', { platform: 'apple', productId: 'gate.probe', zer: 1 }],
      ['POST', '/tournaments', { name: 'Gate probe', capacity: 8, startsAt: '2030-01-01T00:00:00.000Z' }],
      ['POST', `/tournaments/${uuid}/start`],
      ['POST', `/tournaments/${uuid}/matches/${uuid}/result`, { winnerId: uuid }],
    ];
    for (const [method, url, payload] of cases) {
      const res = await call(method, url, adminToken, payload);
      expect(res.statusCode, `${url} should be gated`).toBe(403);
      expect(res.json().code, `${url} should say why`).toBe('TOTP_ENROLLMENT_REQUIRED');
    }

    // PATCH is not one of `call`’s verbs, so it goes direct
    const stock = await app.inject({
      method: 'PATCH',
      url: '/shop/items/gate-probe/stock',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { inStock: false },
      remoteAddress: '10.99.7.7',
    });
    expect(stock.statusCode).toBe(403);
    expect(stock.json().code).toBe('TOTP_ENROLLMENT_REQUIRED');
  });
  it('reports what the panel should show before letting anything through', async () => {
    const res = await call('GET', '/admin/session', adminToken);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ needsEnrollment: true, needsVerification: false });
    // no permissions are handed out until 2FA is done
    expect(res.json().permissions).toEqual([]);
    expect(res.json().owner).toBe(false);
    expect(res.json().staffRoles).toEqual([]);
  });

  it('lets an admin through once enrolled and verified, and not before', async () => {
    const secret = await enrollAndConfirm(adminToken);

    // confirming proves possession now, so it also clears the gate — enrollment
    // does not end by immediately asking for a second code
    const session = await call('GET', '/admin/session', adminToken);
    expect(session.json()).toMatchObject({ needsEnrollment: false, needsVerification: false });
    // `roles` names only the RBAC roles; `staffRoles` also the legacy one, and the owner holds every permission
    expect(session.json().roles).toEqual(['superadmin']);
    expect([...session.json().staffRoles].sort()).toEqual(['admin', 'superadmin']);
    expect(session.json()).toMatchObject({ owner: true, voiceAccess: { 'audio.record': null, 'audio.remove': null } });
    expect(session.json().permissions).toEqual(expect.arrayContaining(['team.manage', 'audio.record', 'economy.adjust']));

    const ok = await call('GET', '/admin/economy/supply?currency=zer', adminToken);
    expect(ok.statusCode).toBe(200);

    // a stale session is asked for a code again
    await pool.query(
      `UPDATE admin_totp_verifications SET verified_at = now() - INTERVAL '13 hours' WHERE user_id = $1`,
      [adminId],
    );
    const stale = await call('GET', '/admin/economy/supply?currency=zer', adminToken);
    expect(stale.statusCode).toBe(403);
    expect(stale.json().code).toBe('TOTP_REQUIRED');

    // and entering one restores access
    // (the next code: the one that confirmed has been used)
    const verified = await call('POST', '/admin/auth/verify', adminToken, { code: totpCode(secret, Date.now() + 30_000) });
    expect(verified.statusCode).toBe(200);
    expect((await call('GET', '/admin/economy/supply?currency=zer', adminToken)).statusCode).toBe(200);

    // the code holds only in the neighbourhood it was entered in, so the same session relayed from elsewhere is asked again
    const elsewhere = '10.98.7.7';
    // a new address on the same /24, as a phone's carrier hands out, keeps it
    expect((await call('GET', '/admin/economy/supply?currency=zer', adminToken, undefined, '10.99.7.200')).statusCode).toBe(200);
    const moved = await call('GET', '/admin/economy/supply?currency=zer', adminToken, undefined, elsewhere);
    expect(moved.statusCode).toBe(403);
    expect(moved.json().code).toBe('TOTP_REQUIRED');
    expect((await call('GET', '/admin/session', adminToken, undefined, elsewhere)).json()).toMatchObject({ needsVerification: true });
    expect((await call('GET', '/admin/economy/supply?currency=zer', adminToken)).statusCode).toBe(200);

    // a code entered there moves it: the network it left is asked next (the used step is cleared so one code can serve)
    await pool.query(`UPDATE admin_totp SET last_used_step = NULL WHERE user_id = $1`, [adminId]);
    const there = await call('POST', '/admin/auth/verify', adminToken, { code: totpCode(secret, Date.now() + 30_000) }, elsewhere);
    expect(there.statusCode).toBe(200);
    expect((await call('GET', '/admin/economy/supply?currency=zer', adminToken, undefined, elsewhere)).statusCode).toBe(200);
    expect((await call('GET', '/admin/economy/supply?currency=zer', adminToken)).json().code).toBe('TOTP_REQUIRED');
  });

  it('verification is per login session, not per account', async () => {
    // a second login is a different refresh-token family, so it starts unverified
    // even though the account is verified elsewhere
    const otherToken = await consoleLogin('10.99.0.3');

    const res = await call('GET', '/admin/session', otherToken);
    expect(res.json()).toMatchObject({ needsEnrollment: false, needsVerification: true });
    expect((await call('GET', '/admin/dictionary', otherToken)).json().code).toBe('TOTP_REQUIRED');
  });

  it('refuses re-enrollment from a session that has not passed 2FA', async () => {
    // otherwise the gate is worthless: a password alone could reset 2FA to a
    // secret the attacker controls and walk straight in
    const freshToken = await consoleLogin('10.99.0.4');

    const res = await call('POST', '/admin/2fa/enroll', freshToken);
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('TOTP_REQUIRED');
  });

  it('keeps an app session of the same account out of the console altogether', async () => {
    // the right password through the app gets an app session, which can neither pass the code nor open a staff page
    const app_ = await app.inject({
      method: 'POST',
      url: '/auth/login',
      payload: { email: `gateAdmin_${suffix}@it.kurda.app`, password: 'a-strong-password1' },
      remoteAddress: '10.99.0.5',
    });
    const appToken = app_.json().tokens.accessToken as string;
    for (const [method, url, payload] of [
      ['GET', '/admin/session', undefined],
      ['GET', '/admin/dictionary', undefined],
      ['POST', '/admin/auth/verify', { code: '123456' }],
      ['POST', '/admin/2fa/enroll', undefined],
    ] as const) {
      const res = await call(method, url, appToken, payload);
      expect(res.statusCode, url).toBe(403);
      expect(res.json().code, url).toBe('CONSOLE_SIGN_IN_REQUIRED');
    }
  });

  it('a bad code neither verifies nor leaks that the secret is right', async () => {
    const res = await call('POST', '/admin/auth/verify', adminToken, { code: '000000' });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe('INVALID_CODE');
  });

  it('answers a non-admin as a route that is not there, saying nothing about 2FA', async () => {
    // the gate must not tell a stranger that a path exists or what it would need
    const res = await call('GET', '/admin/economy/supply?currency=zer', plainToken);
    expect(res.statusCode).toBe(404);
    expect(res.json().code).toBe('NOT_FOUND');
  });

  it('signing out ends the 2FA for this login, so the next visit asks again', async () => {
    // ending the session is a real server-side action, not just dropping the
    // token locally
    const ended = await call('POST', '/admin/session/end', adminToken);
    expect(ended.statusCode).toBe(200);

    const after = await call('GET', '/admin/session', adminToken);
    expect(after.json()).toMatchObject({ needsEnrollment: false, needsVerification: true });
    expect((await call('GET', '/admin/dictionary', adminToken)).json().code).toBe('TOTP_REQUIRED');
  });

  it('leaves non-admin routes completely alone', async () => {
    const res = await call('GET', '/me', adminToken);
    expect(res.statusCode).toBe(200);
  });
});
