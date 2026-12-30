import type pg from 'pg';
import {
  FREE_MISS_TYPES,
  HARD_MIN_ANSWERS,
  HEART_FREE_DAYS,
  LESSON_HEARTS,
  LESSON_REVIEW_TYPES,
  costsHeart,
  heartsLeft,
  lessonReviewCount,
  SAID_AGAIN_HOURS,
  mixReview,
  potionFills,
  type ChapterDone,
  type GivenAnswer,
  saysOfGarden,
  type GardenLesson,
  type Hearts,
  type LessonLang,
  type QuestStep,
  type RecordingVoice,
} from '@kurda/shared';
import { AppError } from '../plugins/errors.js';
import { SKIPPABLE_TYPES, exerciseSeed, type Verdict } from './exercises.js';
import { chapterNumberSql } from './finished.js';
import { checksFor, type Checks } from './checks.js';
import { deliverExercises, type DeliveredFields } from './deliver.js';
import { keepAnswers, type GradedAnswer } from './given.js';
import { hasMeaningSql } from './line-meanings.js';
import { checkAnswerIn, learnerLang, lessonLangColumns, lessonTextOrNull, revealExerciseIn, sessionLang } from './lesson-i18n.js';
import { varietyOf } from './item-words.js';
import type { ExerciseType } from './repository.js';
import { XpService } from '../xp/service.js';
import { lessonXp } from '../xp/rules.js';
import { StreakService, type SessionStreak, type StreakSummary } from '../streaks/service.js';
import { answeredTodaySql, countsAsLearning, localDate, safeTimeZone } from '../streaks/streak-logic.js';
import { DailyGoalService } from '../goals/service.js';
import { isHardFor, type Rated, type RatingExercise } from '../review/difficulty.js';
import { ReviewService } from '../review/service.js';
import { modelAudioAfterAnswer } from '../lessonaudio/delivery.js';
import type { MilestoneRecorder } from '../achievements/service.js';
import { moveQuests } from '../quests/service.js';
import { gardenLearned } from '../garden/service.js';
import { countLearningWeek, noteChapter, noteLearningDays } from '../together/tally.js';
import type { LearningTogether } from '../together/service.js';
import { WalletService } from '../wallet/service.js';
import { bestEffort, type WarnLog } from '../observability/best-effort.js';
import { potionCount, takePotion } from '../potions/service.js';
import { childSql } from '../users/kind.js';

export const SESSION_TTL_HOURS = 24;
/** XP-ledger source tag for lesson-completion awards. */
export const LESSON_XP_SOURCE = 'lesson_complete';

/**
 * Exercises in a learner's very first lesson: a first win in two or three minutes, the rest met in the lessons after it.
 * The road's first ends with them on the learner's first spoken line, the sentence they have just built.
 */
export const FIRST_LESSON_ITEMS = 9;

/**
 * SQL: exercise `e` is one session `ls` plays, its lesson's first `total_count` by position: the whole lesson, but for a
 * learner's first (`FIRST_LESSON_ITEMS`). Both aliases are always literals from this codebase.
 */
function playedSql(e: string, ls: string): string {
  return `((SELECT count(*) FROM exercises p WHERE p.lesson_id = ${e}.lesson_id AND p.position < ${e}.position) < ${ls}.total_count)`;
}

/** SQL: the user behind `alias` has hearts in new lessons, as shared `heartsDue` says. `alias` is always a literal from this codebase. */
export function heartsDueSql(alias: string): string {
  return `(NOT ${childSql(alias)} AND ${alias}.created_at <= now() - interval '${HEART_FREE_DAYS} days')`;
}

interface SessionRow {
  id: string;
  user_id: string;
  lesson_id: string;
  total_count: number;
  correct_count: number;
  expires_at: Date;
  completed_at: Date | null;
  /** the language it was last shown in, which its answers are graded in; null for English (lesson-i18n.ts `sessionLang`) */
  lesson_lang: string | null;
  /** started by an app that shows hearts; sessions from before, or from an app without them, have none */
  with_hearts: boolean;
  /** hearts potions brought back, set so that `heartsLeft(misses, hearts_added)` is what is left */
  hearts_added: number;
}

/** A session's columns read beside something else, all null when there is no session. */
type SessionColumns = { [K in keyof SessionRow]: SessionRow[K] | null };

/** The session in a row read with other things, or null when the row has none. */
function sessionOf(row: SessionColumns): SessionRow | null {
  if (row.id === null) return null;
  return {
    id: row.id,
    user_id: row.user_id!,
    lesson_id: row.lesson_id!,
    total_count: row.total_count!,
    correct_count: row.correct_count!,
    expires_at: row.expires_at!,
    completed_at: row.completed_at,
    lesson_lang: row.lesson_lang,
    with_hearts: row.with_hearts!,
    hearts_added: row.hearts_added!,
  };
}

/** SQL: exercise `e` is one of the reviews session `ls` drew (shared lesson-review.ts). Both aliases are always literals from this codebase. */
function reviewSql(e: string, ls: string): string {
  return `EXISTS (SELECT 1 FROM lesson_session_reviews v WHERE v.session_id = ${ls} AND v.exercise_id = ${e})`;
}

/**
 * A session's first answers that cost a heart (shared `costsHeart`), counted in SQL for the session named by `session`:
 * misses of its reviews are free.
 */
function missesSql(session: string): string {
  const free = FREE_MISS_TYPES.map((t) => `'${t}'`).join(', ');
  return `(SELECT count(*)::int FROM session_answers m JOIN exercises me ON me.id = m.exercise_id
            WHERE m.session_id = ${session} AND NOT m.accepted AND me.type NOT IN (${free}) AND NOT ${reviewSql('m.exercise_id', session)})`;
}


/** A session's hearts from its misses, or undefined for a session without them. */
function heartsOf(session: Pick<SessionRow, 'with_hearts' | 'hearts_added'>, misses: number): Hearts | undefined {
  return session.with_hearts ? { left: heartsLeft(misses, session.hearts_added), max: LESSON_HEARTS } : undefined;
}

/** A review item as delivered: its words were new in the lesson that brought them in, not now. */
function metBefore(fields: DeliveredFields): DeliveredFields {
  const { newWords, ...rest } = fields;
  return newWords ? rest : fields;
}

function outOfHearts(): AppError {
  return new AppError('OUT_OF_HEARTS', 409, 'no hearts are left: drink a potion or start the lesson again');
}

/** The grammar note on a lesson's skill and the variety of its course. */
interface LessonNotes {
  grammar_md: string | null;
  dialect: string | null;
}

/** An exercise an open session plays: as stored, as the difficulty model rates it, and how it was first answered, if it was. */
interface OpenItem {
  ex: ExerciseRow;
  rating: RatingExercise | null;
  review: boolean;
  first: { verdict: Verdict; accepted: boolean } | null;
}

interface OpenSession {
  session: SessionRow;
  items: ReadonlyMap<string, OpenItem>;
  dialect: string | null;
  misses: number;
}

const NO_NOTES: LessonNotes = { grammar_md: null, dialect: null };

interface ExerciseRow {
  id: string;
  position: number;
  type: ExerciseType;
  payload: unknown;
}

export interface SessionView {
  sessionId: string;
  lessonId: string;
  expiresAt: string;
  completed: boolean;
  /**
   * answer fields stripped, with what the client shows beside them (`deliverExercises`), the lesson's in its order with
   * due reviews from earlier lessons spread among them (`review`, without a position); an unanswered one this learner
   * will likely miss is marked `hard` (review/difficulty.ts); with what an app needs to judge them itself, if it asked
   */
  exercises: Array<{ id: string; position?: number; type: ExerciseType; review?: boolean; hard?: boolean } & DeliveredFields & Partial<Checks>>;
  /** exercises already answered in this session (resume) */
  answered: Record<string, { verdict: Verdict; accepted: boolean }>;
  /** markdown grammar note for this lesson's skill, if any, in `lessonLang` */
  grammarMd: string | null;
  /** the language the lesson explains itself in (shared lesson-langs.ts); each item says its own in `meaningLang` */
  lessonLang: LessonLang;
  /**
   * The course's variety of Kurdish ('kurmanji', 'sorani', …), so the client offers the right extra letters (ê î û ç ş
   * for Kurmancî, the Soranî letters for Soranî).
   */
  dialect: string | null;
  /** the lesson's hearts, for a session that has them */
  hearts?: Hearts;
  /** how many potions the learner holds, beside a session with hearts, so running out can offer them at once */
  potions?: number;
}

export interface AnswerResult {
  verdict: Verdict;
  accepted: boolean;
  correction?: string;
  /**
   * The native recording of the item's Kurdish to hear once answered, including on items that could not send it
   * beforehand without giving the answer away (lessonaudio/delivery.ts).
   */
  modelAudioUrl?: string;
  /** who says `modelAudioUrl`, when a character is chosen for it */
  modelAudioVoice?: RecordingVoice;
  /** true when this exercise was already answered (idempotent replay). */
  duplicate: boolean;
  /** the lesson's hearts after this answer, for a session that has them */
  hearts?: Hearts;
}

/** A second try at an item, graded like an answer but never recorded (`retry`), so it has no `duplicate`. */
export type RetryResult = Omit<AnswerResult, 'duplicate'>;

export interface SessionResults {
  correct: number;
  /**
   * The exercises the score is out of: the lesson's and the reviews it drew, minus listening or speaking items put off and
   * never answered (`SKIPPABLE_TYPES`) and an earlier lesson's line that was not said well.
   */
  total: number;
  /** `correct / total` */
  accuracy: number;
  /** What was missed, with each question and its right answer, for the results screen. */
  mistakes: Array<{ exerciseId: string; verdict: Verdict; prompt?: string; correction?: string }>;
  /** XP awarded for this completion (0 on a repeat replay). */
  xpAwarded: number;
  /** Streak after this completion counted toward today's goal, with the days lately learned for the week row. */
  streak: SessionStreak;
  /**
   * True only for this learner's first completion of this lesson in any version (`LessonSlot`). Rewards that must not
   * be farmable by replays key on it.
   */
  firstCompletion: boolean;
  /** today's quests this completion moved, before and after; absent when it moved none */
  quests?: QuestStep[];
  /** whether this completion woke the learner's garden for the day, and the keepsakes it set down; absent when neither, and on a replay */
  garden?: GardenLesson;
  /** the chapter this completion finished; absent when it goes on, and on a replay */
  chapter?: ChapterDone;
  /** the lesson's name in Kurdish and its chapter, counted from 0, for its card (shared `RojCard`) */
  place: { unit: number; title: string };
  /** the hearts the lesson ended with, for a session that had them */
  hearts?: Hearts;
}

/** A potion drunk in a lesson: its hearts now, and how many potions are left. */
export interface PotionDrunk {
  hearts: Hearts;
  potions: number;
}

/**
 * Where a lesson sits: its skill and position. Re-importing changed content makes a new row (new version, new id) at
 * the same place, which to a learner is still the lesson they finished, so completion is asked of the place, not the
 * row.
 */
interface LessonSlot {
  skillId: string;
  position: number;
}

/** Grants earned Zêr for a rule/refId; injected so content stays decoupled. */
export interface EarnGranter {
  grant(userId: string, ruleKey: string, refId: string): Promise<unknown>;
}

/**
 * The earning rule a perfect first completion pays under. Switched off since migration 1751000312000, since anybody could
 * farm it, so the grant is requested and answers with nothing; the request stays for an admin who switches it back on.
 */
export const PERFECT_LESSON_RULE = 'perfect_lesson';

/**
 * The idempotency reference for a perfect lesson's Zêr: the learner and the lesson's place, so it is paid at most once
 * per learner per lesson, whatever version or path reached the completion.
 */
function perfectLessonRef(slot: LessonSlot, userId: string): string {
  return `${slot.skillId}:${slot.position}:${userId}`;
}

/**
 * Lesson delivery and grading. Sessions pin a lesson id, grade every answer server-side, and record each answer exactly
 * once per (session, exercise).
 */
export class LessonSessionService {
  private readonly xp: XpService;
  private readonly streaks: StreakService;
  private readonly goals: DailyGoalService;
  private readonly reviews: ReviewService;
  private readonly earn?: EarnGranter;
  private readonly milestones?: MilestoneRecorder;
  private readonly together?: LearningTogether;
  private readonly log?: WarnLog;

  constructor(
    private readonly pool: pg.Pool,
    deps: {
      xp?: XpService;
      streaks?: StreakService;
      goals?: DailyGoalService;
      reviews?: ReviewService;
      earn?: EarnGranter;
      milestones?: MilestoneRecorder;
      together?: LearningTogether;
      log?: WarnLog;
    } = {},
  ) {
    this.xp = deps.xp ?? new XpService(pool);
    this.streaks = deps.streaks ?? new StreakService(pool);
    this.goals = deps.goals ?? new DailyGoalService(pool);
    this.reviews = deps.reviews ?? new ReviewService(pool);
    this.earn = deps.earn;
    this.milestones = deps.milestones;
    this.together = deps.together;
    this.log = deps.log;
  }

  /** The grammar note on a lesson's skill and its course's variety, read separately when nothing else has read them. */
  private async notesOf(lessonId: string): Promise<LessonNotes> {
    const r = await this.pool.query<LessonNotes>(
      `SELECT s.grammar_md, c.dialect
       FROM lessons l
       JOIN skills s ON s.id = l.skill_id
       JOIN units u ON u.id = s.unit_id
       JOIN courses c ON c.id = u.course_id
       WHERE l.id = $1`,
      [lessonId],
    );
    return r.rows[0] ?? NO_NOTES;
  }

  /**
   * The session as the learner sees it, in their lesson language (`lang`), which the session keeps so its answers are
   * graded in it. Exercises come with this session's answer to each in one read; answers are only recorded for exercises
   * of the session's own lesson (`openSessionWith`). `checks` adds what an app needs to judge them itself.
   */
  private async buildView(session: SessionRow, lang: LessonLang, known?: LessonNotes, checks = false): Promise<SessionView> {
    // a learner who changed language since is shown, and from now graded, in the new one
    const keep = sessionLang(session.lesson_lang) === lang ? null : this.pool.query(`UPDATE lesson_sessions SET lesson_lang = $2 WHERE id = $1`, [session.id, lang]);
    type Played = ExerciseRow & { verdict: Verdict | null; accepted: boolean | null; review: boolean; met: boolean } & Rated;
    // The lesson's own items and its look-backs in one read, each with how hard it has proved and the learner's ability
    // in the lesson's course (review/difficulty.ts `isHardFor`), and whether a spoken line was met before this session.
    const [rows, notes] = await Promise.all([
      this.pool.query<Played>(
        `SELECT x.id, x.position, x.type, x.payload, a.verdict, a.accepted, x.review, d.difficulty, d.answers AS rated, la.ability,
                x.review OR (x.type = 'speaking' AND EXISTS (
                  SELECT 1 FROM lesson_sessions p WHERE p.user_id = $4 AND p.lesson_id = $1 AND p.completed_at IS NOT NULL
                     AND p.id <> $2 AND ${playedSql('x', 'p')})) AS met
           FROM ((SELECT e.id, e.lesson_id, e.position, e.type, e.payload, false AS review, e.position AS turn
                    FROM exercises e WHERE e.lesson_id = $1 ORDER BY e.position LIMIT $3)
                 UNION ALL
                 (SELECT e.id, e.lesson_id, e.position, e.type, e.payload, true, v.turn
                    FROM lesson_session_reviews v JOIN exercises e ON e.id = v.exercise_id WHERE v.session_id = $2)) x
           LEFT JOIN session_answers a ON a.session_id = $2 AND a.exercise_id = x.id
           LEFT JOIN exercise_difficulty d ON d.exercise_id = x.id AND d.answers >= $5
           LEFT JOIN learner_ability la ON la.user_id = $4
                AND la.course_id = (SELECT u.course_id FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id WHERE l.id = $1)
          ORDER BY x.review, x.turn`,
        [session.lesson_id, session.id, session.total_count, session.user_id, HARD_MIN_ANSWERS],
      ),
      known ?? this.notesOf(session.lesson_id),
      keep,
    ]);
    const exercises = mixReview(
      rows.rows.filter((r) => !r.review),
      rows.rows.filter((r) => r.review),
    );
    // a Soranî course is not translated, so its note and titles stay English (lesson-i18n.ts `exerciseIn`)
    const noteLang: LessonLang = varietyOf(notes.dialect) === 'sorani' ? 'en' : lang;
    const answered: SessionView['answered'] = {};
    for (const a of exercises) if (a.verdict !== null) answered[a.id] = { verdict: a.verdict, accepted: a.accepted! };
    const misses = exercises.filter((a) => a.verdict !== null && costsHeart(a.type, a.accepted!, a.review)).length;
    const hearts = heartsOf(session, misses);
    const asked = exercises.map((ex) => ({ ...ex, dialect: notes.dialect }));
    const [delivered, potions, judged] = await Promise.all([
      deliverExercises(this.pool, session.id, asked, lang),
      hearts ? potionCount(this.pool, session.user_id) : undefined,
      checks ? checksFor(this.pool, session.id, asked, lang) : undefined,
    ]);
    // said before the learner answers, so a miss there reads as expected rather than as a failing
    const hardMark = (ex: Played) => (ex.verdict === null && isHardFor(ex) ? { hard: true } : {});

    return {
      sessionId: session.id,
      lessonId: session.lesson_id,
      expiresAt: new Date(session.expires_at).toISOString(),
      completed: session.completed_at !== null,
      exercises: exercises.map((ex, i) =>
        ex.review
          ? { id: ex.id, type: ex.type, review: true, ...hardMark(ex), ...metBefore(delivered[i]!), ...judged?.[i] }
          : { id: ex.id, position: ex.position, type: ex.type, ...hardMark(ex), ...delivered[i], ...judged?.[i] },
      ),
      answered,
      grammarMd: lessonTextOrNull(noteLang, notes.grammar_md),
      lessonLang: noteLang,
      dialect: notes.dialect,
      ...(hearts ? { hearts } : {}),
      ...(potions !== undefined ? { potions } : {}),
    };
  }

  /**
   * Start a new session or resume the learner's active one for a lesson. A new one has hearts when the app asking shows
   * them (`hearts`) and the learner is due them (`heartsDueSql`); a resumed one keeps what it started with. A learner who
   * has never finished a lesson gets a short one (`FIRST_LESSON_ITEMS`); anyone else's new one draws their due review
   * (shared lesson-review.ts): items met in the course's other published lessons, of `LESSON_REVIEW_TYPES`, most overdue
   * first, as many as `lessonReviewCount` gives the lesson. One of them is a spoken line to say from memory, when one
   * from a finished lesson has waited long enough (`SAID_AGAIN_HOURS`): the line said most often first, then the one
   * met last, for a learner who speaks in lessons at all.
   */
  async startOrResume(userId: string, lessonId: string, opts: { hearts?: boolean; checks?: boolean } = {}): Promise<SessionView> {
    // the lesson, its notes, how many exercises it has, and the learner's open session on it, in one read
    const found = await this.pool.query<
      SessionColumns & {
        status: string;
        exercise_count: number;
        notes: boolean;
        hearts_due: boolean | null;
        first_lesson: boolean;
        course_id: string | null;
        lesson_locale: string | null;
        app_locale: string | null;
      } & LessonNotes
    >(
      `SELECT l.status, c.id IS NOT NULL AS notes, c.id AS course_id, s.grammar_md, c.dialect, ${heartsDueSql('me')} AS hearts_due,
              NOT EXISTS (SELECT 1 FROM lesson_sessions f WHERE f.user_id = $1 AND f.completed_at IS NOT NULL) AS first_lesson,
              (SELECT count(*)::int FROM exercises WHERE lesson_id = l.id) AS exercise_count,
              a.id, a.user_id, a.lesson_id, a.total_count, a.correct_count, a.started_at, a.expires_at, a.completed_at, a.lesson_lang,
              a.with_hearts, a.hearts_added,
              ${lessonLangColumns('me')}
         FROM lessons l
         LEFT JOIN skills s ON s.id = l.skill_id
         LEFT JOIN units u ON u.id = s.unit_id
         LEFT JOIN courses c ON c.id = u.course_id
         LEFT JOIN LATERAL (
           SELECT * FROM lesson_sessions
            WHERE user_id = $1 AND lesson_id = l.id AND completed_at IS NULL AND expires_at > now()
            ORDER BY started_at DESC LIMIT 1
         ) a ON true
         LEFT JOIN users me ON me.id = $1
        WHERE l.id = $2`,
      [userId, lessonId],
    );
    const lesson = found.rows[0];
    if (!lesson) throw new AppError('LESSON_NOT_FOUND', 404, 'lesson not found');
    if (lesson.status !== 'published') {
      throw new AppError('LESSON_NOT_PUBLISHED', 409, 'lesson is not published');
    }
    // a skill, unit or course missing reads as no notes at all, as the inner joins of `notesOf` do
    const notes: LessonNotes = lesson.notes ? { grammar_md: lesson.grammar_md, dialect: lesson.dialect } : NO_NOTES;
    const lang = learnerLang(lesson);

    const active = sessionOf(lesson);
    if (active) return this.buildView(active, lang, notes, opts.checks);

    if (lesson.exercise_count === 0) throw new AppError('LESSON_EMPTY', 409, 'lesson has no exercises');
    const totalCount = lesson.first_lesson ? Math.min(lesson.exercise_count, FIRST_LESSON_ITEMS) : lesson.exercise_count;

    const reviews = lesson.first_lesson || !lesson.course_id ? 0 : lessonReviewCount(totalCount);
    // the session and its reviews in one statement, so a session never stands without the reviews it drew
    const created = await this.pool.query<SessionRow>(
      `WITH made AS (
         INSERT INTO lesson_sessions (user_id, lesson_id, total_count, expires_at, lesson_lang, with_hearts)
         VALUES ($1, $2, $3, now() + ($4 || ' hours')::interval, $5, $6)
         RETURNING *
       ), asked AS (
         SELECT v.exercise_id, max(ls.started_at) AS last, count(*) FILTER (WHERE a.accepted) AS times
           FROM lesson_sessions ls
           JOIN lesson_session_reviews v ON v.session_id = ls.id
           LEFT JOIN session_answers a ON a.session_id = v.session_id AND a.exercise_id = v.exercise_id
          WHERE ls.user_id = $1
          GROUP BY v.exercise_id
       ), said AS (
         SELECT e.id
           FROM (SELECT lesson_id, max(completed_at) AS done, max(total_count) AS total_count FROM lesson_sessions
                  WHERE user_id = $1 AND completed_at IS NOT NULL AND lesson_id <> $2 GROUP BY lesson_id) met
           JOIN lessons l ON l.id = met.lesson_id AND l.status = 'published'
           JOIN skills s ON s.id = l.skill_id
           JOIN units u ON u.id = s.unit_id AND u.course_id = $7
           JOIN exercises e ON e.lesson_id = l.id AND e.type = 'speaking'
           LEFT JOIN asked ON asked.exercise_id = e.id
          WHERE $9 > 0 AND ${playedSql('e', 'met')} AND ${hasMeaningSql('e')}
            AND NOT EXISTS (SELECT 1 FROM users me WHERE me.id = $1 AND me.skip_speaking)
            AND GREATEST(met.done, asked.last) + ($10::int[])[COALESCE(asked.times, 0) + 1] * interval '1 hour' <= now()
          ORDER BY COALESCE(asked.times, 0) DESC, GREATEST(met.done, asked.last) DESC, e.id
          LIMIT 1
       ), due AS (
         SELECT e.id, row_number() OVER (ORDER BY r.due_at, e.id)::int AS turn FROM review_items r
           JOIN exercises e ON e.id::text = r.item_id
           JOIN lessons l ON l.id = e.lesson_id AND l.status = 'published' AND l.id <> $2
           JOIN skills s ON s.id = l.skill_id
           JOIN units u ON u.id = s.unit_id AND u.course_id = $7
          WHERE r.user_id = $1 AND r.due_at <= now() AND e.type = ANY($8::text[])
          ORDER BY r.due_at, e.id
          LIMIT $9 - (SELECT count(*) FROM said)
       ), drawn AS (
         INSERT INTO lesson_session_reviews (session_id, exercise_id, turn)
         SELECT made.id, due.id, due.turn FROM made, due
         UNION ALL SELECT made.id, said.id, $9 FROM made, said
       )
       SELECT * FROM made`,
      [userId, lessonId, totalCount, String(SESSION_TTL_HOURS), lang, opts.hearts === true && lesson.hearts_due === true, lesson.course_id,
        LESSON_REVIEW_TYPES, reviews, SAID_AGAIN_HOURS],
    );
    return this.buildView(created.rows[0]!, lang, notes, opts.checks);
  }

  /**
   * Starts a lesson again, fresh and with all its hearts if it has any: the learner's unfinished session is closed and a new one opened.
   * Always free, so running out of hearts never locks a lesson. A finished session stays as it was, and the lesson is
   * simply played again.
   */
  async restart(sessionId: string, userId: string, checks = false): Promise<SessionView> {
    const found = await this.pool.query<{ lesson_id: string }>(
      `WITH s AS (SELECT id, lesson_id, completed_at FROM lesson_sessions WHERE id = $1 AND user_id = $2),
            closed AS (
              UPDATE lesson_sessions ls SET expires_at = now() - interval '1 second'
                FROM s WHERE ls.id = s.id AND s.completed_at IS NULL AND ls.expires_at > now()
            )
       SELECT lesson_id FROM s`,
      [sessionId, userId],
    );
    const lessonId = found.rows[0]?.lesson_id;
    if (!lessonId) throw new AppError('SESSION_NOT_FOUND', 404, 'session not found');
    return this.startOrResume(userId, lessonId, { hearts: true, checks });
  }

  /**
   * Drinks a potion in a lesson with hearts, which fills every heart again. `seen` is how many hearts the app showed;
   * when the session no longer has that many, this is a repeat of a drink already made (or the app was behind), and the
   * hearts and potions as they are come back with nothing drunk.
   */
  async drinkPotion(sessionId: string, userId: string, seen: number): Promise<PotionDrunk> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const found = await client.query<SessionRow & { misses: number }>(
        `SELECT ls.*, ${missesSql('ls.id')} AS misses FROM lesson_sessions ls WHERE ls.id = $1 AND ls.user_id = $2 FOR UPDATE OF ls`,
        [sessionId, userId],
      );
      const session = found.rows[0];
      if (!session) throw new AppError('SESSION_NOT_FOUND', 404, 'session not found');
      if (session.completed_at) throw new AppError('SESSION_COMPLETED', 409, 'session already completed');
      if (new Date(session.expires_at).getTime() < Date.now()) throw new AppError('SESSION_EXPIRED', 409, 'session has expired');
      const hearts = heartsOf(session, session.misses);
      if (!hearts) throw new AppError('SESSION_WITHOUT_HEARTS', 409, 'this lesson has no hearts');
      let now = hearts;
      if (hearts.left === seen) {
        if (hearts.left >= hearts.max) throw new AppError('HEARTS_FULL', 409, 'every heart is already full');
        const ref = `${session.id}:${session.misses}:${session.hearts_added}`;
        if (!(await takePotion(client, userId, ref))) throw new AppError('NO_POTION', 409, 'no potion is left');
        const left = hearts.left + potionFills(hearts);
        // stored so that heartsLeft(misses, hearts_added) gives `left` again
        await client.query(`UPDATE lesson_sessions SET hearts_added = $2 WHERE id = $1`, [session.id, left - hearts.max + session.misses]);
        now = { ...hearts, left };
      }
      const potions = await potionCount(client, userId);
      await client.query('COMMIT');
      return { hearts: now, potions };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /** The learner's session, and the language their lessons are shown in now. */
  private async loadOwnedSession(sessionId: string, userId: string): Promise<{ session: SessionRow; lang: LessonLang }> {
    const result = await this.pool.query<SessionRow & { lesson_locale: string | null; app_locale: string | null }>(
      `SELECT ls.*, ${lessonLangColumns('u')} FROM lesson_sessions ls JOIN users u ON u.id = ls.user_id WHERE ls.id = $1 AND ls.user_id = $2`,
      [sessionId, userId],
    );
    const session = result.rows[0];
    if (!session) throw new AppError('SESSION_NOT_FOUND', 404, 'session not found');
    return { session, lang: learnerLang(session) };
  }

  async view(sessionId: string, userId: string): Promise<SessionView> {
    const { session, lang } = await this.loadOwnedSession(sessionId, userId);
    return this.buildView(session, lang);
  }

  /**
   * The learner's session while still open to answers (not completed, not expired), with those of the named exercises it
   * plays (of its lesson, or a review it drew) and how each was first answered: everything an answer or retry checks
   * first, in one read.
   */
  private async openSessionWith(sessionId: string, userId: string, exerciseIds: readonly string[]): Promise<OpenSession> {
    const result = await this.pool.query<
      SessionRow & {
        ex_id: string | null;
        ex_position: number;
        ex_type: ExerciseType;
        ex_payload: unknown;
        ex_review: boolean;
        ex_course_id: string | null;
        ex_unit: number | null;
        first_verdict: Verdict | null;
        first_accepted: boolean | null;
        dialect: string | null;
        misses: number;
      }
    >(
      `SELECT ls.*, e.id AS ex_id, e.position AS ex_position, e.type AS ex_type, e.payload AS ex_payload,
              e.lesson_id IS DISTINCT FROM ls.lesson_id AS ex_review, eu.course_id AS ex_course_id, eu.position AS ex_unit,
              a.verdict AS first_verdict, a.accepted AS first_accepted,
              ${missesSql('ls.id')} AS misses,
              (SELECT c.dialect FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id
                 JOIN courses c ON c.id = u.course_id WHERE l.id = ls.lesson_id) AS dialect
         FROM lesson_sessions ls
         LEFT JOIN exercises e ON e.id = ANY($3::uuid[]) AND ((e.lesson_id = ls.lesson_id AND ${playedSql('e', 'ls')}) OR ${reviewSql('e.id', 'ls.id')})
         LEFT JOIN session_answers a ON a.session_id = ls.id AND a.exercise_id = e.id
         -- the exercise's own unit, for the difficulty model's first guess at it (a look-back sits in an earlier one)
         LEFT JOIN LATERAL (SELECT u.course_id, u.position FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id
                             WHERE l.id = e.lesson_id) eu ON true
        WHERE ls.id = $1 AND ls.user_id = $2`,
      [sessionId, userId, exerciseIds],
    );
    const row = result.rows[0];
    if (!row) throw new AppError('SESSION_NOT_FOUND', 404, 'session not found');
    if (row.completed_at) throw new AppError('SESSION_COMPLETED', 409, 'session already completed');
    if (new Date(row.expires_at).getTime() < Date.now()) {
      throw new AppError('SESSION_EXPIRED', 409, 'session has expired');
    }
    const items = new Map<string, OpenItem>();
    for (const r of result.rows) {
      if (!r.ex_id) continue;
      items.set(r.ex_id, {
        ex: { id: r.ex_id, position: r.ex_position, type: r.ex_type, payload: r.ex_payload },
        rating: r.ex_course_id === null ? null : { id: r.ex_id, type: r.ex_type, payload: r.ex_payload, courseId: r.ex_course_id, unit: r.ex_unit! },
        review: r.ex_review,
        first: r.first_verdict === null ? null : { verdict: r.first_verdict, accepted: r.first_accepted! },
      });
    }
    if (exerciseIds.some((id) => !items.has(id))) throw new AppError('EXERCISE_NOT_IN_LESSON', 404, 'exercise is not in this lesson');
    return { session: sessionOf(row)!, items, dialect: row.dialect, misses: row.misses };
  }

  /** An answer to an open session's item, graded in the language and option order it was asked in. */
  private grade({ session, dialect }: OpenSession, { ex }: OpenItem, answer: unknown) {
    return checkAnswerIn(sessionLang(session.lesson_lang), ex.type, ex.payload, answer, exerciseSeed(session.id, ex.id), dialect);
  }

  /** Grades and records one answer the moment it is given. The first answer to an exercise wins: one sent again gets its first grading back. */
  async submitAnswer(sessionId: string, userId: string, exerciseId: string, answer: unknown): Promise<AnswerResult> {
    const open = await this.openSessionWith(sessionId, userId, [exerciseId]);
    const { session, misses } = open;
    const item = open.items.get(exerciseId)!;
    // with no hearts left nothing new is answered, though an answer sent again still gets its first grading back
    if (!item.first && heartsOf(session, misses)?.left === 0) throw outOfHearts();

    const result = this.grade(open, item, answer);
    const heard = await modelAudioAfterAnswer(this.pool, item.ex.type, item.ex.payload);
    const kept = item.first ? null : await this.keep(session, [{ ...result, exerciseId, type: item.ex.type, ago: 0, rating: item.rating }]);
    if (!kept?.has(exerciseId)) {
      const first =
        item.first ??
        (await this.pool.query<{ verdict: Verdict; accepted: boolean }>(`SELECT verdict, accepted FROM session_answers WHERE session_id = $1 AND exercise_id = $2`, [
          session.id,
          exerciseId,
        ])).rows[0]!;
      const hearts = heartsOf(session, misses);
      return { ...first, correction: result.correction, ...heard, duplicate: true, ...(hearts ? { hearts } : {}) };
    }

    const hearts = heartsOf(session, misses + (costsHeart(item.ex.type, result.accepted, item.review) ? 1 : 0));
    return {
      verdict: result.verdict,
      accepted: result.accepted,
      correction: result.correction,
      ...heard,
      duplicate: false,
      ...(hearts ? { hearts } : {}),
    };
  }

  /**
   * Grades and records the answers an app judged itself, sent together (content/given.ts), in the order they were given. An
   * exercise already answered keeps its first answer, and once the hearts run out nothing after counts, as when each
   * answer is sent alone. Returns how many were new.
   */
  async submitAnswers(sessionId: string, userId: string, given: readonly GivenAnswer[]): Promise<{ kept: number }> {
    if (given.length === 0) return { kept: 0 };
    const open = await this.openSessionWith(sessionId, userId, [...new Set(given.map((g) => g.exerciseId))]);
    const graded = new Map<string, GradedAnswer>();
    let misses = open.misses;
    for (const { exerciseId, answer, ago } of given) {
      const item = open.items.get(exerciseId)!;
      if (item.first || graded.has(exerciseId)) continue;
      if (heartsOf(open.session, misses)?.left === 0) break;
      const { verdict, accepted } = this.grade(open, item, answer);
      if (costsHeart(item.ex.type, accepted, item.review)) misses += 1;
      graded.set(exerciseId, { exerciseId, type: item.ex.type, verdict, accepted, ago, rating: item.rating });
    }
    if (graded.size === 0) return { kept: 0 };
    return { kept: (await this.keep(open.session, [...graded.values()])).size };
  }

  private keep(session: SessionRow, graded: readonly GradedAnswer[]): Promise<ReadonlySet<string>> {
    return keepAnswers(this.pool, this.reviews, { kind: 'lesson', sessionId: session.id, userId: session.user_id, schedules: true }, graded);
  }

  /**
   * Grade a second try at an item and record nothing (no answer row, accuracy, XP, review or Zêr). This is the re-ask
   * a client makes a few exercises after a miss: practice with the answer fresh, which must not count as a first
   * attempt. Graded with the same seed, so a multiple-choice position means the same option.
   *
   * Only items already answered in this session can be retried: grading returns the correction and model recording, so
   * retrying first would reveal every answer and make the counting first answer unloseable.
   */
  async retry(sessionId: string, userId: string, exerciseId: string, answer: unknown): Promise<RetryResult> {
    const open = await this.openSessionWith(sessionId, userId, [exerciseId]);
    const { session, misses } = open;
    const item = open.items.get(exerciseId)!;
    if (!item.first) {
      throw new AppError('EXERCISE_NOT_ANSWERED', 409, 'answer this exercise before trying it again');
    }
    const hearts = heartsOf(session, misses);
    if (hearts?.left === 0) throw outOfHearts();

    const result = this.grade(open, item, answer);
    const heard = await modelAudioAfterAnswer(this.pool, item.ex.type, item.ex.payload);
    return {
      verdict: result.verdict,
      accepted: result.accepted,
      correction: result.correction,
      ...heard,
      ...(hearts ? { hearts } : {}),
    };
  }

  /**
   * Finalize a session and return the results summary. Idempotent: XP is awarded exactly once, on the transition to
   * completed, keyed on the session id in the ledger; re-calling returns the same summary with no further XP.
   *
   * A perfect first completion pays perfect-lesson Zêr while that rule is on (it is off; see
   * `PERFECT_LESSON_RULE`), keyed on the learner and the lesson's place (`perfectLessonRef`), so replays and
   * corrected versions are never paid again. Like XP, they are paid only on the transition, because sessions completed
   * earlier were paid under their session id.
   *
   * A listening or speaking item put off and never answered (`SKIPPABLE_TYPES`) is left out of the score, so putting
   * one off costs no accuracy or XP. It earns nothing either: a lesson with anything put off is not perfect for the
   * Zêr or the first-perfect milestone, or putting off risky items would be the way to a perfect lesson.
   *
   * A line of an earlier lesson said from memory counts only when it went well. The learner alone judges it, and an
   * honest "Not yet", which brings the line back sooner, must not cost them a perfect lesson; nor must putting it off.
   *
   * `given` is what an app that judged the answers itself has not sent yet, recorded first (`submitAnswers`); on a
   * session already completed it was recorded with the finish that got through.
   */
  async complete(sessionId: string, userId: string, given: readonly GivenAnswer[] = []): Promise<SessionResults> {
    await this.submitAnswers(sessionId, userId, given).catch((err: unknown) => {
      if (!(err instanceof AppError && err.code === 'SESSION_COMPLETED')) throw err;
    });
    // the session, where its lesson sits, the learner's time zone, how many of its reviews count, and how
    // many listening or speaking items were put off and never answered, in one read
    const found = await this.pool.query<
      SessionRow & {
        skill_id: string | null;
        position: number | null;
        title_ku: string;
        /** null for a lesson on no road */
        chapter: number | null;
        timezone: string | null;
        put_off: number;
        dialect: string | null;
        reviews: number;
      }
    >(
      `SELECT ls.*, l.skill_id, l.position, l.title_ku, u.timezone,
              (SELECT ${chapterNumberSql('un')} FROM skills s JOIN units un ON un.id = s.unit_id WHERE s.id = l.skill_id) AS chapter,
              (SELECT count(*)::int FROM lesson_session_reviews v JOIN exercises e ON e.id = v.exercise_id
                 LEFT JOIN session_answers a ON a.session_id = v.session_id AND a.exercise_id = v.exercise_id
                WHERE v.session_id = ls.id AND (e.type <> 'speaking' OR a.accepted)) AS reviews,
              (SELECT c.dialect FROM skills s JOIN units un ON un.id = s.unit_id JOIN courses c ON c.id = un.course_id WHERE s.id = l.skill_id) AS dialect,
              (SELECT count(*)::int FROM exercises e
                WHERE e.lesson_id = ls.lesson_id AND e.type = ANY($3::text[]) AND ${playedSql('e', 'ls')}
                  AND NOT EXISTS (SELECT 1 FROM session_answers a WHERE a.session_id = ls.id AND a.exercise_id = e.id)) AS put_off
         FROM lesson_sessions ls
         LEFT JOIN lessons l ON l.id = ls.lesson_id
         LEFT JOIN users u ON u.id = ls.user_id
        WHERE ls.id = $1 AND ls.user_id = $2`,
      [sessionId, userId, SKIPPABLE_TYPES],
    );
    const row = found.rows[0];
    if (!row) throw new AppError('SESSION_NOT_FOUND', 404, 'session not found');
    if (row.skill_id === null || row.position === null) throw new AppError('LESSON_NOT_FOUND', 404, 'lesson not found');
    const session = row;
    const slot: LessonSlot = { skillId: row.skill_id, position: row.position };
    const answers = await this.pool.query<{
      exercise_id: string;
      verdict: Verdict;
      accepted: boolean;
      type: ExerciseType;
      payload: unknown;
      review: boolean;
    }>(
      `SELECT a.exercise_id, a.verdict, a.accepted, e.type, e.payload, ${reviewSql('a.exercise_id', 'a.session_id')} AS review
       FROM session_answers a JOIN exercises e ON e.id = a.exercise_id
       WHERE a.session_id = $1
       ORDER BY e.position ASC`,
      [session.id],
    );
    const correct = answers.rows.filter((a) => a.accepted).length;
    const mistakes = answers.rows
      .filter((a) => !a.accepted && !(a.review && a.type === 'speaking'))
      .map((a) => ({ exerciseId: a.exercise_id, verdict: a.verdict, ...revealExerciseIn(sessionLang(row.lesson_lang), a.type, a.payload, row.dialect) }));
    const hearts = heartsOf(session, answers.rows.filter((a) => costsHeart(a.type, a.accepted, a.review)).length);
    // a lesson whose hearts ran out is not finished until a potion brings one back or it is started again
    if (!session.completed_at && hearts?.left === 0) throw outOfHearts();
    const skipped = row.put_off;
    // out of everything the session played: the lesson's items and the reviews it drew
    const played = session.total_count + row.reviews;
    const scored = Math.max(0, played - skipped);
    const accuracy = scored > 0 ? correct / scored : 0;
    // perfect: every exercise answered, and answered right
    const perfect = skipped === 0 && accuracy === 1;

    const timeZone = row.timezone ?? 'UTC';

    let xpAwarded = 0;
    let streak: StreakSummary | null = null;
    let firstCompletion: boolean | null = null;
    let learnedNow = false;
    // the learner's circles still short of the week's goal, as counting the session found them
    let circles: string[] = [];
    let claimedNow = false;
    let quests: QuestStep[] = [];
    let garden: GardenLesson | null = null;
    let chapter: ChapterDone | null = null;
    if (!session.completed_at) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        // Claim the completion transition; only the winner awards XP and streak. The claim takes the slot's lock as it
        // succeeds (RETURNING runs only for an updated row), so one completion per lesson slot per learner runs at a
        // time; otherwise parallel completions each saw no prior completion and each paid first-time XP.
        const claimed = await client.query(
          `UPDATE lesson_sessions SET completed_at = now()
           WHERE id = $1 AND completed_at IS NULL
           RETURNING id, pg_advisory_xact_lock(hashtextextended($2, 0))`,
          [session.id, `lesson-complete:${userId}:${slot.skillId}:${slot.position}`],
        );
        if ((claimed.rowCount ?? 0) > 0) {
          claimedNow = true;
          const tz = safeTimeZone(timeZone);
          // Repeat = this learner completed this lesson before, in any version. Today's completions (UTC, the league's
          // day) decide whether a repeat still pays (xp/rules.ts `lessonXp`). Read after the lock in its own statement so
          // it sees a completion committed while this one waited, along with how many of this session's answers were
          // given today (see below).
          const prior = await client.query<{ n: string; today: string; answered_today: number }>(
            `SELECT count(*)::text n,
                    count(*) FILTER (
                      WHERE ls.completed_at >= date_trunc('day', now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'
                    )::text today,
                    (${answeredTodaySql('session_answers', { session: '$4', zone: '$5', day: '$6' })}) AS answered_today
               FROM lesson_sessions ls
               JOIN lessons l ON l.id = ls.lesson_id
              WHERE ls.user_id = $1 AND l.skill_id = $2 AND l.position = $3
                AND ls.completed_at IS NOT NULL AND ls.id <> $4`,
            [userId, slot.skillId, slot.position, session.id, tz, localDate(new Date(), tz)],
          );
          const history = { priorCompletions: Number(prior.rows[0]!.n), priorCompletionsToday: Number(prior.rows[0]!.today) };
          const isRepeat = history.priorCompletions > 0;
          firstCompletion = !isRepeat;
          const amount = lessonXp(accuracy, history);
          xpAwarded = await this.xp.award(
            { userId, source: LESSON_XP_SOURCE, amount, refId: session.id },
            client,
          );
          // A lesson actually worked through counts as a day learned and for
          // today's streak; one finished with (nearly) nothing answered does
          // not, or the freeze, the daily Zêr and the quests could be had for nothing.
          const learning = countsAsLearning(prior.rows[0]!.answered_today, played);
          if (learning) {
            streak = await this.streaks.recordActivity(userId, timeZone, new Date(), client);
          }
          // Credit the daily goal if this XP crossed it. Runs in
          // the same txn so it sees the award above; idempotent.
          const goal = await this.goals.evaluate(client, userId, timeZone);
          // and today's quests, the XP one by the day's XP as the goal just counted it
          if (learning) {
            const listeningRight = answers.rows.filter((a) => a.type === 'listening' && a.accepted).length;
            quests = await moveQuests(client, userId, tz, { lesson: true, accuracy, perfect, listeningRight, xpToday: goal.earnedXp });
            // and the learner's day in their garden, which the first lesson makes
            garden = await gardenLearned(client, new WalletService(this.pool), userId, session.id);
            // and the week their circles count, and the milestones friends and family may cheer
            circles = await countLearningWeek(client, userId, tz);
            await noteLearningDays(client, userId, streak!.daysLearned);
            if (firstCompletion) chapter = await noteChapter(client, userId, session.lesson_id);
            learnedNow = true;
          }
        }
        await client.query('COMMIT');
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw err;
      } finally {
        client.release();
      }
    }

    // On a replay (already completed) report the current, settled streak.
    if (streak === null) streak = await this.streaks.get(userId, timeZone);
    // …and whether that earlier completion was the learner's first of this
    // lesson, so asking twice gives the same answer.
    if (firstCompletion === null) firstCompletion = await this.wasFirstCompletion(session.id, userId, slot);
    // the days lately learned, for the week row, this one included
    const week = await this.streaks.recent(userId, timeZone);

    // Best-effort rewards after the commit, for the call that completed the
    // session only: a failure here never fails the completion, and each is
    // idempotent besides. Nothing grants the Zêr again, so its failure is logged.
    if (this.earn && claimedNow && firstCompletion && perfect) {
      const grant = this.earn.grant(userId, PERFECT_LESSON_RULE, perfectLessonRef(slot, userId));
      await grant.catch(bestEffort(this.log, 'perfect lesson Zêr not granted', { userId }));
    }
    if (this.together && learnedNow) await this.together.afterLearning(userId, circles).catch(bestEffort(this.log, 'circle goals not checked', { userId }));
    if (this.milestones && claimedNow) {
      // out of the whole lesson, so a lesson with something put off is never "perfect"
      const wholeLesson = played > 0 ? correct / played : 0;
      if (this.milestones.recordLesson) {
        await this.milestones.recordLesson(userId, wholeLesson, streak.current).catch(() => undefined);
      } else {
        await this.milestones.recordLessonCompleted(userId, wholeLesson).catch(() => undefined);
        await this.milestones.recordStreak(userId, streak.current).catch(() => undefined);
      }
    }

    return {
      correct,
      total: scored,
      accuracy,
      mistakes,
      xpAwarded,
      streak: { ...streak, ...week },
      firstCompletion,
      ...(quests.length > 0 ? { quests } : {}),
      ...(garden && saysOfGarden(garden) ? { garden } : {}),
      ...(chapter ? { chapter } : {}),
      place: { unit: (row.chapter ?? 1) - 1, title: row.title_ku },
      ...(hearts ? { hearts } : {}),
    };
  }

  /** Whether no other session of this lesson (any version) by this learner finished before this one. */
  private async wasFirstCompletion(sessionId: string, userId: string, slot: LessonSlot): Promise<boolean> {
    const earlier = await this.pool.query(
      `SELECT 1 FROM lesson_sessions other
       JOIN lessons l ON l.id = other.lesson_id
       JOIN lesson_sessions cur ON cur.id = $4
       WHERE other.user_id = $1 AND l.skill_id = $2 AND l.position = $3 AND other.id <> $4
         AND other.completed_at IS NOT NULL AND other.completed_at < cur.completed_at
       LIMIT 1`,
      [userId, slot.skillId, slot.position, sessionId],
    );
    return (earlier.rowCount ?? 0) === 0;
  }
}
