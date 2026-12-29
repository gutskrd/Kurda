/**
 * Writes the walk through one whole lesson, every answer right, to flows/lesson.yaml: node lesson.mjs <which lesson of the road>
 * What a lesson asks and in which order its answers lie is the server's to say, so the learner's own session is opened first.
 */
import { writeFileSync } from 'node:fs';
import pg from 'pg';

const API = process.env.LOOK_API ?? 'http://localhost:3000';
const which = Number(process.argv[2] ?? 1);
const database = new pg.Client({ connectionString: process.env.LOOK_DATABASE_URL ?? 'postgres://postgres@127.0.0.1:54329/postgres' });
await database.connect();
const { rows: road } = await database.query(
  `SELECT l.id FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id JOIN courses c ON c.id = u.course_id
   WHERE c.slug = 'kurmanji-road' AND u.position = 1 AND l.version = 1 ORDER BY s.position, l.position`,
);
const lesson = road[which - 1].id;
const { rows } = await database.query('SELECT id, type, payload FROM exercises WHERE lesson_id = $1', [lesson]);
await database.end();
const answers = new Map(rows.map((row) => [row.id, row]));

const door = await fetch(`${API}/auth/login`, {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'x-device-id': 'look-film-lesson' },
  body: JSON.stringify({ email: 'rojda.look@example.com', password: process.env.LOOK_PASSWORD }),
});
if (!door.ok) throw new Error(`sign-in: ${door.status}`);
const { accessToken } = (await door.json()).tokens;
const opened = await fetch(`${API}/lessons/${lesson}/session?hearts=1`, { headers: { authorization: `Bearer ${accessToken}`, 'x-device-id': 'look-film-lesson' } });
if (!opened.ok) throw new Error(`lesson: ${opened.status} ${(await opened.text()).slice(0, 200)}`);
const { exercises } = await opened.json();

const steps = [];
const rest = (ms, name) => steps.push(`- evalScript: \${http.get('http://localhost:4571/${ms}/${name}')}`);
/** Words as the tapping tool looks for them: the whole of a text, its marks taken as they stand. */
const whole = (text) => JSON.stringify(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[’']/g, '.'));
const tap = (words, more = '') => steps.push(`- tapOn: { ${words}${more}, retryTapIfNoChange: false, waitToSettleTimeoutMs: 300 }`);
const text = (words, index) => `text: ${whole(words)}${index ? `, index: ${index}` : ''}`;
const until = (what, ms = 30_000) => steps.push(`- extendedWaitUntil: { visible: { ${what} }, timeout: ${ms} }`);

exercises.forEach((asked, i) => {
  const { type, payload } = answers.get(asked.id);
  const name = `q${i + 1}-${asked.ask ?? type}`;
  // The first of every kind has a tip over it.
  steps.push(`# ${i + 1}: ${type} ${asked.ask ?? ''}`);
  until(`text: "Check|Got it|Can.t do this now"`);
  rest(1500, name);
  steps.push('- runFlow:', '    when: { visible: { id: lesson-tip-ok } }', '    commands:', `      - evalScript: \${http.get('http://localhost:4571/1800/tip')}`, '      - tapOn: { id: lesson-tip-ok }', `      - evalScript: \${http.get('http://localhost:4571/700/told')}`);
  if (type === 'multiple_choice') {
    const right = payload.options[payload.correctIndex];
    // An answer is carried up into the chat, as its tip shows.
    if (payload.ask === 'reply') steps.push(`- swipe: { from: { id: reply-place-${asked.options.indexOf(right)} }, direction: UP, duration: 700 }`);
    else tap(text(right, payload.prompt === right ? 1 : 0));
  } else if (type === 'match_pairs') {
    for (const { left, right } of payload.pairs) {
      tap(text(left));
      tap(text(right));
      rest(900, 'pair');
    }
  } else if (type === 'speaking') {
    tap(text('Can’t do this now'));
  } else {
    const answer = payload.accepted[0];
    const tiles = asked.bank ?? [];
    if (tiles.length > 0) {
      for (const word of answer.split(/\s+/).map((w) => tiles.find((t) => t === w) ?? w.replace(/[.,!?]+$/, ''))) {
        // The sentence above may hold the same word.
        tap(`${text(word)}, childOf: { id: word-bank }`);
        rest(450, 'word');
      }
    } else {
      tap(text('Your written answer'));
      steps.push(`- inputText: ${JSON.stringify(answer)}`);
    }
  }
  if (type !== 'match_pairs' && type !== 'speaking') {
    rest(500, 'chosen');
    tap('text: Check');
  }
  // Not saying it aloud goes straight on.
  if (type === 'speaking') return;
  until('id: lesson-verdict', 20_000);
  rest(2600, 'told');
  tap('text: Continue');
});
// What was earned, a page each, and back on the road.
for (const page of ['first', 'second', 'third', 'fourth']) {
  rest(4000, `end-${page}`);
  steps.push('- tapOn: { text: "Continue|Not now|Done|I.ll be back tomorrow", optional: true, retryTapIfNoChange: false, waitToSettleTimeoutMs: 300 }');
}
rest(4000, 'after');

writeFileSync(
  new URL('./flows/lesson.yaml', import.meta.url),
  `# Lesson ${which} of the road, from its first question to its results, written by ../lesson.mjs.
appId: app.hevalo.mobile
---
- openLink: hevalo://learn
- tapOn: { text: Open, optional: true }
- extendedWaitUntil: { visible: { id: lp-unit-go }, timeout: 60000 }
- tapOn: { id: road-invite-hide, optional: true }
- evalScript: \${http.get('http://localhost:4571/3000/road')}
- tapOn: { id: lp-node-current, retryTapIfNoChange: false }
- extendedWaitUntil: { visible: { id: lp-card-start }, timeout: 30000 }
- evalScript: \${http.get('http://localhost:4571/1500/card')}
- tapOn: { id: lp-card-start }
${steps.join('\n')}
`,
);
console.log(`${exercises.length} questions`);
