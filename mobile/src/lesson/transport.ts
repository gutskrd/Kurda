/**
 * How a session's answers reach whoever grades them: this phone, with the checks the session came with (judged.ts), a
 * downloaded lesson's own checks (offline/play.ts), or, for a session without any, the server one answer at a time. The
 * player asks the same things of each; a lesson with hearts may also drink a potion or start again.
 */
import type { Hearts } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import type { ApiError, ApiResult } from '../api/types';
import type { AnswerResult, RetryResult, SessionResults, SessionView } from './types';

/** Endpoint paths for a playable session; lessons and practice differ only here. */
export interface SessionPaths {
  answers: (sessionId: string) => string;
  /** A second try at a missed item: graded, never recorded. */
  retry: (sessionId: string) => string;
  complete: (sessionId: string) => string;
  /** A potion drunk in a lesson with hearts; only a lesson has one. */
  potion?: (sessionId: string) => string;
  /** The lesson started again, fresh and with all its hearts; only a lesson has one. */
  restart?: (sessionId: string) => string;
}

export interface AnswerBody {
  exerciseId: string;
  answer: unknown;
}

/** A potion asked for, with how many hearts the learner saw, so a drink sent twice is drunk once. */
export interface PotionBody {
  left: number;
}

/** The lesson's hearts after a potion, and how many potions are left. */
export interface PotionResult {
  hearts: Hearts;
  potions: number;
}

/** The server's word that a session is over, expired or finished on another device: no answer to it will ever be taken. */
const CLOSED_CODES: ReadonlySet<string | undefined> = new Set(['SESSION_EXPIRED', 'SESSION_COMPLETED', 'PRACTICE_SESSION_COMPLETED']);
export const isClosed = (error: ApiError): boolean => error.kind === 'client' && CLOSED_CODES.has(error.code);

export interface SessionTransport {
  /** A first answer, graded and recorded. */
  answer(sessionId: string, body: AnswerBody): Promise<ApiResult<AnswerResult>>;
  /** A second try at a missed item, graded and never recorded. */
  retry(sessionId: string, body: AnswerBody): Promise<ApiResult<RetryResult>>;
  /** The finished session, totalled. */
  complete(sessionId: string): Promise<ApiResult<SessionResults>>;
  /** Sends the answers kept on this phone, as the learner leaves; absent where each is sent as it is given. */
  leave?(): Promise<void>;
  /** Drinks a potion; absent where none can be drunk, as in a lesson played offline. */
  potion?(sessionId: string, body: PotionBody): Promise<ApiResult<PotionResult>>;
  /** The lesson again from its start with all its hearts, as a new session; absent where a session cannot start again. */
  restart?(sessionId: string): Promise<ApiResult<SessionView>>;
}

export function serverTransport(client: ApiClient, paths: SessionPaths): SessionTransport {
  const { potion, restart } = paths;
  return {
    answer: (id, body) => client.post<AnswerResult>(paths.answers(id), body),
    retry: (id, body) => client.post<RetryResult>(paths.retry(id), body),
    complete: (id) => client.post<SessionResults>(paths.complete(id)),
    ...(potion ? { potion: (id: string, body: PotionBody) => client.post<PotionResult>(potion(id), body) } : {}),
    ...(restart ? { restart: (id: string) => client.post<SessionView>(restart(id)) } : {}),
  };
}
