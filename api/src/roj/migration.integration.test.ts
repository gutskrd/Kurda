/**
 * Migration 1751001250000 against real Postgres: down takes away every Roj with what pointed at one and leaves other
 * reports and messages alone, and up brings the same tables and checks back. Run through node-pg-migrate.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { runner } from 'node-pg-migrate';
import { canonicalPair } from '../friends/pair.js';

const DATABASE_URL = process.env.DATABASE_URL;
const MIGRATIONS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'migrations');
const TABLES = ['roj_items', 'roj_seen', 'roj_memories', 'roj_memory_items', 'roj_day_counts'];

async function migrate(direction: 'up' | 'down'): Promise<void> {
  await runner({
    databaseUrl: DATABASE_URL!,
    dir: MIGRATIONS,
    migrationsTable: 'pgmigrations',
    direction,
    file: '1751001250000_roj',
    // later migrations stay applied while this one goes down and up
    checkOrder: false,
    log: () => undefined,
  });
}

describe.skipIf(!DATABASE_URL)('the Roj migration (integration)', () => {
  let pool: pg.Pool;
  const people: string[] = [];
  const tables = async () => (await pool.query<{ t: string }>(`SELECT t FROM unnest($1::text[]) t WHERE to_regclass(t) IS NOT NULL`, [TABLES])).rows.map((r) => r.t);

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    const suffix = Math.random().toString(36).slice(2, 8);
    for (const tag of ['a', 'b']) {
      const r = await pool.query<{ id: string }>(
        `INSERT INTO users (email, username, birth_year, birth_month, email_verified_at) VALUES ($1, $2, 1990, 1, now()) RETURNING id`,
        [`rjm${tag}_${suffix}@it.kurda.app`, `rjm${tag}_${suffix}`],
      );
      people.push(r.rows[0]!.id);
    }
  });

  afterAll(async () => {
    // whatever happened above, the schema is left migrated
    if ((await tables()).length === 0) await migrate('up');
    await pool.query(`DELETE FROM reports WHERE reporter_id = ANY($1::uuid[])`, [people]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [people]);
    await pool.end();
  });

  it('goes down with Roj in it and up again', async () => {
    const [author, friend] = people as [string, string];
    const share = () =>
      pool.query<{ id: string }>(`INSERT INTO roj_items (author_id, kind, ground, expires_at) VALUES ($1, 'words', 'tea', now() + interval '1 day') RETURNING id`, [author]);
    const roj = (await share()).rows[0]!.id;
    await pool.query(`INSERT INTO roj_seen (roj_id, viewer_id) VALUES ($1, $2)`, [roj, friend]);
    const { lo, hi } = canonicalPair(author, friend);
    await pool.query(`INSERT INTO dm_messages (user_lo, user_hi, sender_id, body, roj_id) VALUES ($1, $2, $3, 'Silav', $4)`, [lo, hi, friend, roj]);
    const report = (type: string, id: string) =>
      pool.query(`INSERT INTO reports (reporter_id, reporter_hash, target_type, target_id, category, priority) VALUES ($1, 'rjm', $2, $3, 'spam', 3)`, [friend, type, id]);
    await report('roj', roj);
    await report('user', author);

    await migrate('down');
    expect(await tables()).toEqual([]);
    expect((await pool.query(`SELECT target_type FROM reports WHERE reporter_id = $1`, [friend])).rows).toEqual([{ target_type: 'user' }]);
    expect((await pool.query(`SELECT body FROM dm_messages WHERE sender_id = $1`, [friend])).rows).toEqual([{ body: 'Silav' }]);
    await expect(report('roj', roj)).rejects.toMatchObject({ code: '23514' });

    await migrate('up');
    expect(await tables()).toEqual(TABLES);
    expect((await share()).rows).toHaveLength(1);
    await report('roj', randomUUID());
  });

  it('refuses a row that is no Roj, and an upload on two of them', async () => {
    const add = (kind: string, picture: string | null, face: string | null, ground: string | null) =>
      pool.query(`INSERT INTO roj_items (author_id, kind, picture_key, face_key, ground, expires_at) VALUES ($1, $2, $3, $4, $5, now() + interval '1 day')`, [people[0], kind, picture, face, ground]);
    const key = randomUUID();
    const none: ReadonlyArray<Parameters<typeof add>> = [
      ['photo', null, null, null], ['photo', key, `${key}f`, null], ['rubiru', key, null, null], ['rubiru', key, key, null], ['words', null, null, null], ['words', key, null, 'tea'],
    ];
    for (const row of none) {
      await expect(add(...row), row.join()).rejects.toMatchObject({ code: '23514' });
    }
    await add('rubiru', key, `${key}f`, null);
    await expect(add('photo', key, null, null)).rejects.toMatchObject({ code: '23505' });
    await expect(add('rubiru', `${key}v`, `${key}f`, null)).rejects.toMatchObject({ code: '23505' });
  });
});
