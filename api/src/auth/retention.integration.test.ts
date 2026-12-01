/** The daily retention of spent sign-in rows, against real Postgres. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { randomBytes } from 'node:crypto';
import { rankedUser } from '../test/ranks.js';
import { SPENT_KEPT_DAYS, pruneSpentTokens } from './retention.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('spent token retention (integration)', () => {
  let pool: pg.Pool;
  let userId = '';
  const suffix = Date.now().toString(36);

  /** A refresh token that expired (or expires) `days` from now. */
  const session = async (days: number): Promise<string> =>
    (
      await pool.query<{ id: string }>(
        `INSERT INTO refresh_tokens (user_id, token_hash, family_id, expires_at, revoked_at)
         VALUES ($1, $2, gen_random_uuid(), now() + make_interval(days => $3::int), now() - interval '40 days') RETURNING id`,
        [userId, randomBytes(16).toString('hex'), days],
      )
    ).rows[0]!.id;

  const link = async (days: number): Promise<string> =>
    (
      await pool.query<{ id: string }>(
        `INSERT INTO email_tokens (user_id, token_hash, purpose, expires_at) VALUES ($1, $2, 'password_reset', now() + make_interval(days => $3::int)) RETURNING id`,
        [userId, randomBytes(16).toString('hex'), days],
      )
    ).rows[0]!.id;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    userId = await rankedUser(pool, `spent_${suffix}`);
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      // a new account's welcome entries sit in append-only ledgers
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE id = $1`, [userId]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
  });

  it('deletes rows a week past their expiry and keeps the rest, rotated ones included, for reuse to be caught', async () => {
    const old = [await session(-(SPENT_KEPT_DAYS + 1)), await link(-(SPENT_KEPT_DAYS + 1))];
    const kept = [await session(-1), await session(20), await link(-1)];
    await pruneSpentTokens(pool);
    const left = await pool.query<{ id: string }>(
      `SELECT id FROM refresh_tokens WHERE user_id = $1 UNION ALL SELECT id FROM email_tokens WHERE user_id = $1`,
      [userId],
    );
    const ids = left.rows.map((r) => r.id);
    for (const id of old) expect(ids).not.toContain(id);
    for (const id of kept) expect(ids).toContain(id);
  });
});
