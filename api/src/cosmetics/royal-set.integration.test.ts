/** The royal set against real Postgres: worn only while a member, never bought, shown again when membership returns. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { PLUS_ONLY_SKUS, PLUS_TAG_SKU } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('the royal set (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const s = Date.now().toString(36).slice(-6);
  const member = { id: '', token: '' };
  const viewer = { id: '', token: '' };

  const register = async (tag: string, ip: string): Promise<{ id: string; token: string }> => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `royal_${tag}_${s}@it.kurda.app`, username: `royal${tag}${s}`, password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    const body = res.json();
    return { id: body.user.id as string, token: body.tokens.accessToken as string };
  };
  const as = (token: string) => ({ authorization: `Bearer ${token}` });
  const wear = (kind: string, sku: string | null) =>
    app.inject({ method: 'PUT', url: `/me/cosmetics/${kind}`, headers: as(member.token), payload: { sku } });
  const membership = (interval: string) => pool.query(`UPDATE users SET premium_until = now() + $2::interval WHERE id = $1`, [member.id, interval]);
  const profile = async () => (await app.inject({ method: 'GET', url: `/users/${member.id}`, headers: as(viewer.token) })).json();

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    Object.assign(member, await register('m', '10.9.4.1'));
    Object.assign(viewer, await register('v', '10.9.4.2'));
  });

  afterAll(async () => {
    await pool?.end();
    await app?.close();
  });

  it('is in the catalogue, out of stock, for members only, and never in the shop', async () => {
    const rows = await pool.query(`SELECT sku, price, in_stock, premium_only FROM shop_items WHERE sku = ANY($1) ORDER BY display_order`, [PLUS_ONLY_SKUS]);
    expect(rows.rows.map((r) => r.sku)).toEqual([...PLUS_ONLY_SKUS]);
    for (const r of rows.rows) expect([r.price, r.in_stock, r.premium_only]).toEqual([0, false, true]);
    const shop = (await app.inject({ method: 'GET', url: '/shop', headers: as(member.token) })).json();
    expect(shop.items.some((i: { sku: string }) => PLUS_ONLY_SKUS.includes(i.sku))).toBe(false);
    expect(shop.members.map((i: { sku: string }) => i.sku).sort()).toEqual([...PLUS_ONLY_SKUS].sort());
  });

  it('cannot be bought, even at its price of nothing', async () => {
    for (const sku of PLUS_ONLY_SKUS) {
      const res = await app.inject({ method: 'POST', url: '/shop/purchase', headers: as(member.token), payload: { sku, idempotencyKey: `royal-${sku}-${s}` } });
      expect(res.statusCode, sku).toBe(409);
      expect(res.json().code ?? res.json().error, sku).toMatch(/ITEM_UNAVAILABLE/);
    }
    const owned = await pool.query(`SELECT 1 FROM user_entitlements WHERE user_id = $1 AND sku = ANY($2)`, [member.id, PLUS_ONLY_SKUS]);
    expect(owned.rowCount).toBe(0);
  });

  it('is refused to someone who is not a member, a stray grant included', async () => {
    await pool.query(`INSERT INTO user_entitlements (user_id, sku, source) VALUES ($1, 'frame-plus-tac', 'grant') ON CONFLICT DO NOTHING`, [member.id]);
    expect((await wear('icon', 'icon-plus-tac')).statusCode).toBe(403);
    expect((await wear('frame', 'frame-plus-tac')).statusCode).toBe(403);
    expect((await wear('background', 'bg-plus-qedife')).statusCode).toBe(403);
    expect((await wear('tag', PLUS_TAG_SKU)).statusCode).toBe(403);
    await pool.query(`DELETE FROM user_entitlements WHERE user_id = $1 AND sku = 'frame-plus-tac'`, [member.id]);
  });

  it('is worn by a member who chooses it, and shown to others', async () => {
    await membership('30 days');
    for (const [kind, sku] of [['icon', 'icon-plus-tac'], ['frame', 'frame-plus-tac'], ['background', 'bg-plus-qedife'], ['tag', PLUS_TAG_SKU]] as const) {
      expect((await wear(kind, sku)).statusCode, sku).toBe(200);
    }
    const p = await profile();
    expect(p.frameSku).toBe('frame-plus-tac');
    expect(p.tag).toMatchObject({ sku: PLUS_TAG_SKU, label: 'Hevalo+' });
    expect(p.background).toMatchObject({ sku: 'bg-plus-qedife' });
    expect(p.icon).toMatchObject({ sku: 'icon-plus-tac' });
  });

  it('comes off everywhere once membership ends, and back on when it returns', async () => {
    await membership('-1 day');
    const lapsed = await profile();
    expect(lapsed.frameSku).toBeNull();
    expect(lapsed.tag).toBeNull();
    expect(lapsed.background ?? null).toBeNull();
    expect(lapsed.icon ?? null).toBeNull();
    // what was chosen is kept, so a member who comes back finds it on again
    const kept = await pool.query(`SELECT equipped_frame_sku, equipped_tag_sku FROM users WHERE id = $1`, [member.id]);
    expect(kept.rows[0]).toEqual({ equipped_frame_sku: 'frame-plus-tac', equipped_tag_sku: PLUS_TAG_SKU });
    await membership('30 days');
    const back = await profile();
    expect(back.frameSku).toBe('frame-plus-tac');
    expect(back.tag).toMatchObject({ sku: PLUS_TAG_SKU });
  });

  it('can be taken off by its wearer at any time', async () => {
    expect((await wear('frame', null)).statusCode).toBe(200);
    expect((await profile()).frameSku).toBeNull();
  });
});
