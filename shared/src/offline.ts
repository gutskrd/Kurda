/**
 * Lessons downloaded for offline use, a Hevalo+ comfort in the phone app (docs/money/hevalo-plus.md "Offline"): what a
 * unit's download holds, what a lesson played offline sends once the phone is online again, and the limits the phone
 * and the server both keep. The server grades every sent answer again and alone decides what it earns.
 */
import type { AnswerCheck } from './lesson-grading.js';
import type { LessonLang } from './lesson-langs.js';
import type { DeliveredExercise, RecordedAnswer, Verdict } from './lesson-player.js';
import type { RecordingVoice } from './lipsync/speakers.js';

/** Units a phone keeps downloaded at once, so downloads never fill a phone. */
export const OFFLINE_MAX_UNITS = 5;

/** A lesson played offline is counted only when sent within this many days of finishing it. */
export const OFFLINE_ATTEMPT_MAX_DAYS = 14;

/** How far a phone's times may run ahead of the server's, or before its download, and still be believed. */
export const OFFLINE_CLOCK_SLACK_MS = 5 * 60_000;

/** The most minutes one offline lesson adds to a supervised learner's day, whatever its times say. */
export const OFFLINE_MINUTES_MAX = 30;

/** An exercise as a download carries it: as a session shows it, with what grading needs and what plays once answered. */
export interface OfflineExercise extends DeliveredExercise {
  check: AnswerCheck;
  /** the native recording to hear once it is answered, as an online answer brings it */
  afterAnswer?: { modelAudioUrl: string; modelAudioVoice?: RecordingVoice };
}

export interface OfflineLesson {
  lessonId: string;
  title: string;
  /** the grammar note of its skill, if any, in the lesson language */
  grammarMd: string | null;
  exercises: OfflineExercise[];
}

/** A recording the unit's lessons play, and its size in bytes when known, to show and to check the saved file by. */
export interface OfflineAudio {
  url: string;
  bytes: number | null;
}

/** One unit's download, as GET /offline/units/:id answers a member. */
export interface OfflineUnit {
  /** what the server keeps of this download; the answers sent back name it */
  downloadId: string;
  unitId: string;
  courseId: string;
  title: string;
  dialect: string | null;
  lessonLang: LessonLang;
  downloadedAt: string;
  /** whether its lessons are played with hearts (lesson-hearts.ts `heartsDue`); a download from before this field has them */
  hearts?: boolean;
  lessons: OfflineLesson[];
  audio: OfflineAudio[];
  /** what the download takes on the phone: the lessons and their recordings */
  bytes: number;
}

/** One answer given offline, as it was given. */
export interface OfflineAnswer {
  exerciseId: string;
  answer: unknown;
  answeredAt: string;
}

/** A lesson finished offline, as POST /offline/attempts takes it. */
export interface OfflineAttempt {
  /** made on the phone when the lesson starts: sending it twice counts it once */
  attemptId: string;
  downloadId: string;
  lessonId: string;
  startedAt: string;
  finishedAt: string;
  /** the phone's clock as it sends, so its times can be read on the server's clock */
  sentAt: string;
  answers: OfflineAnswer[];
  /** played with hearts (lesson-hearts.ts): an attempt whose hearts ran out is never counted, as no potion works offline */
  hearts?: true;
}

/** Whether a unit's download still holds the lessons the road has now, in any order; a changed lesson has a new id. */
export function offlineUpToDate(downloaded: readonly string[], now: readonly string[]): boolean {
  const had = new Set(downloaded);
  return had.size === new Set(now).size && now.every((id) => had.has(id));
}

/**
 * Times sent by a phone, read on the server's clock: shifted by how far the phone's clock was from the server's as it
 * sent them, so a phone set wrong is still believed. Null for a time that does not parse.
 */
export function onServerClock(phoneTime: string, sentAt: string, serverNow: Date): Date | null {
  const at = Date.parse(phoneTime);
  const sent = Date.parse(sentAt);
  if (!Number.isFinite(at) || !Number.isFinite(sent)) return null;
  return new Date(at + (serverNow.getTime() - sent));
}

/** How long to wait before sending an attempt again after `tries` failures: half a minute, doubling, at most an hour. */
export function offlineRetryMs(tries: number): number {
  return Math.min(60 * 60_000, 30_000 * 2 ** Math.max(0, tries - 1));
}

/** A finished offline lesson's score as the phone shows it before the server has it, counted as the server counts. */
export interface OfflineScore {
  correct: number;
  /** the exercises it is out of: all, less listening or speaking put off and never answered */
  total: number;
  accuracy: number;
  mistakes: Array<{ exerciseId: string; verdict: Verdict; correction?: string }>;
}

/** The score of answers given offline, the first answer to each exercise counting, as on the server. */
export function offlineScore(
  exercises: ReadonlyArray<Pick<OfflineExercise, 'id' | 'type'>>,
  answered: Readonly<Record<string, RecordedAnswer & { correction?: string }>>,
): OfflineScore {
  const putOff = exercises.filter((ex) => (ex.type === 'listening' || ex.type === 'speaking') && !answered[ex.id]).length;
  const total = Math.max(0, exercises.length - putOff);
  const given = exercises.filter((ex) => answered[ex.id]);
  const correct = given.filter((ex) => answered[ex.id]!.accepted).length;
  const mistakes = given
    .filter((ex) => !answered[ex.id]!.accepted)
    .map((ex) => {
      const a = answered[ex.id]!;
      return a.correction ? { exerciseId: ex.id, verdict: a.verdict, correction: a.correction } : { exerciseId: ex.id, verdict: a.verdict };
    });
  return { correct, total, accuracy: total > 0 ? correct / total : 0, mistakes };
}
