/** The race's built-in texts against real Postgres: a start adds, updates and retires them, and leaves admins' work alone. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import pg from 'pg';
import type { BuiltInRaceText } from '@kurda/shared';
import { seedRaceTexts } from './race-texts-seed.js';
import { RaceTextService } from './race-service.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('built-in race texts (integration)', () => {
  let pool: pg.Pool;
  const tag = `it-${Date.now().toString(36)}`;
  const log = { info: () => undefined, warn: () => undefined };

  const text = (n: number, over: Partial<BuiltInRaceText> = {}): BuiltInRaceText => ({
    key: `story:${tag}:kmr:${String(n).padStart(8, '0')}`,
    source: 'story',
    title: 'Pênûsa Şîn',
    body: `Rojîn cara ${n}. diçe dibistanê û pênûsa xwe ya şîn dibe.`,
    language: 'kmr',
    difficulty: 1,
    ...over,
  });
  const TEXTS = [text(1), text(2), text(3)];

  const row = async (key: string) =>
    (
      await pool.query<{ id: string; title: string; body: string; active: boolean; curated_at: Date | null }>(
        `SELECT id, title, body, active, curated_at FROM race_texts WHERE source_key = $1`,
        [key],
      )
    ).rows[0];

  beforeAll(() => {
    pool = new pg.Pool({ connectionString: DATABASE_URL });
  });

  afterAll(async () => {
    await pool.query(`DELETE FROM race_texts WHERE source_key LIKE $1 OR title LIKE $2`, [`%${tag}%`, `${tag}%`]);
    await pool.end();
  });

  it('adds the built-in texts once, however many times the API starts', async () => {
    expect(await seedRaceTexts(pool, log, TEXTS)).toMatchObject({ total: 3, added: 3, updated: 0 });
    expect(await seedRaceTexts(pool, log, TEXTS)).toMatchObject({ total: 3, added: 0, updated: 0, retired: 0 });
    const stored = await pool.query(`SELECT 1 FROM race_texts WHERE source_key LIKE $1 AND active`, [`story:${tag}:%`]);
    expect(stored.rowCount).toBe(3);
  });

  it('brings an untouched text’s title and length up to the content', async () => {
    const renamed = [text(1, { title: 'Pênûsa Kesk', difficulty: 2 }), text(2), text(3)];
    expect(await seedRaceTexts(pool, log, renamed)).toMatchObject({ added: 0, updated: 1 });
    expect(await row(TEXTS[0]!.key)).toMatchObject({ title: 'Pênûsa Kesk', active: true });
    await seedRaceTexts(pool, log, TEXTS);
  });

  it('switches off a text whose words left the content, and back on when they return', async () => {
    expect(await seedRaceTexts(pool, log, [TEXTS[0]!, TEXTS[1]!])).toMatchObject({ retired: 1 });
    expect((await row(TEXTS[2]!.key))?.active).toBe(false);
    expect(await seedRaceTexts(pool, log, TEXTS)).toMatchObject({ updated: 1, retired: 0 });
    expect((await row(TEXTS[2]!.key))?.active).toBe(true);
  });

  it('leaves a built-in text an admin switched off or edited as the admin left it', async () => {
    const admin = new RaceTextService(pool);
    const off = (await row(TEXTS[0]!.key))!;
    await admin.update(off.id, { title: off.title, body: off.body, language: 'kmr', difficulty: 1, active: false });
    const edited = (await row(TEXTS[1]!.key))!;
    await admin.update(edited.id, { title: 'Pênûsa min', body: 'Rojîn pênûsa xwe ya şîn ji hevala xwe re dide.', language: 'kmr', difficulty: 1, active: true });

    await seedRaceTexts(pool, log, [text(1, { title: 'Navekî nû' }), text(2, { title: 'Navekî din' }), TEXTS[2]!]);
    await seedRaceTexts(pool, log, [TEXTS[2]!]);
    expect(await row(TEXTS[0]!.key)).toMatchObject({ active: false, title: off.title });
    expect(await row(TEXTS[1]!.key)).toMatchObject({ active: true, title: 'Pênûsa min', body: 'Rojîn pênûsa xwe ya şîn ji hevala xwe re dide.' });
    expect((await row(TEXTS[1]!.key))?.curated_at).not.toBeNull();
    await seedRaceTexts(pool, log, TEXTS);
  });

  it('never touches a text an admin wrote', async () => {
    const admin = new RaceTextService(pool);
    const own = await admin.create({ title: `${tag} xwe`, body: 'Ev nivîsa min e, ez wê bi dest dinivîsim.', language: 'kmr', difficulty: 1, active: true });
    expect(own.source).toBeNull();
    await seedRaceTexts(pool, log, []);
    const after = await pool.query<{ title: string; active: boolean }>(`SELECT title, active FROM race_texts WHERE id = $1`, [own.id]);
    expect(after.rows[0]).toEqual({ title: `${tag} xwe`, active: true });
    await seedRaceTexts(pool, log, TEXTS);
  });

  it('lists where each text came from for the admin screen, and will not delete a built-in one', async () => {
    const admin = new RaceTextService(pool);
    const listed = (await admin.list()).filter((t) => t.sourceKey?.includes(tag) || t.title.startsWith(tag));
    expect(listed.find((t) => t.sourceKey === TEXTS[2]!.key)).toMatchObject({ source: 'story', curatedAt: null, active: true });
    expect(listed.find((t) => t.title === `${tag} xwe`)).toMatchObject({ source: null, sourceKey: null });
    expect(listed.find((t) => t.title === `${tag} xwe`)?.curatedAt).not.toBeNull();

    const builtIn = (await row(TEXTS[2]!.key))!;
    await expect(admin.remove(builtIn.id)).rejects.toMatchObject({ code: 'BUILT_IN_TEXT', statusCode: 409 });
    expect(await row(TEXTS[2]!.key)).toBeTruthy();
  });

  it('keeps going when a text cannot be saved, and says so', async () => {
    const warned: unknown[] = [];
    const broken = [text(9, { body: 'kurt' })];
    expect(await seedRaceTexts(pool, { info: () => undefined, warn: (...args: unknown[]) => void warned.push(args) }, broken)).toBeNull();
    expect(warned).toHaveLength(1);
    expect(await row(broken[0]!.key)).toBeUndefined();
  });
});
