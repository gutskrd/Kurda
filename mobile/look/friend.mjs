/**
 * A friend who draws along: Zelal starts a post together with the learner, lays a line every few seconds while the learner
 * is on it, and posts it once the learner says they are ready. It only ever talks to a server on this machine.
 */
const API = process.env.LOOK_API ?? 'http://localhost:3000';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(API)) throw new Error('The practice friend is only for a server on this machine.');

let token = null;
async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'x-device-id': 'look-device-friend', ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
const rest = (ms) => new Promise((go) => setTimeout(go, ms));

token = (await call('POST', '/auth/login', { email: 'zelal.look@example.com', password: process.env.LOOK_PASSWORD })).tokens.accessToken;
for (const { id, starter } of (await call('GET', '/joint')).boards) if (starter === (await call('GET', '/me')).id) await call('DELETE', `/joint/${id}`);
const learner = (await call('GET', '/joint/friends')).people.find((one) => one.username === 'rojda.look');
const board = await call('POST', '/joint', { friends: [learner.id], paper: { style: 'plain', tone: 'cream', ink: 'forest', font: 'hand' } });
const page = board.pages[0].id;
const lay = (...things) => call('POST', `/joint/${board.id}/things`, { changes: things.map((thing) => ({ put: { id: crypto.randomUUID(), page, ...thing } })) });

/** A hill across the page, `up` units above its foot. */
const hill = (up, color, tool, width) => ({
  kind: 'line',
  line: { tool, color, width, points: Array.from({ length: 34 }, (_, i) => [i * 30, Math.round(1414 - up - Math.sin(i / 5 + up) * 38)]).flat() },
});
await lay(hill(420, 'sea', 'crayon', 40), { kind: 'note', note: { text: 'Gundê me', x: 500, y: 180, turn: 0, size: 'l', color: 'forest' } });
console.log('asked');

const HILLS = [
  [340, 'leaf', 'brush', 30],
  [280, 'spring', 'marker', 26],
  [220, 'forest', 'pencil', 9],
  [160, 'crimson', 'watercolour', 60],
  [110, 'violet', 'pen', 10],
];
let laid = 0;
for (let i = 0; i < 100; i += 1) {
  await rest(3000);
  const now = await call('GET', `/joint/${board.id}`);
  const them = now.people.find((one) => one.id === learner.id);
  if (!them || them.asked) continue;
  if (them.ready) {
    await rest(4000);
    await call('POST', `/joint/${board.id}/post`, { seq: (await call('GET', `/joint/${board.id}`)).seq });
    console.log('posted');
    break;
  }
  if (laid < HILLS.length) await lay(hill(...HILLS[laid++]));
}
