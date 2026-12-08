import type pg from 'pg';

const HELD = 'dict_entries_held';

/**
 * Empties the dictionary for a suite that must own it and returns the function that puts its entries back, so files run
 * later still see the migrated words. Only the entries return, not their senses, audio or links. A copy left behind by an
 * interrupted run is kept rather than overwritten, since it holds the real dictionary.
 */
export async function borrowDictionary(pool: Pick<pg.Pool, 'query'>): Promise<() => Promise<void>> {
  const res = await pool.query<{ cols: string }>(
    `SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) AS cols FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = 'dict_entries' AND is_generated = 'NEVER'`,
  );
  const cols = res.rows[0]!.cols;
  await pool.query(`CREATE TABLE IF NOT EXISTS ${HELD} AS SELECT ${cols} FROM dict_entries`);
  await pool.query(`DELETE FROM dict_entries`);
  return async () => {
    await pool.query(`DELETE FROM dict_entries`);
    await pool.query(`INSERT INTO dict_entries (${cols}) SELECT ${cols} FROM ${HELD}`);
    await pool.query(`DROP TABLE ${HELD}`);
  };
}
