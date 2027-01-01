import type pg from 'pg';
import {
  PRACTICE_MODE_TYPES,
  jumpMistakesAllowed,
  jumpPassed,
  unitTone,
  saysOfGarden,
  type GardenLesson,
  type GivenAnswer,
  type LessonLang,
  type PracticeHub,
  type PracticeMode,
  type QuestStep,
  type RecordingVoice,
  warmupSize,
} from '@kurda/shared';
import { askOften } from '../db/often.js';
import { AppError } from '../plugins/errors.js';
import { SKIPPABLE_TYPES, exerciseSeed, type Verdict } from '../content/exercises.js';
import { checksFor, type Checks } from '../content/checks.js';
import { deliverExercises, type DeliveredFields } from '../content/deliver.js';
import { keepAnswers, type GradedAnswer } from '../content/given.js';
import { checkAnswerIn, learnerLang, learnerLangOf, lessonLangColumns, revealExerciseIn, sessionLang, titleIn, titleLang, titleLangOf, type StoredTitle, type TitleLang } from '../content/lesson-i18n.js';
import type { ExerciseType } from '../content/repository.js';
import { XpService, lessonCompletionXp } from '../xp/service.js';
import { StreakService, type SessionStreak, type StreakSummary } from '../streaks/service.js';
import { answeredTodaySql, countsAsLearning, localDate, safeTimeZone } from '../streaks/streak-logic.js';
import { DailyGoalService } from '../goals/service.js';
import { exercisesForRating } from '../review/difficulty.js';
import { ReviewService } from '../review/service.js';
import type { MilestoneRecorder } from '../achievements/service.js';
import { PRACTICE_TARGET, PRACTICE_MIN, selectPracticeItems, warmupItems, warmupKnownCount } from './practice-select.js';
import { daysMissedFor } from '../streaks/welcome-back.js';
import { modelAudioAfterAnswer } from '../lessonaudio/delivery.js';
import { settleJump, type JumpOutcome, type JumpTarget } from '../jump/settle.js';
import { moveQuests } from '../quests/service.js';
import { gardenLearned } from '../garden/service.js';
import { countLearningWeek, noteLearningDays } from '../together/tally.js';
import type { LearningTogether } from '../together/service.js';
import { WalletService } from '../wallet/service.js';

/** Practice sessions earn half the XP a fresh lesson does. */
export const PRACTICE_XP_FACTOR = 0.5;
export const PRACTICE_XP_SOURCE = 'practice_complete';

interface ExerciseRow {
  id: string;
  type: ExerciseType;
  payload: unknown;
  /** the variety of Kurdish of the course the exercise is in */
  dialect?: string;
}

/** An item as a client sees it: answer fields stripped, with what it shows beside them (`deliverExercises`), and what an app needs to judge it itself, if it asked. */
export type PracticeExercise = DeliveredFields & Partial<Checks> & {
  id: string;
  type: ExerciseType;
  /** The Kurdish variety of the item's course; a review mixes courses, so a client offers the right letters per item. */
  dialect?: string;
};

export interface PracticeSession {
  sessionId: string;
  exercises: PracticeExercise[];
}

/** A practice session as it stands, for a returning client: its items in chosen order and the answers so far. */
export interface PracticeSessionView extends PracticeSession {
  completed: boolean;
  answered: Record<string, { verdict: Verdict; accepted: boolean }>;
}

export interface EmptyPractice {
  empty: true;
  /** the next new lesson to try, if any is available, with its course so its results can offer the lesson after it */
  suggestion: { lessonId: string; title: string; courseId: string | null } | null;
}

export interface PracticeAnswerResult {
  verdict: Verdict;
  accepted: boolean;
  correction?: string;
  /** The native recording of the item's Kurdish, now that it is answered. */
  modelAudioUrl?: string;
  /** who says `modelAudioUrl`, when a character is chosen for it */
  modelAudioVoice?: RecordingVoice;
  duplicate: boolean;
}

/** A second try at a practice item: graded, never recorded (as the lesson's RetryResult). */
export type PracticeRetryResult = Omit<PracticeAnswerResult, 'duplicate'>;

/** What practice offers now, for a "Review" entry to show before starting. */
export interface PracticeDue {
  /** Items due for review now, which a session takes first. */
  due: number;
  /** every item practice could draw on, due or not; 0 means a session would come back empty */
  available: number;
  /** A recent unfinished review to go back to, or null. */
  open: string | null;
}

/** What a session is asked for: exactly these exercises, or a kind of practice (the ordinary review by default, or a unit's). */
export interface PracticeAsk {
  exerciseIds?: string[];
  mode?: PracticeMode;
  unitId?: string;
}

/** How far back a miss is still one to practise. */
export const MISTAKE_DAYS = 30;

/*
 * Shared CTE parts, so the hub counts exactly what a session would find; `$1` is the learner. done: the skill places
 * the learner finished, in any version, and when last (a corrected lesson is a new row at the same place). finished:
 * each place's newest published lesson, so practice serves the lesson as it stands.
 */
const FINISHED_LESSONS = `done AS (
    SELECT l.skill_id, l.position, max(ls.completed_at) AS at
    FROM lesson_sessions ls JOIN lessons l ON l.id = ls.lesson_id
    WHERE ls.user_id = $1 AND ls.completed_at IS NOT NULL
    GROUP BY l.skill_id, l.position
  ), finished AS (
    SELECT DISTINCT ON (l.skill_id, l.position) l.id, l.skill_id
    FROM done d JOIN lessons l ON l.skill_id = d.skill_id AND l.position = d.position
    WHERE l.status = 'published'
    ORDER BY l.skill_id, l.position, l.version DESC
  )`;

/*
 * missed: exercises whose latest answer since `$2`, in a lesson or practice, was not accepted, until answered right
 * anywhere. Lesson second tries are never recorded, so a miss fixed there still counts. Only exercises of published
 * lessons (a replaced version may hold the very mistake the new one fixed), never speaking (self-rated). Lesson
 * sessions that expired before `$2` take no answers and are skipped, as are jump-ahead tests, which ask about skipped
 * units and schedule nothing.
 */
const MISSED = `answered AS (
    SELECT a.exercise_id, a.accepted, a.answered_at
    FROM lesson_sessions s JOIN session_answers a ON a.session_id = s.id
    WHERE s.user_id = $1 AND s.expires_at > $2 AND a.answered_at > $2
    UNION ALL
    SELECT a.exercise_id, a.accepted, a.answered_at
    FROM practice_sessions s JOIN practice_answers a ON a.session_id = s.id
    WHERE s.user_id = $1 AND a.answered_at > $2
      AND NOT EXISTS (SELECT 1 FROM path_jumps j WHERE j.session_id = s.id)
  ), latest AS (
    SELECT DISTINCT ON (exercise_id) exercise_id, accepted, answered_at
    FROM answered ORDER BY exercise_id, answered_at DESC
  ), missed AS (
    SELECT e.id, t.answered_at
    FROM latest t
    JOIN exercises e ON e.id = t.exercise_id
    JOIN lessons l ON l.id = e.lesson_id AND l.status = 'published'
    WHERE NOT t.accepted AND e.type <> 'speaking'
  )`;

/**
 * How long an unfinished review is offered to go back to, matching a lesson session's lifetime (SESSION_TTL_HOURS in
 * content/sessions.ts); after that its items may no longer be the due ones.
 */
const OPEN_REVIEW_HOURS = 24;

export interface PracticeResults {
  correct: number;
  total: number;
  accuracy: number;
  /** What was missed, with the question and its right answer, as a lesson's results show. */
  mistakes: Array<{ exerciseId: string; verdict: Verdict; prompt?: string; correction?: string }>;
  xpAwarded: number;
  /** with the days lately learned, for the week row (as a lesson's results) */
  streak: SessionStreak;
  /** a test to jump ahead on the path (jump/service.ts): whether it opened the unit */
  jump?: JumpOutcome;
  /** today's quests this session moved, before and after; absent when it moved none */
  quests?: QuestStep[];
  /** Whether this session woke the learner's garden for the day, and the keepsakes it set down; absent when neither. */
  garden?: GardenLesson;
}

/**
 * Practice: builds a review session from the due queue, grades answers (updating SM-2), and pays reduced XP on
 * completion. With nothing due it suggests the next new lesson.
 */
export class PracticeService {
  private readonly xp: XpService;
  private readonly streaks: StreakService;
  private readonly goals: DailyGoalService;
  private readonly reviews: ReviewService;
  private readonly milestones?: MilestoneRecorder;
  private readonly together?: LearningTogether;

  constructor(
    private readonly pool: pg.Pool,
    deps: {
      xp?: XpService;
      streaks?: StreakService;
      goals?: DailyGoalService;
      reviews?: ReviewService;
      milestones?: MilestoneRecorder;
      together?: LearningTogether;
    } = {},
  ) {
    this.xp = deps.xp ?? new XpService(pool);
    this.streaks = deps.streaks ?? new StreakService(pool);
    this.goals = deps.goals ?? new DailyGoalService(pool);
    this.reviews = deps.reviews ?? new ReviewService(pool);
    this.milestones = deps.milestones;
    this.together = deps.together;
  }

  /**
   * Builds a practice session, or an empty-state suggestion. Candidates are review items that resolve to exercises, so
   * only real exercise ids are cast to uuid: saved dictionary words (`dict:<entryId>`) keep their schedule but are left
   * out, as are speaking items, whose answers cannot move the schedule (`feedsReview`). `exerciseIds` narrows the
   * session to those exercises, taken only from the learner's own review items under the same rules. `mode` picks
   * another kind (`choose`), drawing only on what the learner has met and returning empty when there is nothing.
   * Every kind is answered, paid and counted for the streak by the same rules. `checks` adds what an app needs to judge
   * the answers itself.
   */
  async start(userId: string, ask: PracticeAsk = {}, checks = false): Promise<PracticeSession | EmptyPractice> {
    const chosen = ask.exerciseIds ? await this.ownItems(userId, ask.exerciseIds) : await this.choose(userId, ask.mode ?? 'review', ask.unitId);
    const session = chosen.length > 0 ? await this.begin(userId, chosen, { checks }) : null;
    return session ?? { empty: true, suggestion: await this.nextLesson(userId, await titleLangOf(this.pool, userId)) };
  }

  /** A session over these exercises in this order, or null when none exists any more; a jump-ahead test is marked in the same statement. */
  async begin(
    userId: string,
    ids: string[],
    { jump, lang: known, checks = false }: { jump?: JumpTarget; lang?: LessonLang; checks?: boolean } = {},
  ): Promise<PracticeSession | null> {
    // a caller that has read the learner already passes their lesson language, saving a statement
    const [exercises, lang] = await Promise.all([this.loadExercises(ids), known ?? learnerLangOf(this.pool, userId)]);
    if (exercises.length === 0) return null;
    const items = [userId, exercises.map((e) => e.id), exercises.length, lang];
    const created = jump
      ? await this.pool.query<{ id: string }>(
          `WITH s AS (INSERT INTO practice_sessions (user_id, item_ids, total_count, lesson_lang) VALUES ($1, $2::uuid[], $3, $4) RETURNING id),
                j AS (INSERT INTO path_jumps (session_id, user_id, course_id, unit_id, position) SELECT id, $1, $5, $6, $7 FROM s)
           SELECT id FROM s`,
          [...items, jump.courseId, jump.unitId, jump.position],
        )
      : await this.pool.query<{ id: string }>(
          `INSERT INTO practice_sessions (user_id, item_ids, total_count, lesson_lang)
           VALUES ($1, $2::uuid[], $3, $4) RETURNING id`,
          items,
        );
    const sessionId = created.rows[0]!.id;
    return { sessionId, exercises: await this.deliver(sessionId, exercises, lang, checks) };
  }

  /**
   * Exercises as a client sees them, in the learner's lesson language: answers stripped, options shuffled per session,
   * recordings, tiles and meanings attached. Practice asks only what was met in a lesson, so its spoken lines are said
   * from memory.
   */
  private async deliver(sessionId: string, exercises: ExerciseRow[], lang: LessonLang, checks: boolean): Promise<PracticeExercise[]> {
    const [delivered, judged] = await Promise.all([
      deliverExercises(this.pool, sessionId, exercises.map((ex) => ({ ...ex, met: true })), lang),
      checks ? checksFor(this.pool, sessionId, exercises, lang) : undefined,
    ]);
    return exercises.map((ex, i) => ({
      id: ex.id,
      type: ex.type,
      ...delivered[i],
      ...judged?.[i],
      ...(ex.dialect ? { dialect: ex.dialect } : {}),
    }));
  }

  /**
   * The learner's practice session as it stands, so returning resumes it: the same items and order, options shuffled
   * with the same seed, and the answers given. Otherwise a reload would start a new session and strand the old one.
   */
  async view(sessionId: string, userId: string, checks = false): Promise<PracticeSessionView> {
    const session = await this.loadSession(sessionId, userId);
    // shown, and from now graded, in the language the learner has now (lesson-i18n.ts `sessionLang`)
    const lang = learnerLang(session);
    const [exercises, answers] = await Promise.all([
      this.loadExercises(session.item_ids),
      this.pool.query<{ exercise_id: string; verdict: Verdict; accepted: boolean }>(
        `SELECT exercise_id, verdict, accepted FROM practice_answers WHERE session_id = $1`,
        [session.id],
      ),
      sessionLang(session.lesson_lang) === lang ? null : this.pool.query(`UPDATE practice_sessions SET lesson_lang = $2 WHERE id = $1`, [session.id, lang]),
    ]);
    const answered: PracticeSessionView['answered'] = {};
    for (const a of answers.rows) answered[a.exercise_id] = { verdict: a.verdict, accepted: a.accepted };
    return {
      sessionId: session.id,
      completed: session.completed_at !== null,
      exercises: await this.deliver(session.id, exercises, lang, checks),
      answered,
    };
  }

  /** The exercises a session of this kind takes, in the order it asks them. */
  private async choose(userId: string, mode: PracticeMode, unitId?: string): Promise<string[]> {
    switch (mode) {
      case 'review':
        return this.selectItems(userId);
      case 'mistakes':
        return this.mistakeItems(userId);
      case 'unit':
        return this.unitItems(userId, unitId!);
      case 'warmup':
        return this.warmup(userId);
      default:
        return this.finishedItems(userId, PRACTICE_MODE_TYPES[mode]);
    }
  }

  /** What the learner last got wrong lately, the newest misses first. */
  private async mistakeItems(userId: string): Promise<string[]> {
    const res = await this.pool.query<{ id: string }>(
      `WITH ${MISSED}
       SELECT id FROM missed ORDER BY answered_at DESC LIMIT $3`,
      [userId, mistakesSince(new Date()), PRACTICE_TARGET],
    );
    return res.rows.map((r) => r.id);
  }

  /** Exercises of these types from lessons the learner finished, a different handful each time. */
  private async finishedItems(userId: string, types: readonly string[]): Promise<string[]> {
    const res = await this.pool.query<{ id: string }>(
      `WITH ${FINISHED_LESSONS}
       SELECT e.id FROM finished f JOIN exercises e ON e.lesson_id = f.id
       WHERE e.type = ANY($2::text[])
       ORDER BY random() LIMIT $3`,
      [userId, types, PRACTICE_TARGET],
    );
    return res.rows.map((r) => r.id);
  }

  /**
   * A handful from the lessons the learner finished in one unit, anything but speaking. A unit with no finished lesson
   * is refused, since nothing in it has been met.
   */
  private async unitItems(userId: string, unitId: string): Promise<string[]> {
    const res = await this.pool.query<{ reached: boolean; ids: string[] }>(
      `WITH ${FINISHED_LESSONS}, here AS (
         SELECT f.id FROM finished f JOIN skills s ON s.id = f.skill_id WHERE s.unit_id = $2
       )
       SELECT EXISTS (SELECT 1 FROM here) AS reached,
              ARRAY(SELECT e.id FROM here h JOIN exercises e ON e.lesson_id = h.id
                    WHERE e.type <> 'speaking' ORDER BY random() LIMIT $3) AS ids`,
      [userId, unitId, PRACTICE_TARGET],
    );
    const row = res.rows[0]!;
    if (!row.reached) throw new AppError('PRACTICE_UNIT_NOT_REACHED', 403, 'finish a lesson in this unit to review it');
    return row.ids;
  }

  /**
   * A warm-up for a learner back after a gap, as long as their time away asks (shared `warmupSize`): the items with the
   * longest intervals first, then the most overdue item of each unit reached, newest unit first, round by round.
   */
  private async warmup(userId: string): Promise<string[]> {
    const size = warmupSize(await daysMissedFor(this.pool, userId));
    const res = await this.pool.query<{ known: string[]; spread: string[] }>(
      `WITH mine AS (
         SELECT r.item_id, r.interval_days, r.easiness, r.due_at, un.position AS unit_at
           FROM review_items r
           JOIN exercises e ON e.id::text = r.item_id
           JOIN lessons l ON l.id = e.lesson_id JOIN skills s ON s.id = l.skill_id JOIN units un ON un.id = s.unit_id
          WHERE r.user_id = $1 AND e.type <> 'speaking'
       ), known AS (
         SELECT item_id, row_number() OVER (ORDER BY interval_days DESC, easiness DESC, item_id) AS at
           FROM mine ORDER BY at LIMIT $2
       ), spread AS (
         SELECT m.item_id, m.unit_at, row_number() OVER (PARTITION BY m.unit_at ORDER BY m.due_at, m.item_id) AS turn
           FROM mine m WHERE NOT EXISTS (SELECT 1 FROM known k WHERE k.item_id = m.item_id)
       )
       SELECT ARRAY(SELECT item_id FROM known ORDER BY at) AS known,
              ARRAY(SELECT item_id FROM spread ORDER BY turn, unit_at DESC LIMIT $3) AS spread`,
      [userId, warmupKnownCount(size), size],
    );
    const row = res.rows[0]!;
    return warmupItems(row.known, row.spread, size);
  }

  /** Due items first, padded with the weakest known ones (`selectPracticeItems`). */
  private async selectItems(userId: string): Promise<string[]> {
    const due = await this.pool.query<{ item_id: string }>(
      `SELECT r.item_id FROM review_items r
       JOIN exercises e ON e.id::text = r.item_id
       WHERE r.user_id = $1 AND r.due_at <= $2 AND e.type <> 'speaking'
       ORDER BY r.due_at ASC LIMIT $3`,
      [userId, new Date(), PRACTICE_TARGET],
    );
    const dueIds = due.rows.map((r) => r.item_id);

    // The weakest known words (lowest easiness), not necessarily due, for padding.
    const weak = await this.pool.query<{ item_id: string }>(
      `SELECT r.item_id FROM review_items r
       JOIN exercises e ON e.id::text = r.item_id
       WHERE r.user_id = $1 AND r.item_id <> ALL($2::text[]) AND e.type <> 'speaking'
       ORDER BY r.easiness ASC, r.due_at ASC LIMIT $3`,
      [userId, dueIds, PRACTICE_TARGET],
    );
    return selectPracticeItems(dueIds, weak.rows.map((r) => r.item_id));
  }

  /** Those of `ids` that are this learner's practisable review items, in the order asked. */
  private async ownItems(userId: string, ids: string[]): Promise<string[]> {
    const own = await this.pool.query<{ item_id: string }>(
      `SELECT r.item_id FROM review_items r
       JOIN exercises e ON e.id::text = r.item_id
       WHERE r.user_id = $1 AND r.item_id = ANY($2::text[]) AND e.type <> 'speaking'`,
      [userId, ids],
    );
    const found = new Set(own.rows.map((r) => r.item_id));
    return [...new Set(ids)].filter((id) => found.has(id)).slice(0, PRACTICE_TARGET);
  }

  /**
   * Items due and items practice could draw on, counted as `start` chooses them, so a "Review" entry shows what a
   * session will find (saved words and speaking excluded). Also the review left unfinished in the last day: unlike a
   * lesson, a review is reopened only by its own address, so without this the learner would start another. Jump-ahead
   * tests are not offered here.
   */
  async due(userId: string): Promise<PracticeDue> {
    const [counts, open] = await Promise.all([
      askOften<{ due: string; available: string }>(
        this.pool,
        `SELECT count(*) FILTER (WHERE r.due_at <= $2)::text due, count(*)::text available
         FROM review_items r
         JOIN exercises e ON e.id::text = r.item_id
         WHERE r.user_id = $1 AND e.type <> 'speaking'`,
        [userId, new Date()],
      ),
      this.pool.query<{ id: string }>(
        `SELECT id FROM practice_sessions s
         WHERE user_id = $1 AND completed_at IS NULL AND created_at > now() - make_interval(hours => $2)
           AND NOT EXISTS (SELECT 1 FROM path_jumps j WHERE j.session_id = s.id)
         ORDER BY created_at DESC LIMIT 1`,
        [userId, OPEN_REVIEW_HOURS],
      ),
    ]);
    const row = counts.rows[0];
    return { due: Number(row?.due ?? 0), available: Number(row?.available ?? 0), open: open.rows[0]?.id ?? null };
  }

  /**
   * Everything the practice hub shows in one statement: review (as `due` counts it), mistakes to put right, whether
   * listening, speaking and word practice would find anything, whether speaking is off, and finished units, latest
   * first. A unit is finished as the course map says: every skill has a published lesson and every published lesson is
   * done. Its number is its place among the course's units with skills, as the path draws and colours it.
   */
  async hub(userId: string): Promise<PracticeHub> {
    const now = new Date();
    const res = await this.pool.query<{
      due: number;
      available: number;
      mistakes: number;
      listen: boolean;
      speak: boolean;
      words: boolean;
      skip_speaking: boolean | null;
      lesson_locale: string | null;
      app_locale: string | null;
      units: Array<{ unitId: string; number: number; dialect: string | null } & StoredTitle>;
    }>(
      `WITH ${FINISHED_LESSONS}, ${MISSED},
       review AS (
         SELECT count(*) FILTER (WHERE r.due_at <= $3)::int AS due, count(*)::int AS available
         FROM review_items r JOIN exercises e ON e.id::text = r.item_id
         WHERE r.user_id = $1 AND e.type <> 'speaking'
       ),
       met AS (
         SELECT DISTINCT e.type FROM finished f JOIN exercises e ON e.lesson_id = f.id
       ),
       touched AS (
         SELECT s.unit_id, max(d.at) AS at FROM done d JOIN skills s ON s.id = d.skill_id GROUP BY s.unit_id
       ),
       closed AS (
         SELECT u.id, u.course_id, u.title_en, u.title_ku, t.at
         FROM touched t JOIN units u ON u.id = t.unit_id
         WHERE NOT EXISTS (
           SELECT 1 FROM skills s
           WHERE s.unit_id = u.id
             AND (NOT EXISTS (SELECT 1 FROM lessons l WHERE l.skill_id = s.id AND l.status = 'published')
                  OR EXISTS (
                    SELECT 1 FROM lessons l
                    WHERE l.skill_id = s.id AND l.status = 'published'
                      AND NOT EXISTS (SELECT 1 FROM done d WHERE d.skill_id = l.skill_id AND d.position = l.position)))
         )
       ),
       numbered AS (
         SELECT u.id, row_number() OVER (PARTITION BY u.course_id ORDER BY u.position)::int AS number
         FROM units u
         WHERE u.course_id IN (SELECT course_id FROM closed) AND EXISTS (SELECT 1 FROM skills s WHERE s.unit_id = u.id)
       )
       SELECT r.due, r.available,
              (SELECT count(*)::int FROM missed) AS mistakes,
              EXISTS (SELECT 1 FROM met WHERE type = ANY($4::text[])) AS listen,
              EXISTS (SELECT 1 FROM met WHERE type = ANY($5::text[])) AS speak,
              EXISTS (SELECT 1 FROM met WHERE type = ANY($6::text[])) AS words,
              (SELECT skip_speaking FROM users WHERE id = $1) AS skip_speaking,
              (SELECT lesson_locale FROM users WHERE id = $1) AS lesson_locale,
              (SELECT locale FROM users WHERE id = $1) AS app_locale,
              COALESCE((
                SELECT json_agg(json_build_object('unitId', c.id, 'title_en', c.title_en, 'title_ku', c.title_ku, 'number', n.number,
                                                  'dialect', (SELECT dialect FROM courses WHERE id = c.course_id)) ORDER BY c.at DESC)
                FROM closed c JOIN numbered n ON n.id = c.id
              ), '[]'::json) AS units
       FROM review r`,
      [userId, mistakesSince(now), now, PRACTICE_MODE_TYPES.listen, PRACTICE_MODE_TYPES.speak, PRACTICE_MODE_TYPES.words],
    );
    const row = res.rows[0]!;
    const lang = titleLang(row);
    return {
      due: row.due,
      available: row.available,
      mistakes: row.mistakes,
      listen: row.listen,
      speak: row.speak,
      words: row.words,
      skipSpeaking: row.skip_speaking ?? false,
      units: row.units.map((u) => ({ unitId: u.unitId, number: u.number, title: titleIn(lang, u, u.dialect), tone: unitTone(u.number - 1) })),
    };
  }

  private async loadExercises(ids: string[]): Promise<ExerciseRow[]> {
    const rows = await this.pool.query<ExerciseRow>(
      `SELECT e.id, e.type, e.payload, c.dialect
       FROM exercises e
       JOIN lessons l ON l.id = e.lesson_id
       JOIN skills s ON s.id = l.skill_id
       JOIN units u ON u.id = s.unit_id
       JOIN courses c ON c.id = u.course_id
       WHERE e.id = ANY($1::uuid[])`,
      [ids],
    );
    // preserve the selected order
    const byId = new Map(rows.rows.map((r) => [r.id, r]));
    return ids.map((id) => byId.get(id)).filter((r): r is ExerciseRow => r !== undefined);
  }

  private async nextLesson(userId: string, lang: TitleLang): Promise<EmptyPractice['suggestion']> {
    const res = await this.pool.query<{ id: string; dialect: string | null; course_id: string | null } & StoredTitle>(
      `SELECT l.id, l.title_en, l.title_ku, c.dialect, c.id AS course_id
         FROM lessons l
         LEFT JOIN skills s ON s.id = l.skill_id
         LEFT JOIN units u ON u.id = s.unit_id
         LEFT JOIN courses c ON c.id = u.course_id
       WHERE l.status = 'published'
         AND EXISTS (SELECT 1 FROM exercises e WHERE e.lesson_id = l.id)
         AND NOT EXISTS (
           SELECT 1 FROM lesson_sessions ls
           WHERE ls.user_id = $1 AND ls.lesson_id = l.id AND ls.completed_at IS NOT NULL
         )
       ORDER BY l.created_at ASC LIMIT 1`,
      [userId],
    );
    const row = res.rows[0];
    return row ? { lessonId: row.id, title: titleIn(lang, row, row.dialect), courseId: row.course_id } : null;
  }

  /** The session, and what it opens when it is a test to jump ahead (`jump_*`, null otherwise). */
  private async loadSession(sessionId: string, userId: string) {
    const res = await this.pool.query<{
      id: string;
      item_ids: string[];
      total_count: number;
      correct_count: number;
      completed_at: Date | null;
      jump_course_id: string | null;
      jump_unit_id: string | null;
      jump_position: number | null;
      lesson_lang: string | null;
      lesson_locale: string | null;
      app_locale: string | null;
    }>(
      `SELECT s.id, s.item_ids, s.total_count, s.correct_count, s.completed_at, s.lesson_lang,
              j.course_id AS jump_course_id, j.unit_id AS jump_unit_id, j.position AS jump_position, ${lessonLangColumns('u')}
       FROM practice_sessions s LEFT JOIN path_jumps j ON j.session_id = s.id JOIN users u ON u.id = s.user_id
       WHERE s.id = $1 AND s.user_id = $2`,
      [sessionId, userId],
    );
    const session = res.rows[0];
    if (!session) throw new AppError('PRACTICE_SESSION_NOT_FOUND', 404, 'practice session not found');
    return session;
  }

  /**
   * The learner's session while it still takes answers, with the named exercises of it. Everything after keys on the
   * stored session id, never the URL's: Postgres matches the id in capitals too, but the shuffle seed is text, and grading
   * under the wrong seed maps a choice to the wrong option.
   */
  private async openSessionWith(sessionId: string, userId: string, exerciseIds: readonly string[]) {
    const session = await this.loadSession(sessionId, userId);
    if (session.completed_at) throw new AppError('PRACTICE_SESSION_COMPLETED', 409, 'session already completed');
    if (exerciseIds.some((id) => !session.item_ids.includes(id))) {
      throw new AppError('EXERCISE_NOT_IN_SESSION', 404, 'exercise is not in this practice session');
    }
    const items = new Map((await this.loadExercises([...exerciseIds])).map((ex) => [ex.id, ex]));
    if (exerciseIds.some((id) => !items.has(id))) throw new AppError('EXERCISE_NOT_IN_SESSION', 404, 'exercise no longer exists');
    return { session, items };
  }

  /** An answer to one of a session's items, graded in the language and option order it was asked in. */
  private grade(session: { id: string; lesson_lang: string | null }, ex: ExerciseRow, answer: unknown) {
    return checkAnswerIn(sessionLang(session.lesson_lang), ex.type, ex.payload, answer, exerciseSeed(session.id, ex.id), ex.dialect);
  }

  /**
   * Records graded answers (`keepAnswers`), so practice strengthens the items; one padded in before it was due cannot
   * stretch its own interval (`ReviewService.recordMany`). A jump-ahead test asks about unlearned things and schedules
   * nothing, though its answers still say how able the learner is and how hard the item.
   */
  private async keep(
    session: { id: string; jump_unit_id: string | null },
    userId: string,
    answered: ReadonlyArray<Omit<GradedAnswer, 'rating'>>,
  ): Promise<ReadonlySet<string>> {
    const ratings = await exercisesForRating(this.pool, answered.map((a) => a.exerciseId));
    return keepAnswers(
      this.pool,
      this.reviews,
      { kind: 'practice', sessionId: session.id, userId, schedules: session.jump_unit_id === null },
      answered.map((a) => ({ ...a, rating: ratings.get(a.exerciseId) ?? null })),
    );
  }

  /** How an exercise was first answered in this session, or null. */
  private async firstAnswer(sessionId: string, exerciseId: string): Promise<{ verdict: Verdict; accepted: boolean } | null> {
    const res = await this.pool.query<{ verdict: Verdict; accepted: boolean }>(
      `SELECT verdict, accepted FROM practice_answers WHERE session_id = $1 AND exercise_id = $2`,
      [sessionId, exerciseId],
    );
    return res.rows[0] ?? null;
  }

  /** Grades and records one answer the moment it is given; one sent again gets its first grading back. */
  async submitAnswer(sessionId: string, userId: string, exerciseId: string, answer: unknown): Promise<PracticeAnswerResult> {
    const { session, items } = await this.openSessionWith(sessionId, userId, [exerciseId]);
    const ex = items.get(exerciseId)!;
    const result = this.grade(session, ex, answer);
    const heard = await modelAudioAfterAnswer(this.pool, ex.type, ex.payload);
    const kept = await this.keep(session, userId, [{ exerciseId, type: ex.type, verdict: result.verdict, accepted: result.accepted, ago: 0 }]);
    const graded = kept.has(exerciseId) ? { verdict: result.verdict, accepted: result.accepted } : (await this.firstAnswer(session.id, exerciseId))!;
    return { ...graded, correction: result.correction, ...heard, duplicate: !kept.has(exerciseId) };
  }

  /** Grades and records the answers an app judged itself, sent together, as `LessonSessionService.submitAnswers`. */
  async submitAnswers(sessionId: string, userId: string, given: readonly GivenAnswer[]): Promise<{ kept: number }> {
    if (given.length === 0) return { kept: 0 };
    const { session, items } = await this.openSessionWith(sessionId, userId, [...new Set(given.map((g) => g.exerciseId))]);
    const graded = new Map<string, Omit<GradedAnswer, 'rating'>>();
    for (const { exerciseId, answer, ago } of given) {
      if (graded.has(exerciseId)) continue;
      const ex = items.get(exerciseId)!;
      const { verdict, accepted } = this.grade(session, ex, answer);
      graded.set(exerciseId, { exerciseId, type: ex.type, verdict, accepted, ago });
    }
    return { kept: (await this.keep(session, userId, [...graded.values()])).size };
  }

  /**
   * Grades a second try at an item already answered in this session and records nothing (no answer row, score, XP or
   * review), as `LessonSessionService.retry`. Only for answered items, so the correction is never seen before the
   * answer that counts.
   */
  async retry(sessionId: string, userId: string, exerciseId: string, answer: unknown): Promise<PracticeRetryResult> {
    const { session, items } = await this.openSessionWith(sessionId, userId, [exerciseId]);
    if (!(await this.firstAnswer(session.id, exerciseId))) {
      throw new AppError('EXERCISE_NOT_ANSWERED', 409, 'answer this exercise before trying it again');
    }
    const ex = items.get(exerciseId)!;
    const result = this.grade(session, ex, answer);
    const heard = await modelAudioAfterAnswer(this.pool, ex.type, ex.payload);
    return {
      verdict: result.verdict,
      accepted: result.accepted,
      correction: result.correction,
      ...heard,
    };
  }

  /**
   * Finalizes once: reduced XP, the daily goal, and the streak when enough was answered to count as learning. A
   * listening item put off and never answered is left out of the score, as in a lesson (`SKIPPABLE_TYPES`). A
   * jump-ahead test pays nothing (no XP, streak day or goal); the server decides it from every item asked, unanswered
   * ones counting as missed, and a pass opens the course further (`settleJump`). `given` is what an app that judged the
   * answers itself has not sent yet, recorded first; on a session already completed the finish that got through did it.
   */
  async complete(sessionId: string, userId: string, given: readonly GivenAnswer[] = []): Promise<PracticeResults> {
    await this.submitAnswers(sessionId, userId, given).catch((err: unknown) => {
      if (!(err instanceof AppError && err.code === 'PRACTICE_SESSION_COMPLETED')) throw err;
    });
    const session = await this.loadSession(sessionId, userId);
    const correct = session.correct_count;
    // Items put off and never answered, and listening items answered right (for the quests), in one read.
    const counts = await this.pool.query<{ n: number; listening_right: number }>(
      `SELECT (SELECT count(*)::int FROM exercises e
                WHERE e.id = ANY($1::uuid[]) AND e.type = ANY($3::text[])
                  AND NOT EXISTS (SELECT 1 FROM practice_answers a WHERE a.session_id = $2 AND a.exercise_id = e.id)) AS n,
              (SELECT count(*)::int FROM practice_answers a JOIN exercises e ON e.id = a.exercise_id
                WHERE a.session_id = $2 AND a.accepted AND e.type = 'listening') AS listening_right`,
      [session.item_ids, session.id, SKIPPABLE_TYPES],
    );
    const total = Math.max(0, session.total_count - counts.rows[0]!.n);
    const accuracy = total > 0 ? correct / total : 0;
    // The misses with their right answers in asked order, so a review ends like a lesson: with what to fix.
    const missed = await this.pool.query<{ exercise_id: string; verdict: Verdict; type: ExerciseType; payload: unknown; dialect: string | null }>(
      `SELECT a.exercise_id, a.verdict, e.type, e.payload,
              (SELECT c.dialect FROM lessons l JOIN skills s ON s.id = l.skill_id JOIN units u ON u.id = s.unit_id
                 JOIN courses c ON c.id = u.course_id WHERE l.id = e.lesson_id) AS dialect
       FROM practice_answers a JOIN exercises e ON e.id = a.exercise_id
       WHERE a.session_id = $1 AND NOT a.accepted
       ORDER BY array_position($2::uuid[], a.exercise_id)`,
      [session.id, session.item_ids],
    );
    const mistakes = missed.rows.map((m) => ({
      exerciseId: m.exercise_id,
      verdict: m.verdict,
      ...revealExerciseIn(sessionLang(session.lesson_lang), m.type, m.payload, m.dialect),
    }));

    const tzRes = await this.pool.query<{ timezone: string }>(`SELECT timezone FROM users WHERE id = $1`, [userId]);
    const timeZone = tzRes.rows[0]?.timezone ?? 'UTC';
    const jumpTo =
      session.jump_unit_id !== null && session.jump_course_id !== null && session.jump_position !== null
        ? { courseId: session.jump_course_id, unitId: session.jump_unit_id, position: session.jump_position }
        : null;

    let xpAwarded = 0;
    let streak: StreakSummary | null = null;
    let claimedNow = false;
    let learnedNow = false;
    // the learner's circles still short of the week's goal, as counting the session found them
    let circles: string[] = [];
    let passedNow: boolean | null = null;
    let quests: QuestStep[] = [];
    let garden: GardenLesson | null = null;
    if (!session.completed_at) {
      const client = await this.pool.connect();
      try {
        await client.query('BEGIN');
        const claimed = await client.query<{ correct_count: number }>(
          `UPDATE practice_sessions SET completed_at = now()
           WHERE id = $1 AND completed_at IS NULL RETURNING correct_count`,
          [session.id],
        );
        claimedNow = (claimed.rowCount ?? 0) > 0;
        if (claimedNow && jumpTo) {
          // decided on the count as it stood when the session closed
          passedNow = jumpPassed(claimed.rows[0]!.correct_count, session.total_count);
          await settleJump(client, userId, { sessionId: session.id, ...jumpTo }, passedNow);
        } else if (claimedNow) {
          // Learning only when the items were worked through today (countsAsLearning, answeredTodaySql), out of every item.
          // XP is paid only then, since a review can be started on a single item at will.
          const tz = safeTimeZone(timeZone);
          const answered = await client.query<{ n: number }>(answeredTodaySql('practice_answers'), [
            session.id,
            tz,
            localDate(new Date(), tz),
          ]);
          const learning = countsAsLearning(answered.rows[0]!.n, session.total_count);
          if (learning) {
            const amount = Math.max(1, Math.round(lessonCompletionXp(accuracy, false) * PRACTICE_XP_FACTOR));
            xpAwarded = await this.xp.award({ userId, source: PRACTICE_XP_SOURCE, amount, refId: session.id }, client);
            await client.query(`UPDATE practice_sessions SET xp_awarded = $2 WHERE id = $1`, [session.id, xpAwarded]);
            streak = await this.streaks.recordActivity(userId, timeZone, new Date(), client);
          }
          const goal = await this.goals.evaluate(client, userId, timeZone);
          // Today's quests, the XP one by the day's XP as the goal just counted it; practice moves no lesson quest.
          if (learning) {
            const listeningRight = counts.rows[0]!.listening_right;
            quests = await moveQuests(client, userId, tz, { lesson: false, accuracy, perfect: false, listeningRight, xpToday: goal.earnedXp });
            // practice is learning too: it counts the garden's day as a lesson does, and the week of the learner's circles
            garden = await gardenLearned(client, new WalletService(this.pool), userId, session.id);
            circles = await countLearningWeek(client, userId, tz);
            await noteLearningDays(client, userId, streak!.daysLearned);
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
    if (streak === null) streak = await this.streaks.get(userId, timeZone);
    if (this.together && learnedNow) await this.together.afterLearning(userId, circles).catch(() => undefined);
    // best-effort, after the commit, idempotent (streak-30)
    if (this.milestones && claimedNow && !jumpTo) {
      await this.milestones.recordStreak(userId, streak.current).catch(() => undefined);
    }
    // the days lately learned for the week row, and the quests this session moved
    const shown = {
      streak: { ...streak, ...(await this.streaks.recent(userId, timeZone)) },
      ...(quests.length > 0 ? { quests } : {}),
      ...(garden && saysOfGarden(garden) ? { garden } : {}),
    };

    if (!jumpTo) return { correct, total, accuracy, mistakes, xpAwarded, ...shown };
    // every item asked counts here, put off or not: a test is passed by answering it
    const jump: JumpOutcome = {
      unitId: jumpTo.unitId,
      passed: passedNow ?? jumpPassed(correct, session.total_count),
      correct,
      total: session.total_count,
      mistakesAllowed: jumpMistakesAllowed(session.total_count),
    };
    return { correct, total, accuracy, mistakes, xpAwarded, ...shown, jump };
  }
}

/** The oldest answer a mistake is still read from. */
function mistakesSince(now: Date): Date {
  return new Date(now.getTime() - MISTAKE_DAYS * 24 * 60 * 60 * 1000);
}

export { PRACTICE_TARGET, PRACTICE_MIN };
