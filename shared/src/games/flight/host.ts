/**
 * The round half of Kevok's host, the same on the website and the phone: it asks the server for a round of the solo kit,
 * words its questions in the reader's language (flightTexts), carries each try with its attempt number, and settles the
 * finish. Each app passes its own signed-in request function, so this file holds no network code of its own.
 */
import { DAILY_PLAY_USED } from '../../daily-play.js';
import type { GameDialect } from '../dialect.js';
import type { GameDifficulty, SoloAnswerResult, SoloResults, SoloSessionView } from '../solo.js';
import type { FlightReply, FlightFinish, FlightOutcome, FlightRoundShown, FlightTrouble } from './protocol.js';
import { flightTexts, type FlightCorrection, type FlightHint, type FlightQuestionView } from './rules.js';

/** The game's id on the server. */
export const FLIGHT_GAME = 'cloud-flight';

/** An API answer as both apps' clients give it. */
export type FlightCall<T> = { ok: true; data: T } | { ok: false; error: { kind: string; code?: string; status?: number } };

/** A signed-in POST through the app's own client. */
export type FlightPost = <T>(path: string, body?: unknown) => Promise<FlightCall<T>>;

/** Which of the page's troubles a refusal is: the content ran short, the day's round is flown, the round is gone, or anything else. */
export function flightTrouble(error: { kind: string; code?: string; status?: number }): FlightTrouble {
  if (error.code === 'NOT_ENOUGH_CONTENT') return 'unavailable';
  if (error.code === DAILY_PLAY_USED) return 'played';
  if (['GAME_SESSION_EXPIRED', 'GAME_SESSION_FINISHED', 'GAME_SESSION_NOT_FOUND'].includes(error.code ?? '')) return 'expired';
  return 'offline';
}

/** The round calls of FlightHost, bound to one learner's variety and language. */
export interface FlightRounds {
  start(difficulty: GameDifficulty): Promise<FlightReply<FlightRoundShown>>;
  answer(index: number, choice: number): Promise<FlightReply<FlightOutcome>>;
  finish(): Promise<FlightReply<FlightFinish>>;
}

export function flightRounds(post: FlightPost, dialect: GameDialect, locale: string): FlightRounds {
  let session: string | null = null;
  // Tries so far per question, since the server checks each try's number against its own count.
  let attempts: number[] = [];

  return {
    async start(difficulty) {
      const res = await post<SoloSessionView<FlightQuestionView>>('/games/solo/sessions', { game: FLIGHT_GAME, dialect, difficulty, locale });
      if (!res.ok) return { ok: false, trouble: flightTrouble(res.error) };
      session = res.data.id;
      attempts = res.data.items.map(() => 0);
      const questions = res.data.items.map((view) => ({ ...flightTexts(view, locale), golden: view.golden, ask: view.ask }));
      return { ok: true, data: { questions } };
    },

    async answer(index, choice) {
      if (session === null || index < 0 || index >= attempts.length) return { ok: false, trouble: 'expired' };
      const attempt = attempts[index]! + 1;
      const res = await post<SoloAnswerResult<FlightHint, FlightCorrection>>(`/games/solo/sessions/${session}/answers`, {
        index,
        answer: { choice },
        attempt,
      });
      if (!res.ok) return { ok: false, trouble: flightTrouble(res.error) };
      attempts[index] = res.data.attempt;
      const answer = res.data.correction?.answer ?? res.data.hint?.answer ?? choice;
      return { ok: true, data: { correct: res.data.correct, firstTry: res.data.firstTry, done: res.data.done, answer } };
    },

    async finish() {
      if (session === null) return { ok: false, trouble: 'expired' };
      const res = await post<SoloResults>(`/games/solo/sessions/${session}/finish`);
      if (!res.ok) return { ok: false, trouble: flightTrouble(res.error) };
      session = null;
      const r = res.data;
      return { ok: true, data: { counted: r.learningCounted, streak: r.streak, firstTry: r.firstTry, needed: r.needed } };
    },
  };
}
