/**
 * Peyvok's targets against real Postgres: only words the dialect's keyboard can
 * type, however the pool is curated.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { dictionaryKey, letterKey } from '@kurda/shared';
import { loadWordlePool, recentTargets } from './word-pool.js';
import { WordleService } from './wordle-service.js';
import { WordleBattleService } from './wordle-battle-service.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('the Wordle word pool (integration)', () => {
  let pool: pg.Pool;
  const suffix = Math.random().toString(36).slice(2, 8);

  async function seedWord(client: Pick<pg.Pool, 'query'>, headword: string, dialect: string): Promise<void> {
    await client.query(
      `INSERT INTO dict_entries (headword, headword_normalized, headword_folded, dialect, in_games)
       VALUES ($1, $2, $3, $4, true)`,
      [headword, letterKey(headword), dictionaryKey(headword), dialect],
    );
  }

  /** Run with a pool of only `words` and no daily word set yet, inside a rolled-back transaction, so nobody else sees the change. */
  async function withPool<T>(words: Array<[string, string]>, run: (client: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`UPDATE dict_entries SET in_games = false WHERE in_games`);
      await client.query(`DELETE FROM wordle_daily`);
      await client.query(`DELETE FROM wordle_games`);
      for (const [w, d] of words) await seedWord(client, w, d);
      return await run(client);
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      client.release();
    }
  }

  /** A pool over one open transaction: queries run in it, and a transaction the service begins is a savepoint. */
  function inside(client: pg.PoolClient): pg.Pool {
    const nested = (sql: unknown): unknown =>
      sql === 'BEGIN' ? 'SAVEPOINT service_tx' : sql === 'COMMIT' ? 'RELEASE SAVEPOINT service_tx' : sql === 'ROLLBACK' ? 'ROLLBACK TO SAVEPOINT service_tx' : sql;
    const query = ((sql: unknown, params?: unknown[]) => client.query(nested(sql) as string, params)) as pg.PoolClient['query'];
    return { query, connect: async () => ({ query, release: () => undefined }) } as unknown as pg.Pool;
  }

  let userId = '';

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const res = await pool.query<{ id: string }>(
      `INSERT INTO users (email, username) VALUES ($1, $2) RETURNING id`,
      [`wordpool_${suffix}@it.kurda.app`, `wordpool_${suffix}`],
    );
    userId = res.rows[0]!.id;
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await pool.end();
  });

  it('leaves out Soranî words and words with a letter the keyboard does not have', async () => {
    const words = await withPool(
      [
        ['mala', 'kurmanji'],
        ['çîrok', 'kurmanji'],
        ['کورد', 'sorani'],
        ['kafé', 'kurmanji'],
        ['roj', 'zazaki'],
      ],
      (client) => loadWordlePool(client),
    );
    expect(words.sort()).toEqual(['mala', 'çîrok'].sort());
  });

  it('never sets a daily or practice Peyvok the player could not type', async () => {
    await withPool(
      [
        ['mala', 'kurmanji'],
        ['کورد', 'sorani'],
        ['kafé', 'kurmanji'],
      ],
      async (client) => {
        // the transaction stands in for the pool; the service's own transaction becomes a savepoint inside it
        const wordle = new WordleService(inside(client));
        for (let i = 0; i < 8; i++) {
          const res = await wordle.startPractice(userId, 'easy');
          expect(res.ok).toBe(true);
          if (res.ok) expect(res.game.targetLength).toBe(4);
        }
        const targets = await client.query<{ target: string }>(
          `SELECT DISTINCT target FROM wordle_games WHERE user_id = $1`,
          [userId],
        );
        expect(targets.rows.map((r) => r.target)).toEqual(['mala']);

        const daily = await wordle.startDaily(userId, 'easy');
        expect(daily.ok).toBe(true);
        const row = await client.query<{ target: string }>(
          `SELECT target FROM wordle_games WHERE user_id = $1 AND mode = 'daily'`,
          [userId],
        );
        expect(row.rows[0]!.target).toBe('mala');
      },
    );
  });

  it('plays Soranî from the Soranî game words as its keyboard writes them, with a daily word of its own', async () => {
    await withPool(
      [
        ['mala', 'kurmanji'],
        ['کورد', 'sorani'],
        // the Arabic ه the course writes and the Soranî ھ are one word, set once
        ['هەنار', 'sorani'],
        ['ھەنار', 'sorani'],
      ],
      async (client) => {
        expect((await loadWordlePool(client, 'ckb')).sort()).toEqual(['ھەنار', 'کورد'].sort());
        expect(await loadWordlePool(client)).toEqual(['mala']);

        const wordle = new WordleService(inside(client));
        const practice = await wordle.startPractice(userId, 'medium', 'ckb');
        expect(practice.ok && practice.game.dialect).toBe('ckb');
        if (!practice.ok) return;
        expect(practice.game.targetLength).toBe(5);
        // typed with the Arabic ه, the guess is read as the keyboard's ھ
        const won = await wordle.guess(userId, practice.game.id, 'هەنار');
        expect(won.ok && won.game.status).toBe('won');

        const kurmanci = await wordle.startDaily(userId, 'easy');
        const sorani = await wordle.startDaily(userId, 'easy', { dialect: 'ckb' });
        expect(kurmanci.ok && sorani.ok).toBe(true);
        const rows = await client.query<{ dialect: string; target: string }>(
          `SELECT dialect, target FROM wordle_games WHERE user_id = $1 AND mode = 'daily' ORDER BY dialect`,
          [userId],
        );
        expect(rows.rows).toEqual([
          { dialect: 'ckb', target: 'کورد' },
          { dialect: 'kmr', target: 'mala' },
        ]);
      },
    );
  });

  it('says the pool is empty rather than set a word nobody can type', async () => {
    await withPool(
      [
        ['کورد', 'sorani'],
        ['kafé', 'kurmanji'],
      ],
      async (client) => {
        const res = await new WordleService(client as unknown as pg.Pool).startPractice(userId, 'easy');
        expect(res).toEqual({ ok: false, reason: 'empty-pool' });
      },
    );
  });

  it('picks a battle’s word from the same pool', async () => {
    await withPool(
      [
        ['kafé', 'kurmanji'],
        ['کورد', 'sorani'],
      ],
      async (client) => {
        // nothing in it can be typed, so there is no battle to start (and
        // nothing is written: the word is picked before the lobby is made)
        const battles = new WordleBattleService(client as unknown as pg.Pool);
        expect(await battles.create(userId, { difficulty: 'easy' })).toEqual({ ok: false, reason: 'empty-pool' });
      },
    );
  });

  it('leaves a name out of the answers: a headword written with a capital', async () => {
    const words = await withPool(
      [
        ['mala', 'kurmanji'],
        ['Amed', 'kurmanji'],
      ],
      (client) => loadWordlePool(client),
    );
    expect(words).toEqual(['mala']);
  });

  /** What a practice game and a battle's next round leave out: the words a player was set lately, alone or racing. */
  it('lists a player’s latest words from their own games and the battles they raced, at most so many each', async () => {
    const other = await pool.query<{ id: string }>(
      `INSERT INTO users (email, username) VALUES ($1, $2) RETURNING id`,
      [`wordpool_b_${suffix}@it.kurda.app`, `wordpool_b_${suffix}`],
    );
    const otherId = other.rows[0]!.id;
    try {
      const at = (minutes: number) => new Date(Date.UTC(2026, 7, 20, 12, minutes));
      for (const [target, minute] of [['gulan', 1], ['bajar', 2], ['welat', 3]] as const) {
        await pool.query(
          `INSERT INTO wordle_games (user_id, mode, difficulty, target, target_length, started_at) VALUES ($1, 'practice', 'medium', $2, 5, $3)`,
          [userId, target, at(minute)],
        );
      }
      const battle = await pool.query<{ id: string }>(
        `INSERT INTO wordle_battles (created_by, difficulty, target, target_length, status, started_at)
         VALUES ($1, 'medium', 'zarok', 5, 'finished', $2) RETURNING id`,
        [otherId, at(4)],
      );
      await pool.query(`INSERT INTO wordle_battle_players (battle_id, user_id, seat) VALUES ($1, $2, 1), ($1, $3, 2)`, [
        battle.rows[0]!.id,
        otherId,
        userId,
      ]);
      expect([...(await recentTargets(pool, [userId]))].sort()).toEqual(['bajar', 'gulan', 'welat', 'zarok']);
      // the latest two only, by when each was set
      expect([...(await recentTargets(pool, [userId], 2))].sort()).toEqual(['welat', 'zarok']);
      expect([...(await recentTargets(pool, [otherId]))]).toEqual(['zarok']);
      expect((await recentTargets(pool, [])).size).toBe(0);
    } finally {
      await pool.query(`DELETE FROM wordle_games WHERE user_id = $1`, [userId]);
      await pool.query(`DELETE FROM users WHERE id = $1`, [otherId]);
    }
  });
});
