/**
 * A posted picture's small copy from upload to removal, against real Postgres with an in-memory bucket and a stub checker:
 * who has one, when, what the feeds send, and that none is left once its picture is taken down.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import sharp from 'sharp';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { StubImageScanner } from '../moderation/image-scanner.js';
import { runHoldMoves, runPicturePublishing } from '../moderation/picture-release.js';
import { memoryStorage } from '../test/media.js';
import { moderationKit, type Person } from '../test/moderation-kit.js';
import { MediaUsageService } from './mediaUsage.js';
import { keepSmallCopy, makeSmallCopies } from './small-picture.js';
import { smallKey } from './storage.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('small copies of posted pictures (integration)', () => {
  const config = loadConfig({ DATABASE_URL, NODE_ENV: 'test', LOG_LEVEL: 'fatal' });
  const stub = new StubImageScanner();
  const storage = memoryStorage();
  let app: FastifyInstance;
  let pool: pg.Pool;
  const kit = moderationKit(() => app, () => pool, 'sml', 214);
  let author: Person;
  let reader: Person;
  let mod: Person;

  const photo = (width = 1200, height = 900): Promise<Buffer> =>
    sharp({ create: { width, height, channels: 3, background: '#7A8F6B', noise: { type: 'gaussian', mean: 128, sigma: 20 } } }).png().toBuffer();
  const upload = async (picture: Buffer, held = false, use = ''): Promise<string> => {
    if (held) stub.queue({ suggestive: 'possible' });
    const res = await app.inject({
      method: 'POST',
      url: `/images/upload${use}`,
      headers: { authorization: `Bearer ${author.token}`, 'content-type': 'image/png' },
      payload: picture,
      remoteAddress: kit.ip(),
    });
    expect([res.statusCode, res.json().review], res.body).toEqual([201, held ? 'held' : 'clear']);
    return res.json().imageMediaId as string;
  };
  const post = async (keys: string[], more: Record<string, unknown> = {}): Promise<string> => {
    const res = await kit.call('POST', '/library/posts', author.token, { body: 'Çiya', media: keys.map((mediaKey) => ({ mediaKey })), ...more });
    expect(res.statusCode, res.body).toBe(201);
    return res.json().id as string;
  };
  const bytes = async (key: string): Promise<number | null> =>
    (await pool.query<{ small_bytes: number | null }>(`SELECT small_bytes FROM media_uploads WHERE key = $1`, [key])).rows[0]!.small_bytes;
  const kept = (key: string): boolean => storage.objects.has(smallKey(key)!);
  const approve = async (key: string): Promise<void> => {
    const found = await pool.query<{ id: string }>(`SELECT id FROM moderation_cases WHERE source = 'image_flag' AND evidence->>'mediaKey' = $1`, [key]);
    const res = await kit.call('POST', `/admin/pictures/${found.rows[0]!.id}/decide`, mod.token, { decision: 'approve' });
    expect(res.statusCode, res.body).toBe(200);
  };

  beforeAll(async () => {
    app = buildApp(config, { moderation: { imageScanner: stub, moderatorCount: async () => 2, mailer: { send: async () => undefined } } });
    app.decorate('storage', storage);
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    author = await kit.person('author');
    reader = await kit.person('reader');
    mod = await kit.admin('mod', ['moderator']);
  });

  // Other suites' pictures have no bytes in this bucket.
  beforeEach(() => pool.query(`UPDATE media_uploads SET small_bytes = 0 WHERE small_bytes IS NULL AND uploader_id IS DISTINCT FROM $1`, [author.id]));

  afterAll(async () => {
    await pool.query(`DELETE FROM users WHERE email LIKE $1`, [`%_${kit.suffix}@it.kurda.app`]);
    await pool.end();
    await app.close();
  });

  it('is there as soon as a clear picture is uploaded, and counts as stored', async () => {
    const before = (await new MediaUsageService(pool, null).storedBytesFor(author.id))!;
    const key = await upload(await photo());
    const small = storage.objects.get(smallKey(key)!)!;
    const whole = storage.objects.get(key)!;
    expect((await sharp(small).metadata()).height).toBe(560);
    expect(await bytes(key)).toBe(small.length);
    expect(await new MediaUsageService(pool, null).storedBytesFor(author.id)).toBe(before + whole.length + small.length);

    const little = await upload(await photo(500, 400));
    expect([await bytes(little), kept(little)]).toEqual([0, false]);
  });

  it('is sent beside the whole picture on cards, and as the picture of a quoted post', async () => {
    const [a, b] = [await upload(await photo()), await upload(await photo(480, 640))];
    const id = await post([a, b]);
    const res = await kit.call('GET', '/home?scope=community&sort=newest', reader.token);
    expect(res.statusCode, res.body).toBe(200);
    const pages = res.json().pages as Array<{ post?: { id: string; imageUrl: string; images: Array<{ url: string; small?: string }> } }>;
    const card = pages.find((page) => page.post?.id === id)!.post!;
    expect(card.imageUrl).toBe(storage.publicUrl(a));
    expect(card.images.map((image) => [image.url, image.small])).toEqual([
      [storage.publicUrl(a), storage.publicUrl(smallKey(a)!)],
      [storage.publicUrl(b), undefined],
    ]);

    const quoting = await kit.call('POST', '/library/posts', reader.token, { body: 'Xweş e', quoteOf: id });
    expect(quoting.statusCode, quoting.body).toBe(201);
    const quoted = (await kit.call('GET', `/library/posts/${quoting.json().id}`, reader.token)).json().quoted;
    expect(quoted.image.url).toBe(storage.publicUrl(smallKey(a)!));
  });

  it('waits until a person approved the picture', async () => {
    const key = await upload(await photo(), true);
    const id = await post([key]);
    await makeSmallCopies(pool, storage);
    expect([await bytes(key), kept(key), storage.objects.has(key)]).toEqual([null, false, false]);

    await approve(key);
    await runPicturePublishing(pool, storage);
    const card = async () => (await kit.call('GET', `/feed?limit=50`, reader.token)).json().items.find((item: { id: string }) => item.id === id).images[0];
    expect(await card()).toEqual({ url: storage.publicUrl(key), alt: null, width: 1200, height: 900 });
    expect(await makeSmallCopies(pool, storage)).toBe(1);
    expect(kept(key)).toBe(true);
    expect((await card()).small).toBe(storage.publicUrl(smallKey(key)!));
    expect(await makeSmallCopies(pool, storage)).toBe(0);
  });

  it('is made for pictures from before there were any, and one that cannot be read is not tried for ever', async () => {
    const [old, broken] = [await upload(await photo()), await upload(await photo())];
    await post([old, broken]);
    await pool.query(`UPDATE media_uploads SET small_bytes = NULL WHERE key = ANY($1::text[])`, [[old, broken]]);
    storage.objects.delete(smallKey(old)!);
    storage.objects.delete(smallKey(broken)!);
    storage.objects.set(broken, Buffer.from('not a picture'));
    expect(await makeSmallCopies(pool, storage)).toBe(2);
    expect([kept(old), await bytes(broken), kept(broken)]).toEqual([true, 0, false]);
  });

  it('is not made for a day’s picture or a face, which are never shown small', async () => {
    for (const use of ['?use=roj', '?use=face']) {
      const key = await upload(await photo(1200, use === '?use=face' ? 1200 : 902), false, use);
      expect(kept(key), use).toBe(false);
      await pool.query(`UPDATE media_uploads SET confirmed_at = now() WHERE key = $1`, [key]);
      await makeSmallCopies(pool, storage);
      expect([kept(key), await bytes(key)], use).toEqual([false, 0]);
    }
  });

  it('goes with its picture when that is taken down, and comes back only with it', async () => {
    const key = await upload(await photo());
    await post([key]);
    expect(kept(key)).toBe(true);
    await pool.query(`UPDATE media_uploads SET scan_status = 'held' WHERE key = $1`, [key]);
    await runHoldMoves(pool, storage, { keys: [key] });
    expect([storage.objects.has(key), kept(key)]).toEqual([false, false]);
    expect(await makeSmallCopies(pool, storage)).toBe(0);
  });

  it('is not left behind when its picture is taken down or let go of while it is being made', async () => {
    const key = await upload(await photo());
    await post([key]);
    const whole = storage.objects.get(key)!;
    const put = storage.put;
    for (const meanwhile of [`scan_status = 'held'`, `confirmed_at = NULL`]) {
      await pool.query(`UPDATE media_uploads SET small_bytes = NULL, scan_status = 'cleared', confirmed_at = now() WHERE key = $1`, [key]);
      storage.put = async (...args: Parameters<typeof put>) => {
        await put(...args);
        await pool.query(`UPDATE media_uploads SET ${meanwhile} WHERE key = $1`, [key]);
      };
      expect(await keepSmallCopy(pool, storage, key, whole, { used: true })).toBeNull();
      expect([kept(key), await bytes(key)]).toEqual([false, null]);
    }
    storage.put = put;
  });
});
