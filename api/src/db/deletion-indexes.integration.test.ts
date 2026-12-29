/** What an account's deletion takes away can be deleted without reading whole tables (migration `deletion-indexes`). */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;

/** Deleted by the hundred when one account goes; what falls with them is found below. */
const DELETED = ['library_posts', 'image_posts', 'letter_threads', 'letters', 'dm_messages', 'group_messages'];

describe.skipIf(!DATABASE_URL)('deleting what a person wrote (integration)', () => {
  let pool: pg.Pool;

  beforeAll(() => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await pool.end();
  });

  it('finds every row that points at it through an index', async () => {
    const { rows } = await pool.query<{ link: string }>(
      `WITH RECURSIVE gone (id) AS (
         SELECT unnest($1::text[])::regclass::oid
         UNION
         SELECT c.conrelid FROM pg_constraint c JOIN gone ON c.confrelid = gone.id WHERE c.contype = 'f' AND c.confdeltype = 'c'
       )
       SELECT c.conrelid::regclass || '.' || a.attname AS link
         FROM pg_constraint c
         JOIN gone ON gone.id = c.confrelid
         JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
        WHERE c.contype = 'f'
          AND NOT EXISTS (SELECT 1 FROM pg_index i WHERE i.indrelid = c.conrelid AND i.indisvalid AND i.indkey[0] = c.conkey[1])
        ORDER BY 1`,
      [DELETED],
    );
    expect(rows.map((r) => r.link)).toEqual([]);
  });
});
