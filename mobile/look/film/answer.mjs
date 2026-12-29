/** Hamo in the chat scene: he waits until something new is written to him, takes a moment, and answers. */
const API = process.env.LOOK_API ?? 'http://localhost:3000';
const headers = { 'content-type': 'application/json', 'x-device-id': 'look-film-answer' };
const door = await fetch(`${API}/auth/login`, { method: 'POST', headers, body: JSON.stringify({ email: 'baran.look@example.com', password: process.env.LOOK_PASSWORD }) });
if (!door.ok) throw new Error(`sign-in: ${door.status}`);
headers.authorization = `Bearer ${(await door.json()).tokens.accessToken}`;
const ask = async (path, init) => {
  const res = await fetch(API + path, { headers, ...init });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
};
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const chat = async () => (await ask('/chat/conversations')).conversations.find((one) => one.username === 'rojda');
const before = (await chat()).lastAt;
for (let now = await chat(); now.lastAt === before || now.lastFromMe; now = await chat()) await wait(500);
await wait(2500);
await ask(`/chat/${(await chat()).userId}/messages`, { method: 'POST', body: JSON.stringify({ body: 'Ez têm!' }) });
console.log('answered');
