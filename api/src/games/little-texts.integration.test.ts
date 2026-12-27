/**
 * The little texts against a real database: a text goes in once as a passage and its sentences, a corrected file
 * reaches the rows nobody has touched, a text taken out is archived, and a row a person edited stays theirs. Needs
 * DATABASE_URL. The test's own file replaces the shipped one while it runs, and everything it changed is put back.
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import { seedLittleTexts } from './little-texts.js';

const DATABASE_URL = process.env.DATABASE_URL;
const PREFIX = 'deck:little-texts:';
const tag = `little${Date.now().toString(36)}`.slice(0, 20);
const quiet = { info: () => undefined, warn: () => undefined };
const all = (word: string) => ({ en: word, de: word, es: word, fr: word, nl: word, sv: word, tr: word, ar: word, fa: word });

function textOf(id: string, last = 'Dapîr çayê çêdike.') {
  return {
    id,
    level: 1,
    title: { kmr: 'Çaya sibehê', ckb: 'چای بەیانی' },
    lines: [
      { kmr: 'Dapîr sibehê radibe.', ckb: 'داپیرە زوو هەڵدەستێت.', ...all('Grandma gets up early.'), orders: { kmr: ['Sibehê dapîr radibe.'] } },
      { kmr: last, ckb: 'داپیرە چا لێدەنێت.', ...all('Grandma makes tea.') },
      { kmr: 'Ew dibêje: “Were çayê vexwe!”', ckb: 'ئەو دەڵێت: «وەرە چا بخۆرەوە!»', ...all('She says: “Come and drink tea!”') },
    ],
    words: [
      { written: { kmr: 'Dapîr', ckb: 'داپیرە' }, ku: 'dapîr', ckb: 'داپیرە', ...all('grandmother') },
      { written: { kmr: 'sibehê', ckb: 'زوو' }, ku: 'sibeh', ckb: 'زوو', ...all('early') },
      { written: { kmr: 'çayê' }, ku: 'çay', ckb: 'چا', ...all('tea') },
    ],
  };
}

describe.skipIf(!DATABASE_URL)('the little texts (integration)', () => {
  let pool: pg.Pool;
  let dir: string;
  let file: URL;
  let before: Array<{ id: string; status: string; lock_version: number }>;
  let marks: string[];
  const write = (texts: unknown[]) => writeFileSync(file, JSON.stringify({ texts }));
  const rows = async (dialect: string, id: string) =>
    (await pool.query<{ kind: string; origin: string; status: string; source: string; payload: Record<string, unknown> }>(
      `SELECT kind, origin, status, source, payload FROM game_content WHERE dialect = $1 AND (origin = $2 OR starts_with(origin, $2 || ':')) ORDER BY origin`,
      [dialect, `${PREFIX}${id}`],
    )).rows;

  beforeAll(async () => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    before = (await pool.query(`SELECT id, status, lock_version FROM game_content WHERE starts_with(origin, $1)`, [PREFIX])).rows;
    marks = (await pool.query<{ name: string }>(`SELECT name FROM content_seeds WHERE starts_with(name, 'game_content:little-texts:')`)).rows.map((r) => r.name);
    dir = mkdtempSync(join(tmpdir(), 'little-texts-'));
    file = pathToFileURL(join(dir, 'texts.json'));
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM game_content WHERE starts_with(origin, $1) AND NOT (id = ANY($2::uuid[]))`, [PREFIX, before.map((r) => r.id)]);
    await pool.query(`DELETE FROM users WHERE email = $1`, [`${tag}@example.com`]);
    await pool.query(
      `UPDATE game_content g SET status = b.status, lock_version = b.lock_version FROM jsonb_to_recordset($1::jsonb) AS b(id uuid, status text, lock_version int) WHERE g.id = b.id`,
      [JSON.stringify(before)],
    );
    await pool.query(`DELETE FROM content_seeds WHERE starts_with(name, 'game_content:little-texts:')`);
    await pool.query(`INSERT INTO content_seeds (name) SELECT unnest($1::text[]) ON CONFLICT (name) DO NOTHING`, [marks]);
    rmSync(dir, { recursive: true, force: true });
    await pool.end();
  });

  it('puts a text in as a passage and the sentences that stand on their own', async () => {
    write([textOf('test-tea'), textOf('test-gone')]);
    const results = await seedLittleTexts(pool, quiet, null, [file]);
    expect(results.map((r) => r.dialect)).toEqual(['kmr', 'ckb']);
    const kmr = await rows('kmr', 'test-tea');
    expect(kmr.map((r) => [r.kind, r.origin, r.status, r.source])).toEqual([
      ['passage', `${PREFIX}test-tea`, 'published', 'starter'],
      ['sentence', `${PREFIX}test-tea:0`, 'published', 'starter'],
      ['sentence', `${PREFIX}test-tea:1`, 'published', 'starter'],
    ]);
    expect(kmr[0]!.payload).toMatchObject({ text: 'Dapîr sibehê radibe. Dapîr çayê çêdike. Ew dibêje: “Were çayê vexwe!”' });
    expect(kmr[1]!.payload).toMatchObject({ ku: 'Dapîr sibehê radibe.', orders: ['Sibehê dapîr radibe.'], meanings: { ckb: 'داپیرە زوو هەڵدەستێت.' } });
    // a word only one variety marks is not looked for in the other
    expect(((await rows('ckb', 'test-tea'))[0]!.payload.hidden as unknown[]).length).toBe(2);
    // a sentence two texts share is dealt once
    expect((await rows('kmr', 'test-gone')).map((r) => r.kind)).toEqual(['passage']);
  });

  it('does nothing on the next start with the same files', async () => {
    expect(await seedLittleTexts(pool, quiet, null, [file])).toEqual([]);
  });

  it('brings a correction to untouched rows, archives a text taken out, and leaves a person’s row alone', async () => {
    const edited = `${PREFIX}test-tea:0`;
    const editor = (await pool.query<{ id: string }>(`INSERT INTO users (email, username) VALUES ($1, $2) RETURNING id`, [`${tag}@example.com`, tag])).rows[0]!.id;
    await pool.query(`UPDATE game_content SET payload = jsonb_set(payload, '{ku}', '"Dapîr pir zû radibe."'), updated_by = $2 WHERE dialect = 'kmr' AND origin = $1`, [edited, editor]);
    const changed = textOf('test-tea', 'Dapîr çayê datîne.');
    changed.lines[0] = { ...changed.lines[0]!, kmr: 'Dapîr sibehê zû radibe.', orders: { kmr: ['Sibehê dapîr zû radibe.'] } };
    write([changed]);
    const [kmr] = await seedLittleTexts(pool, quiet, null, [file]);
    expect(kmr).toMatchObject({ dialect: 'kmr', made: 0 });
    expect(kmr!.archived).toBeGreaterThanOrEqual(1);
    const now = await rows('kmr', 'test-tea');
    expect(now[2]!.payload).toMatchObject({ ku: 'Dapîr çayê datîne.' });
    expect(now[1]!.payload).toMatchObject({ ku: 'Dapîr pir zû radibe.' });
    expect((await rows('kmr', 'test-gone')).every((r) => r.status === 'archived')).toBe(true);
  });
});
