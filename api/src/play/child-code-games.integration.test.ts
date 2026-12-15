/**
 * A child's profile in games with a code, against real Postgres: one join by code for every game where nobody writes
 * to anyone, the family's own games without the parent's switch and anyone's open one only with it, play on paths of
 * the child's own, and the child nameless to every stranger at the table.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { dictionaryKey, letterKey, type PlayGame } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { issueTokenPair } from '../auth/tokens.js';
import { activate } from '../test/activate.js';
import { bornYearsAgo } from '../test/age.js';
import { deleteStories, insertStory } from '../test/story-fixtures.js';

const DATABASE_URL = process.env.DATABASE_URL;
const REDIS_URL = process.env.REDIS_URL;

const WORDS = ['malan', 'kurdi', 'rojan', 'zarok', 'aveji', 'bajar', 'welat', 'zanik'];

interface User {
  id: string;
  token: string;
}
interface Seat {
  seat: number;
  name: string | null;
  isMe: boolean;
}

describe.skipIf(!DATABASE_URL)('play: a child’s games with a code (integration)', () => {
  const config = loadConfig({ DATABASE_URL, ...(REDIS_URL ? { REDIS_URL } : {}), NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  let app: FastifyInstance;
  let pool: pg.Pool;
  const suffix = Date.now().toString(36);
  const entryIds: string[] = [];
  const storyIds: string[] = [];
  const childIds: string[] = [];
  let n = 0;
  let ip = 0;

  const register = async (years = 30): Promise<User> => {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: {
        email: `ccg${n}_${suffix}@it.kurda.app`,
        username: `ccg${n++}_${suffix}`.slice(0, 30),
        password: 'a-strong-password1',
        acceptTerms: true,
        ...bornYearsAgo(years),
      },
      remoteAddress: `10.163.${Math.floor(ip / 200)}.${(ip++ % 200) + 1}`,
    });
    expect(res.statusCode, res.body).toBe(201);
    await activate(app, pool, res);
    return { id: res.json().user.id, token: res.json().tokens.accessToken };
  };
  const call = async (who: User, method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: unknown) => {
    const res = await app.inject({
      method,
      url,
      headers: { authorization: `Bearer ${who.token}` },
      ...(payload !== undefined ? { payload: payload as object } : {}),
      remoteAddress: `10.163.250.${(ip++ % 200) + 1}`,
    });
    return { status: res.statusCode, body: res.body ? res.json() : null, raw: res.body };
  };
  /** A parent with a child's profile, the child signed in on their own phone. */
  const family = async (): Promise<{ parent: User; child: User }> => {
    const parent = await register(36);
    const made = await call(parent, 'POST', '/me/family/children', { name: 'Rojîn', ...bornYearsAgo(9), avatar: 'default-03', consent: true });
    expect(made.status, made.raw).toBe(201);
    const childId = made.body.child.userId as string;
    childIds.push(childId);
    const tokens = await issueTokenPair(config, pool, { id: childId, token_version: 0 });
    return { parent, child: { id: childId, token: tokens.accessToken } };
  };
  const allow = async (parent: User, child: User, on = true) => {
    const page = await call(parent, 'PATCH', `/me/family/children/${child.id}`, { codeGamesAllowed: on });
    expect(page.status, page.raw).toBe(200);
  };
  const path: Record<'wordle-battle' | 'rhyme-match', { own: string; child: string; settings: Record<string, unknown> }> = {
    'wordle-battle': { own: '/wordle/battles', child: '/me/code-games/wordle', settings: { difficulty: 'medium' } },
    'rhyme-match': { own: '/rhyme/matches', child: '/me/code-games/rhyme', settings: { dialect: 'kurmanci' } },
  };
  /** A lobby of `game` opened by `host`, with its code. */
  const lobby = async (game: 'wordle-battle' | 'rhyme-match', host: User, access: 'friends' | 'open'): Promise<{ id: string; code: string }> => {
    const made = await call(host, 'POST', '/play/lobbies', { game, settings: { ...path[game].settings, access } });
    expect(made.status, made.raw).toBe(201);
    const id = made.body.lobbyId as string;
    const code = (await call(host, 'GET', `${path[game].own}/${id}`)).body.code as string;
    return { id, code };
  };
  const join = (child: User, code: string) => call(child, 'POST', '/me/code-games/join', { code });

  beforeAll(async () => {
    app = buildApp(config);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    for (const w of WORDS) {
      const r = await pool.query<{ id: string }>(
        `INSERT INTO dict_entries (headword, headword_normalized, headword_folded, dialect, in_games)
         VALUES ($1, $2, $3, 'kurmanji', true) RETURNING id`,
        [w, letterKey(w), dictionaryKey(w)],
      );
      entryIds.push(r.rows[0]!.id);
    }
  });

  afterAll(async () => {
    await deleteStories(pool, storyIds);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      const ours = `(SELECT id FROM users WHERE email LIKE '%_${suffix}@it.kurda.app' OR id = ANY($1::uuid[]))`;
      await client.query(`DELETE FROM families WHERE owner_id IN ${ours}`, [childIds]);
      await client.query(`DELETE FROM users WHERE id IN ${ours}`, [childIds]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    if (entryIds.length) await pool.query(`DELETE FROM dict_entries WHERE id = ANY($1)`, [entryIds]);
    await pool.end();
    await app.close();
  });

  it('joins the family’s own games without the parent’s switch, and a stranger’s open one only with it', async () => {
    const { parent, child } = await family();
    const stranger = await register();
    expect((await call(child, 'GET', '/me/code-games')).body).toEqual({ allowed: false });
    for (const game of ['wordle-battle', 'rhyme-match'] as const) {
      const own = await lobby(game, parent, 'friends');
      const joined = await join(child, own.code);
      expect(joined.status, joined.raw).toBe(200);
      expect(joined.body).toEqual({ game, lobbyId: own.id });
      const open = await lobby(game, stranger, 'open');
      expect((await join(child, open.code)).status, game).toBe(404);
    }
    await allow(parent, child);
    expect((await call(child, 'GET', '/me/code-games')).body).toEqual({ allowed: true });
    for (const game of ['wordle-battle', 'rhyme-match'] as const) {
      const open = await lobby(game, stranger, 'open');
      expect((await join(child, open.code)).body, game).toEqual({ game, lobbyId: open.id });
      // a stranger's friends game stays closed, whatever the switch says
      const closed = await lobby(game, stranger, 'friends');
      expect((await join(child, closed.code)).status, game).toBe(404);
    }
  });

  it('never joins a game where players write to each other, even the family’s own', async () => {
    const { parent, child } = await family();
    await allow(parent, child);
    const story = await insertStory(pool, { slug: `ccg-${suffix}`, questions: 6 });
    storyIds.push(story.id);
    const made = await call(parent, 'POST', '/play/lobbies', {
      game: 'stories' satisfies PlayGame,
      settings: { mode: 'duo', storyId: story.id, questionCount: 3, timerSeconds: 0, textDuring: 'visible', access: 'friends' },
    });
    expect(made.status, made.raw).toBe(201);
    const code = (await call(parent, 'GET', `/story-games/${made.body.lobbyId}`)).body.code as string;
    expect((await join(child, code)).status).toBe(404);
  });

  it('plays a word battle on its own paths, nameless to the stranger who hosts it', async () => {
    const { parent, child } = await family();
    await allow(parent, child);
    const host = await register();
    const { id, code } = await lobby('wordle-battle', host, 'open');
    expect((await join(child, code)).status).toBe(200);
    expect((await call(host, 'POST', `/wordle/battles/${id}/start`)).status).toBe(200);
    const mine = await call(child, 'GET', `/me/code-games/wordle/${id}`);
    expect(mine.status, mine.raw).toBe(200);
    expect(mine.body.me).not.toBeNull();
    const guess = await call(child, 'POST', `/me/code-games/wordle/${id}/guesses`, { word: 'malan' });
    expect(guess.status, guess.raw).toBe(200);
    expect(guess.body.me.guesses).toHaveLength(1);
    // the host sees "Player N", never the child's name
    const hostSees = (await call(host, 'GET', `/wordle/battles/${id}`)).body as { players: Seat[] };
    expect(hostSees.players.filter((p) => !p.isMe).map((p) => p.name)).toEqual([null]);
    // the battle's own routes are not the child's, and the child's are not an adult's
    expect((await call(child, 'GET', `/wordle/battles/${id}`)).body.code).toBe('CHILD_PROFILE');
    expect((await call(host, 'GET', `/me/code-games/wordle/${id}`)).status).toBe(404);
    expect((await call(child, 'POST', `/me/code-games/wordle/${id}/leave`)).status).toBe(200);
    expect((await call(host, 'POST', `/wordle/battles/${id}/leave`)).status).toBe(200);
    const results = await call(child, 'GET', `/me/code-games/wordle/${id}/results`);
    expect(results.status, results.raw).toBe(200);
    expect(results.body.ranking).toHaveLength(2);
  });

  it('plays a rhyme match on its own paths', async () => {
    const { parent, child } = await family();
    const { id, code } = await lobby('rhyme-match', parent, 'friends');
    expect((await join(child, code)).status).toBe(200);
    expect((await call(parent, 'POST', `/rhyme/matches/${id}/start`)).status).toBe(200);
    const seen = await call(child, 'GET', `/me/code-games/rhyme/${id}`);
    expect(seen.status, seen.raw).toBe(200);
    expect(seen.body.status).toBe('active');
    const sent = await call(child, 'POST', `/me/code-games/rhyme/${id}/submissions`, { word: 'bajar' });
    expect(sent.status, sent.raw).toBe(200);
    // the parent knows the child by name: they share a family
    const parentSees = (await call(parent, 'GET', `/rhyme/matches/${id}`)).body as { players: Seat[] };
    expect(parentSees.players.find((p) => !p.isMe)?.name).toBe('Rojîn');
    expect((await call(child, 'POST', `/rhyme/matches/${id}/submissions`, { word: 'welat' })).body.code).toBe('CHILD_PROFILE');
    expect((await call(child, 'POST', `/me/code-games/rhyme/${id}/leave`)).status).toBe(200);
  });

  it('leaves a stranger’s open game at the next look once the parent turns code games off', async () => {
    const { parent, child } = await family();
    await allow(parent, child);
    const host = await register();
    const battle = await lobby('wordle-battle', host, 'open');
    expect((await join(child, battle.code)).status).toBe(200);
    expect((await call(host, 'POST', `/wordle/battles/${battle.id}/start`)).status).toBe(200);
    const match = await lobby('rhyme-match', host, 'open');
    expect((await join(child, match.code)).status).toBe(200);
    await allow(parent, child, false);
    // a battle under way: the child is out of it, and gone for good
    expect((await call(child, 'POST', `/me/code-games/wordle/${battle.id}/guesses`, { word: 'malan' })).status).toBe(404);
    expect((await call(child, 'GET', `/me/code-games/wordle/${battle.id}`)).status).toBe(404);
    const seat = await pool.query<{ left_at: Date | null }>(`SELECT left_at FROM wordle_battle_players WHERE battle_id = $1 AND user_id = $2`, [battle.id, child.id]);
    expect(seat.rows[0]?.left_at).not.toBeNull();
    // a lobby: the child's seat is given up, and the host sees only themselves
    expect((await call(child, 'GET', `/me/code-games/rhyme/${match.id}`)).status).toBe(404);
    const left = await pool.query(`SELECT 1 FROM rhyme_match_players WHERE match_id = $1 AND user_id = $2`, [match.id, child.id]);
    expect(left.rowCount).toBe(0);
    expect((await join(child, match.code)).status).toBe(404);
  });

  it('leaves a game hosted by someone who left the family, and stays in their parent’s own', async () => {
    const { parent, child } = await family();
    const aunt = await register();
    const { code } = (await call(parent, 'POST', '/me/family/invite')).body as { code: string };
    expect((await call(aunt, 'POST', '/me/family/join', { code })).status).toBe(200);
    const theirs = await lobby('wordle-battle', aunt, 'friends');
    expect((await join(child, theirs.code)).status).toBe(200);
    const ours = await lobby('rhyme-match', parent, 'friends');
    expect((await join(child, ours.code)).status).toBe(200);
    expect((await call(aunt, 'POST', '/me/family/leave')).status).toBe(200);
    expect((await call(child, 'GET', `/me/code-games/wordle/${theirs.id}`)).status).toBe(404);
    expect((await call(child, 'GET', `/me/code-games/rhyme/${ours.id}`)).status).toBe(200);
  });

  it('joins their parent’s friends game, known by name, even when the two are in no family', async () => {
    const { parent, child } = await family();
    expect((await call(parent, 'DELETE', '/me/family')).status).toBe(200);
    const { id, code } = await lobby('rhyme-match', parent, 'friends');
    expect((await join(child, code)).status).toBe(200);
    const parentSees = (await call(parent, 'GET', `/rhyme/matches/${id}`)).body as { players: Seat[] };
    expect(parentSees.players.find((p) => !p.isMe)?.name).toBe('Rojîn');
  });

  it('never joins a stranger’s friends game through a friendship, whatever the switch says', async () => {
    const { parent, child } = await family();
    await allow(parent, child);
    const stranger = await register();
    // children cannot make friends; a friendship that got there anyway still opens nothing
    await pool.query(
      `INSERT INTO friendships (user_lo, user_hi, status, requested_by, responded_at) VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid), 'accepted', $1, now())`,
      [stranger.id, child.id],
    );
    for (const game of ['wordle-battle', 'rhyme-match'] as const) {
      const closed = await lobby(game, stranger, 'friends');
      expect((await join(child, closed.code)).status, game).toBe(404);
    }
  });
});
