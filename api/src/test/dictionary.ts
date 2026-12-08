import type pg from 'pg';

/** The dictionary's tables, parents first: deleting the entries takes the rows of the others with them. */
const TABLES = ['dict_entries', 'dict_senses', 'dict_examples', 'dict_audio', 'dict_xrefs', 'dict_wotd_pool'] as const;

const held = (table: string): string => `${table}_held`;

/**
 * Empties the dictionary for a suite that must own it and returns the function that puts it back, entries with their
 * senses, examples, audio and links, so files run later still see the migrated words. A copy left behind by an
 * interrupted run is kept rather than overwritten, since it holds the real dictionary.
 */
export async function borrowDictionary(pool: Pick<pg.Pool, 'query'>): Promise<() => Promise<void>> {
  const columns = new Map<string, string>();
  for (const table of TABLES) {
    const res = await pool.query<{ cols: string }>(
      `SELECT string_agg(quote_ident(column_name), ', ' ORDER BY ordinal_position) AS cols FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = $1 AND is_generated = 'NEVER'`,
      [table],
    );
    const cols = res.rows[0]!.cols;
    columns.set(table, cols);
    await pool.query(`CREATE TABLE IF NOT EXISTS ${held(table)} AS SELECT ${cols} FROM ${table}`);
  }
  await pool.query(`DELETE FROM dict_entries`);
  return async () => {
    await pool.query(`DELETE FROM dict_entries`);
    for (const table of TABLES) {
      const cols = columns.get(table)!;
      await pool.query(`INSERT INTO ${table} (${cols}) SELECT ${cols} FROM ${held(table)}`);
      await pool.query(`DROP TABLE ${held(table)}`);
    }
  };
}
