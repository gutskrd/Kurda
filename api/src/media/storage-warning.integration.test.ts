/**
 * The warning admins get when picture storage nears its ceiling, against real Postgres: once a day, admins only.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { warnIfStorageNearlyFull } from './mediaUsage.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('storage warning (integration)', () => {
  let pool: pg.Pool;
  const suffix = Math.random().toString(36).slice(2, 8);
  const ids: string[] = [];
  const person = async (tag: string, roles: string): Promise<string> => {
    const r = await pool.query<{ id: string }>(
      `INSERT INTO users (email, username, birth_year, birth_month, roles) VALUES ($1, $2, 1990, 6, $3) RETURNING id`,
      [`sw_${tag}_${suffix}@it.kurda.app`, `sw${tag}${suffix}`, roles],
    );
    ids.push(r.rows[0]!.id);
    return r.rows[0]!.id;
  };
  const warnings = async (userId: string): Promise<number> =>
    (await pool.query(`SELECT 1 FROM notifications WHERE user_id = $1 AND data->>'kind' = 'storage_nearly_full'`, [userId])).rowCount ?? 0;
  const stored = (bytes: number | null) => ({ totalStoredBytes: async () => bytes });

  beforeAll(() => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });
  afterAll(async () => {
    await pool.query(`DELETE FROM notifications WHERE user_id = ANY($1)`, [ids]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1)`, [ids]);
    await pool.end();
  });

  it('tells each admin once a day when storage passes four fifths of the limit, and nobody else', async () => {
    const admin = await person('stadm', '{admin}');
    const moderator = await person('stmod', '{moderator}');
    expect(await warnIfStorageNearlyFull(pool, stored(70), 100)).toBe(false);
    expect(await warnings(admin)).toBe(0);

    expect(await warnIfStorageNearlyFull(pool, stored(85), 100)).toBe(true);
    expect(await warnIfStorageNearlyFull(pool, stored(90), 100)).toBe(true);
    expect(await warnings(admin)).toBe(1);
    expect(await warnings(moderator)).toBe(0);
    const body = await pool.query<{ body: string }>(`SELECT body FROM notifications WHERE user_id = $1 AND data->>'kind' = 'storage_nearly_full'`, [admin]);
    expect(body.rows[0]!.body).toContain('85%');

    // an unknown total is no news: the upload gate already fails closed on it
    expect(await warnIfStorageNearlyFull(pool, stored(null), 100)).toBe(false);
  });
});
