/** Admin audit log against real Postgres: auto-capture + immutability. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { sessionNameFromAgent } from '../auth/session-name.js';
import { networkHashOf } from '../net/network-key.js';
import { AuditService } from './audit-service.js';
import { totpCode } from './totp.js';
import { activate } from '../test/activate.js';
import { markConsole } from '../test/admin-2fa.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('admin audit log (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let audit: AuditService;
  const suffix = Date.now().toString(36);
  const AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
  let adminToken = '';
  let adminId = '';
  let targetId = '';

  const authed = (method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({ method, url, headers: { authorization: `Bearer ${adminToken}`, 'user-agent': AGENT }, payload: payload as object, remoteAddress: '10.104.9.9' });

  // The audit write happens in an onResponse hook, which completes after inject
  // resolves — so reads must wait for the row to land rather than assuming it's
  // synchronous with the response.
  async function eventually<T>(fn: () => Promise<T>, ok: (v: T) => boolean, tries = 40, delayMs = 25): Promise<T> {
    let value = await fn();
    for (let i = 0; i < tries && !ok(value); i++) {
      await new Promise((r) => setTimeout(r, delayMs));
      value = await fn();
    }
    return value;
  }

  async function reg(name: string, ip: string) {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `${name}_${suffix}@it.kurda.app`, username: name.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    return { id: res.json().user.id, token: res.json().tokens.accessToken };
  }

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    audit = new AuditService(pool);
    const admin = await reg(`auditadm_${suffix}`, '10.104.0.1');
    adminId = admin.id;
    adminToken = admin.token;
    targetId = (await reg(`audittgt_${suffix}`, '10.104.0.2')).id;
    await pool.query(`UPDATE users SET roles = '{superadmin}' WHERE id = $1`, [adminId]);
    // enroll + confirm 2FA so requireAdmin passes, in a session marked as the console's own
    await markConsole(app, adminToken);
    const enroll = await authed('POST', '/admin/2fa/enroll');
    await authed('POST', '/admin/2fa/confirm', { code: totpCode((enroll.json() as { secret: string }).secret) });
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE email LIKE '%_${suffix}@it.kurda.app'`);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    // admin_audit_log is intentionally append-only (immutable) — nothing to clean;
    // rows are namespaced by this run's random admin_id and the CI DB is ephemeral.
    await pool.end();
    await app.close();
  });

  it('auto-records a successful admin mutation with actor, action, target, reason', async () => {
    const res = await authed('POST', `/admin/users/${targetId}/warn`, { reason: 'being rude in chat' });
    expect(res.statusCode).toBe(200);

    const entries = await eventually(
      () => audit.search({ adminId }),
      (es) => es.some((e) => e.action === 'POST /admin/users/:id/warn'),
    );
    const warn = entries.find((e) => e.action === 'POST /admin/users/:id/warn');
    expect(warn).toBeDefined();
    expect(warn!.targetId).toBe(targetId);
    expect(warn!.reason).toBe('being rude in chat');
    // and where it was done from: the session, the network as its hash, and the browser
    const { rows } = await pool.query<{ family_id: string }>(`SELECT DISTINCT family_id FROM refresh_tokens WHERE user_id = $1`, [adminId]);
    expect(rows.map((r) => r.family_id)).toContain(warn!.sessionId);
    expect(warn!.network).toBe(networkHashOf('10.104.9.9'));
    expect(warn!.device).toBe(sessionNameFromAgent(AGENT));
  });

  it('does not record rejected mutations', async () => {
    // missing reason → 400, must not leave an audit row for this action
    await authed('POST', `/admin/users/${targetId}/warn`, { reason: '' });
    const entries = await audit.search({ adminId, action: 'POST /admin/users/:id/warn' });
    // exactly one successful warn recorded from the previous test, none for the 400
    expect(entries).toHaveLength(1);
  });

  it('is append-only — UPDATE and DELETE are rejected at the DB level', async () => {
    await audit.record(pool, { adminId, action: 'test.immutable', targetId: 'x', reason: 'r' });
    await expect(pool.query(`UPDATE admin_audit_log SET reason = 'tampered' WHERE admin_id = $1`, [adminId])).rejects.toThrow(/append-only/);
    await expect(pool.query(`DELETE FROM admin_audit_log WHERE action = 'test.immutable'`)).rejects.toThrow(/append-only/);
  });

  it('leaves the origin empty for an entry no request of the admin’s wrote', async () => {
    await audit.record(pool, { adminId, action: 'test.no-request' });
    const [entry] = await audit.search({ adminId, action: 'test.no-request' });
    expect(entry).toMatchObject({ sessionId: null, network: null, country: null, device: null });
  });

  it('walks the trail’s chain for staff who may read it, and nobody else', async () => {
    const res = await authed('GET', '/admin/audit/integrity');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ intact: true, problem: null, checkedAt: expect.any(String) });
    expect(res.json().entries).toBeGreaterThan(0);
    expect((await app.inject({ method: 'GET', url: '/admin/audit/integrity', remoteAddress: '10.104.9.8' })).statusCode).toBe(401);
  });

  it('names the admin, and pages back through older entries without skipping one', async () => {
    // several rows in the same instant: a time cursor dropped the rest of them
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      for (let i = 0; i < 4; i++) await audit.record(client, { adminId, action: 'test.same-instant', targetId: `t${i}` });
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    const all = await audit.search({ adminId, limit: 200 });
    const [newest] = await audit.search({ adminId, limit: 1 });
    expect(newest!.adminUsername).toBe(`auditadm_${suffix}`.slice(0, 30));

    const pages: string[] = [];
    let cursor: string | undefined;
    for (;;) {
      const page = await audit.search({ adminId, limit: 2, beforeId: cursor });
      if (page.length === 0) break;
      pages.push(...page.map((e) => e.id));
      cursor = page[page.length - 1]!.id;
    }
    expect(pages).toEqual(all.map((e) => e.id));
    expect(new Set(pages).size).toBe(pages.length);

    const res = await authed('GET', `/admin/audit?adminId=${adminId}&beforeId=${newest!.id}`);
    expect(res.statusCode).toBe(200);
    expect((res.json() as { entries: Array<{ id: string }> }).entries.map((e) => e.id)).toEqual(all.slice(1).map((e) => e.id));
  });

  it('records a shop catalogue write, which lives outside /admin, against its item', async () => {
    const sku = `audit_sku_${suffix}`;
    const res = await authed('POST', '/shop/items', { sku, name: 'Audit probe', currency: 'zer', price: 5 });
    expect(res.statusCode).toBe(200);
    const patched = await app.inject({
      method: 'PATCH',
      url: `/shop/items/${sku}/stock`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { inStock: false },
      remoteAddress: '10.104.9.9',
    });
    expect(patched.statusCode).toBe(200);
    const entries = await eventually(
      () => audit.search({ adminId, targetId: sku }),
      (es) => es.length >= 1,
    );
    expect(entries.map((e) => e.action)).toContain('PATCH /shop/items/:sku/stock');
    expect(entries.every((e) => e.targetType === 'shop_item')).toBe(true);
    const created = await eventually(
      () => audit.search({ adminId, action: 'POST /shop/items' }),
      (es) => es.length >= 1,
    );
    expect(created).toHaveLength(1);
    await pool.query(`DELETE FROM shop_items WHERE sku = $1`, [sku]);
  });

  it('search filters by action prefix and target', async () => {
    const byTarget = await audit.search({ targetId });
    expect(byTarget.every((e) => e.targetId === targetId)).toBe(true);
    const byAction = await audit.search({ action: 'POST /admin/users' });
    expect(byAction.every((e) => e.action.startsWith('POST /admin/users'))).toBe(true);
  });
});
