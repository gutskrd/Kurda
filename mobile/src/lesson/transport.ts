/**
 * How a session's answers reach whoever grades them: the server, through a lesson's or practice's paths, or a downloaded
 * lesson's own checks on this phone (offline/play.ts). The player asks the same three things of either.
 */
import type { ApiClient } from '../api/client';
import type { ApiResult } from '../api/types';
import type { AnswerResult, RetryResult, SessionResults } from './types';

/** Endpoint paths for a playable session; lessons and practice differ only here. */
export interface SessionPaths {
  answers: (sessionId: string) => string;
  /** A second try at a missed item: graded, never recorded. */
  retry: (sessionId: string) => string;
  complete: (sessionId: string) => string;
}

export interface AnswerBody {
  exerciseId: string;
  answer: unknown;
}

export interface SessionTransport {
  /** A first answer, graded and recorded. */
  answer(sessionId: string, body: AnswerBody): Promise<ApiResult<AnswerResult>>;
  /** A second try at a missed item, graded and never recorded. */
  retry(sessionId: string, body: AnswerBody): Promise<ApiResult<RetryResult>>;
  /** The finished session, totalled. */
  complete(sessionId: string): Promise<ApiResult<SessionResults>>;
}

export function serverTransport(client: ApiClient, paths: SessionPaths): SessionTransport {
  return {
    answer: (id, body) => client.post<AnswerResult>(paths.answers(id), body),
    retry: (id, body) => client.post<RetryResult>(paths.retry(id), body),
    complete: (id) => client.post<SessionResults>(paths.complete(id)),
  };
}
