/**
 * Dresses the practice server for the film of the app: the made-up friends wear the app's own characters, their posts, chat
 * and days are few and good to look at, the learner's garden is grown, and words that have a public recording are spoken.
 * With LOOK_LESSON the lessons of the road before that one are done. It only ever changes a server on this machine.
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import pg from 'pg';
import sharp from 'sharp';
import { characterSvg, lessonAudioKey, type SpeakerId } from '@kurda/shared';

const API = process.env.LOOK_API ?? 'http://localhost:3000';
const STORE = 'http://127.0.0.1:9455/media';
const DATABASE = process.env.LOOK_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54329/postgres';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(API)) throw new Error('The film is only for a server on this machine.');
if (!/@(localhost|127\.0\.0\.1):\d+\//.test(DATABASE)) throw new Error('The film is only for a database on this machine.');

const file = (path: string): Buffer => readFileSync(new URL(`../../../${path}`, import.meta.url));
const database = new pg.Client({ connectionString: DATABASE });
await database.connect();

type Someone = 'rojda' | 'baran' | 'zelal';
const tokens = {} as Record<Someone, string>;
async function call(who: Someone | null, method: string, path: string, body?: unknown): Promise<{ id: string; tokens: { accessToken: string } }> {
  const res = await fetch(API + path, {
    method,
    headers: { 'x-device-id': `look-film-${who ?? 'door'}`, ...(body ? { 'content-type': 'application/json' } : {}), ...(who ? { authorization: `Bearer ${tokens[who]}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
for (const who of ['rojda', 'baran', 'zelal'] as const) {
  tokens[who] = (await call(null, 'POST', '/auth/login', { email: `${who}.look@example.com`, password: process.env.LOOK_PASSWORD })).tokens.accessToken;
}

// ── who they are ───────────────────────────────────────────────────────────

const keep = async (key: string, body: Buffer, type: string): Promise<void> => {
  const res = await fetch(`${STORE}/${key}`, { method: 'PUT', headers: { 'content-type': type }, body: new Uint8Array(body) });
  if (!res.ok) throw new Error(`${key}: ${res.status}`);
};
const portrait = (who: SpeakerId, ground: string): Promise<Buffer> =>
  sharp(Buffer.from(characterSvg(who, { crop: 'head', width: 512, idPrefix: who })))
    .resize(430, 430, { fit: 'inside' })
    .extend({ top: 60, bottom: 0, left: 41, right: 41, background: ground })
    .resize(512, 512, { fit: 'cover', position: 'bottom' })
    .flatten({ background: ground })
    .jpeg({ quality: 90 })
    .toBuffer();
const PEOPLE: [Someone, string, string, Buffer][] = [
  ['baran', 'hamo', 'Hamo', await portrait('hamo', '#BFD8C4')],
  ['zelal', 'xezo', 'Xezo', await portrait('xezo', '#F0D9A8')],
  ['rojda', 'rojda', 'Rojda', await sharp(file('web/public/cosmetics/avatars/default-06.png')).resize(512, 512).flatten({ background: '#DCE7D2' }).jpeg({ quality: 90 }).toBuffer()],
];
for (const [who, username, name, face] of PEOPLE) {
  await keep(`avatars/film-${username}.jpg`, face, 'image/jpeg');
  await database.query('UPDATE users SET username = $2, display_name = $3, profile_photo_key = $4 WHERE username = $1', [`${who}.look`, username, name, `avatars/film-${username}.jpg`]);
}
await database.query("UPDATE users SET premium_until = now() + interval '30 days' WHERE username = 'rojda'");

// ── what they posted and wrote ─────────────────────────────────────────────

await database.query("UPDATE library_posts SET status = 'removed'");
await database.query('DELETE FROM dm_messages');
await database.query("UPDATE roj_items SET status = 'removed'");

async function upload(who: Someone, picture: Buffer, use?: 'face'): Promise<string> {
  const res = await fetch(`${API}/images/upload${use ? `?use=${use}` : ''}`, {
    method: 'POST',
    headers: { 'x-device-id': `look-film-${who}`, 'content-type': 'image/jpeg', authorization: `Bearer ${tokens[who]}` },
    body: new Uint8Array(picture),
  });
  if (!res.ok) throw new Error(`a picture of ${who}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).imageMediaId;
}
// As tall as a phone, so it fills the page.
const photo = async (path: string): Promise<Buffer> => sharp(file(path)).resize(1080, 2280, { fit: 'cover' }).jpeg({ quality: 90 }).toBuffer();
const post = async (who: Someone, body: object): Promise<string> => (await call(who, 'POST', '/library/posts', { publish: true, ...body })).id;
const posts = [
  await post('zelal', {
    type: 'story',
    title: 'Nanê germ',
    body: 'Dayika min nan pat. Bêhna nanê germ li malê belav bû.',
    tags: ['food', 'family'],
    decor: { paper: { style: 'lined', tone: 'cream', ink: 'forest', font: 'hand' }, strokes: [], notes: [], stickers: [] },
  }),
  await post('baran', { type: 'gotin', body: 'Çay an av?', poll: { choices: ['Çay', 'Av'], days: 3 }, tags: ['question'] }),
  await post('zelal', { type: 'gotin', body: '', decor: JSON.parse(readFileSync(new URL('./drawing.json', import.meta.url), 'utf8')), tags: ['art', 'nature'] }),
  await post('baran', { type: 'gotin', body: 'Îro ez li ber çem rûniştim û min çay vexwar.', media: [{ mediaKey: await upload('baran', await photo('web/public/cosmetics/chat/card-pira-delal.webp')) }], tags: ['nature', 'travel'] }),
];
// Each friend's own face stands on what they gave.
for (const [who, emoji, face] of [['baran', '😍', PEOPLE[0]![3]], ['zelal', '😂', PEOPLE[1]![3]]] as const) {
  const pictureKey = await upload(who, face, 'face');
  await call(who, 'PUT', `/posts/library/${posts[0]}/reaction`, { emoji, pictureKey });
  for (const id of posts.slice(1)) await call(who, 'PUT', `/posts/library/${id}/reaction`, { emoji });
}
await call('zelal', 'POST', `/library/posts/${posts[1]}/poll/vote`, { choice: 0 });

const ids = Object.fromEntries((await database.query("SELECT username, id FROM users WHERE username IN ('rojda','hamo','xezo')")).rows.map((r) => [r.username, r.id])) as Record<string, string>;
const TALK: [Someone, string][] = [
  ['baran', 'Silav!'],
  ['rojda', 'Silav!'],
  ['baran', 'Tu çawa yî?'],
  ['rojda', 'Ez baş im, spas. Û tu?'],
  ['baran', 'Ez jî baş im.'],
];
for (const [who, body] of TALK) await call(who, 'POST', `/chat/${who === 'rojda' ? ids.hamo : ids.rojda}/messages`, { body });

const words = (text: string): object => ({ texts: [{ text, x: 500, y: 800, size: 96, turn: 0, ink: 'white', font: 'clean', plate: false }], stickers: [], word: null });
await call('baran', 'POST', '/roj', { kind: 'words', ground: 'tea', layers: words('Çaya sibê') });
await call('zelal', 'POST', '/roj', { kind: 'words', ground: 'clay', layers: words('Nanê germ') });

// ── the learner's garden ───────────────────────────────────────────────────

await call('rojda', 'GET', '/me/garden');
const me = ids.rojda;
await database.query('DELETE FROM garden_things WHERE user_id = $1', [me]);
await database.query('DELETE FROM garden_tiles WHERE user_id = $1', [me]);
const GROWN: [string, number, number, number, string, number][] = [
  ['apple', 1, 1, 40, 'bought', 2], ['beehive', 1, 2, 0, 'bought', 2], ['lavender', 2, 1, 16, 'bought', 3], ['tulips', 2, 2, 9, 'bought', 3],
  ['roses', 1, 4, 20, 'bought', 3], ['hinar', 1, 5, 40, 'bought', 2], ['poppies', 2, 4, 16, 'bought', 3], ['daisies', 2, 5, 12, 'bought', 3],
  ['behiv', 5, 1, 40, 'bought', 2], ['irises', 4, 1, 16, 'bought', 3], ['sunflowers', 4, 2, 20, 'bought', 3], ['narcissus', 5, 2, 16, 'bought', 3],
  ['tomatoes', 4, 4, 16, 'start', 3], ['cabbage', 4, 5, 24, 'bought', 2], ['pumpkin', 5, 4, 36, 'bought', 2], ['bench', 5, 5, 0, 'bought', 1],
  ['well', 3, 3, 0, 'start', 2],
];
for (const [kind, u, v, growth, source, level] of GROWN) {
  await database.query('INSERT INTO garden_things (user_id, kind, u, v, growth, source, level) VALUES ($1, $2, $3, $4, $5, $6, $7)', [me, kind, u, v, growth, source, level]);
}
for (const way of ['(SELECT x AS u, 3 AS v FROM generate_series(1,5) x WHERE x <> 3)', '(SELECT 3 AS u, x AS v FROM generate_series(1,5) x WHERE x <> 3)']) {
  await database.query(`INSERT INTO garden_tiles (user_id, u, v, kind) SELECT $1, u, v, 'flagstones' FROM ${way} t`, [me]);
}
await database.query(
  `UPDATE gardens SET level = 2, water = 6, poured = 60, learned_days = 40, visitors = $2, gift_at = now(), tended_on = NULL,
     cards = $3, asking = $4, fetched_at = now() - interval '6 hours'
   WHERE user_id = $1`,
  [
    me,
    JSON.stringify(['butterflies', 'hare', 'cat']),
    { kept: [{ card: 'cranes', on: '2026-11-20' }, { card: 'olives', on: '2026-11-28' }], waiting: null, brought: 60 },
    { asked: 8, waiting: [], lately: ['tulips'], stones: 3, making: {}, goods: {} },
  ],
);

// ── the words that are spoken ──────────────────────────────────────────────

const SPOKEN = 'https://kurda-api.onrender.com/alphabet/audio';
const heard = (await (await fetch(SPOKEN, { signal: AbortSignal.timeout(60_000) })).json()) as { clips: Record<string, string>; voices: Record<string, { speaker: string; lipsync: { d: number } | null }> };
const WORDS: Record<string, string> = { 'kmr:word:a': 'av', 'kmr:word:n': 'nan', 'kmr:word:ş': 'şîr', 'kmr:word:s': 'sêv', 'kmr:word:m': 'mal', 'kmr:word:p': 'pirtûk' };
const wanted = Object.keys(heard.clips).filter((key) => key in WORDS || key.startsWith('words:colours:kmr:'));
await Promise.all(
  wanted.map(async (key) => {
    const res = await fetch(heard.clips[key]!.replace('media.mykurda.com', 'media.hevalo.app'), { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) return void console.log(`no recording of ${key}: ${res.status}`);
    const sound = Buffer.from(await res.arrayBuffer());
    const kept = `film/${createHash('sha1').update(key).digest('hex')}.wav`;
    await keep(kept, sound, 'audio/wav');
    const { speaker, lipsync } = heard.voices[key]!;
    const row = [kept, `${STORE}/${kept}`, 'audio/wav', lipsync?.d ?? 1000, speaker, JSON.stringify(lipsync)];
    if (key in WORDS) {
      await database.query(
        `INSERT INTO lesson_audio (key, text, media_key, url, content_type, duration_ms, speaker, lipsync) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (key) DO NOTHING`,
        [lessonAudioKey(WORDS[key]!), WORDS[key], ...row],
      );
    } else {
      await database.query(
        'INSERT INTO alphabet_audio (key, media_key, url, content_type, duration_ms, speaker, lipsync) VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (key) DO NOTHING',
        [key, ...row],
      );
    }
  }),
);

// ── the road ───────────────────────────────────────────────────────────────

const { rows: road } = await database.query<{ id: string }>(
  `SELECT l.id FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id JOIN courses c ON c.id = u.course_id
   WHERE c.slug = 'kurmanji-road' AND u.position = 1 AND l.version = 1 ORDER BY s.position, l.position`,
);
for (const { id } of road.slice(0, Number(process.env.LOOK_LESSON ?? 1) - 1)) {
  await database.query(
    `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, correct_count, started_at, expires_at, completed_at)
     VALUES ($1, $2, 8, 8, now() - interval '1 day', now(), now() - interval '1 day' + interval '3 minutes')`,
    [me, id],
  );
}
// Badges earned by all this are not news in the film.
await database.query('UPDATE user_badges SET seen_tier = 3');
await database.end();
console.log(`The film's scene stands: ${posts.length} posts, ${wanted.length} spoken words.`);
