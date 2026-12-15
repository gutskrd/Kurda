/**
 * A downloaded lesson played on this phone. Each answer is graded here with the check the download brought and the
 * grading the server uses (shared `gradeAnswer`), and each first answer is saved as it is given, so a lesson left or
 * killed part-way resumes where it was. Finished, it goes to the outbox for the server to grade again and count; the
 * score shown meanwhile is the phone's, and the XP, streak and the rest come once the server has it.
 *
 * It is played with hearts when the download says so, counted here from the saved first answers as the server counts
 * them. No potion works offline, so a lesson whose hearts run out can only start again: a new attempt, its earlier
 * answers let go.
 */
import {
  LESSON_HEARTS,
  costsHeart,
  gradeAnswer,
  heartsLeft,
  offlineScore,
  type Hearts,
  type OfflineAnswer,
  type OfflineLesson,
  type OfflineUnit,
  type RecordedAnswer,
} from '@kurda/shared';
import { generateRequestId } from '../api/client';
import type { ApiResult } from '../api/types';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';
import type { SessionTransport } from '../lesson/transport';
import type { AnswerResult, SessionResults, SessionView } from '../lesson/types';
import type { FinishedAttempt } from './outbox';

/** A lesson under way on this phone, as saved after every first answer. */
export interface Played {
  attemptId: string;
  startedAt: string;
  answers: OfflineAnswer[];
  /** each first answer's verdict, to resume and to total */
  graded: Record<string, RecordedAnswer & { correction?: string }>;
}

const playKey = (downloadId: string, lessonId: string): string => `hevalo:offline:play:${downloadId}:${lessonId}`;

/** A lesson not yet answered, under an attempt id of its own. */
function freshPlay(now: number): Played {
  return { attemptId: generateRequestId(), startedAt: new Date(now).toISOString(), answers: [], graded: {} };
}

/** The lesson as it was left, or a new start. */
export async function startPlay(downloadId: string, lessonId: string, store: DeviceStore = deviceStore, now: number = Date.now()): Promise<Played> {
  const raw = await store.get(playKey(downloadId, lessonId));
  if (raw) {
    try {
      const was = JSON.parse(raw) as Played;
      if (typeof was.attemptId === 'string' && Array.isArray(was.answers) && was.graded) return was;
    } catch {
      // A damaged save starts the lesson again.
    }
  }
  return freshPlay(now);
}

/** The hearts a play has left: one gone for each first answer missed where a miss costs one. */
export function playHearts(lesson: OfflineLesson, played: Played): Hearts {
  const types = new Map(lesson.exercises.map((ex) => [ex.id, ex.type]));
  const misses = Object.entries(played.graded).filter(([id, g]) => {
    const type = types.get(id);
    return !!type && costsHeart(type, g.accepted);
  }).length;
  return { left: heartsLeft(misses, 0), max: LESSON_HEARTS };
}

/** Whether a download's lessons have hearts; one saved before the server said so has them. */
const withHearts = (unit: OfflineUnit): boolean => unit.hearts !== false;

/** The session the player is given: the lesson's exercises without their checks, and what was answered before. */
export function offlineView(unit: OfflineUnit, lesson: OfflineLesson, played: Played): SessionView {
  return {
    sessionId: played.attemptId,
    lessonId: lesson.lessonId,
    expiresAt: '9999-12-31T00:00:00.000Z',
    completed: false,
    exercises: lesson.exercises.map(({ check: _check, afterAnswer: _after, ...ex }) => ex),
    answered: Object.fromEntries(Object.entries(played.graded).map(([id, g]) => [id, { verdict: g.verdict, accepted: g.accepted }])),
    ...(withHearts(unit) ? { hearts: playHearts(lesson, played) } : {}),
    grammarMd: lesson.grammarMd,
    lessonLang: unit.lessonLang,
    dialect: unit.dialect,
  };
}

/** A finished lesson's results before the server has it: the score only, nothing earned yet. */
const NOTHING_YET = { xpAwarded: 0, streak: { current: 0, longest: 0, freezes: 0, lastActiveOn: null } };

/**
 * Grading on this phone, in place of the server's paths. `finish` keeps the finished lesson to send; the saved play is
 * removed only after, so a lesson killed in between is finished again under the same attempt id and counted once. A
 * lesson out of hearts is never finished, as the server would not count it; `restart` begins it again instead.
 */
export function offlineTransport(
  unit: OfflineUnit,
  lesson: OfflineLesson,
  played: Played,
  finish: (attempt: FinishedAttempt) => Promise<void>,
  { store = deviceStore, now = Date.now }: { store?: DeviceStore; now?: () => number } = {},
): SessionTransport {
  const byId = new Map(lesson.exercises.map((ex) => [ex.id, ex]));
  const key = playKey(unit.downloadId, lesson.lessonId);
  const unknown: ApiResult<never> = { ok: false, error: { kind: 'client', code: 'EXERCISE_NOT_FOUND', message: 'not in this lesson', status: 404 } };
  const out: ApiResult<never> = { ok: false, error: { kind: 'client', code: 'OUT_OF_HEARTS', message: 'no hearts left', status: 409 } };
  const hearted = withHearts(unit);
  // The play under way, replaced when the lesson starts again.
  let current = played;
  return {
    async answer(_session, { exerciseId, answer }): Promise<ApiResult<AnswerResult>> {
      const ex = byId.get(exerciseId);
      if (!ex) return unknown;
      const first = !current.graded[exerciseId];
      if (hearted && first && playHearts(lesson, current).left === 0) return out;
      const graded = gradeAnswer(ex.check, answer);
      if (first) {
        current.answers.push({ exerciseId, answer, answeredAt: new Date(now()).toISOString() });
        current.graded[exerciseId] = graded.correction ? { verdict: graded.verdict, accepted: graded.accepted, correction: graded.correction } : { verdict: graded.verdict, accepted: graded.accepted };
        await store.set(key, JSON.stringify(current));
      }
      return { ok: true, data: { ...graded, ...(ex.afterAnswer ?? {}), duplicate: !first, ...(hearted ? { hearts: playHearts(lesson, current) } : {}) } };
    },
    async retry(_session, { exerciseId, answer }) {
      const ex = byId.get(exerciseId);
      if (!ex) return unknown;
      return { ok: true, data: { ...gradeAnswer(ex.check, answer), ...(ex.afterAnswer ?? {}) } };
    },
    async complete(): Promise<ApiResult<SessionResults>> {
      const hearts = hearted ? playHearts(lesson, current) : null;
      if (hearts?.left === 0) return out;
      await finish({
        attemptId: current.attemptId,
        downloadId: unit.downloadId,
        lessonId: lesson.lessonId,
        startedAt: current.startedAt,
        finishedAt: new Date(now()).toISOString(),
        answers: current.answers,
        ...(hearted ? { hearts: true as const } : {}),
      });
      await store.remove(key);
      return { ok: true, data: { ...offlineScore(lesson.exercises, current.graded), ...NOTHING_YET, ...(hearts ? { hearts } : {}) } };
    },
    async restart(): Promise<ApiResult<SessionView>> {
      current = freshPlay(now());
      await store.set(key, JSON.stringify(current));
      return { ok: true, data: offlineView(unit, lesson, current) };
    },
  };
}
