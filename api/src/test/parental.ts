import type pg from 'pg';

/**
 * A parent linked to a teen straight in the tables, every switch on unless `controls` turns one off, for suites where
 * supervision is only a precondition. The real linking flow is tested in parental.integration.test.ts.
 */
export async function linkParent(pool: pg.Pool, parentId: string, teenId: string, controls: { letters?: boolean } = {}): Promise<void> {
  await pool.query(`INSERT INTO parental_links (parent_id, teen_id) VALUES ($1, $2)`, [parentId, teenId]);
  await pool.query(
    `INSERT INTO parental_controls (teen_id, letters) VALUES ($1, $2) ON CONFLICT (teen_id) DO UPDATE SET letters = EXCLUDED.letters`,
    [teenId, controls.letters ?? true],
  );
}
