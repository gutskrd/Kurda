/**
 * A letter for the learner's window: Baran's bird goes out with one in Soranî, written by hand on a paper of its own, and
 * waits for somebody to call it. It only ever talks to a server on this machine.
 */
const API = process.env.LOOK_API ?? 'http://localhost:3000';
if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(API)) throw new Error('The letter is only for a server on this machine.');

let token = null;
async function call(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: { 'x-device-id': 'look-device-letter', ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

token = (await call('POST', '/auth/login', { email: 'baran.look@example.com', password: process.env.LOOK_PASSWORD })).tokens.accessToken;
await call('POST', '/letters/bird', { bird: 3 });
await call('POST', '/letters/out', {
  body: 'ڕۆژ باش! ئەمڕۆ لەگەڵ هاوڕێکانم چووم بۆ باخەکە. دایکم نانی پێژا و چای گەرم بوو. گوڵ و مێش و هەنگ لە هەموو شوێنێک بوون.',
  decor: { paper: { style: 'tulips', tone: 'sage', ink: 'forest', font: 'hand' }, strokes: [], notes: [] },
});
