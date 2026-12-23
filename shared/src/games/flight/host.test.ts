import { describe, expect, it } from 'vitest';
import { flightRounds, flightTrouble, type FlightCall } from './host.js';

type Sent = { path: string; body: unknown };

/** A server that answers each path from a table, keeping what it was sent. */
function server(table: Record<string, FlightCall<unknown>>): { sent: Sent[]; post: <T>(path: string, body?: unknown) => Promise<FlightCall<T>> } {
  const sent: Sent[] = [];
  return {
    sent,
    post: async <T>(path: string, body?: unknown) => {
      sent.push({ path, body });
      return (table[path] ?? { ok: false, error: { kind: 'client', status: 404, code: 'NOT_FOUND' } }) as FlightCall<T>;
    },
  };
}

const round = {
  ok: true,
  data: {
    id: 's1',
    items: [
      { ask: 'meaning', golden: false, ku: 'Ewr', options: [{ en: 'cloud', de: 'Wolke' }, { en: 'rain', de: 'Regen' }] },
      { ask: 'word', golden: true, meanings: { en: 'sky', de: 'Himmel' }, options: ['Ezman', 'Behr', 'Çiya', 'Av'] },
    ],
  },
} as const;

describe('flightRounds', () => {
  it('words a round in the reader’s language', async () => {
    const s = server({ '/games/solo/sessions': round });
    const res = await flightRounds(s.post, 'kmr', 'de').start('beginner');
    expect(s.sent[0]).toEqual({ path: '/games/solo/sessions', body: { game: 'cloud-flight', dialect: 'kmr', difficulty: 'beginner', locale: 'de' } });
    expect(res).toEqual({
      ok: true,
      data: {
        questions: [
          { prompt: 'Ewr', promptKurdish: true, options: ['Wolke', 'Regen'], optionsKurdish: false, golden: false, ask: 'meaning' },
          { prompt: 'Himmel', promptKurdish: false, options: ['Ezman', 'Behr', 'Çiya', 'Av'], optionsKurdish: true, golden: true, ask: 'word' },
        ],
      },
    });
  });

  it('numbers each try and reports where the right cloud was', async () => {
    const s = server({
      '/games/solo/sessions': round,
      '/games/solo/sessions/s1/answers': {
        ok: true,
        data: { index: 0, attempt: 1, correct: false, firstTry: false, done: false, hint: { answer: 0 }, correction: null, why: null, xp: 0, repeat: false },
      },
    });
    const rounds = flightRounds(s.post, 'kmr', 'en');
    await rounds.start('beginner');
    expect(await rounds.answer(0, 1)).toEqual({ ok: true, data: { correct: false, firstTry: false, done: false, answer: 0 } });
    expect(s.sent[1]).toEqual({ path: '/games/solo/sessions/s1/answers', body: { index: 0, answer: { choice: 1 }, attempt: 1 } });
    await rounds.answer(0, 0);
    expect(s.sent[2]!.body).toMatchObject({ attempt: 2 });
  });

  it('settles the finish and forgets the round', async () => {
    const s = server({
      '/games/solo/sessions': round,
      '/games/solo/sessions/s1/finish': {
        ok: true,
        data: { correct: 2, total: 2, firstTry: 2, xp: 0, learningCounted: true, needed: 2, items: [], streak: 4 },
      },
    });
    const rounds = flightRounds(s.post, 'kmr', 'en');
    await rounds.start('advanced');
    expect(await rounds.finish()).toEqual({ ok: true, data: { counted: true, streak: 4, firstTry: 2, needed: 2 } });
    expect(await rounds.finish()).toEqual({ ok: false, trouble: 'expired' });
  });

  it('answers a try before any round with an expired round', async () => {
    const s = server({});
    expect(await flightRounds(s.post, 'kmr', 'en').answer(0, 0)).toEqual({ ok: false, trouble: 'expired' });
    expect(s.sent).toEqual([]);
  });
});

describe('flightTrouble', () => {
  it('tells short content, a round already flown today, a gone round and everything else apart', () => {
    expect(flightTrouble({ kind: 'client', code: 'NOT_ENOUGH_CONTENT', status: 409 })).toBe('unavailable');
    expect(flightTrouble({ kind: 'rate_limited', code: 'DAILY_PLAY_USED', status: 429 })).toBe('played');
    expect(flightTrouble({ kind: 'rate_limited', status: 429 })).toBe('offline');
    expect(flightTrouble({ kind: 'client', code: 'GAME_SESSION_EXPIRED', status: 410 })).toBe('expired');
    expect(flightTrouble({ kind: 'client', code: 'GAME_SESSION_FINISHED', status: 409 })).toBe('expired');
    expect(flightTrouble({ kind: 'network' })).toBe('offline');
    expect(flightTrouble({ kind: 'server', status: 503 })).toBe('offline');
  });
});
