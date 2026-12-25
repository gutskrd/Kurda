/**
 * Learning together through the real routes against real Postgres: circles started, asked, joined and left; who may
 * share a circle (friends, family, the same letters' age band, never a child outside its family or two people with a block
 * between them), and what a removed friendship takes back; a goal met and its gems collected once; what a circle builds,
 * chosen, laid piece by piece and brought to each garden; and friends' milestones cheered, with the owner told once a day. Also the weeks a finished session counts and an erased account's rows.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { CIRCLE_MAX, CIRCLES_EACH, TOGETHER_EACH, TOGETHER_GEWHER, togetherKind, togetherWeek } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { removeLearners } from '../test/progress.js';
import { befriend } from '../test/social.js';
import { GdprService } from '../gdpr/service.js';
import { ContentRepository } from '../content/repository.js';
import { countLearningWeek, noteChapter, noteMilestone } from './tally.js';

const DATABASE_URL = process.env.DATABASE_URL;

interface Learner {
  id: string;
  token: string;
}

describe.skipIf(!DATABASE_URL)('learning together (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const net = 30 + Math.floor(Math.random() * 200);
  let registered = 0;
  const week = togetherWeek(new Date());
  const kind = togetherKind(week);

  async function learner(tag: string): Promise<Learner> {
    registered += 1;
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `tg_${tag}_${suffix}@it.kurda.app`, username: `tg_${tag}_${suffix}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, ...bornYearsAgo(30) },
      remoteAddress: `10.${net}.${registered}.2`,
    });
    expect(res.statusCode, res.body).toBe(201);
    await activate(app, pool, res);
    return { id: res.json().user.id as string, token: res.json().tokens.accessToken as string };
  }

  const call = (who: Learner, method: 'GET' | 'POST' | 'DELETE', url: string, payload?: unknown) =>
    app.inject({ method, url, payload: payload as never, headers: { authorization: `Bearer ${who.token}` }, remoteAddress: `10.${net}.201.1` });
  const view = async (who: Learner) => {
    const res = await call(who, 'GET', '/me/together');
    expect(res.statusCode, res.body).toBe(200);
    return res.json();
  };
  const start = (who: Learner, friends: Learner[]) => call(who, 'POST', '/me/together/circles', { friends: friends.map((f) => f.id) });
  /** This week's learning that meets one newcomer's share of the week's goal. */
  const learnShare = (who: Learner) =>
    pool.query(`INSERT INTO learning_weeks (user_id, week, days, sessions, last_day) VALUES ($1, $2::date, $3, $4, $2::date)`, [
      who.id,
      week,
      kind === 'days' ? TOGETHER_EACH.days : 1,
      kind === 'lessons' ? TOGETHER_EACH.lessons : 1,
    ]);
  const teen = (who: Learner) =>
    pool.query(`UPDATE users SET birth_year = extract(year FROM now())::int - 15, birth_month = 1 WHERE id = $1`, [who.id]);
  const family = async (owner: Learner, ...members: Array<[Learner, 'adult' | 'teen' | 'child']>) => {
    const made = await pool.query<{ id: string }>(`INSERT INTO families (owner_id) VALUES ($1) RETURNING id`, [owner.id]);
    await pool.query(`INSERT INTO family_members (user_id, family_id, role) VALUES ($1, $2, 'owner')`, [owner.id, made.rows[0]!.id]);
    for (const [m, role] of members) await pool.query(`INSERT INTO family_members (user_id, family_id, role) VALUES ($1, $2, $3)`, [m.id, made.rows[0]!.id, role]);
  };

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await removeLearners(pool, `%_${suffix}@it.kurda.app`);
    await pool.end();
    await app.close();
  });

  it('starts a circle, asks a friend who joins, and pays a goal met together once to those who learned', async () => {
    const ana = await learner('ana');
    const bo = await learner('bo');
    await befriend(pool, ana.id, bo.id);
    expect((await call(ana, 'GET', '/me/together/people')).json().people).toEqual([expect.objectContaining({ id: bo.id, family: false, full: false })]);

    const started = await start(ana, [bo]);
    expect(started.statusCode, started.body).toBe(200);
    const circle = started.json().circles[0];
    expect(circle.people.map((p: { id: string; joined: boolean }) => [p.id, p.joined])).toEqual([
      [ana.id, true],
      [bo.id, false],
    ]);
    expect(circle.goal).toMatchObject({ week, kind, target: 2 * TOGETHER_EACH[kind], progress: 0, done: false });

    // Bo is asked, by Ana, and may join
    const asked = (await view(bo)).circles[0];
    expect(asked).toMatchObject({ id: circle.id, asked: true, askedBy: expect.stringContaining('tg_ana') });
    const told = await pool.query(`SELECT 1 FROM notifications WHERE user_id = $1 AND data->>'kind' = 'together_ask'`, [bo.id]);
    expect(told.rows).toHaveLength(1);
    expect((await call(bo, 'POST', `/me/together/circles/${circle.id}/join`)).statusCode).toBe(200);

    // Ana alone meets only her share; nothing to collect yet
    await learnShare(ana);
    const half = (await view(ana)).circles[0];
    expect(half.goal).toMatchObject({ progress: TOGETHER_EACH[kind], done: false });
    expect(half.people.find((p: { you: boolean }) => p.you).helped).toBe(true);
    expect((await call(ana, 'POST', `/me/together/circles/${circle.id}/claim`, { week })).json().code).toBe('TOGETHER_NOTHING_TO_CLAIM');

    // Bo's share meets it, and each collects the same gems once
    await learnShare(bo);
    const claimed = await call(ana, 'POST', `/me/together/circles/${circle.id}/claim`, { week });
    expect(claimed.statusCode, claimed.body).toBe(200);
    expect(claimed.json().granted).toBe(TOGETHER_GEWHER);
    expect(claimed.json().circles[0].goal).toMatchObject({ done: true, claimable: false, claimed: true });
    expect((await call(ana, 'POST', `/me/together/circles/${circle.id}/claim`, { week })).statusCode).toBe(409);
    expect((await call(bo, 'POST', `/me/together/circles/${circle.id}/claim`, { week })).json().granted).toBe(TOGETHER_GEWHER);
    const paid = await pool.query(`SELECT count(*)::int AS n FROM wallet_ledger WHERE user_id = ANY($1::uuid[]) AND reason = 'gewher:together'`, [[ana.id, bo.id]]);
    expect(paid.rows[0].n).toBe(2);
  });

  /** `who` learned on a day of this week, counted from 0, and the day lays its piece; answers with whom it told. */
  const learnsOn = async (who: Learner, day: number, now?: Date): Promise<string[]> => {
    const told: string[] = [];
    const { TogetherService } = await import('./service.js');
    const together = new TogetherService(pool, null as never, () => null, { push: async (id, n) => void (n.data?.kind === 'together_built' && told.push(id)) });
    await pool.query(
      `INSERT INTO learning_weeks (user_id, week, days, sessions, last_day) VALUES ($1, $2::date, 1, 1, $2::date + $3::int)
       ON CONFLICT (user_id, week) DO UPDATE SET last_day = EXCLUDED.last_day, days = learning_weeks.days + 1`,
      [who.id, week, day],
    );
    await together.afterLearning(who.id, undefined, now);
    return told;
  };
  /** Two adults in a circle of their own. */
  const pair = async (tag: string): Promise<[Learner, Learner, string]> => {
    const a = await learner(`${tag}a`);
    const b = await learner(`${tag}b`);
    await befriend(pool, a.id, b.id);
    const id = (await start(a, [b])).json().circles[0].id as string;
    expect((await call(b, 'POST', `/me/together/circles/${id}/join`)).statusCode).toBe(200);
    return [a, b, id];
  };
  const workOf = async (who: Learner, id: string) => (await view(who)).circles.find((c: { id: string }) => c.id === id)?.work;
  const choose = (who: Learner, id: string, n: number, what: string) => call(who, 'POST', `/me/together/circles/${id}/choose`, { n, kind: what });
  const collect = (who: Learner, id: string, n: number) => call(who, 'POST', `/me/together/circles/${id}/collect`, { n });
  const gardenOf = async (who: Learner) => (await call(who, 'GET', '/me/garden')).json();

  it('lets a circle choose what to build, a piece a learning day, and brings it to each of their gardens', async () => {
    const [cy, di, id] = await pair('w');
    const needs = 2 * TOGETHER_EACH.days;
    const first = await workOf(cy, id);
    expect(first).toMatchObject({ n: 1, choices: [], kind: null, pieces: 0, of: needs, built: false });
    const [one, other] = first.offers;

    // Cy chooses, may think again, and the two of them have settled once Di has too: the newest decides a tie
    expect((await choose(cy, id, 1, other)).statusCode).toBe(200);
    expect((await choose(cy, id, 1, one)).json().circles[0].work).toMatchObject({ kind: null, choices: [{ id: cy.id, kind: one }] });
    expect((await choose(di, id, 1, other)).json().circles[0].work).toMatchObject({ kind: other, pieces: 0 });
    expect((await choose(cy, id, 1, other)).json().code).toBe('TOGETHER_SETTLED');
    expect((await choose(cy, id, 2, one)).json().code).toBe('TOGETHER_SETTLED');
    expect((await choose(cy, id, 1, 'house')).statusCode).toBe(400);
    const stranger = await learner('wx');
    expect((await choose(stranger, id, 1, one)).statusCode).toBe(404);

    // a day lays one piece, however much is learned on it
    await learnsOn(cy, 0);
    expect(await learnsOn(cy, 0)).toEqual([]);
    expect(await workOf(di, id)).toMatchObject({ kind: other, pieces: 1 });
    expect((await collect(cy, id, 1)).json().code).toBe('TOGETHER_NOTHING_TO_CLAIM');
    for (let day = 1; day < needs / 2; day += 1) await learnsOn(cy, day);
    for (let day = 0; day < needs / 2 - 1; day += 1) expect(await learnsOn(di, day)).toEqual([]);
    expect(await workOf(cy, id)).toMatchObject({ pieces: needs - 1, built: false });
    // the last one finishes it, and the other hears
    expect(await learnsOn(di, needs / 2 - 1)).toEqual([cy.id]);
    expect(await workOf(cy, id)).toMatchObject({ n: 1, kind: other, pieces: needs, of: needs, built: true, gems: TOGETHER_GEWHER });

    // Cy takes it home with the gems, once, and the circle chooses anew
    const home = await collect(cy, id, 1);
    expect(home.statusCode, home.body).toBe(200);
    expect(home.json()).toMatchObject({ kind: other, granted: TOGETHER_GEWHER });
    expect(home.json().circles[0].work).toMatchObject({ n: 2, kind: null, pieces: 0, built: false });
    expect(home.json().circles[0].work.offers).toContain(one);
    expect(home.json().circles[0].work.offers).not.toContain(other);
    expect((await collect(cy, id, 1)).json().code).toBe('TOGETHER_NOTHING_TO_CLAIM');
    const garden = await gardenOf(cy);
    expect(garden.arrived).toEqual(garden.garden.things.filter((t: { kind: string }) => t.kind === other).map((t: { id: string }) => t.id));
    expect(garden.arrived).toHaveLength(1);
    expect(garden.garden.builtWith).toEqual({ [other]: [expect.stringContaining('tg_wb')] });

    // Di had the circle's gems of this week already; the thing comes all the same
    await pool.query(`INSERT INTO together_claims (circle_id, user_id, week, gems) VALUES ($1, $2, $3::date, 40)`, [id, di.id, week]);
    expect(await workOf(di, id)).toMatchObject({ built: true, gems: 0 });
    expect((await collect(di, id, 1)).json()).toMatchObject({ kind: other, granted: 0 });
    expect((await gardenOf(di)).garden.things.some((t: { kind: string }) => t.kind === other)).toBe(true);
  });

  it('keeps the pieces laid before anyone chose, and gives those who have not a day', async () => {
    const [ed, fa, id] = await pair('x');
    const needs = 2 * TOGETHER_EACH.days;
    for (let day = 0; day < needs; day += 1) expect(await learnsOn(ed, day)).toEqual([]);
    const waiting = await workOf(fa, id);
    expect(waiting).toMatchObject({ kind: null, pieces: needs, built: false });
    // the first choice settles it, since all it takes is there
    const chosen = await choose(ed, id, 1, waiting.offers[0]);
    expect(chosen.json().circles[0].work).toMatchObject({ kind: waiting.offers[0], built: true });
    // Fa laid nothing: it is theirs too, without the gems
    expect(await workOf(fa, id)).toMatchObject({ built: true, gems: 0 });
    expect((await collect(fa, id, 1)).json()).toMatchObject({ kind: waiting.offers[0], granted: 0 });

    // one choice of two stands once the other has had a day
    const next = await workOf(fa, id);
    await choose(fa, id, 2, next.offers[1]);
    expect(await workOf(fa, id)).toMatchObject({ kind: null });
    await pool.query(`UPDATE together_choices c SET at = now() - interval '25 hours' FROM together_works w WHERE w.id = c.work_id AND w.circle_id = $1`, [id]);
    expect(await workOf(fa, id)).toMatchObject({ n: 2, kind: next.offers[1] });
    expect((await choose(ed, id, 2, next.offers[0])).statusCode).toBe(409);
  });

  it('leaves a work standing when someone goes, and still brings a finished one when the circle has ended', async () => {
    const [gu, hu, id] = await pair('y');
    const needs = 2 * TOGETHER_EACH.days;
    const { offers } = await workOf(gu, id);
    await choose(gu, id, 1, offers[0]);
    await choose(hu, id, 1, offers[0]);
    for (let day = 0; day < needs / 2; day += 1) await learnsOn(gu, day);
    for (let day = 0; day < needs / 2; day += 1) await learnsOn(hu, day);
    await learnsOn(gu, 5);
    // alone, Gu is shown what waits to be taken home, and then nothing to build
    await call(hu, 'POST', `/me/together/circles/${id}/leave`);
    expect(await workOf(gu, id)).toMatchObject({ n: 1, built: true });
    expect((await collect(gu, id, 1)).json().circles[0].work).toBeNull();
    await call(gu, 'POST', `/me/together/circles/${id}/leave`);
    const left = await pool.query(`SELECT w.n FROM together_works w JOIN together_builders b ON b.work_id = w.id WHERE b.user_id = $1`, [hu.id]);
    expect(left.rows).toEqual([{ n: 1 }]);
    expect((await pool.query(`SELECT 1 FROM together_works WHERE circle_id = $1`, [id])).rows).toEqual([]);
    expect((await gardenOf(hu)).garden.things.map((t: { kind: string }) => t.kind)).toContain(offers[0]);
  });

  it('lays nothing for someone alone in a circle, or only asked to one', async () => {
    const ka = await learner('za');
    const lo = await learner('zb');
    await befriend(pool, ka.id, lo.id);
    const id = (await start(ka, [lo])).json().circles[0].id as string;
    await learnsOn(ka, 0);
    await learnsOn(lo, 0);
    expect(await workOf(ka, id)).toBeNull();
    expect(await workOf(lo, id)).toBeNull();
    expect((await choose(lo, id, 1, 'pir')).statusCode).toBe(404);
    expect((await pool.query(`SELECT 1 FROM together_works WHERE circle_id = $1`, [id])).rows).toEqual([]);
  });

  it('asks only friends and family, and only those who fit with everyone already there', async () => {
    const ed = await learner('ed');
    const fa = await learner('fa');
    const gu = await learner('gu');
    const stranger = await learner('stranger');
    await befriend(pool, ed.id, fa.id);
    await befriend(pool, ed.id, gu.id);
    expect((await start(ed, [stranger])).json()).toMatchObject({ code: 'TOGETHER_CANT_ASK', details: { reason: 'not_connected' } });
    // Gu is Ed's friend but a teen, and Fa is an adult Gu does not know: they may not share a circle
    await teen(gu);
    const circle = (await start(ed, [fa])).json().circles[0];
    const refused = await call(ed, 'POST', `/me/together/circles/${circle.id}/ask`, { friend: gu.id });
    expect(refused.json()).toMatchObject({ code: 'TOGETHER_CANT_ASK', details: { reason: 'not_with_everyone' } });
    expect((await call(ed, 'POST', `/me/together/circles/${circle.id}/ask`, { friend: fa.id })).json().code).toBe('TOGETHER_ALREADY_IN');
    // and only someone in the circle may ask
    expect((await call(stranger, 'POST', `/me/together/circles/${circle.id}/ask`, { friend: ed.id })).statusCode).toBe(404);
  });

  it('lets strangers share a circle only within the letters’ age bands, and friends whatever their ages', async () => {
    const aged = (who: Learner, years: number | null) => {
      const birth = years === null ? null : bornYearsAgo(years);
      return pool.query(`UPDATE users SET birth_year = $2, birth_month = $3 WHERE id = $1`, [who.id, birth?.birthYear ?? null, birth?.birthMonth ?? null]);
    };
    const ask = (circle: { id: string }, who: Learner) => call(ed, 'POST', `/me/together/circles/${circle.id}/ask`, { friend: who.id });
    // Ed knows them all; none of the others know each other
    const ed = await learner('bed');
    const fa = await learner('bfa');
    const gu = await learner('bgu');
    const hu = await learner('bhu');
    const nb = await learner('bnb');
    await aged(ed, 14);
    await aged(fa, 14);
    await aged(gu, 17);
    await aged(hu, 15);
    await aged(nb, null);
    for (const other of [fa, gu, hu, nb]) await befriend(pool, ed.id, other.id);
    const circle = (await start(ed, [fa])).json().circles[0];
    // 14 and 17 are both under 18 but in different bands; an unknown age is in none
    expect((await ask(circle, gu)).json()).toMatchObject({ code: 'TOGETHER_CANT_ASK', details: { reason: 'not_with_everyone' } });
    expect((await ask(circle, nb)).json()).toMatchObject({ code: 'TOGETHER_CANT_ASK', details: { reason: 'not_with_everyone' } });
    expect((await ask(circle, hu)).statusCode).toBe(200);
    // friends across the bands may
    await befriend(pool, gu.id, fa.id);
    await befriend(pool, gu.id, hu.id);
    expect((await ask(circle, gu)).statusCode).toBe(200);
  });

  it('keeps each person to a few circles, and each circle to a few people', async () => {
    const host = await learner('host');
    const friends = await Promise.all(Array.from({ length: CIRCLE_MAX }, (_, i) => learner(`f${i}`)));
    for (const f of friends) await befriend(pool, host.id, f.id);
    const full = await start(host, friends.slice(0, CIRCLE_MAX - 1));
    expect(full.statusCode, full.body).toBe(200);
    const id = full.json().circles[0].id;
    expect((await call(host, 'POST', `/me/together/circles/${id}/ask`, { friend: friends[CIRCLE_MAX - 1]!.id })).json().code).toBe('TOGETHER_FULL');
    for (let i = 1; i < CIRCLES_EACH; i += 1) expect((await start(host, [friends[CIRCLE_MAX - 1]!])).statusCode).toBe(200);
    expect((await view(host)).canStart).toBe(false);
    expect((await start(host, [friends[0]!])).json().code).toBe('TOGETHER_TOO_MANY');
    // and someone asked into as many as anyone may be cannot be asked into one more
    const last = friends[CIRCLE_MAX - 1]!;
    const other = await learner('other');
    const third = await learner('third');
    await befriend(pool, other.id, last.id);
    await befriend(pool, third.id, last.id);
    expect((await start(other, [last])).statusCode).toBe(200);
    expect((await start(third, [last])).json().code).toBe('TOGETHER_THEY_HAVE_MANY');
  });

  it('keeps a child’s circle inside the child’s family', async () => {
    const mum = await learner('mum');
    const kid = await learner('kid');
    const aunt = await learner('aunt');
    const neighbour = await learner('neighbour');
    await pool.query(`UPDATE users SET kind = 'child' WHERE id = $1`, [kid.id]);
    await family(mum, [kid, 'child'], [aunt, 'adult']);
    await befriend(pool, mum.id, neighbour.id);
    const people = (await call(kid, 'GET', '/me/together/people')).json().people.map((p: { id: string; family: boolean }) => [p.id, p.family]);
    expect(people).toEqual(expect.arrayContaining([[mum.id, true], [aunt.id, true]]));
    const circle = (await start(mum, [kid, aunt])).json().circles[0];
    expect(circle.people).toHaveLength(3);
    const refused = await call(mum, 'POST', `/me/together/circles/${circle.id}/ask`, { friend: neighbour.id });
    expect(refused.json()).toMatchObject({ code: 'TOGETHER_CANT_ASK', details: { reason: 'not_with_everyone' } });
    expect((await call(kid, 'POST', `/me/together/circles/${circle.id}/join`)).statusCode).toBe(200);
  });

  it('parts two people in a circle when one blocks the other, and ends a circle nobody is left in', async () => {
    const hu = await learner('hu');
    const iv = await learner('iv');
    await befriend(pool, hu.id, iv.id);
    const circle = (await start(hu, [iv])).json().circles[0];
    await call(iv, 'POST', `/me/together/circles/${circle.id}/join`);
    expect((await call(iv, 'POST', `/friends/${hu.id}/block`)).statusCode).toBe(200);
    // the person who blocked leaves; the circle stays for the other
    expect((await view(iv)).circles).toEqual([]);
    expect((await view(hu)).circles[0].people.map((p: { id: string }) => p.id)).toEqual([hu.id]);
    expect((await call(hu, 'POST', `/me/together/circles/${circle.id}/leave`)).statusCode).toBe(200);
    expect((await pool.query(`SELECT 1 FROM together_circles WHERE id = $1`, [circle.id])).rows).toEqual([]);
  });

  it('takes back what an ended friendship stood on, and keeps family and two adults together', async () => {
    type Person = { id: string; joined: boolean };
    const people = (circle: { people: Person[] }) => circle.people.map((p) => [p.id, p.joined]);
    // Jo, a teen, shares a circle with Ka, an adult friend, who asked Lu, an adult friend of both, into it
    const jo = await learner('ujo');
    const ka = await learner('uka');
    const lu = await learner('ulu');
    await teen(jo);
    await befriend(pool, jo.id, ka.id);
    await befriend(pool, jo.id, lu.id);
    await befriend(pool, ka.id, lu.id);
    const circle = (await start(jo, [ka])).json().circles[0];
    expect((await call(ka, 'POST', `/me/together/circles/${circle.id}/join`)).statusCode).toBe(200);
    expect((await call(ka, 'POST', `/me/together/circles/${circle.id}/ask`, { friend: lu.id })).statusCode).toBe(200);

    // Jo stops following Ka: a teen and an adult no longer friends may not share, so Ka is taken out and Jo keeps the circle
    expect((await call(jo, 'DELETE', `/users/${ka.id}/follow`)).statusCode).toBe(200);
    expect((await view(ka)).circles).toEqual([]);
    expect(people((await view(jo)).circles[0])).toEqual([
      [jo.id, true],
      [lu.id, false],
    ]);
    // Lu, only asked, stops following Jo: Lu’s ask goes and the circle stays Jo’s
    expect((await call(lu, 'DELETE', `/users/${jo.id}/follow`)).statusCode).toBe(200);
    expect((await view(lu)).circles).toEqual([]);
    expect(people((await view(jo)).circles[0])).toEqual([[jo.id, true]]);

    // two adults stay in the circle they share, as strangers may, but an ask still unanswered between them is withdrawn
    const ma = await learner('uma');
    const ne = await learner('une');
    await befriend(pool, ma.id, ne.id);
    const shared = (await start(ma, [ne])).json().circles[0];
    expect((await call(ne, 'POST', `/me/together/circles/${shared.id}/join`)).statusCode).toBe(200);
    const second = (await start(ma, [ne])).json().circles.find((c: { id: string }) => c.id !== shared.id);
    expect((await call(ma, 'DELETE', `/users/${ne.id}/follow`)).statusCode).toBe(200);
    expect((await view(ne)).circles.map((c: { id: string }) => c.id)).toEqual([shared.id]);
    const left = (await view(ma)).circles;
    expect(people(left.find((c: { id: string }) => c.id === shared.id))).toEqual([
      [ma.id, true],
      [ne.id, true],
    ]);
    expect(people(left.find((c: { id: string }) => c.id === second.id))).toEqual([[ma.id, true]]);

    // family is untouched: a parent who stops following their teen keeps the circle and the ask
    const pa = await learner('upa');
    const so = await learner('uso');
    await teen(so);
    await family(pa, [so, 'teen']);
    await befriend(pool, pa.id, so.id);
    const home = (await start(pa, [so])).json().circles[0];
    expect((await call(so, 'POST', `/me/together/circles/${home.id}/join`)).statusCode).toBe(200);
    expect((await start(pa, [so])).statusCode).toBe(200);
    expect((await call(pa, 'DELETE', `/users/${so.id}/follow`)).statusCode).toBe(200);
    expect((await view(so)).circles.map((c: { asked: boolean }) => c.asked)).toEqual([false, true]);
  });

  it('shows friends’ milestones to cheer, tells the owner once a day, and hides those kept to nobody', async () => {
    const jo = await learner('jo');
    const ka = await learner('ka');
    const lo = await learner('lo');
    await befriend(pool, jo.id, ka.id);
    await befriend(pool, jo.id, lo.id);
    await noteMilestone(pool, ka.id, 'days', 30);
    await noteMilestone(pool, ka.id, 'days', 30);
    await noteMilestone(pool, ka.id, 'chapter', 2);
    await noteMilestone(pool, lo.id, 'story', 1);
    await pool.query(`UPDATE users SET profile_visibility = 'nobody' WHERE id = $1`, [lo.id]);
    const seen = (await view(jo)).milestones;
    expect(seen.map((m: { who: { id: string }; kind: string; value: number }) => [m.who.id, m.kind, m.value])).toEqual([
      [ka.id, 'chapter', 2],
      [ka.id, 'days', 30],
    ]);
    const [chapter, days] = seen;
    expect((await call(jo, 'POST', `/me/together/milestones/${chapter.id}/cheer`, { cheer: 'piroz' })).json()).toEqual({ mine: 'piroz' });
    expect((await call(jo, 'POST', `/me/together/milestones/${days.id}/cheer`, { cheer: 'aferin' })).statusCode).toBe(200);
    expect((await call(jo, 'POST', `/me/together/milestones/${days.id}/cheer`, { cheer: 'yuck' })).statusCode).toBe(400);
    expect((await call(lo, 'POST', `/me/together/milestones/${days.id}/cheer`, { cheer: 'biji' })).statusCode).toBe(404);
    expect((await view(jo)).milestones.map((m: { mine: string | null }) => m.mine)).toEqual(['piroz', 'aferin']);
    const received = (await view(ka)).received;
    expect(received.map((r: { from: { id: string }; cheer: string }) => [r.from.id, r.cheer])).toEqual([
      [jo.id, 'aferin'],
      [jo.id, 'piroz'],
    ]);
    const told = await pool.query(`SELECT count(*)::int AS n FROM notifications WHERE user_id = $1 AND data->>'kind' = 'together_cheer'`, [ka.id]);
    expect(told.rows[0].n).toBe(1);
  });

  it('counts a session’s week once a day for days and every time for sessions', async () => {
    const mo = await learner('mo');
    const monday = new Date(`${week}T09:00:00Z`);
    await countLearningWeek(pool, mo.id, 'UTC', monday);
    await countLearningWeek(pool, mo.id, 'UTC', new Date(monday.getTime() + 3_600_000));
    await countLearningWeek(pool, mo.id, 'UTC', new Date(monday.getTime() + 86_400_000));
    const row = await pool.query(`SELECT days, sessions FROM learning_weeks WHERE user_id = $1 AND week = $2::date`, [mo.id, week]);
    expect(row.rows[0]).toEqual({ days: 2, sessions: 3 });
  });

  it('keeps a chapter for friends to cheer once every published lesson in it is finished, numbered by its place', async () => {
    const pa = await learner('pa');
    const repo = new ContentRepository(pool);
    const course = await repo.createCourse({ slug: `tg-${suffix}`, titleKu: 'K', titleEn: 'Chapters' });
    await repo.createUnit(course, 1, 'Y', 'One');
    const unit = await repo.createUnit(course, 2, 'D', 'Two');
    const skill = await repo.createSkill(unit, 1, 'B', 'Basics');
    const [first, second, draft] = [await repo.createLesson(skill, 1, 'A', 'A'), await repo.createLesson(skill, 2, 'B', 'B'), await repo.createLesson(skill, 3, 'C', 'C')];
    await repo.publishLesson(first!);
    await repo.publishLesson(second!);
    const finish = async (lessonId: string) => {
      await pool.query(`INSERT INTO lesson_sessions (user_id, lesson_id, total_count, expires_at, completed_at) VALUES ($1, $2, 1, now() + interval '1 hour', now())`, [
        pa.id,
        lessonId,
      ]);
      return noteChapter(pool, pa.id, lessonId);
    };
    const kept = async () => (await pool.query(`SELECT kind, value FROM friend_milestones WHERE user_id = $1`, [pa.id])).rows;
    expect(await finish(first!)).toBeNull();
    expect(await kept()).toEqual([]);
    // a draft still being written is not part of the chapter yet
    expect(draft).toBeTruthy();
    expect(await finish(second!)).toEqual({ id: unit, number: 2, title: 'D', road: false });
    expect(await kept()).toEqual([{ kind: 'chapter', value: 2 }]);
    await noteChapter(pool, pa.id, second!);
    expect(await kept()).toEqual([{ kind: 'chapter', value: 2 }]);
  });

  it('leaves nothing of learning together behind when an account is erased, and puts it in the data export', async () => {
    const ny = await learner('ny');
    const os = await learner('os');
    await befriend(pool, ny.id, os.id);
    const circle = (await start(ny, [os])).json().circles[0];
    await learnShare(ny);
    await noteMilestone(pool, ny.id, 'days', 7);
    const gdpr = new GdprService(pool);
    const exported = (await gdpr.buildExport(ny.id)) as { learningTogether: { circles: unknown[]; learningWeeks: unknown[]; milestones: unknown[] } };
    expect(exported.learningTogether.circles).toHaveLength(1);
    expect(exported.learningTogether.learningWeeks).toHaveLength(1);
    expect(exported.learningTogether.milestones).toHaveLength(1);
    await gdpr.closeNow(ny.id, 'guest_left');
    for (const table of ['together_members', 'learning_weeks', 'friend_milestones']) {
      expect((await pool.query(`SELECT 1 FROM ${table} WHERE user_id = $1`, [ny.id])).rows, table).toEqual([]);
    }
    // the circle Ny started ends, since nobody else had joined it
    expect((await pool.query(`SELECT 1 FROM together_circles WHERE id = $1`, [circle.id])).rows).toEqual([]);
  });

  it('forgets who laid and chose when an account is erased, and keeps the piece for the others', async () => {
    const [ny, os, id] = await pair('v');
    const { offers } = await workOf(ny, id);
    await choose(ny, id, 1, offers[1]);
    await learnsOn(ny, 0);
    const gdpr = new GdprService(pool);
    const exported = (await gdpr.buildExport(ny.id)) as { learningTogether: { circleWorks: Array<{ chose: string; pieces: unknown[] }> } };
    expect(exported.learningTogether.circleWorks).toEqual([expect.objectContaining({ circle_id: id, chose: offers[1], pieces: [expect.anything()] })]);
    await gdpr.closeNow(ny.id, 'guest_left');
    for (const table of ['together_choices', 'together_pieces', 'together_builders']) {
      expect((await pool.query(`SELECT 1 FROM ${table} WHERE user_id = $1`, [ny.id])).rows, table).toEqual([]);
    }
    const pieces = await pool.query(`SELECT p.user_id FROM together_pieces p JOIN together_works w ON w.id = p.work_id WHERE w.circle_id = $1`, [id]);
    expect(pieces.rows).toEqual([{ user_id: null }]);
    expect((await view(os)).circles[0].people).toHaveLength(1);
  });
});
