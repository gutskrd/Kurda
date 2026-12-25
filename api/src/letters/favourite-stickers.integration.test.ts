/** The stickers a person keeps at hand, against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { buildApp } from '../app.js';
import { issueAccessToken } from '../auth/tokens.js';
import { loadConfig } from '../config/env.js';
import { GdprService } from '../gdpr/service.js';
import { makeLearner, removeLearners } from '../test/progress.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('favourite stickers (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const suffix = Date.now().toString(36);
  let app: FastifyInstance;
  let pool: pg.Pool;
  const ids: Record<'me' | 'other', string> = { me: '', other: '' };

  const call = async (method: 'GET' | 'PUT' | 'DELETE', url: string, who: 'me' | 'other' = 'me') =>
    app.inject({ method, url, headers: { authorization: `Bearer ${await issueAccessToken(config, { sub: ids[who], ver: 0 })}` }, remoteAddress: '10.94.7.1' });
  const favourites = async (who: 'me' | 'other' = 'me'): Promise<string[]> => (await call('GET', '/me/stickers', who)).json().favourites;

  beforeAll(async () => {
    app = await buildApp(config);
    pool = new pg.Pool({ connectionString: DATABASE_URL, max: 2 });
    ids.me = (await makeLearner(pool, `fav_me_${suffix}`)).id;
    ids.other = (await makeLearner(pool, `fav_other_${suffix}`)).id;
  });
  afterAll(async () => {
    await removeLearners(pool, `fav_%_${suffix}@it.kurda.app`);
    await pool.end();
    await app.close();
  });

  it('keeps them for the person alone, the newest first, each once', async () => {
    expect(await favourites()).toEqual([]);
    for (const kind of ['tea', 'three', 'wordMiss', 'tea']) expect((await call('PUT', `/me/stickers/favourites/${kind}`)).json()).toEqual({ on: true });
    expect(await favourites()).toEqual(['wordMiss', 'three', 'tea']);
    expect(await favourites('other')).toEqual([]);
    expect((await call('DELETE', '/me/stickers/favourites/three')).json()).toEqual({ on: false });
    expect(await favourites()).toEqual(['wordMiss', 'tea']);
  });

  it('refuses one the app does not have, and leaves out one it no longer has', async () => {
    const none = await call('PUT', '/me/stickers/favourites/unicorn');
    expect([none.statusCode, none.json().code]).toEqual([404, 'NO_STICKER']);
    await pool.query(`INSERT INTO favourite_stickers (user_id, kind) VALUES ($1, 'retired')`, [ids.me]);
    expect(await favourites()).toEqual(['wordMiss', 'tea']);
  });

  it('gives them in the person’s export, and forgets them when the account is closed', async () => {
    const gdpr = new GdprService(pool);
    const out = (await gdpr.buildExport(ids.me)) as { favouriteStickers: Array<{ kind: string }> };
    expect(out.favouriteStickers.map((s) => s.kind).sort()).toEqual(['retired', 'tea', 'wordMiss']);
    await gdpr.closeNow(ids.me, 'guest_left');
    const left = await pool.query(`SELECT 1 FROM favourite_stickers WHERE user_id = $1`, [ids.me]);
    expect(left.rowCount).toBe(0);
  });
});
