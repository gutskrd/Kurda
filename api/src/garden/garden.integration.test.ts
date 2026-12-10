/**
 * The learner's garden through the real routes against real Postgres: made by the first lesson, watered by lessons and
 * practice, grown, gathering gems on the days the learner comes and picked, bought into and rearranged, more land
 * opened, keepsakes set down, shown on the profile, and a child's garden with the gems a child may have.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { FIRST_CHEST_GEWHER, GARDEN_FIRST_PATCH, GARDEN_FIRST_WATER, GARDEN_KINDS, GARDEN_LEVELS, GARDEN_MIDDLE, GARDEN_WATER_PER_LESSON, TREE_GROWN_DROPS } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from '../content/repository.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { removeLearners } from '../test/progress.js';
import { WalletService } from '../wallet/service.js';
import { GARDEN_BUY_REASON } from '../earn/gewher.js';
import { GardenService } from './service.js';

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
    return res.json().garden as { level: number; water: number; earned: number; things: Thing[]; gewher: number; zer: number; zerBuys: boolean; next: unknown };
  };
  const gems = async (who: Learner) => (await wallet.balances(who.id)).gewher;
  const give = (who: Learner, amount: number, currency: 'gewher' | 'zer' = 'gewher') =>
    wallet.credit({ userId: who.id, currency, amount, reason: 'admin_adjustment', idempotencyKey: `gd-give:${who.id}:${currency}:${amount}:${Math.random()}` });
  const setGarden = (who: Learner, over: { water?: number; earned?: number }) =>
    pool.query(`UPDATE gardens SET water = COALESCE($2, water), earned = COALESCE($3, earned) WHERE user_id = $1`, [who.id, over.water ?? null, over.earned ?? null]);
  /** A moment `days` from now, for coming back on a later day of the learner's own. */
  const later = (days: number) => new Date(Date.now() + days * 86_400_000);
  /** Moves the learner's last counted day back, as if they last came `days` ago. */
  const away = (who: Learner, days: number) => pool.query(`UPDATE gardens SET tended_on = tended_on - $2::int WHERE user_id = $1`, [who.id, days]);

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

  it('is made on first sight: an oak sapling, the tomato patch and a lesson’s water, and only for its owner', async () => {
    const ana = await learner('first');
    const g = await garden(ana);
    expect(g).toMatchObject({ level: 1, water: GARDEN_FIRST_WATER, earned: 0, gewher: 0, zer: 0, zerBuys: true });
    expect(g.things).toEqual([
      expect.objectContaining({ kind: 'beru', u: GARDEN_MIDDLE, v: GARDEN_MIDDLE, stage: 0 }),
      expect.objectContaining({ kind: GARDEN_FIRST_PATCH.kind, u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v, ready: false }),
    ]);
    expect(g.next).toMatchObject({ to: 2, price: GARDEN_LEVELS[0]!.price });
    // a second look makes nothing more
    expect((await garden(ana)).things).toHaveLength(2);
    expect((await call(null, 'GET', '/me/garden')).statusCode).toBe(401);
  });

  it('gets a lesson’s water for every finished lesson, the first making the garden', async () => {
    const ben = await learner('lesson');
    const body = await playLesson(ben, lessons[0]!);
    expect(body.garden).toEqual({ gained: GARDEN_WATER_PER_LESSON, water: GARDEN_FIRST_WATER + GARDEN_WATER_PER_LESSON, keepsakes: [] });
    const g = await garden(ben);
    expect(g).toMatchObject({ water: GARDEN_FIRST_WATER + GARDEN_WATER_PER_LESSON, earned: GARDEN_WATER_PER_LESSON });
  });

  it('pours its water over what grows, and says so when there is none', async () => {
    const cai = await learner('water');
    await garden(cai);
    const poured = await call(cai, 'POST', '/me/garden/water', {});
    expect(poured.statusCode, poured.body).toBe(200);
    expect(poured.json()).toMatchObject({ poured: GARDEN_FIRST_WATER });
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
    expect(again.json().garden.things).toHaveLength(3);
    expect(await gems(dia)).toBe(100 - GARDEN_KINDS.daisies.price);
    const ledger = await pool.query(`SELECT amount, reason, ref_id FROM wallet_ledger WHERE user_id = $1 AND currency = 'gewher' AND amount < 0`, [dia.id]);
    expect(ledger.rows).toEqual([{ amount: -GARDEN_KINDS.daisies.price, reason: GARDEN_BUY_REASON, ref_id: 'daisies' }]);
    // a keepsake is never sold, and a kind that does not exist is not found
    expect((await call(dia, 'POST', '/me/garden/buy', { kind: 'flag' })).json().code).toBe('GARDEN_NOT_SOLD');
    expect((await call(dia, 'POST', '/me/garden/buy', { kind: 'cactus' })).statusCode).toBe(404);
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

  it('keeps a picked crop in its bed, gathering again on the learner’s next day, and only one day for days away', async () => {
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
    // the next day the learner comes, it has gathered that day's gems
    const gardens = new GardenService(pool, wallet);
    const next = await gardens.mine(fen.id, later(1));
    expect(next.ready).toEqual([placed]);
    expect(next.garden.things.find((t) => t.id === placed)).toMatchObject({ ready: true, pays: day });
    expect((await gardens.harvest(fen.id, placed, later(1))).gewher).toBe(day);
    // a learner away for days finds one day's gathering, not one for each day away
    expect((await gardens.mine(fen.id, later(10))).garden.things.find((t) => t.id === placed)).toMatchObject({ pays: day });
    expect(await gems(fen)).toBe(2 * day);
    expect(await wallet.verifyConsistency(fen.id, 'gewher')).toBe(true);
  });

  it('counts a day with a lesson as a visit does', async () => {
    const hal = await learner('lessonday');
    await garden(hal);
    await pool.query(`UPDATE garden_things SET growth = $2 WHERE user_id = $1 AND kind = $3`, [hal.id, GARDEN_KINDS.tomatoes.drops * 2, 'tomatoes']);
    await away(hal, 1);
    await playLesson(hal, lessons[1]!);
    const patch = (await garden(hal)).things.find((t) => t.kind === 'tomatoes')!;
    expect(patch).toMatchObject({ ready: true, pays: GARDEN_KINDS.tomatoes.yields });
  });

  it('picks a grown tree’s crop for a member’s Zêr and no gems', async () => {
    const gil = await learner('tree');
    await pool.query(`UPDATE users SET premium_until = '2030-01-01T00:00:00Z' WHERE id = $1`, [gil.id]);
    const oak = (await garden(gil)).things[0]!;
    await pool.query(`UPDATE garden_things SET growth = $2 WHERE id = $1`, [oak.id, (TREE_GROWN_DROPS + 20) * 2]);
    const picked = await call(gil, 'POST', '/me/garden/harvest', { id: oak.id });
    expect(picked.statusCode, picked.body).toBe(200);
    expect(picked.json()).toMatchObject({ gewher: 0, zer: 15 });
    expect((await call(gil, 'POST', '/me/garden/harvest', { id: oak.id })).json().code).toBe('GARDEN_NOT_READY');
  });

  it('moves things, swapping with what stands on the square, to the shed and back, and never onto closed land', async () => {
    const hal = await learner('move');
    await garden(hal);
    await give(hal, GARDEN_KINDS.poppies.price);
    const poppies = (await call(hal, 'POST', '/me/garden/buy', { kind: 'poppies' })).json().placed as string;
    const oak = (await garden(hal)).things.find((t) => t.kind === 'beru')!;
    const swapped = await call(hal, 'POST', '/me/garden/move', { id: poppies, u: GARDEN_MIDDLE, v: GARDEN_MIDDLE });
    expect(swapped.statusCode, swapped.body).toBe(200);
    const things = swapped.json().garden.things as Thing[];
    expect(things.find((t) => t.id === poppies)).toMatchObject({ u: GARDEN_MIDDLE, v: GARDEN_MIDDLE });
    expect(things.find((t) => t.id === oak.id)).toMatchObject({ u: 4, v: 4 });
    const shed = await call(hal, 'POST', '/me/garden/move', { id: oak.id, u: null, v: null });
    expect(shed.json().garden.things.find((t: Thing) => t.id === oak.id)).toMatchObject({ u: null, v: null });
    const closed = await call(hal, 'POST', '/me/garden/move', { id: oak.id, u: 0, v: 0 });
    expect(closed.json().code).toBe('GARDEN_CLOSED');
  });

  it('opens the next ring for its gems once enough lessons were learned', async () => {
    const ivo = await learner('land');
    await garden(ivo);
    await give(ivo, GARDEN_LEVELS[0]!.price);
    const locked = await call(ivo, 'POST', '/me/garden/open');
    expect(locked.json().code).toBe('GARDEN_LAND_LOCKED');
    await setGarden(ivo, { earned: GARDEN_LEVELS[0]!.earned });
    const opened = await call(ivo, 'POST', '/me/garden/open');
    expect(opened.statusCode, opened.body).toBe(200);
    expect(opened.json().garden).toMatchObject({ level: 2, gewher: 0, next: { to: 3 } });
  });

  it('sets down keepsakes once earned: a week’s streak and a hundred drops', async () => {
    const jo = await learner('keep');
    await garden(jo);
    await pool.query(
      `INSERT INTO user_streaks (user_id, current_streak, longest_streak) VALUES ($1, 7, 7)
       ON CONFLICT (user_id) DO UPDATE SET current_streak = 7, longest_streak = 7`,
      [jo.id],
    );
    await setGarden(jo, { earned: 100 });
    const res = await call(jo, 'GET', '/me/garden');
    expect(res.json().arrived).toHaveLength(2);
    const kinds = (res.json().garden.things as Thing[]).map((t) => t.kind).sort();
    expect(kinds).toEqual(['beru', 'flag', 'sunStone', GARDEN_FIRST_PATCH.kind]);
    expect((await call(jo, 'GET', '/me/garden')).json().arrived).toEqual([]);
  });

  it('shows on the owner’s profile', async () => {
    const kai = await learner('profile');
    await garden(kai);
    const viewer = await learner('viewer');
    const res = await call(viewer, 'GET', `/users/${kai.id}`);
    expect(res.statusCode, res.body).toBe(200);
    expect(res.json().garden).toMatchObject({
      level: 1,
      things: [
        { kind: 'beru', u: GARDEN_MIDDLE, v: GARDEN_MIDDLE, stage: 0, ready: false },
        { kind: GARDEN_FIRST_PATCH.kind, u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v, ready: false },
      ],
    });
  });

  it('gives a child’s profile the first chest’s gems with its garden, and no rare tree for Zêr', async () => {
    const kid = await learner('child');
    await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [kid.id]);
    const g = await garden(kid);
    expect(g).toMatchObject({ gewher: FIRST_CHEST_GEWHER, zerBuys: false });
    await give(kid, GARDEN_KINDS.sev.price, 'zer');
    expect((await call(kid, 'POST', '/me/garden/buy', { kind: 'sev' })).json().code).toBe('CHILD_PROFILE');
    // the gems buy beds like anyone's
    expect((await call(kid, 'POST', '/me/garden/buy', { kind: 'daisies' })).statusCode).toBe(200);
  });
});
