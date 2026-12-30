import { describe, expect, it } from 'vitest';
import { readFlightReply, readFlightToHost, readFlightToPage } from './bridge.js';
import { FLIGHT_SAVED_DEFAULT, FLIGHT_TEXT_KEYS, type FlightConfig } from './protocol.js';

const send = (value: unknown) => JSON.stringify(value);

const CONFIG: FlightConfig = {
  texts: Object.fromEntries(FLIGHT_TEXT_KEYS.map((key) => [key, `text ${key}`])) as FlightConfig['texts'],
  locale: 'ku',
  dir: 'ltr',
  dialectName: 'Kurmancî',
  kurdishDir: 'ltr',
  difficulties: ['beginner', 'intermediate'],
  bird: 3,
  saved: FLIGHT_SAVED_DEFAULT,
  reduceMotion: false,
  insets: { top: 47, bottom: 34 },
};

describe('readFlightToHost', () => {
  it('reads each message the page sends', () => {
    expect(readFlightToHost(send({ type: 'ready' }))).toEqual({ type: 'ready' });
    expect(readFlightToHost(send({ type: 'start', id: 1, difficulty: 'advanced' }))).toEqual({ type: 'start', id: 1, difficulty: 'advanced' });
    expect(readFlightToHost(send({ type: 'answer', id: 2, index: 9, choice: 3 }))).toEqual({ type: 'answer', id: 2, index: 9, choice: 3 });
    expect(readFlightToHost(send({ type: 'finish', id: 3 }))).toEqual({ type: 'finish', id: 3 });
    expect(readFlightToHost(send({ type: 'haptic', kind: 'golden' }))).toEqual({ type: 'haptic', kind: 'golden' });
    expect(readFlightToHost(send({ type: 'undrawn', why: 'x'.repeat(400) }))).toEqual({ type: 'undrawn', why: 'x'.repeat(300) });
    expect(readFlightToHost(send({ type: 'exit' }))).toEqual({ type: 'exit' });
  });

  it('keeps only the fields it knows, and reads a save as the device would keep it', () => {
    expect(readFlightToHost(send({ type: 'exit', to: 'https://elsewhere.example' }))).toEqual({ type: 'exit' });
    const saved = readFlightToHost(send({ type: 'save', saved: { best: { streak: 7.8, stars: 9, score: -2 }, muted: true, extra: 1 } }));
    expect(saved).toEqual({ type: 'save', saved: { best: { streak: 7, stars: 3, score: 0 }, goals: { day: 0, done: [] }, muted: true } });
  });

  it('drops anything out of shape', () => {
    for (const bad of [
      'not json',
      send(null),
      send([{ type: 'exit' }]),
      send({ type: 'leave' }),
      send({ type: 'start', id: 0, difficulty: 'beginner' }),
      send({ type: 'start', id: 1, difficulty: 'expert' }),
      send({ type: 'answer', id: 1, index: -1, choice: 0 }),
      send({ type: 'answer', id: 1, index: 0, choice: 1.5 }),
      send({ type: 'finish', id: '1' }),
      send({ type: 'save', saved: 'all' }),
      send({ type: 'haptic', kind: 'buzz' }),
      send({ type: 'undrawn' }),
      42,
      'x'.repeat(300_000),
    ]) {
      expect(readFlightToHost(bad)).toBeNull();
    }
  });
});

describe('readFlightToPage', () => {
  it('reads a whole config and nothing beyond it', () => {
    expect(readFlightToPage(send({ type: 'config', config: { ...CONFIG, script: 'x' } }))).toEqual({ type: 'config', config: CONFIG });
  });

  it('drops a config with a text missing, a bird no one has, or a direction it does not know', () => {
    const texts: Partial<typeof CONFIG.texts> = { ...CONFIG.texts };
    delete texts.help;
    expect(readFlightToPage(send({ type: 'config', config: { ...CONFIG, texts } }))).toBeNull();
    expect(readFlightToPage(send({ type: 'config', config: { ...CONFIG, bird: 99 } }))).toBeNull();
    expect(readFlightToPage(send({ type: 'config', config: { ...CONFIG, dir: 'up' } }))).toBeNull();
    expect(readFlightToPage(send({ type: 'config', config: { ...CONFIG, difficulties: ['beginner', 'hard'] } }))).toBeNull();
    expect(readFlightToPage(send({ type: 'config', config: { ...CONFIG, insets: { top: -1, bottom: 0 } } }))).toBeNull();
  });

  it('reads a reply and a refusal, and nothing else', () => {
    expect(readFlightToPage(send({ type: 'reply', id: 4, reply: { ok: true, data: { any: 1 } } }))).toEqual({ type: 'reply', id: 4, reply: { ok: true, data: { any: 1 } } });
    expect(readFlightToPage(send({ type: 'reply', id: 4, reply: { ok: false, trouble: 'expired' } }))).toEqual({ type: 'reply', id: 4, reply: { ok: false, trouble: 'expired' } });
    expect(readFlightToPage(send({ type: 'reply', id: 4, reply: { ok: false, trouble: 'boom' } }))).toBeNull();
    expect(readFlightToPage(send({ type: 'reply', reply: { ok: true, data: 1 } }))).toBeNull();
    expect(readFlightToPage(send({ type: 'start', id: 1, difficulty: 'beginner' }))).toBeNull();
  });
});

describe('readFlightReply', () => {
  const question = { prompt: 'the sun', promptKurdish: false, options: ['roj', 'av', 'ba', 'dar'], optionsKurdish: true, golden: false, ask: 'meaning' };

  it('reads each call’s data in its own shape', () => {
    expect(readFlightReply('start', { ok: true, data: { questions: [question] } })).toEqual({ ok: true, data: { questions: [question] } });
    expect(readFlightReply('answer', { ok: true, data: { correct: false, firstTry: false, done: true, answer: 2 } })).toEqual({
      ok: true,
      data: { correct: false, firstTry: false, done: true, answer: 2 },
    });
    expect(readFlightReply('finish', { ok: true, data: { counted: true, streak: null, firstTry: 8, needed: 6 } })).toEqual({
      ok: true,
      data: { counted: true, streak: null, firstTry: 8, needed: 6 },
    });
  });

  it('passes a refusal on, and reads data out of shape as no connection', () => {
    expect(readFlightReply('start', { ok: false, trouble: 'unavailable' })).toEqual({ ok: false, trouble: 'unavailable' });
    expect(readFlightReply('start', { ok: false, trouble: 'played' })).toEqual({ ok: false, trouble: 'played' });
    expect(readFlightReply('start', { ok: true, data: { questions: [] } })).toEqual({ ok: false, trouble: 'offline' });
    expect(readFlightReply('start', { ok: true, data: { questions: [{ ...question, options: ['roj'] }] } })).toEqual({ ok: false, trouble: 'offline' });
    expect(readFlightReply('answer', { ok: true, data: { correct: 'yes', firstTry: true, done: true, answer: 0 } })).toEqual({ ok: false, trouble: 'offline' });
    expect(readFlightReply('finish', { ok: true, data: { counted: true, streak: -1, firstTry: 1, needed: 1 } })).toEqual({ ok: false, trouble: 'offline' });
  });
});
