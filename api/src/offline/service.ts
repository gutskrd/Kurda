/**
 * Offline lessons for Hevalo+ members (docs/money/hevalo-plus.md "Offline"). A download is one unit's published lessons
 * as a session serves them, with what the phone needs to grade them itself (@kurda/shared lesson-grading.ts) and the
 * recordings they play; only a member gets one, and it is the only way an answer key leaves the server. A lesson played
 * offline comes back as an attempt: every answer is graded again here against the lessons that download served, kept as
 * a lesson session and completed as any lesson is, so XP, the streak, quests and the tree count as they would online.
 * The phone's grading is never trusted, and an attempt sent twice is counted once.
 */
import type pg from 'pg';
import {
  LESSON_HEARTS,
  OFFLINE_ATTEMPT_MAX_DAYS,
  costsHeart,
  OFFLINE_CLOCK_SLACK_MS,
  OFFLINE_MINUTES_MAX,
  onServerClock,
  type LessonLang,
  type OfflineAttempt,
  type OfflineAudio,
  type OfflineExercise,
  type OfflineLesson,
  type OfflineUnit,
  type Verdict,
} from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { isPremiumActive, premiumUntilSql } from '../cosmetics/access.js';
import { deliverExercises } from '../content/deliver.js';
import { exerciseSeed } from '../content/exercises.js';
import { varietyOf } from '../content/item-words.js';
import { answerCheckIn, checkAnswerIn, learnerLang, lessonLangColumns, lessonTextOrNull, sessionLang, titleIn, titleLang, type StoredTitle } from '../content/lesson-i18n.js';
import type { ExerciseType } from '../content/repository.js';
import { SESSION_TTL_HOURS, heartsDueSql, type LessonSessionService, type SessionResults } from '../content/sessions.js';
import { modelAudiosAfterAnswer, recordingSizes } from '../lessonaudio/delivery.js';
import { assertNotPaused, countOfflineMinutes } from '../parental/supervision.js';
import { exerciseForRating, rateFirstAnswer } from '../review/difficulty.js';
import { ReviewService, feedsReview } from '../review/service.js';
import { qualityFromVerdict } from '../review/sm2.js';

/** What a recording whose size is not stored is reckoned to take, a few seconds of speech, for the size shown before downloading. */
const RECORDING_GUESS_BYTES = 40_000;

const DAY_MS = 86_400_000;

/** The server's answer to a sent attempt: its results as an online lesson's, and whether it had been counted already. */
export interface OfflineSynced {
  duplicate: boolean;
  results: SessionResults;
}

interface ExerciseRow {
  id: string;
  lesson_id: string;
  position: number;
  type: ExerciseType;
  payload: unknown;
}

function membersOnly(): AppError {
  return new AppError('OFFLINE_MEMBERS_ONLY', 403, 'downloading lessons comes with Hevalo+');
}

function invalid(message: string): AppError {
  return new AppError('OFFLINE_ATTEMPT_INVALID', 422, message);
}

export class OfflineService {
  private readonly reviews: ReviewService;

  constructor(
    private readonly pool: pg.Pool,
    private readonly sessions: LessonSessionService,
  ) {
    this.reviews = new ReviewService(pool);
  }

  /**
   * A unit's published lessons for a member to take offline, in their lesson language; 403 OFFLINE_MEMBERS_ONLY for
   * anyone else. A supervised learner (a teen or a child profile) gets nothing while Hevalo rests for them, as lessons
   * taken away then would be played past the parent's limit.
   */
  async download(userId: string, unitId: string): Promise<OfflineUnit> {
    const [who] = await Promise.all([
      this.pool.query<{ plus_until: Date | null; hearts_due: boolean; lesson_locale: string | null; app_locale: string | null }>(
        `SELECT ${premiumUntilSql('u')} AS plus_until, ${heartsDueSql('u')} AS hearts_due, ${lessonLangColumns('u')} FROM users u WHERE u.id = $1`,
        [userId],
      ),
      assertNotPaused(this.pool, userId),
    ]);
    const me = who.rows[0];
    if (!me || !isPremiumActive(me.plus_until)) throw membersOnly();

    const [unitRow, lessonRows] = await Promise.all([
      this.pool.query<{ course_id: string; dialect: string | null } & StoredTitle>(
        `SELECT u.title_en, u.title_ku, u.course_id, c.dialect FROM units u JOIN courses c ON c.id = u.course_id WHERE u.id = $1`,
        [unitId],
      ),
      // the lesson the road shows at each place: the newest published version, as the course map picks it
      this.pool.query<{ id: string; grammar_md: string | null; skill_position: number; position: number } & StoredTitle>(
        `SELECT DISTINCT ON (l.skill_id, l.position) l.id, l.title_en, l.title_ku, s.grammar_md, s.position AS skill_position, l.position
           FROM lessons l JOIN skills s ON s.id = l.skill_id
          WHERE s.unit_id = $1 AND l.status = 'published'
          ORDER BY l.skill_id, l.position, l.version DESC`,
        [unitId],
      ),
    ]);
    const unit = unitRow.rows[0];
    if (!unit) throw new AppError('UNIT_NOT_FOUND', 404, 'unit not found');
    const lessons = [...lessonRows.rows].sort((a, b) => a.skill_position - b.skill_position || a.position - b.position);
    if (lessons.length === 0) throw new AppError('OFFLINE_UNIT_EMPTY', 409, 'this unit has no lessons yet');

    const lang = learnerLang(me);
    const read = titleLang(me);
    // a Soranî course is not translated, so its titles and notes stay English (lesson-i18n.ts `exerciseIn`)
    const shownLang: LessonLang = varietyOf(unit.dialect) === 'sorani' ? 'en' : lang;
    const lessonIds = lessons.map((l) => l.id);
    const [saved, exerciseRows] = await Promise.all([
      this.pool.query<{ id: string; created_at: Date }>(
        `INSERT INTO offline_downloads (user_id, unit_id, lesson_ids, lesson_lang) VALUES ($1, $2, $3::uuid[], $4) RETURNING id, created_at`,
        [userId, unitId, lessonIds, lang],
      ),
      this.pool.query<ExerciseRow>(`SELECT id, lesson_id, position, type, payload FROM exercises WHERE lesson_id = ANY($1::uuid[]) ORDER BY position ASC`, [lessonIds]),
    ]);
    const downloadId = saved.rows[0]!.id;
    const byLesson = new Map<string, ExerciseRow[]>(lessonIds.map((id) => [id, []]));
    for (const ex of exerciseRows.rows) byLesson.get(ex.lesson_id)!.push(ex);

    // each lesson delivered as its own session would be, its download id standing for the session's
    const all = exerciseRows.rows;
    const [delivered, after] = await Promise.all([
      Promise.all(lessonIds.map((id) => deliverExercises(this.pool, downloadId, byLesson.get(id)!.map((ex) => ({ ...ex, dialect: unit.dialect })), lang))),
      modelAudiosAfterAnswer(this.pool, all),
    ]);
    const afterOf = new Map(all.map((ex, i) => [ex.id, after[i]!]));

    const out: OfflineLesson[] = lessons.map((lesson, li) => ({
      lessonId: lesson.id,
      title: titleIn(read, lesson, unit.dialect),
      grammarMd: lessonTextOrNull(shownLang, lesson.grammar_md),
      exercises: byLesson.get(lesson.id)!.map((ex, i): OfflineExercise => {
        const heard = afterOf.get(ex.id)!;
        return {
          id: ex.id,
          position: ex.position,
          type: ex.type,
          ...delivered[li]![i]!,
          check: answerCheckIn(lang, ex.type, ex.payload, exerciseSeed(downloadId, ex.id), unit.dialect),
          ...(heard.modelAudioUrl ? { afterAnswer: { modelAudioUrl: heard.modelAudioUrl, ...(heard.modelAudioVoice ? { modelAudioVoice: heard.modelAudioVoice } : {}) } } : {}),
        };
      }),
    }));

    const urls = [...new Set(out.flatMap((l) => l.exercises.flatMap(recordingsOf)))];
    const sizes = await recordingSizes(this.pool, urls);
    const audio: OfflineAudio[] = urls.map((url) => ({ url, bytes: sizes.get(url) ?? null }));
    const bytes = Buffer.byteLength(JSON.stringify(out)) + audio.reduce((sum, a) => sum + (a.bytes ?? RECORDING_GUESS_BYTES), 0);

    return {
      downloadId,
      unitId,
      courseId: unit.course_id,
      title: titleIn(read, unit, unit.dialect),
      dialect: unit.dialect,
      lessonLang: shownLang,
      downloadedAt: saved.rows[0]!.created_at.toISOString(),
      hearts: me.hearts_due,
      lessons: out,
      audio,
      bytes,
    };
  }

  /**
   * A lesson finished offline, counted as a lesson finished now. Its answers are graded again against the lesson the
   * download served, in its language and with its option order; sent again under the same attempt id, it is the same
   * session and earns nothing more. The phone's times are read on the server's clock (`onServerClock`): an attempt
   * from before its download or after its sending is refused, and one finished more than OFFLINE_ATTEMPT_MAX_DAYS ago
   * is no longer counted. Times never change what is earned; for a supervised learner they add the lesson's minutes
   * to the day it was played.
   */
  async sync(userId: string, attempt: OfflineAttempt, now: Date = new Date()): Promise<OfflineSynced> {
    const before = await this.counted(userId, attempt.attemptId);
    if (before) return { duplicate: true, results: await this.sessions.complete(before, userId) };

    const found = await this.pool.query<{ lesson_ids: string[]; lesson_lang: string; created_at: Date; dialect: string | null; lesson_there: boolean; hearts_due: boolean }>(
      `SELECT d.lesson_ids, d.lesson_lang, d.created_at, c.dialect, EXISTS (SELECT 1 FROM lessons l WHERE l.id = $3) AS lesson_there, ${heartsDueSql('me')} AS hearts_due
         FROM offline_downloads d JOIN units u ON u.id = d.unit_id JOIN courses c ON c.id = u.course_id JOIN users me ON me.id = d.user_id
        WHERE d.id = $1 AND d.user_id = $2`,
      [attempt.downloadId, userId, attempt.lessonId],
    );
    const download = found.rows[0];
    if (!download) throw new AppError('OFFLINE_DOWNLOAD_NOT_FOUND', 404, 'that download is not yours or no longer exists');
    if (!download.lesson_ids.includes(attempt.lessonId)) throw invalid('that lesson was not in the download');
    if (!download.lesson_there) throw new AppError('OFFLINE_LESSON_GONE', 410, 'that lesson is no longer there to grade');

    const started = onServerClock(attempt.startedAt, attempt.sentAt, now);
    const finished = onServerClock(attempt.finishedAt, attempt.sentAt, now);
    if (!started || !finished || finished.getTime() < started.getTime()) throw invalid('the lesson’s times do not add up');
    if (finished.getTime() > now.getTime() + OFFLINE_CLOCK_SLACK_MS) throw invalid('the lesson cannot finish after it was sent');
    if (started.getTime() < download.created_at.getTime() - OFFLINE_CLOCK_SLACK_MS) throw invalid('the lesson cannot start before it was downloaded');
    if (finished.getTime() < now.getTime() - OFFLINE_ATTEMPT_MAX_DAYS * DAY_MS) {
      throw new AppError('OFFLINE_ATTEMPT_TOO_OLD', 409, `a lesson played offline counts when sent within ${OFFLINE_ATTEMPT_MAX_DAYS} days`, { days: OFFLINE_ATTEMPT_MAX_DAYS });
    }

    const exercises = await this.pool.query<ExerciseRow>(`SELECT id, lesson_id, position, type, payload FROM exercises WHERE lesson_id = $1 ORDER BY position ASC`, [
      attempt.lessonId,
    ]);
    if (exercises.rowCount === 0) throw new AppError('OFFLINE_LESSON_GONE', 410, 'that lesson is no longer there to grade');
    const inLesson = new Map(exercises.rows.map((ex) => [ex.id, ex]));
    const lang = sessionLang(download.lesson_lang);
    // the first answer to each exercise counts, as online
    const graded = new Map<string, { type: ExerciseType; verdict: Verdict; accepted: boolean }>();
    for (const a of attempt.answers) {
      const ex = inLesson.get(a.exerciseId);
      if (!ex) throw invalid('an answer is for an exercise not in the lesson');
      const at = onServerClock(a.answeredAt, attempt.sentAt, now);
      if (!at || at.getTime() < started.getTime() - OFFLINE_CLOCK_SLACK_MS || at.getTime() > finished.getTime() + OFFLINE_CLOCK_SLACK_MS) {
        throw invalid('an answer was given outside the lesson’s times');
      }
      if (graded.has(ex.id)) continue;
      const result = checkAnswerIn(lang, ex.type, ex.payload, a.answer, exerciseSeed(attempt.downloadId, ex.id), download.dialect);
      graded.set(ex.id, { type: ex.type, verdict: result.verdict, accepted: result.accepted });
    }
    // played with hearts and still due them; no potion works offline, so a lesson whose hearts ran out was never finished
    const hearts = attempt.hearts === true && download.hearts_due;
    if (hearts && [...graded.values()].filter((g) => costsHeart(g.type, g.accepted)).length >= LESSON_HEARTS) {
      throw new AppError('OFFLINE_OUT_OF_HEARTS', 422, 'that lesson ran out of hearts, so it was not finished');
    }
    const minutes = Math.min(OFFLINE_MINUTES_MAX, Math.max(1, Math.ceil((finished.getTime() - started.getTime()) / 60_000)));

    const client = await this.pool.connect();
    let sessionId: string | null = null;
    try {
      await client.query('BEGIN');
      const session = await client.query<{ id: string }>(
        `INSERT INTO lesson_sessions (user_id, lesson_id, total_count, correct_count, expires_at, lesson_lang, with_hearts)
         VALUES ($1, $2, $3, $4, now() + ($5 || ' hours')::interval, $6, $7) RETURNING id`,
        [userId, attempt.lessonId, exercises.rowCount, [...graded.values()].filter((g) => g.accepted).length, String(SESSION_TTL_HOURS), lang, hearts],
      );
      const id = session.rows[0]!.id;
      // the attempt's id is the gate: a second sending waits here for the first to commit, then finds its session
      const claimed = await client.query(
        `INSERT INTO offline_attempts (user_id, id, download_id, lesson_id, session_id, started_at, finished_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) ON CONFLICT (user_id, id) DO NOTHING RETURNING id`,
        [userId, attempt.attemptId, attempt.downloadId, attempt.lessonId, id, started, finished],
      );
      if ((claimed.rowCount ?? 0) === 0) {
        await client.query('ROLLBACK');
      } else {
        const ids = [...graded.keys()];
        await client.query(
          `INSERT INTO session_answers (session_id, exercise_id, verdict, accepted)
           SELECT $1, a.exercise_id, a.verdict, a.accepted FROM unnest($2::uuid[], $3::text[], $4::boolean[]) AS a(exercise_id, verdict, accepted)`,
          [id, ids, ids.map((k) => graded.get(k)!.verdict), ids.map((k) => graded.get(k)!.accepted)],
        );
        for (const [exerciseId, g] of graded) {
          if (feedsReview(g.type)) await this.reviews.record(userId, exerciseId, qualityFromVerdict(g.verdict, g.accepted), now, client);
        }
        // in exercise order, so syncs by two learners never wait on each other's exercises (`rateFirstAnswer`)
        for (const exerciseId of [...graded.keys()].sort()) {
          const g = graded.get(exerciseId)!;
          const rating = feedsReview(g.type) ? await exerciseForRating(client, exerciseId) : null;
          if (rating) await rateFirstAnswer(client, userId, rating, g.accepted);
        }
        await countOfflineMinutes(client, userId, started, minutes);
        await client.query('COMMIT');
        sessionId = id;
      }
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
    if (sessionId === null) {
      const raced = await this.counted(userId, attempt.attemptId);
      if (!raced) throw new AppError('OFFLINE_ATTEMPT_RETRY', 503, 'try sending it again');
      return { duplicate: true, results: await this.sessions.complete(raced, userId) };
    }
    return { duplicate: false, results: await this.sessions.complete(sessionId, userId) };
  }

  /** The session an attempt already became, or null when it has not been counted. */
  private async counted(userId: string, attemptId: string): Promise<string | null> {
    const r = await this.pool.query<{ session_id: string }>(`SELECT session_id FROM offline_attempts WHERE user_id = $1 AND id = $2`, [userId, attemptId]);
    return r.rows[0]?.session_id ?? null;
  }
}

/** Every recording an exercise of a download plays, before or after it is answered. */
function recordingsOf(ex: OfflineExercise): string[] {
  const urls = [ex.audioUrl, ex.modelAudioUrl, ex.afterAnswer?.modelAudioUrl, ...Object.values(ex.audio ?? {}), ...(ex.lineAudio ?? [])];
  return urls.filter((u): u is string => typeof u === 'string' && u !== '');
}
