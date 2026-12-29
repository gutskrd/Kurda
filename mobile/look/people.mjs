/**
 * Fills the practice server with made-up people for the iPhone walk: one learner who signs in on the phone, friends,
 * a wall long enough to scroll and a chat. It only ever talks to a server on this machine.
 */
import { readFileSync } from 'node:fs';
import pg from 'pg';

const API = process.env.LOOK_API ?? 'http://localhost:3000';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(API)) throw new Error('The practice people are only for a server on this machine.');

const { LOOK_PASSWORD: PASSWORD, LOOK_DATABASE_URL: DATABASE } = process.env;
if (!PASSWORD || !DATABASE) throw new Error('LOOK_PASSWORD and LOOK_DATABASE_URL must be set.');
if (!/@(localhost|127\.0\.0\.1):\d+\//.test(DATABASE)) throw new Error('The practice people are only for a database on this machine.');

const PEOPLE = [
  { username: 'rojda.look', displayName: 'Rojda' },
  { username: 'baran.look', displayName: 'Baran' },
  { username: 'zelal.look', displayName: 'Zelal' },
];

async function call(method, path, { token, body, device = 'look-device-0001' } = {}) {
  const res = await fetch(API + path, {
    method,
    headers: { 'x-device-id': device, ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

async function signUp(person, i) {
  const { tokens, user } = await call('POST', '/auth/register', {
    device: `look-device-${i}`,
    body: {
      email: `${person.username}@example.com`,
      username: person.username,
      password: PASSWORD,
      displayName: person.displayName,
      acceptTerms: true,
      birthYear: 1994,
      birthMonth: 5,
      timezone: 'Europe/Amsterdam',
      locale: 'en',
    },
  });
  return { token: tokens.accessToken, id: user.id };
}

const POSTS = [
  ['Roj baş', 'Îro ez li ber çem rûniştim û min çay vexwar. Hewa xweş bû.'],
  ['Pirtûkek nû', 'Min pirtûkek nû kirî. Her êvar ez du rûpelan dixwînim.'],
  ['Baxçeyê min', 'Di baxçeyê min de gul vebûn. Mêşên hingiv jî hatin.'],
  ['Nanê germ', 'Dayika min nan pat. Bêhna nanê germ li malê belav bû.'],
];

const people = [];
for (const [i, person] of PEOPLE.entries()) people.push(await signUp(person, i));
const [me, ...friends] = people;

// No email reaches made-up people, and a day-old account may post only twice an hour.
const database = new pg.Client({ connectionString: DATABASE });
await database.connect();
await database.query("UPDATE users SET email_verified_at = now(), created_at = now() - interval '200 days' WHERE username LIKE '%.look'");
await database.end();

for (const friend of friends) {
  await call('POST', `/users/${me.id}/follow`, { token: friend.token, body: {} });
  await call('POST', `/users/${friend.id}/follow`, { token: me.token, body: {} });
}
const posts = [];
for (let i = 0; i < 12; i += 1) {
  const [title, body] = POSTS[i % POSTS.length];
  const { id } = await call('POST', '/library/posts', { token: friends[i % friends.length].token, body: { type: 'story', title: `${title} ${i + 1}`, body, publish: true } });
  posts.push(id);
}
// A chat in both scripts, begun before the long one so that that stays the newest.
await call('POST', `/chat/${me.id}/messages`, { token: friends[1].token, body: { body: 'سڵاو ڕۆژدا! ئەمڕۆ دێیت بۆ چایەک؟ دوای کار لە ماڵەوەم.' } });
await call('POST', `/chat/${friends[1].id}/messages`, { token: me.token, body: { body: 'Silav! Erê, ez têm.' } });
for (let i = 0; i < 14; i += 1) {
  const [from, to] = i % 2 ? [me, friends[0]] : [friends[0], me];
  await call('POST', `/chat/${to.id}/messages`, { token: from.token, body: { body: POSTS[i % POSTS.length][1] } });
}

/** Uploads one of the app's own pictures, as the kind it will be used for (null for a post's). */
async function picture(token, use, number) {
  const res = await fetch(`${API}/images/upload${use ? `?use=${use}` : ''}`, {
    method: 'POST',
    headers: { 'x-device-id': 'look-device-0001', 'content-type': 'image/jpeg', authorization: `Bearer ${token}` },
    body: readFileSync(new URL(`../../web/public/cosmetics/avatars/default-0${number}.png`, import.meta.url)),
  });
  if (!res.ok) throw new Error(`picture ${number}: ${res.status} ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).imageMediaId;
}
// One post with two sides, its words the large one.
await call('POST', '/library/posts', {
  token: friends[0].token,
  body: {
    type: 'story',
    title: POSTS[2][0],
    body: POSTS[2][1],
    media: [{ mediaKey: await picture(friends[0].token, null, 6) }],
    decor: { paper: { style: 'lined', tone: 'cream', ink: 'navy' }, strokes: [], notes: [], sides: { front: 'words', ground: 'meadow' } },
    publish: true,
  },
});
// One that names both of the others, so a name on paper can be opened and taken out.
await call('POST', '/library/posts', {
  token: friends[0].token,
  body: { type: 'gotin', body: 'Spas ji bo çayê @rojda.look! @zelal.look jî tê.', decor: { paper: { style: 'plain', tone: 'forest', ink: 'navy' }, strokes: [], notes: [] }, publish: true },
});
// One written over three pages, a note stuck on the last.
await call('POST', '/library/posts', {
  token: friends[0].token,
  body: {
    type: 'story',
    title: 'Rêya çiyê',
    body: [POSTS[2][1], POSTS[3][1], 'Sibe jî em ê biçin.'].join('\f'),
    decor: {
      paper: { style: 'lined', tone: 'sage', ink: 'forest' },
      strokes: [],
      notes: [],
      pages: [{ strokes: [], notes: [] }, { strokes: [], notes: [{ text: 'Wer!', x: 640, y: 700, size: 'l', color: 'rosehip', turn: -6 }] }],
    },
    publish: true,
  },
});
// The ink the app itself starts in on each ground.
const words = (text, ground) => ({ texts: [{ text, x: 500, y: 800, size: text.length > 60 ? 62 : 96, turn: 0, ink: ['clay', 'sky'].includes(ground) ? 'black' : 'white', font: 'clean', plate: false }], stickers: [], word: null });
const share = async (person, ground, text) => (await call('POST', '/roj', { token: person.token, body: { kind: 'words', ground, layers: words(text, ground) } })).id;

// The day a walk opens has much to read, so it is still open when a slow machine comes to its last step.
const told = POSTS.map((_, i) => [0, 1, 2].map((n) => POSTS[(i + n) % POSTS.length][1]).join(' '));

// Days to open: two of a friend's, eight of another's (some are still unseen when a slow machine opens it again), and one's own with friends' faces on it.
const theirs = await share(friends[0], 'tea', 'Çaya sibê');
await share(friends[0], 'meadow', 'Îro li ber çem');
await share(friends[1], 'clay', 'Nanê germ');
for (const [i, ground] of ['meadow', 'tea', 'dawn', 'night', 'clay', 'meadow', 'tea'].entries()) await share(friends[1], ground, told[i % told.length]);
const mine = await share(me, 'dawn', told[0]);
// Kept on one's own profile, to be held down and changed.
await call('POST', '/roj/memories', { token: me.token, body: { title: 'Newroz', items: [mine] } });
// Every reaction's face is made already, so holding one shows all of them.
await call('POST', '/roj/seen', { token: me.token, body: { ids: [theirs] } });
for (const [i, emoji] of ['😍', '✌️', '👍', '😃', '😲', '😂'].entries()) {
  await call('PUT', `/roj/${theirs}/reaction`, { token: me.token, body: { emoji, pictureKey: await picture(me.token, 'face', i + 1) } });
}
await call('PUT', `/roj/${theirs}/reaction`, { token: me.token, body: { emoji: null } });
for (const [i, friend] of friends.entries()) {
  await call('POST', '/roj/seen', { token: friend.token, body: { ids: [mine] } });
  await call('PUT', `/roj/${mine}/reaction`, { token: friend.token, body: { emoji: ['😍', '😂'][i], pictureKey: await picture(friend.token, 'face', i + 7) } });
}
// Both friends' faces on every post, so a page has a pile to open.
for (const id of posts) {
  for (const [i, friend] of friends.entries()) await call('PUT', `/posts/library/${id}/reaction`, { token: friend.token, body: { emoji: ['😍', '😂'][i] } });
}
// Each friend passed a post of the other's on, so a page says who did.
for (const [i, friend] of friends.entries()) await call('POST', `/posts/library/${posts[(i + 1) % friends.length]}/repost`, { token: friend.token, body: { on: true } });
console.log(`Filled the practice server: ${people.length} people, 14 posts, 14 messages, 8 days.`);
