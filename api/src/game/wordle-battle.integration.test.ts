/** Pêşbaziya Peyvan multiplayer flow against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { dictionaryKey, letterKey } from '@kurda/shared';
import pg from 'pg';
import { WordleBattleService } from './wordle-battle-service.js';
import { befriend } from '../test/social.js';

const DATABASE_URL = process.env.DATABASE_URL;

/**
 * Eight 5-letter words for the medium pool and as valid guesses, spelt so no seeded game word shares them: a real word
 * here (bajar) has the migrations' meaning too, so a target that was "one of ours" could still come with a gloss.
 */
const CONSONANTS = 'bcdfghjklmnpqrstvwxz';
const MEDIUM = ((): string[] => {
  const words = new Set<string>();
  while (words.size < 8) words.add(Array.from({ length: 5 }, () => CONSONANTS[Math.floor(Math.random() * CONSONANTS.length)]).join(''));
  return [...words];
})();

describe.skipIf(!DATABASE_URL)('wordle battle (integration)', () => {
  let pool: pg.Pool;
  let svc: WordleBattleService;
  const entryIds: string[] = [];
  const userIds: string[] = [];
  const suffix = Math.random().toString(36).slice(2, 8);

  const makeUser = async (): Promise<string> => {
    const n = userIds.length;
    const res = await pool.query<{ id: string }>(
      `INSERT INTO users (email, username) VALUES ($1, $2) RETURNING id`,
      [`wb_${n}_${suffix}@it.kurda.app`, `wb_${n}_${suffix}`],
    );
    userIds.push(res.rows[0]!.id);
    return res.rows[0]!.id;
  };
  const targetOf = async (battleId: string): Promise<string> =>
    (await pool.query<{ target: string }>(`SELECT target FROM wordle_battles WHERE id = $1`, [battleId])).rows[0]!.target;
  const streakOf = async (userId: string): Promise<number> =>
    (await pool.query<{ current_streak: number }>(`SELECT current_streak FROM user_streaks WHERE user_id = $1`, [userId])).rows[0]?.current_streak ?? 0;
  const ledgerXp = async (userId: string): Promise<number> =>
    Number((await pool.query<{ sum: string }>(`SELECT COALESCE(SUM(amount),0) sum FROM xp_ledger WHERE user_id = $1 AND source = 'wordle_battle'`, [userId])).rows[0]!.sum);

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    svc = new WordleBattleService(pool);
    for (const w of MEDIUM) {
      const r = await pool.query<{ id: string }>(
        `INSERT INTO dict_entries (headword, headword_normalized, headword_folded, dialect, in_games)
         VALUES ($1, $2, $3, 'kurmanji', true) RETURNING id`,
        [w, letterKey(w), dictionaryKey(w)],
      );
      entryIds.push(r.rows[0]!.id);
    }
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      if (userIds.length) await client.query(`DELETE FROM users WHERE id = ANY($1)`, [userIds]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    if (entryIds.length) await pool.query(`DELETE FROM dict_entries WHERE id = ANY($1)`, [entryIds]);
    await pool.end();
  });

  it('runs a full match: same word, hidden opponents, placement + XP', async () => {
    const host = await makeUser();
    const p2 = await makeUser();
    // a battle is for the host's friends (play/access.ts)
    await befriend(pool, host, p2);
    const created = await svc.create(host, { difficulty: 'medium' });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const battleId = created.battle.id;

    // can't guess before start
    const early = await svc.guess(battleId, host, MEDIUM[0]!);
    expect(early.ok).toBe(false);
    if (!early.ok) expect(early.reason).toBe('not-active');

    // join + start
    expect((await svc.join(battleId, p2)).ok).toBe(true);
    // a non-host can't start; then the host starts
    expect((await svc.start(battleId, p2)).ok).toBe(false);
    expect((await svc.start(battleId, host)).ok).toBe(true);

    // can't join once active
    const late = await makeUser();
    await befriend(pool, host, late);
    const lateJoin = await svc.join(battleId, late);
    expect(lateJoin.ok).toBe(false);
    if (!lateJoin.ok) expect(lateJoin.reason).toBe('not-open');

    const target = await targetOf(battleId);

    // host solves in one guess
    const win = await svc.guess(battleId, host, target);
    expect(win.ok).toBe(true);
    if (win.ok) {
      expect(win.battle.me!.solved).toBe(true);
      // opponents expose progress/finish only — never their letters, nor their
      // account id: they are known by seat
      expect(win.battle.opponents.map((o) => o.userId)).toEqual(['seat:2']);
      const opp = win.battle.opponents[0]!;
      expect(opp).toBeTruthy();
      expect(opp).not.toHaveProperty('guesses');
      // the one who is done reads the word; the one still at it does not
      expect(win.battle.target).toBe(target);
    }
    expect(await svc.state(battleId, p2)).toMatchObject({ status: 'active', target: null, meanings: null });

    // p2 exhausts six wrong guesses → lost; that finalises the match
    const wrongs = MEDIUM.filter((w) => w !== target).slice(0, 6);
    for (const w of wrongs) await svc.guess(battleId, p2, w);
    const p2state = await svc.state(battleId, p2);
    expect(p2state.status).toBe('finished');
    expect(p2state.target).toBe(target); // revealed post-match

    // BOLA: a non-participant cannot read another battle's results
    const outsider = await makeUser();
    expect(await svc.results(battleId, outsider)).toBeNull();

    // results: host wins (rank 1) with more XP than the non-solver
    const results = await svc.results(battleId, host);
    expect(results).toBeTruthy();
    // the viewer's own row carries their id; everyone else's is a seat
    const hostRow = results!.ranking.find((r) => r.userId === host)!;
    const p2Row = results!.ranking.find((r) => r.userId === 'seat:2')!;
    expect(hostRow.rank).toBe(1);
    expect(hostRow.solved).toBe(true);
    expect(p2Row.solved).toBe(false);
    expect(hostRow.guesses.length).toBe(1); // full history revealed
    expect(hostRow.xpAwarded!).toBeGreaterThan(p2Row.xpAwarded!);
    // what the word means goes to everyone with it; the test's own made-up words have no card and no gloss anywhere, but
    // the pool also holds the dictionary's game words, which may carry one
    if (MEDIUM.includes(await targetOf(battleId))) expect(results!.meanings).toEqual({});
    else expect(Object.values(results!.meanings).every((m) => typeof m === 'string' && m.length > 0)).toBe(true);

    // XP actually landed in the ledger, and is idempotent (no double-award)
    expect(await ledgerXp(host)).toBe(hostRow.xpAwarded);
    expect(await ledgerXp(p2)).toBe(p2Row.xpAwarded);
    // a battle two people raced counts the day for both, as a solo round does
    expect(await streakOf(host)).toBe(1);
    expect(await streakOf(p2)).toBe(1);
  });

  it('shows the word to a player who would rather see it, and lets the others play on', async () => {
    const [host, p2] = [await makeUser(), await makeUser()];
    await befriend(pool, host, p2);
    const created = await svc.create(host, { difficulty: 'medium' });
    if (!created.ok) throw new Error('no battle');
    const id = created.battle.id;
    await svc.join(id, p2);
    expect(await svc.giveUp(id, host)).toEqual({ ok: false, reason: 'not-active' });
    await svc.start(id, host);
    const target = await targetOf(id);
    const shown = await svc.giveUp(id, host);
    expect(shown.ok && shown.battle).toMatchObject({ status: 'active', target, me: { status: 'lost', solved: false, remainingAttempts: 6 } });
    // they stay in the battle: the other sees them done, not gone, and still races
    const other = await svc.state(id, p2);
    expect(other).toMatchObject({ status: 'active', target: null, opponents: [{ finished: true, gone: false }] });
    expect(await svc.guess(id, host, target)).toEqual({ ok: false, reason: 'finished' });
    expect((await svc.guess(id, p2, target)).ok).toBe(true);
    expect((await svc.state(id, host)).status).toBe('finished');
    expect(await svc.giveUp(id, await makeUser())).toEqual({ ok: false, reason: 'not-found' });
  });

  it('pays nobody for a battle that was started and walked away from', async () => {
    const host = await makeUser();
    const p2 = await makeUser();
    await befriend(pool, host, p2);
    const created = await svc.create(host, { difficulty: 'medium' });
    if (!created.ok) throw new Error('create failed');
    const battleId = created.battle.id;
    expect((await svc.join(battleId, p2)).ok).toBe(true);
    expect((await svc.start(battleId, host)).ok).toBe(true);
    // nobody types a word: both leave, and the battle ends with the two of them tied on nothing
    await svc.leave(battleId, host);
    await svc.leave(battleId, p2);
    expect((await svc.state(battleId, host)).status).toBe('finished');
    const results = await svc.results(battleId, host);
    for (const row of results!.ranking) expect(row.xpAwarded ?? 0).toBe(0);
    expect(await ledgerXp(host)).toBe(0);
    expect(await ledgerXp(p2)).toBe(0);
    // nor does a battle nobody raced count anyone’s day
    expect(await streakOf(host)).toBe(0);
    expect(await streakOf(p2)).toBe(0);
  });

  it('pays only the one who raced when the other never made a guess', async () => {
    const host = await makeUser();
    const p2 = await makeUser();
    await befriend(pool, host, p2);
    const created = await svc.create(host, { difficulty: 'medium' });
    if (!created.ok) throw new Error('create failed');
    const battleId = created.battle.id;
    await svc.join(battleId, p2);
    await svc.start(battleId, host);
    // one guess from the host, none from the other, who leaves: a race needs two to have raced
    await svc.guess(battleId, host, MEDIUM[0]!);
    await svc.leave(battleId, p2);
    await svc.leave(battleId, host);
    expect(await ledgerXp(host)).toBe(0);
    expect(await ledgerXp(p2)).toBe(0);
  });

  it('rejects guesses from a non-member and needs two players to start', async () => {
    const host = await makeUser();
    const created = await svc.create(host, { difficulty: 'medium' });
    if (!created.ok) return;
    // solo can't start
    const start = await svc.start(created.battle.id, host);
    expect(start.ok).toBe(false);
    if (!start.ok) expect(start.reason).toBe('need-two');

    // to someone not in it, the battle does not exist at all: "not started yet"
    // would tell a stranger it was there
    const stranger = await makeUser();
    const g = await svc.guess(created.battle.id, stranger, MEDIUM[0]!);
    expect(g.ok).toBe(false);
    if (!g.ok) expect(g.reason).toBe('not-found');
  });
});
