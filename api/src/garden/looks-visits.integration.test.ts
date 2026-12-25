/**
 * The garden's looks, its gift flower, its first week of learning days and friends' visits, through the real routes
 * against real Postgres: looks bought with gems or an adult's Zêr and switched, the gift chosen once after the first
 * lesson, paths' stones on the fifth learning day, and friends who look round, leave a word and water for gems within
 * the day's help, while strangers and a child's garden stay closed.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import {
  FIRST_PATHS,
  GARDEN_FIRST_PATCH,
  GARDEN_FIRST_WELL,
  GARDEN_THEME_KINDS,
  GARDEN_WEEK,
  GARDEN_WEEK_DAYS,
  VISIT_HELPS_GIVEN,
  VISIT_WATER_GEWHER,
  themeZerPrice,
} from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { removeLearners } from '../test/progress.js';
import { befriend } from '../test/social.js';
import { WalletService } from '../wallet/service.js';
import { GARDEN_THEME_REASON } from '../earn/gewher.js';
import { GdprService } from '../gdpr/service.js';
import { GardenService, gardenLearned } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Learner {
  id: string;
  token: string;
}

describe.skipIf(!DATABASE_URL)('the garden’s looks, gift, first week and visits (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wallet: WalletService;
  const suffix = Date.now().toString(36);
  // a network of its own per run: sign-up caps accounts per network
  const net = 30 + Math.floor(Math.random() * 200);
  let registered = 0;

  async function learner(tag: string): Promise<Learner> {
    registered += 1;
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `gl_${tag}_${suffix}@it.kurda.app`, username: `gl_${tag}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, ...bornYearsAgo(30) },
      remoteAddress: `10.${net}.${registered}.1`,
    });
    expect(res.statusCode, res.body).toBe(201);
    await activate(app, pool, res);
    return { id: res.json().user.id as string, token: res.json().tokens.accessToken as string };
  }

  const call = (who: Learner | null, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: who ? { authorization: `Bearer ${who.token}` } : {}, remoteAddress: `10.${net}.200.1` });

  const garden = async (who: Learner) => {
    const res = await call(who, 'GET', '/me/garden');
    expect(res.statusCode, res.body).toBe(200);
    return res.json().garden;
  };
  const balances = (who: Learner) => wallet.balances(who.id);
  const give = (who: Learner, amount: number, currency: 'gewher' | 'zer' = 'gewher') =>
    wallet.credit({ userId: who.id, currency, amount, reason: 'admin_adjustment', idempotencyKey: `gl-give:${who.id}:${currency}:${amount}:${Math.random()}` });
  /** A lesson finished `days` from now, counting that day as a finished lesson does. */
  const learnOn = async (who: Learner, days: number) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const learned = await gardenLearned(client, wallet, who.id, randomUUID(), new Date(Date.now() + days * 86_400_000));
      await client.query('COMMIT');
      return learned;
    } finally {
      client.release();
    }
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
  });

  afterAll(async () => {
    await removeLearners(pool, `%_${suffix}@it.kurda.app`);
    await pool.end();
    await app.close();
  });

  it('starts every garden in the default look and sells the others for gems, once each', async () => {
    const ana = await learner('looks');
    expect(await garden(ana)).toMatchObject({ theme: 'default', themes: ['default'] });
    const spring = { theme: 'spring', requestId: randomUUID() };
    const short = await call(ana, 'POST', '/me/garden/theme/buy', spring);
    expect(short.statusCode).toBe(402);
    await give(ana, GARDEN_THEME_KINDS.spring.gewher + 5);
    const bought = await call(ana, 'POST', '/me/garden/theme/buy', spring);
    expect(bought.statusCode, bought.body).toBe(200);
    expect(bought.json().garden).toMatchObject({ theme: 'spring', themes: ['default', 'spring'], gewher: 5 });
    // a retry pays nothing more, and buying an owned look again only puts it on
    expect((await call(ana, 'POST', '/me/garden/theme/buy', spring)).json().garden.gewher).toBe(5);
    expect((await call(ana, 'POST', '/me/garden/theme', { theme: 'default' })).json().garden.theme).toBe('default');
    const again = await call(ana, 'POST', '/me/garden/theme/buy', { theme: 'spring', requestId: randomUUID() });
    expect(again.json().garden).toMatchObject({ theme: 'spring', gewher: 5 });
    const paid = await pool.query(`SELECT count(*)::int AS n FROM wallet_ledger WHERE user_id = $1 AND reason = $2`, [ana.id, GARDEN_THEME_REASON]);
    expect(paid.rows[0].n).toBe(1);
    // the profile shows the look chosen
    expect((await new GardenService(pool, wallet).glimpse(ana.id))?.theme).toBe('spring');
  });

  it('refuses looks that do not exist, the free default, and a look not bought', async () => {
    const bo = await learner('nolook');
    expect((await call(bo, 'POST', '/me/garden/theme/buy', { theme: 'jungle', requestId: randomUUID() })).json().code).toBe('GARDEN_THEME_NOT_FOUND');
    expect((await call(bo, 'POST', '/me/garden/theme/buy', { theme: 'default', requestId: randomUUID() })).json().code).toBe('GARDEN_THEME_FREE');
    expect((await call(bo, 'POST', '/me/garden/theme', { theme: 'winter' })).json().code).toBe('GARDEN_THEME_NOT_OWNED');
    expect((await call(bo, 'POST', '/me/garden/theme', { theme: 'jungle' })).statusCode).toBe(404);
  });

  it('sells a look to an adult for Zêr, and never to a child’s profile', async () => {
    const cy = await learner('zerlook');
    await give(cy, themeZerPrice('candy')!, 'zer');
    const bought = await call(cy, 'POST', '/me/garden/theme/buy', { theme: 'candy', requestId: randomUUID(), pay: 'zer' });
    expect(bought.statusCode, bought.body).toBe(200);
    expect(bought.json().garden).toMatchObject({ theme: 'candy', zer: 0 });
    const kid = await learner('kidlook');
    await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [kid.id]);
    await give(kid, themeZerPrice('night')!, 'zer');
    expect((await call(kid, 'POST', '/me/garden/theme/buy', { theme: 'night', requestId: randomUUID(), pay: 'zer' })).json().code).toBe('CHILD_PROFILE');
    // gems buy a child a look like anyone's
    await give(kid, GARDEN_THEME_KINDS.night.gewher);
    expect((await call(kid, 'POST', '/me/garden/theme/buy', { theme: 'night', requestId: randomUUID() })).json().garden.theme).toBe('night');
  });

  it('counts learning days through the first week, with the gift flower after the first and stones on the fifth', async () => {
    const di = await learner('week');
    expect(await garden(di)).toMatchObject({ days: 0, gift: false });
    expect((await call(di, 'POST', '/me/garden/gift', { kind: 'narcissus' })).json().code).toBe('GARDEN_NO_GIFT');
    expect(await learnOn(di, 0)).toMatchObject({ woke: true, days: 1 });
    // a second lesson the same day counts no new day
    expect((await learnOn(di, 0)).days).toBeUndefined();
    expect(await garden(di)).toMatchObject({ days: 1, gift: true });
    expect((await call(di, 'POST', '/me/garden/gift', { kind: 'sev' })).json().code).toBe('GARDEN_GIFT_UNKNOWN');
    const chosen = await call(di, 'POST', '/me/garden/gift', { kind: 'poppies', u: 2, v: 2 });
    expect(chosen.statusCode, chosen.body).toBe(200);
    const g = chosen.json().garden;
    expect(g.gift).toBe(false);
    expect(g.things.find((t: { id: string }) => t.id === chosen.json().placed)).toMatchObject({ kind: 'poppies', u: 2, v: 2 });
    expect((await call(di, 'POST', '/me/garden/gift', { kind: 'narcissus' })).json().code).toBe('GARDEN_NO_GIFT');
    const source = await pool.query(`SELECT source FROM garden_things WHERE user_id = $1 AND kind = 'poppies'`, [di.id]);
    expect(source.rows).toEqual([{ source: 'gift' }]);
    for (let day = 1; day < GARDEN_WEEK.paths; day++) await learnOn(di, day);
    expect((await garden(di)).tileStock[FIRST_PATHS.kind]).toBe(FIRST_PATHS.count);
    for (let day = GARDEN_WEEK.paths; day <= GARDEN_WEEK_DAYS + 2; day++) await learnOn(di, day);
    const week = await garden(di);
    expect(week.days).toBe(GARDEN_WEEK_DAYS);
    expect(week.tileStock[FIRST_PATHS.kind]).toBe(FIRST_PATHS.count);
    // a lesson after the week counts no new day, so nothing is told as new again
    const after = await learnOn(di, GARDEN_WEEK_DAYS + 3);
    expect(after.woke).toBe(true);
    expect(after).not.toHaveProperty('days');
  });

  it('lets a friend look round, leave a word and water once a day for gems, and tells the owner', async () => {
    const [owner, friend, stranger] = [await learner('owner'), await learner('friend'), await learner('stranger')];
    const before = await garden(owner);
    await befriend(pool, owner.id, friend.id);
    const growth = async () =>
      (await pool.query(`SELECT growth FROM garden_things WHERE user_id = $1 AND kind = $2`, [owner.id, GARDEN_FIRST_PATCH.kind])).rows[0].growth as number;
    const grownBefore = await growth();
    const seen = await call(friend, 'GET', `/gardens/${owner.id}`);
    expect(seen.statusCode, seen.body).toBe(200);
    expect(seen.json()).toMatchObject({ reaction: null, watered: false, helpsLeft: VISIT_HELPS_GIVEN, gewher: 0 });
    // the owner has no display name, so the garden goes by their username
    expect(seen.json().username).toMatch(/^gl_owner_/);
    expect(seen.json().name).toBe(seen.json().username);
    expect(seen.json().garden.theme).toBe('default');
    expect(seen.json().thirsty).toContainEqual({ u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v });
    // strangers, the owner themselves and nobody at all are not let in
    expect((await call(stranger, 'GET', `/gardens/${owner.id}`)).statusCode).toBe(404);
    expect((await call(owner, 'GET', `/gardens/${owner.id}`)).statusCode).toBe(404);
    expect((await call(friend, 'GET', `/gardens/${randomUUID()}`)).statusCode).toBe(404);
    expect((await call(null, 'GET', `/gardens/${owner.id}`)).statusCode).toBe(401);

    expect((await call(friend, 'POST', `/gardens/${owner.id}/react`, { reaction: 'shiny' })).json().code).toBe('GARDEN_REACTION_UNKNOWN');
    expect((await call(friend, 'POST', `/gardens/${owner.id}/react`, { reaction: 'lovely' })).json().reaction).toBe('lovely');
    expect((await call(stranger, 'POST', `/gardens/${owner.id}/react`, { reaction: 'lovely' })).statusCode).toBe(404);

    const well = await call(friend, 'POST', `/gardens/${owner.id}/water`, { u: GARDEN_FIRST_WELL.u, v: GARDEN_FIRST_WELL.v });
    expect(well.json().code).toBe('GARDEN_NOT_THIRSTY');
    const gemsBefore = (await balances(friend)).gewher;
    const watered = await call(friend, 'POST', `/gardens/${owner.id}/water`, { u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v });
    expect(watered.statusCode, watered.body).toBe(200);
    expect(watered.json()).toMatchObject({ watered: true, reaction: 'lovely', helpsLeft: VISIT_HELPS_GIVEN - 1, gewher: VISIT_WATER_GEWHER });
    expect((await balances(friend)).gewher).toBe(gemsBefore + VISIT_WATER_GEWHER);
    expect((await call(friend, 'POST', `/gardens/${owner.id}/water`, { u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v })).json().code).toBe('GARDEN_HELPED');

    // the patch grew, while the owner's own water and drops poured stay as their learning made them
    await pool.query(`UPDATE users SET profile_photo_key = 'faces/friend.webp' WHERE id = $1`, [friend.id]);
    const after = (await new GardenService(pool, wallet, (key) => `https://pictures.test/${key}`).mine(owner.id)).garden;
    expect(await growth()).toBeGreaterThan(grownBefore);
    expect(after).toMatchObject({ water: before.water, poured: before.poured });
    expect(after.visits).toEqual([expect.objectContaining({ id: friend.id, reaction: 'lovely', watered: true, avatarUrl: 'https://pictures.test/faces/friend.webp' })]);
    // the word and the watering are news once on the owner's day, in the garden's own category
    const news = await pool.query(`SELECT category, data FROM notifications WHERE user_id = $1 AND data->>'kind' = 'garden_visit'`, [owner.id]);
    expect(news.rows).toEqual([{ category: 'garden', data: expect.objectContaining({ what: 'word', fromId: friend.id }) }]);
    expect((await call(owner, 'POST', '/me/garden/visits/seen')).json()).toEqual({ seen: true });
    expect((await garden(owner)).visits).toEqual([]);
  });

  it('reads one friend’s visit without the others’, and hears of that friend again when they come again', async () => {
    const [owner, ada, bo] = [await learner('reads'), await learner('readsa'), await learner('readsb')];
    await garden(owner);
    for (const f of [ada, bo]) {
      await befriend(pool, owner.id, f.id);
      expect((await call(f, 'POST', `/gardens/${owner.id}/react`, { reaction: 'cozy' })).statusCode).toBe(200);
    }
    const who = async (): Promise<string[]> => (await garden(owner)).visits.map((v: { id: string }) => v.id).sort();
    expect(await who()).toEqual([ada.id, bo.id].sort());
    expect((await call(owner, 'POST', '/me/garden/visits/seen', { from: 'nobody' })).statusCode).toBe(400);
    expect((await call(owner, 'POST', '/me/garden/visits/seen', { from: ada.id })).json()).toEqual({ seen: true });
    expect(await who()).toEqual([bo.id]);
    await call(ada, 'POST', `/gardens/${owner.id}/react`, { reaction: 'grow' });
    expect(await who()).toEqual([ada.id, bo.id].sort());
  });

  it('neither opens a banned friend’s garden nor shows a visit of theirs', async () => {
    const [owner, gone] = [await learner('stays'), await learner('banned')];
    await garden(owner);
    await garden(gone);
    await befriend(pool, owner.id, gone.id);
    await call(gone, 'POST', `/gardens/${owner.id}/react`, { reaction: 'lovely' });
    expect((await garden(owner)).visits).toHaveLength(1);
    await pool.query(`UPDATE users SET banned_at = now() WHERE id = $1`, [gone.id]);
    expect((await call(owner, 'GET', `/gardens/${gone.id}`)).statusCode).toBe(404);
    expect((await call(owner, 'POST', `/gardens/${gone.id}/react`, { reaction: 'lovely' })).statusCode).toBe(404);
    expect((await garden(owner)).visits).toEqual([]);
  });

  it('holds a helper to the day’s help, and keeps a child’s garden closed to visitors', async () => {
    const helper = await learner('helper');
    const owners = [];
    for (let i = 0; i <= VISIT_HELPS_GIVEN; i++) {
      const o = await learner(`helped${i}`);
      await garden(o);
      await befriend(pool, o.id, helper.id);
      owners.push(o);
    }
    for (const o of owners.slice(0, VISIT_HELPS_GIVEN)) {
      const res = await call(helper, 'POST', `/gardens/${o.id}/water`, { u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v });
      expect(res.statusCode, res.body).toBe(200);
    }
    const last = owners[VISIT_HELPS_GIVEN]!;
    expect((await call(helper, 'GET', `/gardens/${last.id}`)).json().helpsLeft).toBe(0);
    expect((await call(helper, 'POST', `/gardens/${last.id}/water`, { u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v })).json().code).toBe('GARDEN_HELPS_USED');

    const kid = await learner('kidgarden');
    await garden(kid);
    await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [kid.id]);
    await befriend(pool, kid.id, helper.id);
    expect((await call(helper, 'GET', `/gardens/${kid.id}`)).statusCode).toBe(404);
  });

  it('puts looks and visits both ways in the data export, and lets go of visits made when the account goes', async () => {
    const [eve, fay] = [await learner('export'), await learner('exportfriend')];
    await garden(eve);
    await garden(fay);
    await befriend(pool, eve.id, fay.id);
    // the look is given rather than bought: a closed account's ledger rows outlive it, beyond this suite's tidying up
    await pool.query(`INSERT INTO garden_themes (user_id, theme) VALUES ($1, 'winter')`, [eve.id]);
    expect((await call(eve, 'POST', '/me/garden/theme', { theme: 'winter' })).statusCode).toBe(200);
    await call(fay, 'POST', `/gardens/${eve.id}/react`, { reaction: 'cozy' });
    await call(eve, 'POST', `/gardens/${fay.id}/react`, { reaction: 'grow' });
    const doc = (await new GdprService(pool).buildExport(eve.id)) as {
      garden: { theme: string; looks: Array<{ theme: string }>; visitors: Array<{ reaction: string }> };
      gardenVisitsMade: Array<{ reaction: string }>;
    };
    expect(doc.garden.theme).toBe('winter');
    expect(doc.garden.looks.map((l) => l.theme)).toEqual(['winter']);
    expect(doc.garden.visitors.map((v) => v.reaction)).toEqual(['cozy']);
    expect(doc.gardenVisitsMade.map((v) => v.reaction)).toEqual(['grow']);
    await new GdprService(pool).closeNow(eve.id, 'never_confirmed');
    const left = await pool.query(`SELECT count(*)::int AS n FROM garden_visits WHERE owner_id = $1 OR visitor_id = $1`, [eve.id]);
    expect(left.rows[0].n).toBe(0);
  });
});
