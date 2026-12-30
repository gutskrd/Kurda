/**
 * The round half of Kevok's host, the same on the website and the phone: it asks the server for a round of the solo kit,
 * words its questions in the reader's language (flightTexts), judges each try by the answer the question came with, and
 * sends all of them with the finish. Between the two a round needs no connection. Each app passes its own signed-in request function, so this file holds no network code of its own.
 */
import { DAILY_PLAY_USED } from '../../daily-play.js';
import type { GameDialect } from '../dialect.js';
import { SOLO_MAX_ATTEMPTS, type GameDifficulty, type SoloResults, type SoloSessionView } from '../solo.js';
import type { FlightReply, FlightFinish, FlightOutcome, FlightRoundShown, FlightTrouble } from './protocol.js';
import { flightRight, flightTexts, type FlightAnswer, type FlightQuestionView } from './rules.js';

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
  let questions: FlightQuestionView[] = [];
  /** Every try of the round, in the order flown. */
  let tries: Array<{ index: number; answer: FlightAnswer }> = [];

  return {
    async start(difficulty) {
      const res = await post<SoloSessionView<FlightQuestionView>>('/games/solo/sessions', { game: FLIGHT_GAME, dialect, difficulty, locale });
      if (!res.ok) return { ok: false, trouble: flightTrouble(res.error) };
      session = res.data.id;
      questions = res.data.items;
      tries = [];
      return { ok: true, data: { questions: questions.map((view) => ({ ...flightTexts(view, locale), golden: view.golden, ask: view.ask })) } };
    },

    async answer(index, choice) {
      const question = questions[index];
      if (session === null || !question) return { ok: false, trouble: 'expired' };
      const correct = flightRight(question, { choice });
      const before = tries.filter((t) => t.index === index).length;
      tries.push({ index, answer: { choice } });
      return { ok: true, data: { correct, firstTry: correct && before === 0, done: correct || before + 1 >= SOLO_MAX_ATTEMPTS, answer: question.answer } };
    },

    async finish() {
      if (session === null) return { ok: false, trouble: 'expired' };
      const res = await post<SoloResults>(`/games/solo/sessions/${session}/finish`, { tries });
      if (!res.ok) return { ok: false, trouble: flightTrouble(res.error) };
      session = null;
      const r = res.data;
      return { ok: true, data: { counted: r.learningCounted, streak: r.streak, firstTry: r.firstTry, needed: r.needed } };
    },
  };
}
