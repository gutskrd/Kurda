/**
 * Migrations 1751001250000, 1751001260000, 1751001280000, 1751001310000, 1751001340000 and 1751001450000 against real Postgres: down takes away every Roj, and the faces friends react
 * with, with what pointed at one, and leaves other reports and messages alone; up brings the same tables and checks back.
 * Run through node-pg-migrate.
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

const ROJ = '1751001250000_roj';
const FACES = '1751001260000_roj-faces';
const CARDS = '1751001280000_roj-cards';
const WHO = '1751001310000_roj-who';
const ON_POSTS = '1751001340000_post-reactions';
const ON_MESSAGES = '1751001450000_message-answers';
/** These widen what a report or a ban can be about once more, so they go down before the others, the last first, and come back after them. */
const CHAT_BACKGROUNDS = '1751001620000_chat-backgrounds';
const JOINT_POSTS = '1751001650000_joint-posts';
const OWN_STICKERS = '1751001700000_own-stickers';
/** These add to a table of the joint posts', so they go with them. */
const JOINT_ASKED_BY = '1751001670000_joint-asked-by';
const JOINT_VOICES = '1751001720000_joint-voices';
/** One more kind of day, and one more thing to know of who opened it. */
const VIDEOS = '1751001740000_day-videos';
/** An index over who a day is for. */
const FOR_EVERYONE = '1751001750000_days-for-everyone';

async function migrate(direction: 'up' | 'down', file: string): Promise<void> {
  await runner({
    databaseUrl: DATABASE_URL!,
    dir: MIGRATIONS,
    migrationsTable: 'pgmigrations',
    direction,
    file,
    // later migrations stay applied while this one goes down and up
    checkOrder: false,
    log: () => undefined,
  });
}

describe.skipIf(!DATABASE_URL)('the Roj migration (integration)', () => {
  let pool: pg.Pool;
  const people: string[] = [];
  const tables = async () => (await pool.query<{ t: string }>(`SELECT t FROM unnest($1::text[]) t WHERE to_regclass(t) IS NOT NULL`, [TABLES])).rows.map((r) => r.t);

  const hasFaces = async () => (await pool.query<{ t: string | null }>(`SELECT to_regclass('roj_faces')::text AS t`)).rows[0]!.t !== null;
  const hasColumn = async (name: string, table = 'roj_items') =>
    ((await pool.query(`SELECT 1 FROM information_schema.columns WHERE table_name = $2 AND column_name = $1`, [name, table])).rowCount ?? 0) > 0;
  const report = (type: string, id: string) =>
    pool.query(
      `INSERT INTO reports (reporter_id, reporter_hash, target_type, target_id, category, priority) VALUES ($1, 'rjm', $2, $3, 'spam', 3)`,
      [people[1], type, id],
    );
  const share = () =>
    pool.query<{ id: string }>(
      `INSERT INTO roj_items (author_id, kind, ground, expires_at) VALUES ($1, 'words', 'tea', now() + interval '1 day') RETURNING id`,
      [people[0]],
    );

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
    if ((await tables()).length === 0) await migrate('up', ROJ);
    if (!(await hasFaces())) await migrate('up', FACES);
    if (!(await hasColumn('card'))) await migrate('up', CARDS);
    if (!(await hasColumn('audience'))) await migrate('up', WHO);
    if (!(await hasColumn('face_id', 'post_engagements'))) await migrate('up', ON_POSTS);
    if (!(await hasColumn('face_id', 'dm_message_reactions'))) await migrate('up', ON_MESSAGES);
    if (!(await hasColumn('look', 'chat_backgrounds'))) await migrate('up', CHAT_BACKGROUNDS);
    if (!(await hasColumn('laid', 'joint_boards'))) await migrate('up', JOINT_POSTS);
    if (!(await hasColumn('asked_by', 'joint_people'))) await migrate('up', JOINT_ASKED_BY);
    if (!(await hasColumn('picture_key', 'own_stickers'))) await migrate('up', OWN_STICKERS);
    if (!(await hasColumn('voice_key', 'joint_people'))) await migrate('up', JOINT_VOICES);
    if (!(await hasColumn('video_key'))) await migrate('up', VIDEOS);
    if (!(await pool.query<{ t: string | null }>(`SELECT to_regclass('roj_items_everyone_idx')::text AS t`)).rows[0]!.t) await migrate('up', FOR_EVERYONE);
    await pool.query(`DELETE FROM reports WHERE reporter_id = ANY($1::uuid[])`, [people]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [people]);
    await pool.end();
  });

  it('goes down with Roj in it and up again', async () => {
    const [author, friend] = people as [string, string];
    const roj = (await share()).rows[0]!.id;
    await pool.query(`INSERT INTO roj_seen (roj_id, viewer_id) VALUES ($1, $2)`, [roj, friend]);
    const { lo, hi } = canonicalPair(author, friend);
    await pool.query(`INSERT INTO dm_messages (user_lo, user_hi, sender_id, body, roj_id) VALUES ($1, $2, $3, 'Silav', $4)`, [lo, hi, friend, roj]);
    await report('roj', roj);
    await report('user', author);

    // the newer ones build on this one, so they go down first and come back last
    await migrate('down', FOR_EVERYONE);
    await migrate('down', VIDEOS);
    await migrate('down', JOINT_VOICES);
    await migrate('down', OWN_STICKERS);
    await migrate('down', JOINT_ASKED_BY);
    await migrate('down', JOINT_POSTS);
    await migrate('down', CHAT_BACKGROUNDS);
    await migrate('down', ON_MESSAGES);
    await migrate('down', ON_POSTS);
    await migrate('down', WHO);
    await migrate('down', CARDS);
    await migrate('down', FACES);
    await migrate('down', ROJ);
    expect(await tables()).toEqual([]);
    expect((await pool.query(`SELECT target_type FROM reports WHERE reporter_id = $1`, [friend])).rows).toEqual([{ target_type: 'user' }]);
    expect((await pool.query(`SELECT body FROM dm_messages WHERE sender_id = $1`, [friend])).rows).toEqual([{ body: 'Silav' }]);
    await expect(report('roj', roj)).rejects.toMatchObject({ code: '23514' });

    await migrate('up', ROJ);
    await migrate('up', FACES);
    await migrate('up', CARDS);
    await migrate('up', WHO);
    await migrate('up', ON_POSTS);
    await migrate('up', ON_MESSAGES);
    await migrate('up', CHAT_BACKGROUNDS);
    await migrate('up', JOINT_POSTS);
    await migrate('up', JOINT_ASKED_BY);
    await migrate('up', OWN_STICKERS);
    await migrate('up', JOINT_VOICES);
    await migrate('up', VIDEOS);
    await migrate('up', FOR_EVERYONE);
    expect(await tables()).toEqual(TABLES);
    expect((await share()).rows).toHaveLength(1);
    await report('roj', randomUUID());
  });

  it('takes the faces down and up alone: the emoji on offer stay, the rest are cleared', async () => {
    const [author, friend] = people as [string, string];
    const [kept, now] = [(await share()).rows[0]!.id, (await share()).rows[0]!.id];
    for (const [roj, reaction] of [[kept, '😍'], [now, 'now']] as const) {
      const face = await pool.query<{ id: string }>(
        `INSERT INTO roj_faces (user_id, reaction, picture_key) VALUES ($1, $2, $3) RETURNING id`,
        [friend, reaction, randomUUID()],
      );
      const { id } = face.rows[0]!;
      await pool.query(`INSERT INTO roj_seen (roj_id, viewer_id, reaction, face_id, reacted_at) VALUES ($1, $2, $3, $4, now())`, [roj, friend, reaction, id]);
      await report('roj_face', id);
    }
    await expect(pool.query(`UPDATE roj_seen SET reaction = NULL WHERE roj_id = $1`, [kept])).rejects.toMatchObject({ code: '23514' });
    const reactions = async () => {
      const r = await pool.query<{ reaction: string | null }>(`SELECT reaction FROM roj_seen WHERE roj_id = ANY($1::uuid[]) ORDER BY reaction NULLS LAST`, [[kept, now]]);
      return r.rows.map((x) => x.reaction);
    };

    await migrate('down', VIDEOS);
    await migrate('down', JOINT_VOICES);
    await migrate('down', OWN_STICKERS);
    await migrate('down', JOINT_ASKED_BY);
    await migrate('down', JOINT_POSTS);
    await migrate('down', CHAT_BACKGROUNDS);
    await migrate('down', ON_MESSAGES);
    await migrate('down', ON_POSTS);
    await migrate('down', FACES);
    expect(await hasFaces()).toBe(false);
    expect(await reactions()).toEqual(['😍', null]);
    await expect(report('roj_face', randomUUID())).rejects.toMatchObject({ code: '23514' });
    await report('roj', kept);
    // one that is no longer on offer
    await pool.query(`UPDATE roj_seen SET reaction = '🙏' WHERE roj_id = $1`, [now]);

    await migrate('up', FACES);
    await migrate('up', ON_POSTS);
    await migrate('up', ON_MESSAGES);
    await migrate('up', CHAT_BACKGROUNDS);
    await migrate('up', JOINT_POSTS);
    await migrate('up', JOINT_ASKED_BY);
    await migrate('up', OWN_STICKERS);
    await migrate('up', JOINT_VOICES);
    await migrate('up', VIDEOS);
    expect(await reactions()).toEqual(['😍', null]);
    const at = await pool.query<{ same: boolean | null }>(`SELECT reacted_at = seen_at AS same FROM roj_seen WHERE roj_id = $1`, [kept]);
    expect(at.rows).toEqual([{ same: true }]);
    await pool.query(`DELETE FROM roj_items WHERE author_id = $1`, [author]);
  });

  it('takes the cards down and up alone, with the days that were one and no others', async () => {
    const words = (await share()).rows[0]!.id;
    await pool.query(`INSERT INTO roj_items (author_id, kind, card, expires_at) VALUES ($1, 'card', '{"of":"road"}', now() + interval '1 day')`, [people[0]]);
    // The kinds of day are one check, which the videos wrote last.
    await migrate('down', VIDEOS);
    await migrate('down', CARDS);
    expect((await pool.query(`SELECT id FROM roj_items WHERE author_id = $1 AND created_at >= (SELECT created_at FROM roj_items WHERE id = $2)`, [people[0], words])).rows).toEqual([{ id: words }]);
    await migrate('up', CARDS);
    await migrate('up', VIDEOS);
    expect(await hasColumn('card')).toBe(true);
    await pool.query(`DELETE FROM roj_items WHERE author_id = $1`, [people[0]]);
  });

  it('leaves a post its likes when the reactions on posts go down, and takes no reaction but on a like', async () => {
    const [, friend] = people as [string, string];
    const post = randomUUID();
    const face = (await pool.query<{ id: string }>(`INSERT INTO roj_faces (user_id, reaction, picture_key) VALUES ($1, '👍', $2) RETURNING id`, [friend, randomUUID()])).rows[0]!.id;
    const mark = (kind: string, reaction: string | null, faceId: string | null) =>
      pool.query(`INSERT INTO post_engagements (user_id, target_type, target_id, kind, reaction, face_id) VALUES ($1, 'library', $2, $3, $4, $5)`, [friend, post, kind, reaction, faceId]);
    await mark('like', '👍', face);
    for (const [kind, reaction, faceId] of [['bookmark', '👍', null], ['repost', '🙏', null], ['bookmark', null, face]] as const) {
      await expect(mark(kind, reaction, faceId), `${kind} ${reaction}`).rejects.toMatchObject({ code: '23514' });
    }
    await migrate('down', ON_POSTS);
    await migrate('up', ON_POSTS);
    expect((await pool.query(`SELECT kind, reaction, face_id FROM post_engagements WHERE target_id = $1`, [post])).rows).toEqual([{ kind: 'like', reaction: null, face_id: null }]);
    await pool.query(`DELETE FROM post_engagements WHERE target_id = $1`, [post]);
    await pool.query(`DELETE FROM roj_faces WHERE id = $1`, [face]);
  });

  it('leaves messages and the reactions of one emoji when answers and faces in chats go down', async () => {
    const [author, friend] = people as [string, string];
    const { lo, hi } = canonicalPair(author, friend);
    const say = async (replyTo: string | null) =>
      (await pool.query<{ id: string }>(`INSERT INTO dm_messages (user_lo, user_hi, sender_id, body, reply_to_id) VALUES ($1, $2, $3, 'Silav', $4) RETURNING id`, [lo, hi, author, replyTo])).rows[0]!.id;
    const first = await say(null);
    const answer = await say(first);
    const react = (message: string, who: string, emoji: string) => pool.query(`INSERT INTO dm_message_reactions (message_id, user_id, emoji) VALUES ($1, $2, $3)`, [message, who, emoji]);
    await react(first, friend, '😲');
    await react(answer, friend, 'now');
    await migrate('down', ON_MESSAGES);
    const left = async () => (await pool.query(`SELECT message_id, emoji FROM dm_message_reactions WHERE message_id = ANY($1::uuid[])`, [[first, answer]])).rows;
    expect(await left()).toEqual([{ message_id: first, emoji: '😮' }]);
    await migrate('up', ON_MESSAGES);
    expect(await left()).toEqual([{ message_id: first, emoji: '😲' }]);
    expect((await pool.query(`DELETE FROM dm_messages WHERE id = ANY($1::uuid[])`, [[first, answer]])).rowCount).toBe(2);
  });

  it('makes every day shared before one for friends, and refuses who it cannot be for', async () => {
    const id = (await share()).rows[0]!.id;
    await migrate('down', WHO);
    await migrate('up', WHO);
    expect((await pool.query(`SELECT audience, answers FROM roj_items WHERE id = $1`, [id])).rows).toEqual([{ audience: 'friends', answers: 'friends' }]);
    const put = (audience: string, answers: string) => pool.query(`UPDATE roj_items SET audience = $2, answers = $3 WHERE id = $1`, [id, audience, answers]);
    for (const answers of ['everyone', 'friends', 'nobody']) await put('everyone', answers);
    await put('friends', 'nobody');
    for (const [audience, answers] of [['friends', 'everyone'], ['public', 'friends'], ['everyone', 'some']] as const) {
      await expect(put(audience, answers), `${audience} ${answers}`).rejects.toMatchObject({ code: '23514' });
    }
    await pool.query(`DELETE FROM roj_items WHERE author_id = $1`, [people[0]]);
  });

  it('refuses a row that is no Roj, and an upload on two of them', async () => {
    const add = (kind: string, picture: string | null, face: string | null, ground: string | null, card: string | null = null) =>
      pool.query(`INSERT INTO roj_items (author_id, kind, picture_key, face_key, ground, card, expires_at) VALUES ($1, $2, $3, $4, $5, $6, now() + interval '1 day')`, [people[0], kind, picture, face, ground, card]);
    const key = randomUUID();
    const none: ReadonlyArray<Parameters<typeof add>> = [
      ['photo', null, null, null], ['photo', key, `${key}f`, null], ['rubiru', key, null, null], ['rubiru', key, key, null], ['words', null, null, null], ['words', key, null, 'tea'],
      ['card', null, null, null], ['card', null, null, 'tea', '{}'], ['card', key, null, null, '{}'], ['words', null, null, 'tea', '{}'],
    ];
    for (const row of none) {
      await expect(add(...row), row.join()).rejects.toMatchObject({ code: '23514' });
    }
    await add('rubiru', key, `${key}f`, null);
    await expect(add('photo', key, null, null)).rejects.toMatchObject({ code: '23505' });
    await expect(add('rubiru', `${key}v`, `${key}f`, null)).rejects.toMatchObject({ code: '23505' });
  });
});
