/**
 * The learner's garden through the real routes against real Postgres: made by the first lesson or look, its water fetched
 * from the well, which then rests or is hurried for gems, grown, gathering gems on the days the learner learns and
 * picked, rained on after a week away, bought into, raised, tiled and rearranged, more land opened, keepsakes set down,
 * shown on the profile and in the data export, and a child's garden with the gems a child may have.
 */
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import {
  ASK_GEWHER,
  BUILD_STONES,
  CART_GEWHER,
  FIRST_CHEST_GEWHER,
  GARDEN_FIRST_PATCH,
  GARDEN_FIRST_WELL,
  GARDEN_KINDS,
  zerForGems,
  zerPriceOf,
  GARDEN_LEVELS,
  GARDEN_MIDDLE,
  GARDEN_RAIN,
  GARDEN_RAIN_AFTER_DAYS,
  GARDEN_LOOK_PRICES,
  topLevelOf,
  GARDEN_TILE_KEYS,
  GARDEN_TILE_PRICES,
  GARDEN_WATER_MOST,
  GOODS_MOST,
  NEWROZ_PIECES,
  newrozOn,
  TREE_GROWN_DROPS,
  TREE_HARVEST_ZER,
  TREE_ZER_CROPS_A_DAY,
  TREE_GEM_CROPS_A_DAY,
  cropGewherOf,
  WELL_LOOKS,
  CHILD_LESSONS_A_DAY,
  CHILD_LESSON_GEWHER,
  type GardenCart,
} from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from '../content/repository.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { removeLearners } from '../test/progress.js';
import { WalletService } from '../wallet/service.js';
import { GARDEN_BUY_REASON, GARDEN_RAISE_REASON, GARDEN_TILES_REASON } from '../earn/gewher.js';
import { GdprService } from '../gdpr/service.js';
import { GardenService, gardenLearned } from './service.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Learner {
  id: string;
  token: string;
}

interface Thing {
  id: string;
  kind: string;
  u: number | null;
  v: number | null;
  stage: number;
  ready: boolean;
  pays: number;
  perDay: number;
  full: boolean;
  level: number;
  reached: number;
  raise: { gewher: number; to: number; more: number; of: 'gewher' | 'water' | 'look'; rest?: number } | null;
  fetch: { drops: number; rest: number } | null;
}

interface Tile {
  u: number;
  v: number;
  kind: string;
}

describe.skipIf(!DATABASE_URL)('the learner’s garden (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let wallet: WalletService;
  const suffix = Date.now().toString(36);
  // a network of its own per run: sign-up caps accounts per network
  const net = 30 + Math.floor(Math.random() * 200);
  let registered = 0;
  let courseId = '';
  const lessons: Array<{ id: string; exercises: string[] }> = [];

  async function learner(tag: string): Promise<Learner> {
    registered += 1;
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `gd_${tag}_${suffix}@it.kurda.app`, username: `gd_${tag}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, ...bornYearsAgo(30) },
      remoteAddress: `10.${net}.${registered}.1`,
    });
    expect(res.statusCode, res.body).toBe(201);
    await activate(app, pool, res);
    return { id: res.json().user.id as string, token: res.json().tokens.accessToken as string };
  }

  const call = (who: Learner | null, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: who ? { authorization: `Bearer ${who.token}` } : {}, remoteAddress: `10.${net}.200.1` });

  /** Start `lesson`, answer every item right, and finish it. */
  async function playLesson(who: Learner, lesson: { id: string; exercises: string[] }) {
    const start = await call(who, 'GET', `/lessons/${lesson.id}/session`);
    expect(start.statusCode, start.body).toBe(200);
    const sessionId = start.json().sessionId as string;
    for (const exerciseId of lesson.exercises) {
      const res = await call(who, 'POST', `/sessions/${sessionId}/answers`, { exerciseId, answer: { text: 'sêv' } });
      expect(res.statusCode, res.body).toBe(200);
    }
    const done = await call(who, 'POST', `/sessions/${sessionId}/complete`);
    expect(done.statusCode, done.body).toBe(200);
    return done.json();
  }

  const garden = async (who: Learner) => {
    const res = await call(who, 'GET', '/me/garden');
    expect(res.statusCode, res.body).toBe(200);
    return res.json().garden as {
      level: number;
      water: number;
      poured: number;
      things: Thing[];
      well: { id: string; drops: number; rest: number; readyIn: number } | null;
      gewher: number;
      zer: number;
      zerBuys: boolean;
      next: unknown;
      tiles: Tile[];
      tileStock: Record<string, number>;
      woke: boolean;
      rain: number;
    };
  };
  const gems = async (who: Learner) => (await wallet.balances(who.id)).gewher;
  const give = (who: Learner, amount: number, currency: 'gewher' | 'zer' = 'gewher') =>
    wallet.credit({ userId: who.id, currency, amount, reason: 'admin_adjustment', idempotencyKey: `gd-give:${who.id}:${currency}:${amount}:${Math.random()}` });
  const setGarden = (who: Learner, over: { water?: number; poured?: number }) =>
    pool.query(`UPDATE gardens SET water = COALESCE($2, water), poured = COALESCE($3, poured) WHERE user_id = $1`, [who.id, over.water ?? null, over.poured ?? null]);
  /** Fetches the well, under a key of its own unless one is given. */
  const fetchWell = (who: Learner, requestId: string = randomUUID()) => call(who, 'POST', '/me/garden/fetch', { requestId });
  /** Sets the well's last fetch `minutes` ago, so it has that much less of its rest to go. */
  const fetchedAgo = (who: Learner, minutes: number) => pool.query(`UPDATE gardens SET fetched_at = now() - make_interval(mins => $2) WHERE user_id = $1`, [who.id, minutes]);
  /** A moment `days` from now, for coming back on a later day of the learner's own. */
  const later = (days: number) => new Date(Date.now() + days * 86_400_000);
  /** A lesson finished at `at`, counting that day as a finished lesson does. */
  const learnAt = async (who: Learner, at: Date) => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const learned = await gardenLearned(client, wallet, who.id, randomUUID(), at);
      await client.query('COMMIT');
      return learned;
    } finally {
      client.release();
    }
  };
  /** A lesson finished `days` from now. */
  const learnOn = (who: Learner, days: number) => learnAt(who, later(days));
  /** The keepsakes a learner's first lesson of the day at `at` brings, a learner in UTC: the fire bowl during Newroz. */
  const festive = (at: Date) => (newrozOn(at.toISOString().slice(0, 10)) ? ['fireBowl'] : []);

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    wallet = new WalletService(pool);
    const repo = new ContentRepository(pool);
    courseId = await repo.createCourse({ slug: `gd-${suffix}`, titleKu: 'K', titleEn: 'Gardens' });
    const unitId = await repo.createUnit(courseId, 1, 'Y', 'Unit');
    const skillId = await repo.createSkill(unitId, 1, 'B', 'Basics');
    for (let position = 1; position <= 2; position++) {
      const id = await repo.createLesson(skillId, position, `D${position}`, `Lesson ${position}`);
      const exercises: string[] = [];
      for (let i = 1; i <= 4; i++) exercises.push(await repo.addExercise(id, i, 'translate', { prompt: `apple ${i}`, accepted: ['sêv'] }));
      await repo.publishLesson(id);
      lessons.push({ id, exercises });
    }
  });

  afterAll(async () => {
    await removeLearners(pool, `%_${suffix}@it.kurda.app`);
    await pool.query(`UPDATE lessons SET status = 'archived' WHERE skill_id IN (SELECT s.id FROM skills s JOIN units u ON u.id = s.unit_id WHERE u.course_id = $1)`, [courseId]);
    await pool.query(`DELETE FROM courses WHERE id = $1`, [courseId]);
    await pool.end();
    await app.close();
  });

  it('is made on first sight: an oak sapling, the tomato patch and a full well, and only for its owner', async () => {
    const ana = await learner('first');
    const g = await garden(ana);
    expect(g).toMatchObject({ level: 1, water: 0, poured: 0, gewher: 0, zer: 0, zerBuys: true });
    expect(g.things).toEqual([
      expect.objectContaining({ kind: 'beru', u: GARDEN_MIDDLE, v: GARDEN_MIDDLE, stage: 0 }),
      expect.objectContaining({ kind: GARDEN_FIRST_PATCH.kind, u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v, ready: false }),
      expect.objectContaining({ kind: 'well', u: GARDEN_FIRST_WELL.u, v: GARDEN_FIRST_WELL.v, ready: true, fetch: { drops: WELL_LOOKS[0]!.drops, rest: WELL_LOOKS[0]!.rest } }),
    ]);
    expect(g.well).toEqual({ id: g.things[2]!.id, drops: WELL_LOOKS[0]!.drops, rest: WELL_LOOKS[0]!.rest, readyIn: 0 });
    expect(g.next).toMatchObject({ to: 2, price: GARDEN_LEVELS[0]!.price, dropsLeft: GARDEN_LEVELS[0]!.poured });
    expect(g.things.map((t) => t.level)).toEqual([1, 1, 1]);
    expect(g.tiles).toEqual([]);
    expect(g.tileStock).toEqual(Object.fromEntries(GARDEN_TILE_KEYS.map((k) => [k, 0])));
    // a second look makes nothing more
    expect((await garden(ana)).things).toHaveLength(3);
    expect((await call(null, 'GET', '/me/garden')).statusCode).toBe(401);
  });

  it('wakes the garden with a finished lesson, the first making it, and brings no water', async () => {
    const ben = await learner('lesson');
    const body = await playLesson(ben, lessons[0]!);
    expect(body.garden).toEqual({ woke: true, keepsakes: festive(new Date()), days: 1 });
    expect(await garden(ben)).toMatchObject({ water: 0, woke: true, rain: 0 });
    // the day's second lesson has nothing new to say about the garden
    expect((await playLesson(ben, lessons[1]!)).garden).toBeUndefined();
  });

  /** What Hevalo asks for in a garden, as the app is told. */
  const asking = async (who: Learner) => ((await garden(who)) as unknown as { asking: { waiting: Array<{ n: number; wants: string[]; given: string[] }>; stones: number; making: object; goods: object } }).asking;
  const setAsking = (who: Learner, kept: object) => pool.query(`UPDATE gardens SET asking = $2::jsonb WHERE user_id = $1`, [who.id, JSON.stringify(kept)]);
  const hand = (who: Learner, ask: number, want: string) => call(who, 'POST', '/me/garden/give', { ask, want });

  it('has Hevalo ask with the day’s first lesson, and pays once for what he is handed, which stays in the garden', async () => {
    const ado = await learner('asks');
    expect((await asking(ado)).waiting).toEqual([]);
    await playLesson(ado, lessons[0]!);
    // the tomatoes stand nearest to ripe, so they are what a new garden can answer with
    const ask = { n: 1, wants: ['tomatoes'], given: [] };
    expect(await asking(ado)).toEqual({ waiting: [ask], stones: 0, making: {}, goods: {} });
    await playLesson(ado, lessons[1]!);
    expect((await asking(ado)).waiting).toEqual([ask]);
    const early = await hand(ado, 1, 'tomatoes');
    expect([early.statusCode, early.json().code]).toEqual([409, 'GARDEN_NOT_READY']);
    await setGarden(ado, { water: 5 });
    await call(ado, 'POST', '/me/garden/water', {});
    const had = await gems(ado);
    const got = await hand(ado, 1, 'tomatoes');
    expect(got.statusCode, got.body).toBe(200);
    expect(got.json()).toMatchObject({ gewher: ASK_GEWHER, gave: { ask: 1, want: 'tomatoes', done: true, build: 'oven', stands: false }, garden: { gewher: had + ASK_GEWHER, asking: { waiting: [], stones: 1 } } });
    expect(got.json().garden.things.some((t: Thing) => t.kind === 'tomatoes' && t.u !== null)).toBe(true);
    // the same request tried again, and one for another ask
    const again = await hand(ado, 1, 'tomatoes');
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json().gave).toBeUndefined();
    expect(await gems(ado)).toBe(had + ASK_GEWHER);
    for (const [n, want] of [[2, 'tomatoes'], [2, 'nothing']] as const) {
      const wrong = await hand(ado, n, want);
      expect([wrong.statusCode, wrong.json().code]).toEqual([404, 'GARDEN_ASK_NOT_FOUND']);
    }
    expect((await learnOn(ado, 1)).woke).toBe(true);
    expect((await asking(ado)).waiting.map((a) => a.n)).toEqual([2]);
  });

  it('hands a two-part ask over one by one, and swaps what it still wants', async () => {
    const bero = await learner('swap');
    await garden(bero);
    await pool.query(`INSERT INTO garden_things (user_id, kind, u, v, growth, source) VALUES ($1, 'tulips', 2, 2, 1000, 'bought'), ($1, 'roses', 2, 3, 1000, 'bought'), ($1, 'poppies', 2, 4, 1000, 'bought')`, [bero.id]);
    await setAsking(bero, { asked: 11, waiting: [{ n: 11, wants: ['tulips', 'roses'], given: [] }], lately: ['tulips', 'roses'], stones: 3, making: {}, goods: {} });
    const half = await hand(bero, 11, 'tulips');
    expect(half.json()).toMatchObject({ gewher: 0, gave: { done: false, build: null }, garden: { asking: { stones: 3, waiting: [{ given: ['tulips'] }] } } });
    const other = await call(bero, 'POST', '/me/garden/ask/swap', { ask: 11 });
    expect(other.statusCode, other.body).toBe(200);
    expect(other.json().garden.asking.waiting).toEqual([{ n: 11, wants: ['tulips', 'poppies'], given: ['tulips'] }]);
    expect((await hand(bero, 11, 'poppies')).json()).toMatchObject({ gewher: ASK_GEWHER, gave: { done: true }, garden: { asking: { stones: 4, waiting: [] } } });
    expect((await call(bero, 'POST', '/me/garden/ask/swap', { ask: 11 })).json().code).toBe('GARDEN_ASK_NOT_FOUND');
    // a garden with one thing to ask for has nothing else
    const cano = await learner('only');
    await playLesson(cano, lessons[0]!);
    const only = await call(cano, 'POST', '/me/garden/ask/swap', { ask: 1 });
    expect([only.statusCode, only.json().code]).toEqual([409, 'GARDEN_NOTHING_ELSE']);
  });

  it('bakes with the next finished lesson, the day’s second one too, and shows friends what stands', async () => {
    const dara = await learner('oven');
    await playLesson(dara, lessons[0]!);
    const unbuilt = await call(dara, 'POST', '/me/garden/make', { place: 'oven' });
    expect([unbuilt.statusCode, unbuilt.json().code]).toEqual([409, 'GARDEN_NOT_BUILT']);
    await setAsking(dara, { asked: 9, waiting: [{ n: 9, wants: ['bread'], given: [] }], lately: ['bread'], stones: BUILD_STONES.oven, making: {}, goods: {} });
    expect((await hand(dara, 9, 'bread')).json().code).toBe('GARDEN_NOT_READY');
    const lit = await call(dara, 'POST', '/me/garden/make', { place: 'oven' });
    expect(lit.statusCode, lit.body).toBe(200);
    expect(lit.json().garden.asking).toMatchObject({ making: { oven: 'bread' }, goods: {} });
    // lit already: the answer of a request tried again
    expect((await call(dara, 'POST', '/me/garden/make', { place: 'oven' })).json().garden.asking).toEqual(lit.json().garden.asking);
    // opening the garden bakes nothing
    expect(await asking(dara)).toMatchObject({ making: { oven: 'bread' } });
    expect((await playLesson(dara, lessons[1]!)).garden).toEqual({ woke: false, keepsakes: [], made: ['bread'] });
    expect(await asking(dara)).toMatchObject({ making: {}, goods: { bread: 1 } });
    expect((await hand(dara, 9, 'bread')).json()).toMatchObject({ gave: { done: true, build: 'mill' }, garden: { asking: { stones: BUILD_STONES.oven + 1, goods: {} } } });
    const service = new GardenService(pool, wallet);
    expect(await service.glimpse(dara.id)).toMatchObject({ stones: BUILD_STONES.oven + 1 });
    await setAsking(dara, { asked: 9, stones: BUILD_STONES.oven, goods: { bread: GOODS_MOST } });
    const full = await call(dara, 'POST', '/me/garden/make', { place: 'oven' });
    expect([full.statusCode, full.json().code]).toEqual([409, 'GARDEN_SHELF_FULL']);
    expect((await call(dara, 'POST', '/me/garden/make', { place: 'tower' })).statusCode).toBe(400);
    expect(await new GdprService(pool).buildExport(dara.id)).toMatchObject({ garden: { asking: { stones: BUILD_STONES.oven } } });
  });

  it('loads the village’s cart, which a lesson brings back with a present, and sends a keepsake with the fifth', async () => {
    const evin = await learner('cart');
    await playLesson(evin, lessons[0]!);
    const cart = async (path: 'load' | 'unpack', n: number) => call(evin, 'POST', `/me/garden/cart/${path}`, { cart: n });
    const cartNow = async () => ((await asking(evin)) as unknown as { cart: GardenCart }).cart;
    expect((await cart('load', 1)).json().code).toBe('GARDEN_CART_NOT_HERE');
    await pool.query(`INSERT INTO garden_things (user_id, kind, u, v, growth, source) VALUES ($1, 'poppies', 2, 4, 1000, 'bought')`, [evin.id]);
    await pool.query(`UPDATE garden_things SET growth = 1000 WHERE user_id = $1 AND kind <> 'well'`, [evin.id]);
    // the oven stands, and the next lesson brings the cart for the first time
    await setAsking(evin, { asked: 9, waiting: [], lately: [], stones: BUILD_STONES.oven, making: {}, goods: {} });
    await playLesson(evin, lessons[1]!);
    const came = await cartNow();
    expect(came).toMatchObject({ n: 1, at: 'here', loaded: [] });
    expect(came.wants).toHaveLength(2);
    expect(came.wants[1]).toBe('bread');
    const [plant] = came.wants;

    const some = await cart('load', 1);
    expect(some.statusCode, some.body).toBe(200);
    expect(some.json()).toMatchObject({ gewher: 0, garden: { asking: { cart: { at: 'here', loaded: [plant] } } } });
    expect(some.json().garden.things.some((t: Thing) => t.kind === plant && t.u !== null)).toBe(true);
    expect([(await cart('load', 1)).statusCode, (await cart('load', 2)).statusCode, (await cart('unpack', 1)).statusCode]).toEqual([409, 404, 404]);
    await pool.query(`UPDATE gardens SET asking = jsonb_set(asking, '{goods}', '{"bread": 2}') WHERE user_id = $1`, [evin.id]);
    const full = await cart('load', 1);
    expect(full.json()).toMatchObject({ garden: { asking: { goods: { bread: 1 }, cart: { at: 'away' } } } });
    // tried again, it is on its way and nothing more is used up
    const again = await cart('load', 1);
    expect([again.statusCode, again.json().garden.asking.goods]).toEqual([200, { bread: 1 }]);

    await learnOn(evin, 1);
    expect(await cartNow()).toMatchObject({ n: 1, at: 'back' });
    const had = await gems(evin);
    expect((await cart('unpack', 1)).json()).toMatchObject({ gewher: CART_GEWHER, arrived: [], garden: { gewher: had + CART_GEWHER, asking: { cart: { n: 2, at: 'here', loaded: [] } } } });
    expect((await cart('unpack', 1)).json()).toMatchObject({ gewher: 0, garden: { gewher: had + CART_GEWHER, asking: { cart: { n: 2 } } } });

    await pool.query(`UPDATE gardens SET asking = jsonb_set(asking, '{cart}', '{"n": 5, "at": "back", "wants": ["bread"], "loaded": ["bread"]}') WHERE user_id = $1`, [evin.id]);
    const fifth = await cart('unpack', 5);
    expect(fifth.json().arrived).toHaveLength(1);
    expect(fifth.json().garden.things.find((t: Thing) => t.id === fifth.json().arrived[0])).toMatchObject({ kind: 'mesk' });
    expect((await garden(evin)).things.filter((t) => t.kind === 'mesk')).toHaveLength(1);
  });

  const visitors = async (who: Learner) => ((await garden(who)) as unknown as { visitors: string[] }).visitors;
  const plant = (who: Learner, kind: string, u: number, v: number, growth: number) =>
    pool.query(`INSERT INTO garden_things (user_id, kind, u, v, growth, source) VALUES ($1, $2, $3, $4, $5, 'bought')`, [who.id, kind, u, v, growth]);

  it('brings the animal that finds what it likes with a finished lesson, one with each, from the fourth learning day', async () => {
    const lale = await learner('animals');
    await learnOn(lale, 0);
    await plant(lale, 'poppies', 2, 2, 60);
    // Two more days of learning: in bloom, and still too early in the first week.
    expect(await learnOn(lale, 1)).not.toHaveProperty('came');
    expect(await learnOn(lale, 2)).not.toHaveProperty('came');
    expect(await learnOn(lale, 3)).toMatchObject({ woke: true, days: 4 });
    expect(await visitors(lale)).toEqual([]);
    // The day’s second lesson brings one too; the butterflies come for any flower, the hare for these.
    expect(await learnOn(lale, 3)).toEqual({ woke: false, keepsakes: festive(later(3)), came: 'butterflies' });
    expect(await learnOn(lale, 4)).toMatchObject({ woke: true, came: 'hare' });
    expect(await learnOn(lale, 5)).not.toHaveProperty('came');
    expect(await visitors(lale)).toEqual(['butterflies', 'hare']);
    // What stands in the shed or has not grown brings nobody, and nobody leaves with what they came for.
    await pool.query(`UPDATE garden_things SET u = NULL, v = NULL WHERE user_id = $1 AND kind = 'poppies'`, [lale.id]);
    await plant(lale, 'cabbage', 4, 4, 0);
    expect(await learnOn(lale, 6)).not.toHaveProperty('came');
    await pool.query(`UPDATE garden_things SET growth = 60 WHERE user_id = $1 AND kind = 'cabbage'`, [lale.id]);
    expect(await learnOn(lale, 7)).toMatchObject({ came: 'tortoise' });
    expect(await visitors(lale)).toEqual(['butterflies', 'hare', 'tortoise']);
    expect(await new GardenService(pool, wallet).glimpse(lale.id)).toMatchObject({ visitors: ['butterflies', 'hare', 'tortoise'] });
    expect(await new GdprService(pool).buildExport(lale.id)).toMatchObject({ garden: { animals: ['butterflies', 'hare', 'tortoise'], visitors: [] } });
  });

  it('lets an animal that came ask for what it likes itself', async () => {
    const miro = await learner('asker');
    await learnOn(miro, 0);
    await plant(miro, 'cabbage', 2, 2, 60);
    await setAsking(miro, { asked: 5 });
    await pool.query(`UPDATE gardens SET visitors = '["tortoise"]' WHERE user_id = $1`, [miro.id]);
    await learnOn(miro, 1);
    const ask = { n: 6, wants: ['cabbage'], given: [], who: 'tortoise' };
    expect((await asking(miro)).waiting).toEqual([ask]);
    const gave = await hand(miro, 6, 'cabbage');
    expect(gave.json()).toMatchObject({ gewher: ASK_GEWHER, gave: { ask: 6, done: true, build: 'oven' } });
  });

  it('keeps the animals a garden had from before they came for a reason, and writes them down with its next lesson', async () => {
    const zozan = await learner('from_before');
    await learnOn(zozan, 0);
    await plant(zozan, 'kaj', 2, 2, 200);
    await plant(zozan, 'roses', 2, 3, 60);
    await pool.query(`UPDATE garden_things SET growth = 200 WHERE user_id = $1`, [zozan.id]);
    await pool.query(`UPDATE gardens SET visitors = NULL WHERE user_id = $1`, [zozan.id]);
    expect(await visitors(zozan)).toEqual(['butterflies']);
    expect(await new GardenService(pool, wallet).glimpse(zozan.id)).toMatchObject({ visitors: ['butterflies'] });
    await learnOn(zozan, 1);
    const kept = await pool.query<{ visitors: string[] }>(`SELECT visitors FROM gardens WHERE user_id = $1`, [zozan.id]);
    expect(kept.rows[0]!.visitors).toEqual(['butterflies']);
  });

  it('has the pigeon bring a postcard from the ninth learning day, one at a time, which the album keeps once opened', async () => {
    const berf = await learner('postcard');
    const learned = (days: number) =>
      pool.query(`INSERT INTO user_streaks (user_id, days_learned) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET days_learned = $2`, [berf.id, days]);
    const cards = async () => ((await garden(berf)) as unknown as { cards: unknown }).cards;
    await pool.query(`UPDATE users SET timezone = 'UTC' WHERE id = $1`, [berf.id]);
    await learned(8);
    expect(await learnAt(berf, new Date('2027-01-08T12:00:00Z'))).not.toHaveProperty('card');
    expect(await cards()).toEqual({ kept: [], waiting: null });
    expect((await call(berf, 'POST', '/me/garden/card', { card: 'oven' })).json()).toMatchObject({ code: 'GARDEN_NO_CARD' });
    await learned(9);
    expect(await learnAt(berf, new Date('2027-01-09T12:00:00Z'))).toMatchObject({ card: 'oven' });
    // The day’s next lesson, and one long after, bring no other while it waits.
    expect(await learnAt(berf, new Date('2027-01-09T13:00:00Z'))).not.toHaveProperty('card');
    await learned(30);
    expect(await learnAt(berf, new Date('2027-02-20T12:00:00Z'))).not.toHaveProperty('card');
    expect(await cards()).toEqual({ kept: [], waiting: 'oven' });

    expect((await call(berf, 'POST', '/me/garden/card', { card: 'partridge' })).statusCode).toBe(409);
    expect((await call(berf, 'POST', '/me/garden/card', { card: 'comet' })).statusCode).toBe(400);
    const gardens = new GardenService(pool, wallet);
    const kept = { kept: [{ card: 'oven', on: '2027-02-21' }], waiting: null };
    expect((await gardens.openCard(berf.id, 'oven', new Date('2027-02-21T12:00:00Z'))).garden.cards).toEqual(kept);
    // Asked again after a lost answer, it stays as it was.
    expect((await gardens.openCard(berf.id, 'oven', new Date('2027-02-22T12:00:00Z'))).garden.cards).toEqual(kept);
    expect(await learnAt(berf, new Date('2027-02-23T12:00:00Z'))).toMatchObject({ card: 'narcissus' });
    expect(await new GdprService(pool).buildExport(berf.id)).toMatchObject({ garden: { postcards: { ...kept, waiting: 'narcissus', brought: 30 } } });
  });

  it('fetches the well’s water, then lets it rest, and fetches it once for one request', async () => {
    const ola = await learner('fetch');
    await garden(ola);
    const one = WELL_LOOKS[0]!;
    const requestId = randomUUID();
    const got = await fetchWell(ola, requestId);
    expect(got.statusCode, got.body).toBe(200);
    expect(got.json()).toMatchObject({ water: one.drops, garden: { water: one.drops } });
    const after = got.json().garden;
    expect(after.well).toMatchObject({ readyIn: expect.any(Number) });
    expect(after.well.readyIn).toBeGreaterThan((one.rest - 1) * 60_000);
    expect(after.things.find((t: Thing) => t.kind === 'well')).toMatchObject({ ready: false });
    // the same request tried again answers the garden as it is and fetches nothing more
    const again = await fetchWell(ola, requestId);
    expect(again.statusCode, again.body).toBe(200);
    expect(again.json()).toMatchObject({ water: 0, garden: { water: one.drops } });
    // a new fetch while it rests is refused, and nothing is taken
    const resting = await fetchWell(ola);
    expect(resting.statusCode).toBe(409);
    expect(resting.json().code).toBe('GARDEN_WELL_RESTING');
    // once its rest is over it is full again
    await fetchedAgo(ola, one.rest);
    expect((await garden(ola)).well).toMatchObject({ readyIn: 0 });
    expect((await fetchWell(ola)).json()).toMatchObject({ water: one.drops, garden: { water: 2 * one.drops } });
    // a store that holds all it can takes nothing more
    await setGarden(ola, { water: GARDEN_WATER_MOST });
    await fetchedAgo(ola, one.rest);
    const full = await fetchWell(ola);
    expect(full.statusCode).toBe(409);
    expect(full.json().code).toBe('GARDEN_WATER_FULL');
  });

  it('pours its water over what grows, and says so when there is none', async () => {
    const cai = await learner('water');
    await garden(cai);
    await fetchWell(cai);
    const poured = await call(cai, 'POST', '/me/garden/water', {});
    expect(poured.statusCode, poured.body).toBe(200);
    expect(poured.json()).toMatchObject({ poured: WELL_LOOKS[0]!.drops });
    expect(poured.json().garden.water).toBe(0);
    // the first water ripens the tomato patch, and picking it pays its first day's gems
    const patch = poured.json().garden.things.find((t: Thing) => t.kind === GARDEN_FIRST_PATCH.kind);
    expect(patch).toMatchObject({ ready: true, pays: GARDEN_KINDS.tomatoes.yields });
    const picked = await call(cai, 'POST', '/me/garden/harvest', { id: patch.id });
    expect(picked.statusCode, picked.body).toBe(200);
    expect(await gems(cai)).toBe(GARDEN_KINDS.tomatoes.yields);
    const dry = await call(cai, 'POST', '/me/garden/water', {});
    expect(dry.statusCode).toBe(409);
    expect(dry.json().code).toBe('GARDEN_NO_WATER');
  });

  it('buys with gems, sets what was bought down on the next free square, and buys once for one request', async () => {
    const dia = await learner('buy');
    await garden(dia);
    const short = await call(dia, 'POST', '/me/garden/buy', { kind: 'daisies' });
    expect(short.statusCode).toBe(402);
    await give(dia, 100);
    const requestId = '6f1f7a52-0d7e-4a3b-9b8b-6a0f1c1f6e21';
    const bought = await call(dia, 'POST', '/me/garden/buy', { kind: 'daisies', requestId });
    expect(bought.statusCode, bought.body).toBe(200);
    const placed = bought.json().placed as string;
    expect(bought.json().garden.things.find((t: Thing) => t.id === placed)).toMatchObject({ kind: 'daisies', u: 4, v: 4 });
    expect(await gems(dia)).toBe(100 - GARDEN_KINDS.daisies.price);
    const again = await call(dia, 'POST', '/me/garden/buy', { kind: 'daisies', requestId });
    expect(again.statusCode).toBe(200);
    expect(again.json().garden.things).toHaveLength(4);
    expect(await gems(dia)).toBe(100 - GARDEN_KINDS.daisies.price);
    const ledger = await pool.query(`SELECT amount, reason, ref_id FROM wallet_ledger WHERE user_id = $1 AND currency = 'gewher' AND amount < 0`, [dia.id]);
    expect(ledger.rows).toEqual([{ amount: -GARDEN_KINDS.daisies.price, reason: GARDEN_BUY_REASON, ref_id: 'daisies' }]);
    // a keepsake is never sold, and a kind that does not exist is not found
    expect((await call(dia, 'POST', '/me/garden/buy', { kind: 'flag' })).json().code).toBe('GARDEN_NOT_SOLD');
    expect((await call(dia, 'POST', '/me/garden/buy', { kind: 'cactus' })).statusCode).toBe(404);
    // a row of one flower may stand, but two of a crop is the most, and nothing is taken for the one refused
    await give(dia, 2 * GARDEN_KINDS.daisies.price + 3 * GARDEN_KINDS.pumpkin.price);
    for (const kind of ['daisies', 'daisies', 'pumpkin', 'pumpkin']) expect((await call(dia, 'POST', '/me/garden/buy', { kind })).statusCode, kind).toBe(200);
    const left = await gems(dia);
    const third = await call(dia, 'POST', '/me/garden/buy', { kind: 'pumpkin' });
    expect(third.statusCode).toBe(409);
    expect(third.json().code).toBe('GARDEN_ENOUGH');
    expect(await gems(dia)).toBe(left);
    expect(await wallet.verifyConsistency(dia.id, 'gewher')).toBe(true);
  });

  it('buys a rare tree with Zêr, on the square asked for', async () => {
    const eli = await learner('rare');
    await garden(eli);
    await give(eli, GARDEN_KINDS.sev.price, 'zer');
    const bought = await call(eli, 'POST', '/me/garden/buy', { kind: 'sev', u: 2, v: 3 });
    expect(bought.statusCode, bought.body).toBe(200);
    expect(bought.json().garden.things.find((t: Thing) => t.kind === 'sev')).toMatchObject({ u: 2, v: 3 });
    expect((await wallet.balances(eli.id)).zer).toBe(0);
  });

  it('sells a decoration and a change of tiles for a twentieth as many Zêr instead of gems, and what gathers gems for gems alone', async () => {
    const ivo = await learner('zerdeco');
    await garden(ivo);
    await give(ivo, 100, 'zer');
    const bench = await call(ivo, 'POST', '/me/garden/buy', { kind: 'bench', pay: 'zer' });
    expect(bench.statusCode, bench.body).toBe(200);
    expect(bench.json().garden.things.some((t: Thing) => t.kind === 'bench')).toBe(true);
    expect(await wallet.balances(ivo.id)).toMatchObject({ zer: 100 - zerPriceOf('bench')!, gewher: 0 });
    // a pumpkin gathers gems, so it is never sold for Zêr
    const pumpkin = await call(ivo, 'POST', '/me/garden/buy', { kind: 'pumpkin', pay: 'zer' });
    expect([pumpkin.statusCode, pumpkin.json().code]).toEqual([409, 'GARDEN_GEMS_ONLY']);
    // ten gravel tiles are 50 gems, or 5 Zêr
    const path = [2, 3, 4].map((u) => ({ u, v: 2, kind: 'gravel' }));
    const tiled = await call(ivo, 'POST', '/me/garden/tiles', { requestId: randomUUID(), lay: path, pay: 'zer' });
    expect(tiled.statusCode, tiled.body).toBe(200);
    expect((await wallet.balances(ivo.id)).zer).toBe(100 - zerPriceOf('bench')! - zerForGems(3 * GARDEN_TILE_PRICES.gravel));
    expect(await wallet.verifyConsistency(ivo.id, 'zer')).toBe(true);
  });

  it('keeps a picked crop in its bed, gathering again on the learner’s next day of learning, and only one day for days away', async () => {
    const fen = await learner('pick');
    await garden(fen);
    await give(fen, GARDEN_KINDS.pumpkin.price);
    const placed = (await call(fen, 'POST', '/me/garden/buy', { kind: 'pumpkin' })).json().placed as string;
    const early = await call(fen, 'POST', '/me/garden/harvest', { id: placed });
    expect(early.json().code).toBe('GARDEN_NOT_READY');
    await setGarden(fen, { water: 100 });
    await call(fen, 'POST', '/me/garden/water', { id: placed });
    const day = GARDEN_KINDS.pumpkin.yields;
    expect((await garden(fen)).things.find((t) => t.id === placed)).toMatchObject({ ready: true, pays: day, perDay: day });
    const picked = await call(fen, 'POST', '/me/garden/harvest', { id: placed });
    expect(picked.statusCode, picked.body).toBe(200);
    expect(picked.json().gewher).toBe(day);
    expect(picked.json().garden.things.find((t: Thing) => t.id === placed)).toMatchObject({ ready: false, pays: 0, stage: 2 });
    // the same day gathers nothing more
    expect((await call(fen, 'POST', '/me/garden/harvest', { id: placed })).json().code).toBe('GARDEN_NOT_READY');
    // coming by the next day gathers nothing; that day's first lesson gathers its gems
    const gardens = new GardenService(pool, wallet);
    const visit = await gardens.mine(fen.id, later(1));
    expect(visit.garden.woke).toBe(false);
    expect(visit.garden.things.find((t) => t.id === placed)).toMatchObject({ ready: false, pays: 0 });
    await learnOn(fen, 1);
    const next = await gardens.mine(fen.id, later(1));
    expect(next.garden.woke).toBe(true);
    expect(next.garden.things.find((t) => t.id === placed)).toMatchObject({ ready: true, pays: day });
    expect((await gardens.harvest(fen.id, placed, later(1))).gewher).toBe(day);
    // a second lesson that day gathers nothing more
    await learnOn(fen, 1);
    expect((await gardens.mine(fen.id, later(1))).garden.things.find((t) => t.id === placed)).toMatchObject({ ready: false, pays: 0 });
    // a learner away for days finds one day's gathering, not one for each day away
    await learnOn(fen, 10);
    expect((await gardens.mine(fen.id, later(10))).garden.things.find((t) => t.id === placed)).toMatchObject({ pays: day });
    expect((await gardens.harvest(fen.id, placed, later(10))).gewher).toBe(day);
    expect(await gems(fen)).toBe(3 * day);
    expect(await wallet.verifyConsistency(fen.id, 'gewher')).toBe(true);
  });

  it('wakes with the day’s first lesson and never with a visit, so the garden pays for learning', async () => {
    const hal = await learner('lessonday');
    expect((await garden(hal)).woke).toBe(false);
    await pool.query(`UPDATE garden_things SET growth = $2 WHERE user_id = $1 AND kind = $3`, [hal.id, GARDEN_KINDS.tomatoes.drops * 2, 'tomatoes']);
    const patchOf = async () => (await garden(hal)).things.find((t) => t.kind === 'tomatoes')!;
    expect(await patchOf()).toMatchObject({ ready: false, pays: 0 });
    await playLesson(hal, lessons[1]!);
    expect((await garden(hal)).woke).toBe(true);
    expect(await patchOf()).toMatchObject({ ready: true, pays: GARDEN_KINDS.tomatoes.yields });
  });

  it('greets a learner back after a week without fetching with a shower of rain, once for each time away, and none after a shorter break', async () => {
    const ivo = await learner('rain');
    await garden(ivo);
    await fetchWell(ivo);
    const drops = WELL_LOOKS[0]!.drops;
    const gardens = new GardenService(pool, wallet);
    const short = GARDEN_RAIN_AFTER_DAYS - 1;
    expect((await gardens.mine(ivo.id, later(short))).garden).toMatchObject({ rain: 0, water: drops });
    // a lesson brings none: the rain greets the garden opened
    expect(await learnOn(ivo, GARDEN_RAIN_AFTER_DAYS)).toEqual({ woke: true, keepsakes: festive(later(GARDEN_RAIN_AFTER_DAYS)), days: 1 });
    const back = await gardens.mine(ivo.id, later(GARDEN_RAIN_AFTER_DAYS));
    expect(back.garden).toMatchObject({ rain: GARDEN_RAIN, water: drops + GARDEN_RAIN });
    // the garden shows that day's rain all day, and brings no more
    expect((await gardens.mine(ivo.id, later(GARDEN_RAIN_AFTER_DAYS))).garden).toMatchObject({ rain: GARDEN_RAIN, water: drops + GARDEN_RAIN });
    // nor the next day, though the well has still not been fetched
    expect((await gardens.mine(ivo.id, later(GARDEN_RAIN_AFTER_DAYS + 1))).garden).toMatchObject({ rain: 0, water: drops + GARDEN_RAIN });
    // the rain is water only: it never counts toward opening land
    expect((await garden(ivo)).poured).toBe(0);
  });

  it('picks a grown tree’s crop for gems on a few crops a day, and a member’s Zêr on fewer', async () => {
    const gil = await learner('tree');
    await pool.query(`UPDATE users SET premium_until = '2030-01-01T00:00:00Z' WHERE id = $1`, [gil.id]);
    const oak = (await garden(gil)).things[0]!;
    const grow = (n: number) => pool.query(`UPDATE garden_things SET growth = $2 WHERE id = $1`, [oak.id, (TREE_GROWN_DROPS + 20 * n) * 2]);
    const crop = async (n: number) => {
      await grow(n);
      const picked = await call(gil, 'POST', '/me/garden/harvest', { id: oak.id });
      expect(picked.statusCode, picked.body).toBe(200);
      return picked.json();
    };
    const gem = cropGewherOf('beru');
    expect(await crop(1)).toMatchObject({ gewher: gem, zer: TREE_HARVEST_ZER, cropLater: false });
    expect((await call(gil, 'POST', '/me/garden/harvest', { id: oak.id })).json().code).toBe('GARDEN_NOT_READY');
    for (let n = 2; n <= TREE_GEM_CROPS_A_DAY; n++) {
      expect(await crop(n)).toMatchObject({ gewher: gem, zer: n <= TREE_ZER_CROPS_A_DAY ? TREE_HARVEST_ZER : 0, cropLater: false });
    }
    // however fast its water is fetched, a crop past the day's few pays no gems, and says they come again tomorrow
    expect(await crop(TREE_GEM_CROPS_A_DAY + 1)).toMatchObject({ gewher: 0, zer: 0, cropLater: true });
    expect(await gems(gil)).toBe(gem * TREE_GEM_CROPS_A_DAY);
    // nor does the next crop promise gems it will not pay today
    await grow(TREE_GEM_CROPS_A_DAY + 2);
    expect((await garden(gil)).things.find((t) => t.id === oak.id)).toMatchObject({ ready: true, pays: 0 });
  });

  it('pays a learner who is not a member a tree crop’s gems, and no Zêr', async () => {
    const ned = await learner('crop');
    const oak = (await garden(ned)).things[0]!;
    await pool.query(`UPDATE garden_things SET growth = $2 WHERE id = $1`, [oak.id, (TREE_GROWN_DROPS + 20) * 2]);
    expect((await garden(ned)).things.find((t) => t.id === oak.id)).toMatchObject({ ready: true, pays: cropGewherOf('beru') });
    const picked = await call(ned, 'POST', '/me/garden/harvest', { id: oak.id });
    expect(picked.json()).toMatchObject({ gewher: cropGewherOf('beru'), zer: 0, cropLater: false });
    expect(await gems(ned)).toBe(cropGewherOf('beru'));
    expect(await wallet.verifyConsistency(ned.id, 'gewher')).toBe(true);
  });

  it('picks everything ready with one request, pays it as one by one would, and has nothing left for a second', async () => {
    const oya = await learner('pickall');
    await pool.query(`UPDATE users SET premium_until = '2030-01-01T00:00:00Z' WHERE id = $1`, [oya.id]);
    await garden(oya);
    await give(oya, GARDEN_KINDS.tu.price + GARDEN_KINDS.beehive.price);
    const tu = (await call(oya, 'POST', '/me/garden/buy', { kind: 'tu' })).json().placed as string;
    const hive = (await call(oya, 'POST', '/me/garden/buy', { kind: 'beehive' })).json().placed as string;
    expect((await call(oya, 'POST', '/me/garden/harvest')).json().code).toBe('GARDEN_NOT_READY');
    await pool.query(`UPDATE garden_things SET growth = $2, held = $3 WHERE id = $1`, [tu, (TREE_GROWN_DROPS + 20) * 2, GARDEN_KINDS.tu.yields]);
    await pool.query(`UPDATE garden_things SET held = $2 WHERE id = $1`, [hive, GARDEN_KINDS.beehive.yields]);
    const all = await call(oya, 'POST', '/me/garden/harvest', {});
    expect(all.statusCode, all.body).toBe(200);
    const fruit = GARDEN_KINDS.tu.yields + cropGewherOf('tu');
    expect(all.json()).toMatchObject({ gewher: fruit + GARDEN_KINDS.beehive.yields, zer: TREE_HARVEST_ZER, cropLater: false });
    expect(all.json().picked).toEqual([
      expect.objectContaining({ id: tu, gewher: fruit, zer: TREE_HARVEST_ZER }),
      { id: hive, gewher: GARDEN_KINDS.beehive.yields, zer: 0, gift: null },
    ]);
    expect(all.json().garden.things.some((t: Thing) => t.ready && t.kind !== 'well')).toBe(false);
    expect(await gems(oya)).toBe(fruit + GARDEN_KINDS.beehive.yields);
    expect((await call(oya, 'POST', '/me/garden/harvest', {})).json().code).toBe('GARDEN_NOT_READY');
    expect(await wallet.verifyConsistency(oya.id, 'gewher')).toBe(true);
    expect(await wallet.verifyConsistency(oya.id, 'zer')).toBe(true);
  });

  it('pays a fruit tree’s gems on every day they are picked, though its crop count stays the same', async () => {
    const fay = await learner('fruit');
    await garden(fay);
    await give(fay, GARDEN_KINDS.tu.price);
    const tu = (await call(fay, 'POST', '/me/garden/buy', { kind: 'tu' })).json().placed as string;
    await pool.query(`UPDATE garden_things SET growth = $2 WHERE id = $1`, [tu, TREE_GROWN_DROPS * 2]);
    const gardens = new GardenService(pool, wallet);
    const day = GARDEN_KINDS.tu.yields;
    await learnOn(fay, 1);
    expect((await gardens.harvest(fay.id, tu, later(1))).gewher).toBe(day);
    await learnOn(fay, 2);
    expect((await gardens.harvest(fay.id, tu, later(2))).gewher).toBe(day);
    expect(await gems(fay)).toBe(2 * day);
    expect(await wallet.verifyConsistency(fay.id, 'gewher')).toBe(true);
  });

  it('moves things onto free squares, to the shed and back, never onto a taken square or closed land', async () => {
    const hal = await learner('move');
    await garden(hal);
    await give(hal, GARDEN_KINDS.poppies.price);
    const poppies = (await call(hal, 'POST', '/me/garden/buy', { kind: 'poppies' })).json().placed as string;
    const oak = (await garden(hal)).things.find((t) => t.kind === 'beru')!;
    const taken = await call(hal, 'POST', '/me/garden/move', { id: poppies, u: oak.u, v: oak.v });
    expect(taken.statusCode).toBe(409);
    expect(taken.json().code).toBe('GARDEN_TAKEN');
    const stored = await call(hal, 'POST', '/me/garden/move', { id: poppies, u: null, v: null });
    expect(stored.statusCode, stored.body).toBe(200);
    const moved = await call(hal, 'POST', '/me/garden/move', { id: oak.id, u: 4, v: 4 });
    expect(moved.statusCode, moved.body).toBe(200);
    const things = moved.json().garden.things as Thing[];
    expect(things.find((t) => t.id === oak.id)).toMatchObject({ u: 4, v: 4 });
    expect(things.find((t) => t.id === poppies)).toMatchObject({ u: null, v: null });
    const shed = await call(hal, 'POST', '/me/garden/move', { id: oak.id, u: null, v: null });
    expect(shed.json().garden.things.find((t: Thing) => t.id === oak.id)).toMatchObject({ u: null, v: null });
    const closed = await call(hal, 'POST', '/me/garden/move', { id: oak.id, u: 0, v: 0 });
    expect(closed.json().code).toBe('GARDEN_CLOSED');
    // the well moves, but never into the shed
    const well = (await garden(hal)).well!;
    expect((await call(hal, 'POST', '/me/garden/move', { id: well.id, u: 3, v: 3 })).statusCode).toBe(200);
    const stays = await call(hal, 'POST', '/me/garden/move', { id: well.id, u: null, v: null });
    expect(stays.statusCode).toBe(409);
    expect(stays.json().code).toBe('GARDEN_WELL_STAYS');
  });

  it('opens the next ring for its gems once enough water was poured', async () => {
    const ivo = await learner('land');
    await garden(ivo);
    await give(ivo, GARDEN_LEVELS[0]!.price);
    const locked = await call(ivo, 'POST', '/me/garden/open');
    expect(locked.json().code).toBe('GARDEN_LAND_LOCKED');
    await setGarden(ivo, { poured: GARDEN_LEVELS[0]!.poured });
    const opened = await call(ivo, 'POST', '/me/garden/open');
    expect(opened.statusCode, opened.body).toBe(200);
    expect(opened.json().garden).toMatchObject({ level: 2, gewher: 0, next: { to: 3 } });
  });

  it('sets down keepsakes once earned: a week of days learned and a hundred drops poured', async () => {
    const jo = await learner('keep');
    await garden(jo);
    await pool.query(
      `INSERT INTO user_streaks (user_id, current_streak, longest_streak, days_learned) VALUES ($1, 1, 3, 7)
       ON CONFLICT (user_id) DO UPDATE SET current_streak = 1, longest_streak = 3, days_learned = 7`,
      [jo.id],
    );
    await setGarden(jo, { poured: 100 });
    const res = await call(jo, 'GET', '/me/garden');
    expect(res.json().arrived).toHaveLength(2);
    const kinds = (res.json().garden.things as Thing[]).map((t) => t.kind).sort();
    expect(kinds).toEqual(['beru', 'flag', 'sunStone', GARDEN_FIRST_PATCH.kind, 'well']);
    expect((await call(jo, 'GET', '/me/garden')).json().arrived).toEqual([]);
  });

  it('brings the keepsake for water with the very pour that reaches it', async () => {
    const kaz = await learner('stone');
    await garden(kaz);
    await setGarden(kaz, { water: 4, poured: 98 });
    const poured = await call(kaz, 'POST', '/me/garden/water', {});
    expect(poured.statusCode, poured.body).toBe(200);
    const stone = poured.json().garden.things.find((t: Thing) => t.kind === 'sunStone');
    expect(poured.json().arrived).toEqual([stone.id]);
    expect((await garden(kaz)).things.filter((t) => t.kind === 'sunStone')).toHaveLength(1);
  });

  it('lights the Newroz fire in March and brings its fire bowl with a lesson then, never with a visit or on another day', async () => {
    const nu = await learner('newroz');
    await pool.query(`UPDATE users SET timezone = 'UTC' WHERE id = $1`, [nu.id]);
    await garden(nu);
    const gardens = new GardenService(pool, wallet);
    const eve = new Date('2027-03-13T12:00:00Z');
    const lit = new Date('2027-03-21T12:00:00Z');
    expect((await gardens.mine(nu.id, eve)).garden).toMatchObject({ today: '2027-03-13', festival: null });
    expect((await learnAt(nu, eve)).keepsakes).toEqual([]);
    // the fire burns for a visit, which brings nothing
    const seen = await gardens.mine(nu.id, lit);
    expect(seen.arrived).toEqual([]);
    expect(seen.garden).toMatchObject({ today: '2027-03-21', festival: { key: 'newroz', year: 2027, stage: 1 } });
    expect((await learnAt(nu, lit)).keepsakes).toEqual(['fireBowl']);
    expect((await garden(nu)).things.filter((t) => t.kind === 'fireBowl')).toHaveLength(1);
    // the count is kept a few minutes, so a new one shows this garden among the festival’s
    const glow = (await new GardenService(pool, wallet).mine(nu.id, new Date('2027-03-22T12:00:00Z'))).garden.festival;
    expect(glow).toMatchObject({ stage: 2 });
    expect(glow!.gardens).toBeGreaterThanOrEqual(1);
    // a keepsake comes once
    expect((await learnAt(nu, new Date('2027-03-23T12:00:00Z'))).keepsakes).toEqual([]);
  });

  it('sells Kawa’s anvil and the dahol from the first Newroz on, and refuses them before it', async () => {
    const ka = await learner('anvil');
    await pool.query(`UPDATE users SET timezone = 'UTC' WHERE id = $1`, [ka.id]);
    await garden(ka);
    const cost = NEWROZ_PIECES.reduce((sum, key) => sum + GARDEN_KINDS[key].price, 0);
    await give(ka, cost);
    const before = await gems(ka);
    const gardens = new GardenService(pool, wallet);
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(new Date('2027-03-13T12:00:00Z'));
      for (const key of NEWROZ_PIECES) await expect(gardens.buy(ka.id, key)).rejects.toMatchObject({ code: 'GARDEN_NOT_SOLD' });
      vi.setSystemTime(new Date('2027-03-14T12:00:00Z'));
      for (const key of NEWROZ_PIECES) expect((await gardens.buy(ka.id, key)).placed).toEqual(expect.any(String));
    } finally {
      vi.useRealTimers();
    }
    expect(await gems(ka)).toBe(before - cost);
  });

  it('shows on the owner’s profile with its floor, passing over a tile this server does not know', async () => {
    const kai = await learner('profile');
    await garden(kai);
    await pool.query(`INSERT INTO garden_tiles (user_id, u, v, kind) VALUES ($1, 3, 2, 'cobbles'), ($1, 2, 2, 'stardust')`, [kai.id]);
    const viewer = await learner('viewer');
    const res = await call(viewer, 'GET', `/users/${kai.id}`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().garden).toMatchObject({
      level: 1,
      things: [
        { kind: 'beru', u: GARDEN_MIDDLE, v: GARDEN_MIDDLE, stage: 0, ready: false, level: 1 },
        { kind: GARDEN_FIRST_PATCH.kind, u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v, ready: false, level: 1 },
        { kind: 'well', u: GARDEN_FIRST_WELL.u, v: GARDEN_FIRST_WELL.v, level: 1 },
      ],
      tiles: [{ u: 3, v: 2, kind: 'cobbles' }],
    });
    // the owner's own garden passes it over too
    expect((await garden(kai)).tiles).toEqual([{ u: 3, v: 2, kind: 'cobbles' }]);
  });

  it('makes a grown harvest thing finer for its gems, once for one request, and gathers more each day', async () => {
    const lia = await learner('raise');
    const patch = (await garden(lia)).things.find((t) => t.kind === GARDEN_FIRST_PATCH.kind)!;
    const raise = (id: string, requestId: string = randomUUID()) => call(lia, 'POST', '/me/garden/raise', { id, requestId });
    const day = GARDEN_KINDS.tomatoes.yields;
    const [first, second] = GARDEN_LOOK_PRICES;
    expect(patch).toMatchObject({ level: 1, reached: 1, perDay: day, raise: { gewher: first, to: 5, more: 4 } });
    // not before it has grown
    const growing = await raise(patch.id);
    expect(growing.statusCode).toBe(409);
    expect(growing.json().code).toBe('GARDEN_GROWING');
    await fetchWell(lia);
    await call(lia, 'POST', '/me/garden/water', {});
    const short = await raise(patch.id);
    expect(short.statusCode).toBe(402);
    expect(short.json().code).toBe('INSUFFICIENT_FUNDS');
    await give(lia, first);
    const requestId = randomUUID();
    const raised = await raise(patch.id, requestId);
    expect(raised.statusCode, raised.body).toBe(200);
    expect((raised.json().garden.things as Thing[]).find((t) => t.id === patch.id)).toMatchObject({ level: 5, perDay: day + 4, raise: { gewher: second, to: 9 } });
    expect(await gems(lia)).toBe(0);
    // a retry answers the garden as it is and pays nothing more
    await give(lia, second);
    const again = await raise(patch.id, requestId);
    expect(again.statusCode, again.body).toBe(200);
    expect((again.json().garden.things as Thing[]).find((t) => t.id === patch.id)).toMatchObject({ level: 5 });
    expect(await gems(lia)).toBe(second);
    const ledger = await pool.query(`SELECT amount, reason FROM wallet_ledger WHERE user_id = $1 AND currency = 'gewher' AND amount < 0`, [lia.id]);
    expect(ledger.rows).toEqual([{ amount: -first, reason: GARDEN_RAISE_REASON }]);
    // the next day of learning it gathers what its look gathers
    await learnOn(lia, 1);
    const next = await new GardenService(pool, wallet).mine(lia.id, later(1));
    expect(next.garden.things.find((t) => t.id === patch.id)).toMatchObject({ level: 5, pays: day + day + 4 });
    // a bench is made finer for its looks alone; a keepsake never, nor a thing at its finest, nor a thing that is not there
    await give(lia, GARDEN_KINDS.bench.price + first);
    const bench = (await call(lia, 'POST', '/me/garden/buy', { kind: 'bench' })).json().placed as string;
    const finer = await raise(bench);
    expect(finer.statusCode, finer.body).toBe(200);
    expect((finer.json().garden.things as Thing[]).find((t) => t.id === bench)).toMatchObject({ level: 5, perDay: 0, raise: { of: 'look', more: 0 } });
    const { rows: [flag] } = await pool.query(`INSERT INTO garden_things (user_id, kind, u, v, source) VALUES ($1, 'flag', 0, 6, 'keepsake') RETURNING id`, [lia.id]);
    const keepsake = await raise(flag.id);
    expect(keepsake.statusCode).toBe(409);
    expect(keepsake.json().code).toBe('GARDEN_KEEPSAKE');
    const top = topLevelOf('tomatoes');
    await pool.query(`UPDATE garden_things SET level = $2 WHERE id = $1`, [patch.id, top]);
    const finest = await raise(patch.id);
    expect(finest.statusCode).toBe(409);
    expect(finest.json().code).toBe('GARDEN_AT_TOP');
    expect((await garden(lia)).things.find((t) => t.id === patch.id)).toMatchObject({ level: top, perDay: day + 8, raise: null });
    expect((await raise(randomUUID())).json().code).toBe('GARDEN_NOT_FOUND');
    expect(await gems(lia)).toBe(second);
    expect(await wallet.verifyConsistency(lia.id, 'gewher')).toBe(true);
  });

  it('shows a thing in any look it has reached, keeps the choice, and shows a new look when one is bought', async () => {
    const lev = await learner('wear');
    const patch = (await garden(lev)).things.find((t) => t.kind === GARDEN_FIRST_PATCH.kind)!;
    const wear = (id: string, level: number) => call(lev, 'POST', '/me/garden/wear', { id, level });
    const seen = async () => (await garden(lev)).things.find((t) => t.id === patch.id)!;
    await pool.query(`UPDATE garden_things SET level = 9, growth = 999 WHERE id = $1`, [patch.id]);
    const worn = await wear(patch.id, 1);
    expect(worn.statusCode, worn.body).toBe(200);
    expect(await seen()).toMatchObject({ level: 1, reached: 9, perDay: GARDEN_KINDS.tomatoes.yields + 8 });
    const early = await wear(patch.id, 13);
    expect([early.statusCode, early.json().code]).toEqual([409, 'GARDEN_LOOK_NOT_REACHED']);
    expect((await wear(randomUUID(), 1)).json().code).toBe('GARDEN_NOT_FOUND');
    // moving it keeps the look it wears, and its finest is worn by asking for it
    await call(lev, 'POST', '/me/garden/move', { id: patch.id, u: null, v: null });
    expect(await seen()).toMatchObject({ level: 1, reached: 9 });
    await wear(patch.id, 9);
    expect(await seen()).toMatchObject({ level: 9, reached: 9 });
    await wear(patch.id, 5);
    await give(lev, GARDEN_LOOK_PRICES[2]);
    await call(lev, 'POST', '/me/garden/raise', { id: patch.id, requestId: randomUUID() });
    expect(await seen()).toMatchObject({ level: 13, reached: 13 });
  });

  it('makes the well finer for gems: more water a fetch and a shorter rest with each look', async () => {
    const wes = await learner('well');
    const well = (await garden(wes)).well!;
    const [one, two, three] = WELL_LOOKS;
    expect((await garden(wes)).things.find((t) => t.id === well.id)).toMatchObject({
      level: 1,
      stage: 2,
      pays: 0,
      fetch: { drops: one!.drops, rest: one!.rest },
      raise: { gewher: GARDEN_LOOK_PRICES[0], more: two!.drops - one!.drops, of: 'water', rest: two!.rest },
    });
    // the garden has its well and buys no other
    await give(wes, GARDEN_LOOK_PRICES[0] + GARDEN_LOOK_PRICES[1]);
    expect((await call(wes, 'POST', '/me/garden/buy', { kind: 'well' })).json().code).toBe('GARDEN_ENOUGH');
    for (const look of [two!, three!]) {
      const raised = await call(wes, 'POST', '/me/garden/raise', { id: well.id, requestId: randomUUID() });
      expect(raised.statusCode, raised.body).toBe(200);
      expect(raised.json().garden.well).toMatchObject({ drops: look.drops, rest: look.rest });
    }
    expect(await gems(wes)).toBe(0);
    const spent = await pool.query(`SELECT count(*)::int AS n FROM wallet_ledger WHERE user_id = $1 AND reason = $2`, [wes.id, GARDEN_RAISE_REASON]);
    expect(spent.rows[0].n).toBe(2);
    expect((await fetchWell(wes)).json().water).toBe(three!.drops);
    expect(await wallet.verifyConsistency(wes.id, 'gewher')).toBe(true);
  });

  it('gives a garden that somehow has no well a new one, so water can always be had', async () => {
    const yan = await learner('nowell');
    await garden(yan);
    await pool.query(`DELETE FROM garden_things WHERE user_id = $1 AND kind = 'well'`, [yan.id]);
    const g = await garden(yan);
    expect(g.well).not.toBeNull();
    expect(g.things.filter((t) => t.kind === 'well')).toEqual([expect.objectContaining({ u: GARDEN_FIRST_WELL.u, v: GARDEN_FIRST_WELL.v })]);
  });

  it('lays tiles bought with gems, keeps those taken up to lay again for nothing, and pays once for one request', async () => {
    const max = await learner('tiles');
    await garden(max);
    const tiles = (body: { lay?: Tile[]; lift?: Array<{ u: number; v: number }> }, requestId: string = randomUUID()) =>
      call(max, 'POST', '/me/garden/tiles', { requestId, ...body });
    const sorted = (list: Tile[]) => [...list].sort((a, b) => a.v - b.v || a.u - b.u);
    const { gravel, bricks } = GARDEN_TILE_PRICES;
    const path: Tile[] = [
      { u: 2, v: 3, kind: 'gravel' },
      { u: 3, v: 3, kind: 'gravel' },
    ];
    const short = await tiles({ lay: path });
    expect(short.statusCode).toBe(402);
    expect(short.json().code).toBe('INSUFFICIENT_FUNDS');
    await give(max, 2 * gravel + bricks);
    const requestId = randomUUID();
    const laid = await tiles({ lay: path }, requestId);
    expect(laid.statusCode, laid.body).toBe(200);
    expect(sorted(laid.json().garden.tiles)).toEqual(path);
    expect(laid.json().garden.tileStock).toMatchObject({ gravel: 0, bricks: 0 });
    expect(await gems(max)).toBe(bricks);
    // a retry answers the garden as it is and pays nothing more
    const again = await tiles({ lay: [{ u: 4, v: 3, kind: 'gravel' }] }, requestId);
    expect(again.statusCode, again.body).toBe(200);
    expect(sorted(again.json().garden.tiles)).toEqual(path);
    expect(await gems(max)).toBe(bricks);
    // a tile taken up is kept, and laid again elsewhere for nothing
    const lifted = await tiles({ lift: [{ u: 2, v: 3 }] });
    expect(lifted.statusCode, lifted.body).toBe(200);
    expect(lifted.json().garden).toMatchObject({ tiles: [{ u: 3, v: 3, kind: 'gravel' }], tileStock: { gravel: 1 } });
    const relaid = await tiles({ lay: [{ u: 4, v: 3, kind: 'gravel' }] });
    expect(relaid.statusCode, relaid.body).toBe(200);
    expect(relaid.json().garden.tileStock).toMatchObject({ gravel: 0 });
    expect(await gems(max)).toBe(bricks);
    // laying over a tile gives the old one back to the stock
    const over = await tiles({ lay: [{ u: 3, v: 3, kind: 'bricks' }] });
    expect(over.statusCode, over.body).toBe(200);
    expect(sorted(over.json().garden.tiles)).toEqual([
      { u: 3, v: 3, kind: 'bricks' },
      { u: 4, v: 3, kind: 'gravel' },
    ]);
    expect(over.json().garden.tileStock).toMatchObject({ gravel: 1, bricks: 0 });
    expect(await gems(max)).toBe(0);
    // closed land, a square named twice and a tile that does not exist change nothing
    const closed = await tiles({ lay: [{ u: 0, v: 0, kind: 'gravel' }] });
    expect(closed.statusCode).toBe(409);
    expect(closed.json().code).toBe('GARDEN_CLOSED');
    const twice = await tiles({ lay: [{ u: 2, v: 2, kind: 'gravel' }], lift: [{ u: 2, v: 2 }] });
    expect(twice.statusCode).toBe(409);
    expect(twice.json().code).toBe('GARDEN_TILE_TWICE');
    const unknown = await tiles({ lay: [{ u: 2, v: 2, kind: 'stardust' }] });
    expect(unknown.statusCode).toBe(400);
    expect(unknown.json().code).toBe('GARDEN_TILE_UNKNOWN');
    const many = await tiles({ lift: Array.from({ length: 50 }, () => ({ u: 3, v: 3 })) });
    expect(many.statusCode).toBe(400);
    const g = await garden(max);
    expect(sorted(g.tiles)).toEqual(sorted(over.json().garden.tiles));
    expect(g.tileStock).toMatchObject({ gravel: 1, bricks: 0 });
    const ledger = await pool.query(`SELECT amount, reason, ref_id FROM wallet_ledger WHERE user_id = $1 AND currency = 'gewher' AND amount < 0 ORDER BY ref_id`, [
      max.id,
    ]);
    expect(ledger.rows).toEqual([
      { amount: -bricks, reason: GARDEN_TILES_REASON, ref_id: 'bricks:1' },
      { amount: -2 * gravel, reason: GARDEN_TILES_REASON, ref_id: 'gravel:2' },
    ]);
    const stock = await pool.query(`SELECT kind, count FROM garden_tile_stock WHERE user_id = $1`, [max.id]);
    expect(stock.rows).toEqual([{ kind: 'gravel', count: 1 }]);
    expect(await wallet.verifyConsistency(max.id, 'gewher')).toBe(true);
  });

  it('goes in the learner’s data export with its levels and floor, and its floor goes with the garden', async () => {
    const ned = await learner('export');
    await garden(ned);
    await give(ned, 2 * GARDEN_TILE_PRICES.cobbles);
    const lay = await call(ned, 'POST', '/me/garden/tiles', {
      requestId: randomUUID(),
      lay: [
        { u: 3, v: 2, kind: 'cobbles' },
        { u: 2, v: 2, kind: 'cobbles' },
      ],
    });
    expect(lay.statusCode, lay.body).toBe(200);
    expect((await call(ned, 'POST', '/me/garden/tiles', { requestId: randomUUID(), lift: [{ u: 2, v: 2 }] })).statusCode).toBe(200);
    const doc = (await new GdprService(pool).buildExport(ned.id)) as { garden: unknown };
    expect(doc.garden).toMatchObject({
      things: [
        { kind: 'beru', level: 1 },
        { kind: GARDEN_FIRST_PATCH.kind, level: 1 },
        { kind: 'well', level: 1 },
      ],
      tiles: [{ u: 3, v: 2, kind: 'cobbles' }],
      tileStock: [{ kind: 'cobbles', count: 1 }],
    });
    // closing an account deletes its garden, and the floor and the tiles kept go with it
    await pool.query(`DELETE FROM gardens WHERE user_id = $1`, [ned.id]);
    const left = await pool.query(
      `SELECT (SELECT count(*) FROM garden_tiles WHERE user_id = $1)::int AS tiles, (SELECT count(*) FROM garden_tile_stock WHERE user_id = $1)::int AS stock`,
      [ned.id],
    );
    expect(left.rows[0]).toEqual({ tiles: 0, stock: 0 });
  });

  it('pays a child’s profile for the day’s first lessons, which are its way to gems, and nobody else', async () => {
    const [kid, grown] = [await learner('kidlessons'), await learner('grownlessons')];
    await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [kid.id]);
    expect(await learnOn(kid, 0)).toMatchObject({ gewher: FIRST_CHEST_GEWHER + CHILD_LESSON_GEWHER });
    for (let n = 2; n <= CHILD_LESSONS_A_DAY; n++) expect(await learnOn(kid, 0)).toMatchObject({ gewher: CHILD_LESSON_GEWHER });
    expect(await learnOn(kid, 0)).not.toHaveProperty('gewher');
    expect(await gems(kid)).toBe(FIRST_CHEST_GEWHER + CHILD_LESSONS_A_DAY * CHILD_LESSON_GEWHER);
    expect(await learnOn(grown, 0)).not.toHaveProperty('gewher');
    expect(await gems(grown)).toBe(0);
  });

  it('gives a child’s profile the first chest’s gems with its garden, and no rare tree for Zêr', async () => {
    const kid = await learner('child');
    await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [kid.id]);
    const g = await garden(kid);
    expect(g).toMatchObject({ gewher: FIRST_CHEST_GEWHER, zerBuys: false });
    await give(kid, GARDEN_KINDS.sev.price, 'zer');
    expect((await call(kid, 'POST', '/me/garden/buy', { kind: 'sev' })).json().code).toBe('CHILD_PROFILE');
    expect((await call(kid, 'POST', '/me/garden/buy', { kind: 'bench', pay: 'zer' })).json().code).toBe('CHILD_PROFILE');
    const zerTiles = await call(kid, 'POST', '/me/garden/tiles', { requestId: randomUUID(), lay: [{ u: 2, v: 3, kind: 'gravel' }], pay: 'zer' });
    expect(zerTiles.json().code).toBe('CHILD_PROFILE');
    // the gems buy beds like anyone's, and lay tiles
    expect((await call(kid, 'POST', '/me/garden/buy', { kind: 'daisies' })).statusCode).toBe(200);
    const tiled = await call(kid, 'POST', '/me/garden/tiles', { requestId: randomUUID(), lay: [{ u: 2, v: 2, kind: 'gravel' }] });
    expect(tiled.statusCode, tiled.body).toBe(200);
  });
});
