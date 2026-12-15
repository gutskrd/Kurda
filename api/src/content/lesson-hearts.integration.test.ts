/**
 * Hearts in lessons against real Postgres: a wrong first answer costs one, none left stops answers and the finish, a
 * potion fills them again once however often it is sent, and starting again is free. Potions come from quest chests
 * and are bought with gems, so a lesson gives none. Apps that do not ask for hearts get sessions without them, and so
 * do a learner's first week and a child's profile.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { HEART_FREE_DAYS, POTION_CAP, POTION_GEWHER } from '@kurda/shared';
import { buildApp } from '../app.js';
import { WalletService } from '../wallet/service.js';
import { loadConfig } from '../config/env.js';
import { ContentRepository } from './repository.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Player {
  id: string;
  token: string;
}

interface View {
  sessionId: string;
  answered: Record<string, unknown>;
  hearts?: { left: number; max: number };
  potions?: number;
}

describe.skipIf(!DATABASE_URL)('lesson hearts (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  let courseId: string;
  let lessonId: string;
  let speaking: string;
  const tr: string[] = [];
  const players: Player[] = [];
  const suffix = Date.now().toString(36);
  const words = ['sêv', 'nan', 'av', 'şîr', 'çay'];

  const authed = (player: Player, method: 'GET' | 'POST', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${player.token}` }, remoteAddress: '10.33.0.1' });

  /** A learner past their first week, as hearts need, unless `days` says how long ago they joined. */
  async function register(name: string, days = HEART_FREE_DAYS + 1): Promise<Player> {
    const reg = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `${name}_${suffix}@it.kurda.app`,
        username: `${name}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        ...bornYearsAgo(30),
      },
      remoteAddress: `10.33.1.${players.length + 1}`,
    });
    await activate(app, pool, reg);
    const player = { id: reg.json().user.id as string, token: reg.json().tokens.accessToken as string };
    players.push(player);
    await pool.query(`UPDATE users SET created_at = now() - make_interval(days => $2) WHERE id = $1`, [player.id, days]);
    return player;
  }

  async function start(player: Player, hearts = true): Promise<View> {
    const res = await authed(player, 'GET', `/lessons/${lessonId}/session${hearts ? '?hearts=1' : ''}`);
    expect(res.statusCode).toBe(200);
    return res.json() as View;
  }

  const say = (player: Player, sid: string, i: number, right: boolean) =>
    authed(player, 'POST', `/sessions/${sid}/answers`, { exerciseId: tr[i]!, answer: { text: right ? words[i] : 'xelet' } });

  const drink = (player: Player, sid: string, left: number) => authed(player, 'POST', `/sessions/${sid}/potion`, { left });
  /** Puts potions on a learner's shelf, as quest chests would. */
  const give = (player: Player, n: number) =>
    pool.query(`INSERT INTO user_potions (user_id, quantity) VALUES ($1, $2) ON CONFLICT (user_id) DO UPDATE SET quantity = $2`, [player.id, n]);

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const repo = new ContentRepository(pool);
    courseId = await repo.createCourse({ slug: `hearts-${suffix}`, dialect: 'kurmanji', titleKu: 'K', titleEn: 'Hearts' });
    const unitId = await repo.createUnit(courseId, 1, 'Y', 'Unit');
    const skillId = await repo.createSkill(unitId, 1, 'B', 'Basics');
    lessonId = await repo.createLesson(skillId, 1, 'D', 'Lesson');
    speaking = await repo.addExercise(lessonId, 1, 'speaking', { prompt: 'Say: I am fine', reference: 'Ez baş im' });
    for (const [i, word] of words.entries()) tr.push(await repo.addExercise(lessonId, i + 2, 'translate', { prompt: `word ${i}`, accepted: [word] }));
    await repo.publishLesson(lessonId);
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      for (const p of players) await client.query(`DELETE FROM users WHERE id = $1`, [p.id]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.query(
      `UPDATE lessons SET status = 'archived' WHERE skill_id IN (SELECT s.id FROM skills s JOIN units u ON u.id = s.unit_id WHERE u.course_id = $1)`,
      [courseId],
    );
    await pool.query(`DELETE FROM courses WHERE id = $1`, [courseId]);
    await pool.end();
    await app.close();
  });

  it('gives no hearts to an app that does not ask for them, so any number of mistakes still finishes', async () => {
    const player = await register('hnone');
    const view = await start(player, false);
    expect(view.hearts).toBeUndefined();
    expect(view.potions).toBeUndefined();
    for (let i = 0; i < 4; i++) expect((await say(player, view.sessionId, i, false)).json().hearts).toBeUndefined();
    await say(player, view.sessionId, 4, true);
    const done = await authed(player, 'POST', `/sessions/${view.sessionId}/complete`);
    expect(done.statusCode).toBe(200);
    expect(done.json().hearts).toBeUndefined();
  });

  it('gives no hearts in a learner’s first week, even when they start again, and none ever to a child’s profile', async () => {
    const fresh = await register('hweek', HEART_FREE_DAYS - 1);
    const view = await start(fresh);
    expect(view.hearts).toBeUndefined();
    for (let i = 0; i < 4; i++) expect((await say(fresh, view.sessionId, i, false)).json().hearts).toBeUndefined();
    const again = await authed(fresh, 'POST', `/sessions/${view.sessionId}/restart`);
    expect(again.statusCode).toBe(200);
    expect(again.json().hearts).toBeUndefined();

    const child = await register('hchild');
    await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [child.id]);
    expect((await start(child)).hearts).toBeUndefined();

    // the week over, the next lesson has them
    await pool.query(`UPDATE users SET created_at = now() - make_interval(days => $2) WHERE id = $1`, [fresh.id, HEART_FREE_DAYS]);
    await pool.query(`UPDATE lesson_sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1`, [fresh.id]);
    expect((await start(fresh)).hearts).toEqual({ left: 3, max: 3 });
  });

  it('takes a heart for each wrong first answer but none for a spoken one, and stops answers and the finish at none', async () => {
    const player = await register('hout');
    const view = await start(player);
    expect(view.hearts).toEqual({ left: 3, max: 3 });
    // potions come only from quest chests, so a new learner has none
    expect(view.potions).toBe(0);
    const sid = view.sessionId;

    const spoken = await authed(player, 'POST', `/sessions/${sid}/answers`, {
      exerciseId: speaking,
      answer: { audioKey: `speaking/${sid}.m4a`, selfRating: 'retry' },
    });
    expect(spoken.json()).toMatchObject({ accepted: false, hearts: { left: 3, max: 3 } });
    expect((await say(player, sid, 0, false)).json().hearts).toEqual({ left: 2, max: 3 });
    expect((await say(player, sid, 1, true)).json().hearts).toEqual({ left: 2, max: 3 });
    expect((await say(player, sid, 2, false)).json().hearts).toEqual({ left: 1, max: 3 });
    expect((await say(player, sid, 3, false)).json().hearts).toEqual({ left: 0, max: 3 });

    // an answer sent again still gets its grading back; anything new waits
    const again = await say(player, sid, 3, false);
    expect(again.statusCode).toBe(200);
    expect(again.json()).toMatchObject({ duplicate: true, hearts: { left: 0, max: 3 } });
    const next = await say(player, sid, 4, true);
    expect(next.statusCode).toBe(409);
    expect(next.json().code).toBe('OUT_OF_HEARTS');
    const retry = await authed(player, 'POST', `/sessions/${sid}/retry`, { exerciseId: tr[0]!, answer: { text: words[0] } });
    expect(retry.json().code).toBe('OUT_OF_HEARTS');
    const finish = await authed(player, 'POST', `/sessions/${sid}/complete`);
    expect(finish.statusCode).toBe(409);
    expect(finish.json().code).toBe('OUT_OF_HEARTS');
    const completed = await pool.query(`SELECT completed_at FROM lesson_sessions WHERE id = $1`, [sid]);
    expect(completed.rows[0].completed_at).toBeNull();

    // coming back to it, it is still out
    expect((await start(player)).hearts).toEqual({ left: 0, max: 3 });
  });

  it('fills every heart with a potion, once however often the drink is sent, and refuses one that cannot help', async () => {
    const player = await register('hdrink');
    const { sessionId: sid } = await start(player);
    await give(player, 1);
    for (const i of [0, 1, 2]) await say(player, sid, i, false);

    const sip = await drink(player, sid, 0);
    expect(sip.statusCode).toBe(200);
    expect(sip.json()).toEqual({ hearts: { left: 3, max: 3 }, potions: 0 });
    // the same drink sent twice is drunk once
    expect((await drink(player, sid, 0)).json()).toEqual({ hearts: { left: 3, max: 3 }, potions: 0 });
    const more = await drink(player, sid, 3);
    expect(more.statusCode).toBe(409);
    expect(more.json().code).toBe('HEARTS_FULL');

    expect((await say(player, sid, 3, false)).json().hearts).toEqual({ left: 2, max: 3 });
    const none = await drink(player, sid, 2);
    expect(none.statusCode).toBe(409);
    expect(none.json().code).toBe('NO_POTION');

    expect((await say(player, sid, 4, true)).statusCode).toBe(200);
    const done = await authed(player, 'POST', `/sessions/${sid}/complete`);
    expect(done.statusCode).toBe(200);
    expect(done.json().hearts).toEqual({ left: 2, max: 3 });

    const ledger = await pool.query(`SELECT delta, reason FROM potion_ledger WHERE user_id = $1 ORDER BY id`, [player.id]);
    expect(ledger.rows).toEqual([{ delta: -1, reason: 'drink' }]);
  });

  it('starts a lesson again for free, fresh and with every heart', async () => {
    const player = await register('hagain');
    const { sessionId: old } = await start(player);
    for (const i of [0, 1, 2]) await say(player, old, i, false);

    const res = await authed(player, 'POST', `/sessions/${old}/restart`);
    expect(res.statusCode).toBe(200);
    const fresh = res.json() as View;
    expect(fresh.sessionId).not.toBe(old);
    expect(fresh.hearts).toEqual({ left: 3, max: 3 });
    expect(fresh.answered).toEqual({});
    expect(fresh.potions).toBe(0);
    // the old one is closed
    expect((await say(player, old, 3, true)).json().code).toBe('SESSION_EXPIRED');
    expect((await start(player)).sessionId).toBe(fresh.sessionId);

    const stranger = await register('hstranger');
    expect((await authed(stranger, 'POST', `/sessions/${fresh.sessionId}/restart`)).statusCode).toBe(404);
  });

  it('gives no potion for a flawless lesson: they come from quest chests and gems', async () => {
    const player = await register('hflaw');
    const { sessionId } = await start(player);
    await authed(player, 'POST', `/sessions/${sessionId}/answers`, { exerciseId: speaking, answer: { audioKey: `speaking/${sessionId}.m4a`, selfRating: 'good' } });
    for (let i = 0; i < words.length; i++) await say(player, sessionId, i, true);
    const done = await authed(player, 'POST', `/sessions/${sessionId}/complete`);
    expect(done.statusCode).toBe(200);
    expect(done.json().hearts).toEqual({ left: 3, max: 3 });
    expect(done.json().potionEarned).toBeUndefined();
    expect((await authed(player, 'GET', '/me/potions')).json()).toEqual({ potions: 0 });
  });

  it('sells a potion for gems onto a shelf with room, once for one request, and never past a full shelf', async () => {
    const player = await register('hbuy');
    const wallet = new WalletService(pool);
    const buy = (requestId?: string) => authed(player, 'POST', '/me/potions/buy', requestId ? { requestId } : {});
    expect((await buy()).statusCode).toBe(402);
    await wallet.credit({ userId: player.id, currency: 'gewher', amount: POTION_GEWHER * (POTION_CAP + 1), reason: 'admin_adjustment', idempotencyKey: `hbuy:${player.id}` });
    const requestId = '0b5e1c2d-7f3a-4e8b-9c1d-2a3b4c5d6e7f';
    const first = await buy(requestId);
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json()).toEqual({ potions: 1, gewher: POTION_GEWHER * POTION_CAP });
    expect((await buy(requestId)).json()).toEqual({ potions: 1, gewher: POTION_GEWHER * POTION_CAP });
    for (let n = 1; n < POTION_CAP; n++) expect((await buy()).statusCode).toBe(200);
    const full = await buy();
    expect(full.statusCode).toBe(409);
    expect(full.json().code).toBe('POTIONS_FULL');
    expect((await wallet.balances(player.id)).gewher).toBe(POTION_GEWHER);
    expect(await wallet.verifyConsistency(player.id, 'gewher')).toBe(true);
    const ledger = await pool.query(`SELECT reason, count(*)::int AS n FROM potion_ledger WHERE user_id = $1 GROUP BY reason`, [player.id]);
    expect(ledger.rows).toEqual([{ reason: 'bought', n: POTION_CAP }]);
  });
});
