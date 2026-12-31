/**
 * Şeva Pirsan, the quiz night, on the multiplayer engine against real Postgres: a room's size from its host's membership
 * (eight players, or fifty for a member), questions dealt from approved words only, scoring by speed, one answer a
 * question and none late, the podium's Zêr, and a child's profile joining only a room its own family hosts.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { QUIZ_SEATS_FREE, QUIZ_SEATS_PLUS, type MultiView, type QuizBoard, type QuizState } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { issueTokenPair } from '../auth/tokens.js';
import { ContentRepository } from '../content/repository.js';
import { ONLINE_WIN_REASON, QUIZ_PODIUM_REASON } from '../earn/wins.js';
import { bustAvailability } from '../games/availability.js';
import { TrustedSources, bustGamePools } from '../games/sources.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { removeCourses } from '../test/courses.js';
import { makeLearner } from '../test/progress.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

interface User {
  id: string;
  token: string;
}
type View = MultiView<QuizBoard | null>;

/** Stand-in words for the fixtures, never shown to a learner: enough for the game to be offered. */
const WORDS = 48;

describe.skipIf(!DATABASE_URL || !REDIS_URL)('Şeva Pirsan, the quiz night (integration)', () => {
  const config = loadConfig({ DATABASE_URL, ...(REDIS_URL ? { REDIS_URL } : {}), NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  // letters only, unique to this run, so this suite's words are told from any other suite's
  const tag = `qz${suffix.replace(/[^a-z]/g, '')}`;
  const courseIds: string[] = [];
  const childIds: string[] = [];
  let n = 0;
  let ip = 0;

  /** An adult account made straight in the tables, with a session. */
  const person = async (): Promise<User> => {
    const made = await makeLearner(pool, `qz${n++}_${suffix}`);
    const tokens = await issueTokenPair(config, pool, { id: made.id, token_version: 0 });
    return { id: made.id, token: tokens.accessToken };
  };
  const member = (who: User) => pool.query(`UPDATE users SET premium_until = '2030-01-01T00:00:00Z' WHERE id = $1`, [who.id]);
  const call = async (who: User, method: 'GET' | 'POST' | 'PUT' | 'PATCH', url: string, payload?: unknown) => {
    const res = await app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${who.token}` },
      ...(payload !== undefined ? { payload: payload as object } : {}),
      remoteAddress: `10.161.${Math.floor(ip / 200)}.${(ip++ % 200) + 1}`,
    });
    return { status: res.statusCode, body: res.body ? res.json() : null, raw: res.body };
  };
  /** A quiz room opened by `host`, with its join code. */
  const room = async (host: User, settings: Record<string, unknown> = {}): Promise<{ id: string; code: string }> => {
    const made = await call(host, 'POST', '/play/lobbies', { game: 'quiz', settings: { dialect: 'kmr', ...settings } });
    expect(made.status, made.raw).toBe(201);
    const id = made.body.lobbyId as string;
    return { id, code: (await call(host, 'GET', `/mp/quiz/${id}`)).body.code as string };
  };
  /** `count` friends of the host, each joined to the room through the engine. */
  const fill = async (host: User, id: string, count: number): Promise<User[]> => {
    const joined: User[] = [];
    for (let i = 0; i < count; i++) {
      const p = await person();
      await befriend(pool, host.id, p.id);
      expect(await app.multiplayer.join(p.id, id)).toBe('joined');
      joined.push(p);
    }
    return joined;
  };
  const started = async (questions: 5 | 10 | 15, players: number) => {
    const host = await person();
    const { id } = await room(host, { questions });
    const people = await fill(host, id, players);
    const start = await call(host, 'POST', `/mp/quiz/${id}/start`);
    expect(start.status, start.raw).toBe(200);
    return { host, people, id };
  };
  const state = async (id: string): Promise<QuizState> => (await pool.query<{ state: QuizState }>(`SELECT state FROM game_lobbies WHERE id = $1`, [id])).rows[0]!.state;
  const seatOf = async (id: string, who: User): Promise<number> =>
    (await pool.query<{ seat: number }>(`SELECT seat FROM game_lobby_players WHERE lobby_id = $1 AND user_id = $2`, [id, who.id])).rows[0]!.seat;
  /** The present phase's time has run out, as the database's clock sees it, and the engine has settled it. */
  const expire = async (id: string) => {
    await pool.query(
      `UPDATE game_lobbies SET state = jsonb_set(state, '{endsAt}', to_jsonb((extract(epoch FROM now()) * 1000)::bigint - 1000)), due_at = now() - interval '1 second'
        WHERE id = $1`,
      [id],
    );
    await app.multiplayer.advance(id);
  };
  const answer = (who: User, id: string, choice: number) => call(who, 'POST', `/mp/quiz/${id}/moves`, { choice });
  const wrongOf = (right: number) => (right + 1) % 4;

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const repo = new ContentRepository(pool);
    const course = await repo.createCourse({ slug: `quiz-${suffix}`, dialect: 'kurmanji', titleKu: 'Q', titleEn: 'Quiz' });
    courseIds.push(course);
    const unit = await repo.createUnit(course, 1, 'Y', 'Unit');
    const skill = await repo.createSkill(unit, 1, 'S', 'Skill');
    const lesson = await repo.createLesson(skill, 1, 'D', 'Words');
    for (let e = 0; e < WORDS / 6; e++) {
      const pairs = Array.from({ length: 6 }, (_, k) => {
        const i = e * 6 + k;
        return { left: `${tag}${letters(i)}`, right: `meaning ${tag} ${i}` };
      });
      await repo.addExercise(lesson, e + 1, 'match_pairs', { pairs });
    }
    await repo.publishLesson(lesson);
    await bustGamePools(app.cache);
    await bustAvailability(app.cache);
    for (const k of ['quiz:kmr', 'quiz:ckb']) await app.cache.del('mp-availability', k);
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      const ours = `(SELECT id FROM users WHERE email LIKE '%_${suffix}@it.kurda.app' OR id = ANY($1::uuid[]))`;
      await client.query(`DELETE FROM game_lobbies WHERE id IN (SELECT lobby_id FROM game_lobby_players WHERE user_id IN ${ours})`, [childIds]);
      await client.query(`DELETE FROM families WHERE owner_id IN ${ours}`, [childIds]);
      await client.query(`DELETE FROM users WHERE id IN ${ours}`, [childIds]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await removeCourses(pool, courseIds);
    await bustGamePools(app.cache);
    await bustAvailability(app.cache);
    for (const k of ['quiz:kmr', 'quiz:ckb']) await app.cache.del('mp-availability', k);
    await pool.end();
    await app.close();
  });

  describe('the room’s size', () => {
    it('seats eight players for a host who is not a member, whatever they ask for, and refuses the ninth', async () => {
      const host = await person();
      const { id, code } = await room(host, { players: QUIZ_SEATS_PLUS });
      const view = (await call(host, 'GET', `/mp/quiz/${id}`)).body as View;
      // the host's own seat is on top of the players'
      expect(view.maxPlayers).toBe(QUIZ_SEATS_FREE + 1);
      for (let i = 0; i < QUIZ_SEATS_FREE; i++) {
        const p = await person();
        await befriend(pool, host.id, p.id);
        expect((await call(p, 'POST', '/play/join', { code })).status).toBe(200);
      }
      const ninth = await person();
      await befriend(pool, host.id, ninth.id);
      const refused = await call(ninth, 'POST', '/play/join', { code });
      expect(refused.status).toBe(409);
      expect(refused.body.code).toBe('GAME_FULL');
    });

    it('lets any known adult in with the code once the host opens the room to everyone, and only friends otherwise', async () => {
      const host = await person();
      const stranger = await person();
      const kept = await room(host);
      expect((await call(stranger, 'POST', '/play/join', { code: kept.code })).status).toBe(404);
      const open = await room(host, { access: 'open' });
      expect((await call(stranger, 'POST', '/play/join', { code: open.code })).status).toBe(200);
    });

    it('seats fifty players for a Hevalo+ member, decided on the server, and refuses the fifty-first', async () => {
      const host = await person();
      await member(host);
      const { id, code } = await room(host);
      expect(((await call(host, 'GET', `/mp/quiz/${id}`)).body as View).maxPlayers).toBe(QUIZ_SEATS_PLUS + 1);
      await fill(host, id, QUIZ_SEATS_PLUS);
      const extra = await person();
      await befriend(pool, host.id, extra.id);
      const refused = await call(extra, 'POST', '/play/join', { code });
      expect(refused.body.code).toBe('GAME_FULL');
    });

    it('opens a smaller member’s room when asked, and never a bigger one than the game allows', async () => {
      const host = await person();
      await member(host);
      const { id } = await room(host, { players: 12 });
      expect(((await call(host, 'GET', `/mp/quiz/${id}`)).body as View).maxPlayers).toBe(13);
      expect((await call(host, 'POST', '/play/lobbies', { game: 'quiz', settings: { dialect: 'kmr', players: QUIZ_SEATS_PLUS + 1 } })).status).toBe(400);
    });
  });

  describe('a night', () => {
    it('remembers the words a room was asked, and asks the same players new ones first', async () => {
      const host = await person();
      const first = await room(host);
      const players = await fill(host, first.id, 2);
      expect((await call(host, 'POST', `/mp/quiz/${first.id}/start`)).status).toBe(200);
      const asked = (await state(first.id)).questions.map((q) => q.ku);
      const noted = await pool.query<{ n: number }>(`SELECT count(DISTINCT user_id)::int AS n FROM game_seen WHERE game = 'quiz' AND user_id = ANY($1::uuid[])`, [
        players.map((p) => p.id),
      ]);
      expect(noted.rows[0]!.n).toBe(players.length);
      const second = await room(host);
      for (const p of players) expect(await app.multiplayer.join(p.id, second.id)).toBe('joined');
      expect((await call(host, 'POST', `/mp/quiz/${second.id}/start`)).status).toBe(200);
      const again = (await state(second.id)).questions.map((q) => q.ku);
      expect(again.filter((ku) => asked.includes(ku))).toEqual([]);
    });

    it('deals its questions from approved words only, and shows the right answer to nobody before the question closes', async () => {
      const { host, people, id } = await started(5, 2);
      const s = await state(id);
      expect(s.questions).toHaveLength(5);
      const approved = new Set((await new TrustedSources(pool).vocabulary('kmr')).map((w) => w.ku));
      for (const q of s.questions) expect(approved.has(q.ku)).toBe(true);
      const presenting = (await call(host, 'GET', `/mp/quiz/${id}`)).body as View;
      expect(presenting.board!.role).toBe('host');
      expect(presenting.board!.answer).toBeNull();
      expect(presenting.board!.question!.options).toHaveLength(4);
      const playing = (await call(people[0]!, 'GET', `/mp/quiz/${id}`)).body as View;
      expect(playing.board!.role).toBe('player');
      expect(playing.board!.answer).toBeNull();
      // the host presents and never answers
      expect((await answer(host, id, 0)).body).toMatchObject({ code: 'MOVE_REFUSED', details: { reason: 'not-playing' } });
    });

    it('goes on at once when everybody is ready, or the host says so, and never twice', async () => {
      const { host, people, id } = await started(5, 2);
      const done = (who: User, what: 'question' | 'reveal', index: number) => call(who, 'POST', `/mp/quiz/${id}/moves`, { done: what, index });
      // the host closes the question for a player who does not answer
      expect((await answer(people[0]!, id, 0)).status).toBe(200);
      expect((await done(people[0]!, 'question', 0)).body.view.board.phase).toBe('question');
      expect((await done(host, 'question', 0)).body.view.board).toMatchObject({ phase: 'reveal', index: 0, ready: { done: 0, of: 2, mine: false } });
      expect((await done(people[0]!, 'reveal', 0)).body.view.board.ready).toEqual({ done: 1, of: 2, mine: true });
      expect((await done(people[1]!, 'reveal', 0)).body.view.board).toMatchObject({ phase: 'question', index: 1, ready: null });
      // the host's press for the reveal that has just gone passes nothing over
      expect((await done(host, 'reveal', 0)).body.view.board).toMatchObject({ phase: 'question', index: 1 });
      // readiness is no missed turn and no answer
      expect((await state(id)).answers).toEqual({});
    });

    it('lets a host play along instead of presenting: a player like the rest, in a room seating the players alone', async () => {
      const host = await person();
      const { id } = await room(host, { questions: 5, hostPlays: true });
      const open = (await call(host, 'GET', `/mp/quiz/${id}`)).body as View;
      expect(open).toMatchObject({ hostPlays: true, minPlayers: 2, maxPlayers: QUIZ_SEATS_FREE });
      await fill(host, id, 1);
      expect((await call(host, 'POST', `/mp/quiz/${id}/start`)).status).toBe(200);
      const playing = (await call(host, 'GET', `/mp/quiz/${id}`)).body as View;
      expect(playing.board!.role).toBe('player');
      expect((await state(id)).players).toContain(await seatOf(id, host));
      expect((await answer(host, id, 0)).status).toBe(200);
    });

    it('scores a faster right answer higher, takes one answer a question, and refuses one after the question closed', async () => {
      const { people, id } = await started(5, 3);
      const [a, b, c] = people as [User, User, User];
      const right = (await state(id)).questions[0]!.answer;
      expect((await answer(a, id, right)).status).toBe(200);
      const again = await answer(a, id, wrongOf(right));
      expect(again.status).toBe(409);
      expect(again.body.details).toMatchObject({ reason: 'answered' });
      expect((await answer(b, id, right)).status).toBe(200);
      // the second right answer came eight seconds after the first
      const seatB = await seatOf(id, b);
      await pool.query(`UPDATE game_lobbies SET state = jsonb_set(state, $2::text[], to_jsonb((state #>> $2::text[])::bigint + 8000)) WHERE id = $1`, [
        id,
        `{answers,${seatB},at}`,
      ]);
      expect((await answer(c, id, wrongOf(right))).status).toBe(200);
      const closed = await state(id);
      expect(closed.phase).toBe('reveal');
      const [sa, sb, sc] = [await seatOf(id, a), seatB, await seatOf(id, c)];
      expect(closed.scores[String(sa)]!).toBeGreaterThan(closed.scores[String(sb)]!);
      expect(closed.scores[String(sb)]!).toBeGreaterThan(0);
      expect(closed.scores[String(sc)]).toBe(0);
      const shown = (await call(a, 'GET', `/mp/quiz/${id}`)).body as View;
      expect(shown.board!.answer).toBe(right);
      expect(shown.board!.mine!.points).toBe(closed.scores[String(sa)]);

      await expire(id);
      expect((await state(id)).index).toBe(1);
      // the next question's time runs out before anyone answers: an answer now is too late
      await pool.query(
        `UPDATE game_lobbies SET state = jsonb_set(state, '{endsAt}', to_jsonb((extract(epoch FROM now()) * 1000)::bigint - 1000)), due_at = now() - interval '1 second' WHERE id = $1`,
        [id],
      );
      const late = await answer(a, id, 0);
      expect(late.status).toBe(409);
      expect(late.body.details).toMatchObject({ reason: 'closed' });
    });

    it('ends on a podium that pays members: the win and the podium’s Zêr, and placement XP to players, never the host', async () => {
      const { host, people, id } = await started(5, 4);
      const [a, b, c, d] = people as [User, User, User, User];
      for (const who of [a, b, d]) await member(who);
      // a is right every time, b misses one, c misses two and d misses all, so the places are clear
      for (let q = 0; q < 5; q++) {
        const right = (await state(id)).questions[q]!.answer;
        expect((await answer(a, id, right)).status).toBe(200);
        expect((await answer(b, id, q === 0 ? wrongOf(right) : right)).status).toBe(200);
        expect((await answer(c, id, q < 2 ? wrongOf(right) : right)).status).toBe(200);
        expect((await answer(d, id, wrongOf(right))).status).toBe(200);
        await expire(id);
      }
      const done = (await call(a, 'GET', `/mp/quiz/${id}`)).body as View;
      expect(done.status).toBe('finished');
      const place = (who: User, seat: number) => done.results!.find((r) => r.seat === seat)?.place ?? `${who.id} unplaced`;
      expect([place(a, await seatOf(id, a)), place(b, await seatOf(id, b)), place(c, await seatOf(id, c)), place(d, await seatOf(id, d))]).toEqual([1, 2, 3, 4]);
      expect(done.results!.some((r) => r.seat === 1)).toBe(false);
      const zer = async (who: User, reason: string) =>
        (await pool.query<{ n: number }>(`SELECT COALESCE(sum(amount), 0)::int AS n FROM wallet_ledger WHERE user_id = $1 AND currency = 'zer' AND reason = $2`, [who.id, reason]))
          .rows[0]!.n;
      expect(await zer(a, QUIZ_PODIUM_REASON)).toBe(5);
      expect(await zer(a, ONLINE_WIN_REASON)).toBe(2);
      expect(await zer(b, QUIZ_PODIUM_REASON)).toBe(3);
      // third place, but not a member: no Zêr
      expect(await zer(c, QUIZ_PODIUM_REASON)).toBe(0);
      expect(await zer(d, QUIZ_PODIUM_REASON)).toBe(0);
      const xp = await pool.query<{ user_id: string; xp_awarded: number | null }>(`SELECT user_id, xp_awarded FROM game_lobby_players WHERE lobby_id = $1`, [id]);
      expect(xp.rows.find((r) => r.user_id === host.id)!.xp_awarded ?? 0).toBe(0);
      expect(xp.rows.find((r) => r.user_id === a.id)!.xp_awarded).toBeGreaterThan(0);
    });

    it('pays no podium in a room of fewer than four accounts', async () => {
      const { people, id } = await started(5, 2);
      for (const who of people) await member(who);
      for (let q = 0; q < 5; q++) {
        const right = (await state(id)).questions[q]!.answer;
        await answer(people[0]!, id, right);
        await answer(people[1]!, id, wrongOf(right));
        await expire(id);
      }
      const podium = await pool.query(`SELECT 1 FROM wallet_ledger WHERE user_id = ANY($1::uuid[]) AND reason = $2`, [people.map((p) => p.id), QUIZ_PODIUM_REASON]);
      expect(podium.rows).toHaveLength(0);
      // the win still pays in a room of two
      const win = await pool.query(`SELECT 1 FROM wallet_ledger WHERE user_id = $1 AND reason = $2`, [people[0]!.id, ONLINE_WIN_REASON]);
      expect(win.rows).toHaveLength(1);
    });
  });

  describe('children', () => {
    /** A parent with a child's profile in their family, and the child signed in on their own phone. */
    const family = async (): Promise<{ parent: User; child: User }> => {
      const res = await app.inject({
        method: 'POST',
        url: '/auth/register',
        payload: {
          email: `qzp${n}_${suffix}@it.kurda.app`,
          username: `qzp${n++}_${suffix}`.slice(0, 30),
          password: 'a-strong-password1',
          acceptTerms: true,
          ...bornYearsAgo(36),
        },
        remoteAddress: `10.161.250.${(ip++ % 200) + 1}`,
      });
      expect(res.statusCode, res.body).toBe(201);
      await activate(app, pool, res);
      const parent = { id: res.json().user.id as string, token: res.json().tokens.accessToken as string };
      const made = await call(parent, 'POST', '/me/family/children', { name: 'Rojîn', ...bornYearsAgo(9), avatar: 'default-03', consent: true });
      expect(made.status, made.raw).toBe(201);
      const childId = made.body.child.userId as string;
      childIds.push(childId);
      const tokens = await issueTokenPair(config, pool, { id: childId, token_version: 0 });
      return { parent, child: { id: childId, token: tokens.accessToken } };
    };

    it('lets a child join and play a room their own family hosts, on routes of their own', async () => {
      const { parent, child } = await family();
      const { id, code } = await room(parent);
      const friend = (await fill(parent, id, 1))[0]!;
      const joined = await call(child, 'POST', '/me/family/quiz/join', { code });
      expect(joined.status, joined.raw).toBe(200);
      expect((joined.body as View).players.some((p) => p.isMe)).toBe(true);
      // the child is named to the family, and stays a stranger’s “player” to everyone else
      const parentSees = ((await call(parent, 'GET', `/mp/quiz/${id}`)).body as View).players.find((p) => !p.isMe && !p.isHost && p.name === 'Rojîn');
      expect(parentSees).toBeDefined();
      const friendSees = ((await call(friend, 'GET', `/mp/quiz/${id}`)).body as View).players.filter((p) => p.name === 'Rojîn');
      expect(friendSees).toHaveLength(0);
      expect((await call(parent, 'POST', `/mp/quiz/${id}/start`)).status).toBe(200);
      const right = (await state(id)).questions[0]!.answer;
      expect((await call(child, 'POST', `/me/family/quiz/${id}/moves`, { choice: right })).status).toBe(200);
      const seen = (await call(child, 'GET', `/me/family/quiz/${id}`)).body as View;
      expect(seen.board!.mine!.choice).toBe(right);
      expect((await call(child, 'POST', `/me/family/quiz/${id}/leave`)).status).toBe(200);
    });

    it('lets a child join by the one code join and play on the tables’ shared child paths', async () => {
      const { parent, child } = await family();
      const { id, code } = await room(parent);
      await fill(parent, id, 1);
      const joined = await call(child, 'POST', '/me/code-games/join', { code });
      expect(joined.status, joined.raw).toBe(200);
      expect(joined.body).toEqual({ game: 'quiz', lobbyId: id });
      expect((await call(parent, 'POST', `/mp/quiz/${id}/start`)).status).toBe(200);
      const right = (await state(id)).questions[0]!.answer;
      expect((await call(child, 'POST', `/me/code-games/mp/${id}/moves`, { choice: right })).status).toBe(200);
      expect(((await call(child, 'GET', `/me/code-games/mp/${id}`)).body as View).board!.mine!.choice).toBe(right);
      expect((await call(child, 'POST', `/me/code-games/mp/${id}/leave`)).status).toBe(200);
      // the table's own routes stay closed to the child
      expect((await call(child, 'GET', `/mp/quiz/${id}`)).body.code).toBe('CHILD_PROFILE');
    });

    it('keeps a child out of any other room, and out of the online games’ own routes', async () => {
      const { child } = await family();
      const stranger = await person();
      const { code } = await room(stranger);
      expect((await call(child, 'POST', '/me/family/quiz/join', { code })).status).toBe(404);
      expect((await call(child, 'POST', '/play/join', { code })).body.code).toBe('CHILD_PROFILE');
      // and an adult is not a child: these routes are not theirs
      expect((await call(stranger, 'POST', '/me/family/quiz/join', { code })).status).toBe(404);
    });

    it('keeps a child out of an open room until their parent lets them join code games, and then hides them from strangers', async () => {
      const { parent, child } = await family();
      const stranger = await person();
      const { id, code } = await room(stranger, { access: 'open' });
      expect((await call(child, 'POST', '/me/family/quiz/join', { code })).status).toBe(404);
      const page = await call(parent, 'PATCH', `/me/family/children/${child.id}`, { codeGamesAllowed: true });
      expect(page.body.codeGamesAllowed).toBe(true);
      expect((await call(child, 'POST', '/me/family/quiz/join', { code })).status).toBe(200);
      const seen = ((await call(stranger, 'GET', `/mp/quiz/${id}`)).body as View).players;
      expect(seen.filter((p) => !p.isHost).map((p) => p.name)).toEqual([null]);
    });

    it('takes a child out of an open room at their next look once their parent turns code games off', async () => {
      const { parent, child } = await family();
      const stranger = await person();
      const waiting = await room(stranger, { access: 'open' });
      const playing = await room(stranger, { access: 'open' });
      await fill(stranger, playing.id, 1);
      expect((await call(parent, 'PATCH', `/me/family/children/${child.id}`, { codeGamesAllowed: true })).status).toBe(200);
      expect((await call(child, 'POST', '/me/code-games/join', { code: waiting.code })).status).toBe(200);
      expect((await call(child, 'POST', '/me/code-games/join', { code: playing.code })).status).toBe(200);
      expect((await call(stranger, 'POST', `/mp/quiz/${playing.id}/start`)).status).toBe(200);
      expect((await call(parent, 'PATCH', `/me/family/children/${child.id}`, { codeGamesAllowed: false })).status).toBe(200);
      // the waiting room: the child's seat is given up
      expect((await call(child, 'GET', `/me/code-games/mp/${waiting.id}`)).status).toBe(404);
      expect(((await call(stranger, 'GET', `/mp/quiz/${waiting.id}`)).body as View).players.filter((p) => !p.isHost)).toEqual([]);
      // the game under way: no more answers, and the game is gone for the child
      const right = (await state(playing.id)).questions[0]!.answer;
      expect((await call(child, 'POST', `/me/code-games/mp/${playing.id}/moves`, { choice: right })).status).toBe(404);
      expect((await call(child, 'GET', `/me/family/quiz/${playing.id}`)).status).toBe(404);
      const seat = await pool.query<{ left_at: Date | null }>(`SELECT left_at FROM game_lobby_players WHERE lobby_id = $1 AND user_id = $2`, [playing.id, child.id]);
      expect(seat.rows[0]?.left_at).not.toBeNull();
    });
  });
});

function letters(i: number): string {
  const abc = 'abcdefghijklmnopqrstuvwxyz';
  return i < 26 ? abc[i]! : abc[Math.floor(i / 26)]! + abc[i % 26]!;
}
