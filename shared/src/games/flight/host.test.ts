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
      { ask: 'meaning', golden: false, answer: 0, ku: 'Ewr', options: [{ en: 'cloud', de: 'Wolke' }, { en: 'rain', de: 'Regen' }] },
      { ask: 'word', golden: true, answer: 2, meanings: { en: 'sky', de: 'Himmel' }, options: ['Ezman', 'Behr', 'Çiya', 'Av'] },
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

  it('judges each try itself, at once, and sends them all with the finish', async () => {
    const s = server({ '/games/solo/sessions': round });
    const rounds = flightRounds(s.post, 'kmr', 'en');
    await rounds.start('beginner');
    expect(await rounds.answer(0, 1)).toEqual({ ok: true, data: { correct: false, firstTry: false, done: false, answer: 0 } });
    expect(await rounds.answer(1, 2)).toEqual({ ok: true, data: { correct: true, firstTry: true, done: true, answer: 2 } });
    expect(await rounds.answer(0, 1)).toEqual({ ok: true, data: { correct: false, firstTry: false, done: true, answer: 0 } });
    expect(await rounds.answer(2, 0)).toEqual({ ok: false, trouble: 'expired' });
    expect(s.sent).toHaveLength(1);
    // a finish that never arrived is sent again with the same tries
    const tries = [[0, 1], [1, 2], [0, 1]].map(([index, choice]) => ({ index, answer: { choice } }));
    for (const nth of [1, 2]) {
      expect(await rounds.finish()).toEqual({ ok: false, trouble: 'offline' });
      expect(s.sent[nth]).toEqual({ path: '/games/solo/sessions/s1/finish', body: { tries } });
    }
  });

  it('forgets the tries of the round before', async () => {
    const s = server({ '/games/solo/sessions': round });
    const rounds = flightRounds(s.post, 'kmr', 'en');
    await rounds.start('beginner');
    await rounds.answer(0, 1);
    await rounds.start('beginner');
    expect(await rounds.answer(0, 0)).toMatchObject({ data: { firstTry: true } });
    await rounds.finish();
    expect(s.sent.at(-1)!.body).toEqual({ tries: [{ index: 0, answer: { choice: 0 } }] });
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
