import { useCallback, useEffect, useId, useLayoutEffect, useReducer, useRef, useState } from 'react';
// A Soranî lesson's letters in a face made for Arabic script, fetched only when used.
import { Link, useNavigate } from 'react-router-dom';
import {
  NO_LESSON_MOMENTS,
  RUN_SHOWN_FROM,
  answerMarkedInPlace,
  costsHeart,
  currentExercise,
  initPlayer,
  isReask,
  isSoraniDialect,
  lessonMoments,
  nextLaunch,
  nextRun,
  pairKey,
  praiseFor,
  progress,
  reactionDelayMs,
  reduce,
  runMilestone,
  verdictMoment,
  verdictVoice,
  type DeliveredExercise,
  type ExerciseAsk,
  type Hearts,
  type LessonLang,
  type ExerciseType,
  type Feedback,
  type LeagueView,
  type LessonMoments,
  type LessonStanding,
  type PlayableSession,
  type PutAwayType,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import type { CharacterReaction } from '../characters/SpeakingCharacter';
import { hushReactions, sayReactionLater } from '../characters/reactions';
import { Button } from '../components/Button';
import { BookIcon, CloseIcon } from '../components/icons';
import { Modal } from '../components/Modal';
import { ErrorState, Loading } from '../components/states';
import { describeError } from '../lib/api';
import { forgetAnswers } from '../lib/apiMemory';
import { prefersReducedMotion } from '../lib/motion';
import { play as playSound, stop } from '../lib/sound';
import { haptic } from '../lib/haptics';
import { autoplayOn, playLessonSound } from '../lib/sounds';
import type { ApiClient } from '../lib/api';
import { useT } from '../i18n/I18nProvider';
import { useCelebrationHold } from '../ranks/Celebration';
import { ActionBar, BarRow } from './ActionBar';
import { Conversation } from './Conversation';
import { MatchPairs, MultipleChoice, Listening, TypedExercise, type ExerciseProps } from './Exercises';
import { FeedbackPanel, announce, type RunMark } from './FeedbackPanel';
import { GrammarNote } from './GrammarNote';
import { HeartsInfo, HeartsMeter, OutOfHearts, useHeartsLabel } from './Hearts';
import { kurdishText } from './map';
import { pictureName } from './Pictures';
import { Results, type NextLesson } from './Results';
import { RunLabel, RunMoment } from './Run';
import { Speaking } from './Speaking';
import { TipsBulb } from './TipsBulb';
import { exerciseClips, feedbackClip } from './Voice';
import type { AnswerResult, CourseMap, LessonSessionView, RetryResult, SessionResults } from './types';

/** Where a session's answers go; a lesson and a review differ only here. */
export interface SessionPaths {
  answers: (sessionId: string) => string;
  /** A second try at a miss: graded, never recorded. */
  retry: (sessionId: string) => string;
  complete: (sessionId: string) => string;
  /** A lesson with hearts: a potion drunk, and the lesson started again with all of them. */
  potion?: (sessionId: string) => string;
  restart?: (sessionId: string) => string;
}

export const LESSON_PATHS: SessionPaths = {
  answers: (id) => `/sessions/${id}/answers`,
  retry: (id) => `/sessions/${id}/retry`,
  complete: (id) => `/sessions/${id}/complete`,
  potion: (id) => `/sessions/${id}/potion`,
  restart: (id) => `/sessions/${id}/restart`,
};

export const PRACTICE_PATHS: SessionPaths = {
  answers: (id) => `/practice/sessions/${id}/answers`,
  retry: (id) => `/practice/sessions/${id}/retry`,
  complete: (id) => `/practice/sessions/${id}/complete`,
};

/*
 * The server keeps every answer and a lesson resumes from it, but not the second tries, which count for nothing. Which
 * were asked is kept for the tab (the shared player's `ResumeMemory`), so a reload does not ask one again; losing it
 * costs one extra question, never an answer.
 */
const reaskedKey = (sessionId: string): string => `hevalo:reasked:${sessionId}`;

function readReasked(sessionId: string): string[] {
  try {
    const raw = sessionStorage.getItem(reaskedKey(sessionId));
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeReasked(sessionId: string, ids: string[] | null): void {
  try {
    if (ids === null || ids.length === 0) sessionStorage.removeItem(reaskedKey(sessionId));
    else sessionStorage.setItem(reaskedKey(sessionId), JSON.stringify(ids));
  } catch {
    // Storage blocked: a reload may ask a second try again, which is harmless.
  }
}

/* "Every answer is saved as you give it" shows once per device, under the first exercise; the ✕ says it every time. */
const SAVED_NOTE_KEY = 'hevalo_saved_note_seen';

function savedNoteDue(): boolean {
  try {
    if (localStorage.getItem(SAVED_NOTE_KEY)) return false;
    localStorage.setItem(SAVED_NOTE_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

/** How long "No more listening in this lesson" stays, with its Undo. */
const PUT_AWAY_MS = 5000;

/** Whether a key belongs elsewhere: typed into a field, pressed on a control, or inside a dialog (the Tips) over the lesson. */
function ownedElsewhere(target: EventTarget | null): boolean {
  return !!(target as HTMLElement | null)?.closest?.('button, a, input, textarea, select, [contenteditable], [role="dialog"]');
}

function ExerciseView(props: ExerciseProps): React.JSX.Element | null {
  switch (props.exercise.type) {
    case 'multiple_choice':
      return <MultipleChoice {...props} />;
    case 'translate':
    case 'writing':
      return <TypedExercise {...props} />;
    case 'listening':
      return <Listening {...props} />;
    case 'speaking':
      return <Speaking {...props} />;
    case 'match_pairs':
      return <MatchPairs {...props} />;
    case 'conversation':
      return <Conversation {...props} />;
  }
}

/**
 * In the kicker's place over an item that introduces words: a small pill with a book saying the bubble's words are new.
 * Read out, unlike the kicker, since it says something the page does not.
 */
function NewWordBadge({ count }: { count: number }): React.JSX.Element {
  const t = useT();
  return (
    <p className="lesson-new">
      <BookIcon size={14} />
      {count > 1 ? t('lesson.newWords') : t('lesson.newWord')}
    </p>
  );
}

/** The verdict as the sheet says it: a picture item's answer is a picture id, named by what the picture shows. */
function verdictShown(exercise: DeliveredExercise, feedback: Feedback): Feedback {
  return exercise.ask === 'picture' && feedback.correction ? { ...feedback, correction: pictureName(feedback.correction, exercise.meaningLang) } : feedback;
}

/** Items whose right answer is Kurdish whatever their type, so the verdict marks it so. */
const KURDISH_ASKS: ReadonlySet<ExerciseAsk | undefined> = new Set<ExerciseAsk | undefined>(['reply', 'missing', 'choose-kurdish', 'to-kurdish']);

/** Items whose right answer is a meaning in the lesson language, typed or chosen. */
const MEANING_ASKS: ReadonlySet<ExerciseAsk | undefined> = new Set<ExerciseAsk | undefined>(['to-english', 'meaning']);

/**
 * The lesson's bar: it slides to each value with a running light (styles/motion.css) and warms to gold during a run,
 * back to the lesson's red on a miss. The run is named over it (`RunLabel`).
 */
function ProgressBar({ value, label, run }: { value: number; label: string; run: number }): React.JSX.Element {
  const pct = Math.round(value * 100);
  return (
    <div className="lesson-progress-wrap">
      <RunLabel key={run} run={run} />
      <div
        className={`lesson-progress${run >= RUN_SHOWN_FROM ? ' is-run' : ''}`}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <span style={{ '--p': Math.max(0, Math.min(1, value)) } as React.CSSProperties}>
          {pct > 0 && <span key={pct} className="lesson-progress-sheen" />}
        </span>
      </div>
    </div>
  );
}

/**
 * Felt (lib/haptics.ts) and heard (lib/sounds.ts) as the verdict arrives: a right answer's chime climbs with the run
 * (`step`), a miss is two soft low notes. A spoken answer is the learner's own rating, not a grade, so it gets neither.
 */
function feelAnswer(type: ExerciseType | undefined, accepted: boolean, step: number): void {
  if (type === 'speaking') return;
  haptic(accepted ? 'correct' : 'wrong');
  if (accepted) playLessonSound('correct', step);
  else playLessonSound('wrong');
}

/**
 * `/me`, `/me/daily-goal` and `/me/league` together, for `lessonMoments`. The league counts only while the learner races
 * in one: not in personal mode, before joining or after opting out. A guest has no league, so it is not asked.
 */
async function readStanding(client: ApiClient, guest: boolean): Promise<LessonStanding | null> {
  const [me, goal, league] = await Promise.all([
    client.get<{ user: { level?: { level?: number; progress?: number }; streak?: { current: number; lastActiveOn?: string | null } } }>('/me'),
    client.get<{ completed?: boolean; earnedXp?: number; goal?: number; effectiveGoal?: number }>('/me/daily-goal'),
    guest ? null : client.get<Partial<LeagueView>>('/me/league'),
  ]);
  if (!me.ok) return null;
  const user = me.data.user;
  const g = goal.ok ? goal.data : null;
  const target = g?.effectiveGoal || g?.goal;
  const l = league?.ok ? league.data : null;
  const racing = l?.mode === 'league' && l.joined === true && l.optedOut !== true && typeof l.rank === 'number' && !!l.tier;
  return {
    level: typeof user.level?.level === 'number' ? user.level.level : null,
    streak: user.streak ? { current: user.streak.current, lastActiveOn: user.streak.lastActiveOn ?? null } : null,
    goalCompleted: typeof g?.completed === 'boolean' ? g.completed : null,
    goal: typeof g?.earnedXp === 'number' && typeof target === 'number' && target > 0 ? { earned: g.earnedXp, target } : null,
    league: racing ? { rank: l.rank!, weeklyXp: l.weeklyXp ?? 0, tier: l.tier! } : null,
    levelProgress: typeof user.level?.progress === 'number' ? user.level.progress : null,
  };
}

interface Problem {
  message: string;
  /** Tries the same thing again, when that could work. */
  retry: (() => void) | null;
}

/** What the verdict sheet shows beside the verdict, decided as the answer is graded. */
interface Extras {
  run: RunMark | null;
  hevalo: CharacterReaction | null;
  praise: string | null;
}

/**
 * The lesson player for lessons and reviews: one server-graded exercise at a time, a verdict after each, results at the
 * end. The shared player (@kurda/shared lesson-player.ts), as on the phone, picks what comes next: a miss is asked once
 * more a few items later through `/retry`, which records nothing. A lesson started with hearts (Hearts.tsx) loses one
 * for each first miss and, with none left, waits on a potion or a fresh start; a review has none.
 *
 * Check and Continue share the action bar (ActionBar.tsx), so Enter, Enter plays a lesson from the keyboard; Escape
 * leaves like the ✕ and Space replays the recording. Every answer is saved as given, so a lesson reopened within its
 * session (SESSION_TTL_HOURS on the server) resumes at the first unanswered exercise.
 */
export function SessionPlayer({
  session,
  kind,
  paths,
  title,
  dialect,
  grammarMd,
  grammarLang,
  courseId = null,
  lessonId,
  exitTo,
  exitLabel,
  onPractise,
  onRestart,
  potions: potionsAtStart,
  startedAgain = false,
  onStartedAgain,
  renderResults,
  onFinished,
}: {
  session: PlayableSession;
  kind: 'lesson' | 'practice';
  paths: SessionPaths;
  /** The lesson's name, when the page knows it. */
  title?: string;
  /** The lesson's course, for the next lesson the results offer. */
  courseId?: string | null;
  /** The lesson being played, so it is never offered as the next one. */
  lessonId?: string;
  /** The course's variety of Kurdish; a practice item says its own. */
  dialect?: string | null;
  /** The skill's grammar note, opened from "Tips". */
  grammarMd?: string | null;
  /** The language the note explains in, the lesson language; absent from an older server. */
  grammarLang?: LessonLang;
  exitTo: string;
  exitLabel: string;
  onPractise: (exerciseIds: string[]) => void;
  /** Opens the lesson afresh when the server has closed this session. */
  onRestart?: () => void;
  /** The learner's potions as the session came, beside a lesson with hearts. */
  potions?: number;
  /** This session is a lesson started again: its hearts fill as it opens. */
  startedAgain?: boolean;
  /** Takes over a lesson started again from the out-of-hearts panel, a new session with all its hearts. */
  onStartedAgain?: (view: LessonSessionView) => void;
  /** The end of a session that is not a lesson or a review (a jump-ahead test), in place of the usual results. */
  renderResults?: (results: SessionResults) => React.ReactNode;
  /** Where the results go on to, in place of their own ways on (learn/Results.tsx `onFinished`). */
  onFinished?: () => void;
}): React.JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  const { client, user } = useAuth();
  const guest = user?.guest === true;
  const sessionId = session.sessionId;
  const formId = `lesson-answer-${useId().replace(/[^A-Za-z0-9]/g, '')}`;
  const [state, dispatch] = useReducer(reduce, session, (s) => initPlayer(s, { reasked: readReasked(s.sessionId) }));
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [closed, setClosed] = useState(false);
  const [results, setResults] = useState<SessionResults | null>(null);
  // A badge waits for the results rather than covering a question; the results' own moments then hold it as they play.
  useCelebrationHold(results === null && !closed);
  // How long this sitting took, for the results.
  const [startedAt] = useState(Date.now);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [completeTry, setCompleteTry] = useState(0);
  const [tips, setTips] = useState(false);
  const [heartsInfo, setHeartsInfo] = useState(false);
  const [savedNote] = useState(savedNoteDue);
  // The learner's potions, for a lesson with hearts: as the session came, or asked for when it came without.
  const [potions, setPotions] = useState<number | null>(potionsAtStart ?? null);
  const withHearts = state.hearts !== null;
  useEffect(() => {
    if (!withHearts || potionsAtStart !== undefined) return;
    let live = true;
    void client.get<{ potions: number }>('/me/potions').then((res) => {
      if (live && res.ok) setPotions(res.data.potions);
    });
    return () => {
      live = false;
    };
  }, [withHearts, potionsAtStart, client]);
  // The exercises answered right the first time, for the out-of-hearts panel: from a resumed session, then as answered.
  const [rightFirst, setRightFirst] = useState<ReadonlySet<string>>(
    () => new Set(Object.entries(session.answered ?? {}).flatMap(([id, a]) => (a.accepted ? [id] : []))),
  );
  // The first misses that cost a heart (or would, in a session without hearts), resumed then as answered: they pick the
  // verdict's light word in turn, and the results count every heart they took, those a potion gave back included.
  const [missedFirst, setMissedFirst] = useState<ReadonlySet<string>>(() => {
    const byId = new Map(session.exercises.map((e) => [e.id, e]));
    return new Set(
      Object.entries(session.answered ?? {}).flatMap(([id, a]) => {
        const item = byId.get(id);
        return item && costsHeart(item.type, a.accepted, item.review) ? [id] : [];
      }),
    );
  });
  const heartsLabel = useHeartsLabel();
  // Which step's exercise has an answer ready to check (-1: none).
  const [readyStep, setReadyStep] = useState(-1);
  const stepNow = useRef(state.index);
  stepNow.current = state.index;
  const onReady = useCallback((ready: boolean) => setReadyStep(ready ? stepNow.current : -1), []);
  // Right answers in a row: the chime climbs, the bar warms, and a milestone is named.
  const [run, setRun] = useState(0);
  const runNow = useRef(0);
  const graded = useRef(0);
  const lastPraise = useRef<string | null>(null);
  const [extras, setExtras] = useState<Extras>({ run: null, hevalo: null, praise: null });
  // A milestone named across the screen after its Continue, before the next exercise.
  const [moment, setMoment] = useState<number | null>(null);
  // "No more listening in this lesson", briefly, with Undo.
  const [awayNote, setAwayNote] = useState<PutAwayType | null>(null);
  // Listening put off: the characters' reaction lines stay quiet too, as they do through a Soranî lesson.
  const [unheard, setUnheard] = useState(false);
  const hushed = unheard || isSoraniDialect(dialect);
  useEffect(() => hushReactions(hushed), [hushed]);
  useEffect(() => () => hushReactions(false), []);
  // A verdict's reaction line waiting for its moment, called off when the learner goes on first.
  const reacting = useRef<() => void>(() => undefined);
  useEffect(() => () => reacting.current(), []);
  // What a finished lesson is compared with: level, streak and today's goal as the lesson opened.
  const before = useRef<LessonStanding | null>(null);
  const [moments, setMoments] = useState<LessonMoments>(NO_LESSON_MOMENTS);
  // The course's next lesson, read from its map once this one is finished.
  const [nextLesson, setNextLesson] = useState<NextLesson | null>(null);
  useEffect(() => {
    let live = true;
    void readStanding(client, guest).then((standing) => {
      if (live) before.current = standing;
    });
    return () => {
      live = false;
    };
  }, [client, guest]);

  const ex: DeliveredExercise | null = currentExercise(state);
  const reask = isReask(state);
  const exDialect = ex?.dialect ?? dialect;
  // No hearts left: the player waits ('out'), or the server said so of a lesson this tab thought had some.
  const outOfHearts = !!state.hearts && state.hearts.left === 0 && state.status !== 'feedback' && !results && !closed;
  const answering = state.status === 'answering' && !!ex && !closed && !outOfHearts;
  const ready = answering && readyStep === state.index;

  useEffect(() => writeReasked(sessionId, state.reasked), [sessionId, state.reasked]);
  // Each exercise opens at its top at once; the site scrolls smoothly, and gliding on every Continue is unwanted movement.
  useLayoutEffect(() => {
    if (window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' });
  }, [state.index]);
  // Leaving mid-sentence stops the sentence.
  useEffect(() => () => stop(), []);

  const submit = useCallback(
    async (answer: unknown, given?: string): Promise<void> => {
      // One answer at a time: Check and Enter can both arrive before "Checking…" is drawn.
      if (!ex || state.status !== 'answering' || sending.current) return;
      sending.current = true;
      setBusy(true);
      setProblem(null);
      const body = { exerciseId: ex.id, answer };
      const res = reask
        ? await client.post<RetryResult>(paths.retry(sessionId), body)
        : await client.post<AnswerResult>(paths.answers(sessionId), body);
      sending.current = false;
      setBusy(false);
      if (res.ok) {
        const { accepted, verdict } = res.data;
        const spoken = ex.type === 'speaking';
        const was = runNow.current;
        const now = nextRun(was, { accepted, exerciseType: ex.type });
        runNow.current = now;
        feelAnswer(ex.type, accepted, was);
        const milestone = now > was ? runMilestone(now) : null;
        // Hevalo stands in only where nobody already says the item, and only now and then.
        const onStage = exerciseClips(ex).length > 0 || feedbackClip(ex, res.data) !== null;
        const first = graded.current === 0;
        graded.current += 1;
        const hevalo: CharacterReaction | null = onStage
          ? null
          : !accepted
            ? 'hmm'
            : first || milestone !== null
              ? 'cheer'
              : null;
        const praise =
          accepted && verdict === 'correct' && !spoken ? praiseFor(exDialect, { index: state.index, run: was, previous: lastPraise.current }) : null;
        if (praise) lastPraise.current = praise;
        setRun(now);
        setExtras({ run: accepted && !spoken ? { count: now, milestone: milestone !== null } : null, hevalo, praise });
        // A line from whoever stands beside the verdict, or from Hevalo where nobody does (shared reactions.ts).
        const said = verdictMoment({ accepted, spoken, run: now, before: was });
        const model = feedbackClip(ex, res.data);
        const stage = exerciseClips(ex).map((c) => c.voice.speaker);
        const alone = stage.length > 0 && stage.every((who) => who === stage[0]) ? stage[0]! : null;
        const by = verdictVoice({ shown: hevalo ? 'hevalo' : (model?.voice.speaker ?? alone), staged: stage.length > 0 });
        // The answer's own recording, when it plays by itself, is heard first.
        const modelDue = !!res.data.modelAudioUrl && !spoken && autoplayOn();
        reacting.current();
        if (said && by && !isSoraniDialect(exDialect)) {
          reacting.current = sayReactionLater(reactionDelayMs('verdict', prefersReducedMotion()), { moment: said, ...by }, modelDue);
        }
        if (!reask && accepted) setRightFirst((ids) => (ids.has(ex.id) ? ids : new Set(ids).add(ex.id)));
        if (!reask && costsHeart(ex.type, accepted, ex.review)) setMissedFirst((ids) => (ids.has(ex.id) ? ids : new Set(ids).add(ex.id)));
        dispatch({ type: 'ANSWERED', result: res.data, given });
        return;
      }
      // Out of hearts by the server's count (another tab spent the last one): the lesson waits here as well.
      if (res.error.code === 'OUT_OF_HEARTS' && state.hearts) {
        dispatch({ type: 'REFILL', hearts: { ...state.hearts, left: 0 } });
        return;
      }
      // A second try the server will not grade counts for nothing anyway: let it go.
      if (reask && res.error.kind === 'client') {
        dispatch({ type: 'SKIP' });
        return;
      }
      if (res.error.code === 'SESSION_EXPIRED' || res.error.code === 'SESSION_COMPLETED' || res.error.code === 'PRACTICE_SESSION_COMPLETED') {
        setClosed(true);
        return;
      }
      setProblem({
        message: describeError(res.error, t),
        // Answers are recorded once per exercise, so resending is safe.
        retry: res.error.kind === 'client' ? null : () => void submit(answer, given),
      });
    },
    [ex, state.status, state.index, state.hearts, reask, client, paths, sessionId, t, exDialect],
  );

  const skip = useCallback(() => {
    setProblem(null);
    dispatch({ type: 'SKIP' });
  }, []);
  // "Can't listen now": this and every later listening item, for the rest of the lesson.
  const putAway = (type: PutAwayType): void => {
    setProblem(null);
    stop();
    dispatch({ type: 'SKIP', all: type });
    setAwayNote(type);
    if (type === 'listening') setUnheard(true);
  };
  const undoPutAway = (): void => {
    dispatch({ type: 'UNSKIP' });
    if (awayNote === 'listening') setUnheard(false);
    setAwayNote(null);
  };
  useEffect(() => {
    if (!awayNote) return;
    const id = window.setTimeout(() => setAwayNote(null), PUT_AWAY_MS);
    return () => window.clearTimeout(id);
  }, [awayNote]);

  const next = useCallback(() => {
    if (moment !== null) return;
    // A recording heard after the verdict ends with it, and a reaction line not yet said is not said.
    reacting.current();
    stop();
    if (extras.run?.milestone) setMoment(extras.run.count);
    else dispatch({ type: 'CONTINUE' });
  }, [moment, extras.run]);
  const momentOver = useCallback(() => {
    setMoment(null);
    dispatch({ type: 'CONTINUE' });
  }, []);

  // Enter checks from the answer's field and from anywhere without its own Enter; links, buttons and dialogs keep theirs.
  // A chosen option or rating is the answer, so Enter on it checks too. The exercise's form knows at once whether there
  // is anything to check, and a word still being composed by an input method is not sent half-made.
  useEffect(() => {
    if (!answering) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Enter' || e.metaKey || e.ctrlKey || e.altKey || e.repeat || e.isComposing || e.defaultPrevented) return;
      const form = document.getElementById(formId);
      if (!(form instanceof HTMLFormElement)) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[role="dialog"]')) return;
      const field = !!target && form.contains(target) && target.matches('input');
      const chosen = !!target?.closest?.('[aria-pressed="true"]');
      if (!field && !chosen && ownedElsewhere(target)) return;
      e.preventDefault();
      form.requestSubmit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [answering, formId]);

  // Escape leaves like the ✕, since every answer is saved; Space replays the recording, except in a field or on a button.
  const mainAudio = state.status === 'feedback' ? (state.feedback?.modelAudioUrl ?? null) : (ex?.audioUrl ?? ex?.modelAudioUrl ?? null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented || tips || heartsInfo) return;
      if (e.key === 'Escape') {
        if ((e.target as HTMLElement | null)?.closest?.('[role="dialog"]')) return;
        e.preventDefault();
        navigate(exitTo);
      } else if (e.key === ' ' && mainAudio && !ownedElsewhere(e.target)) {
        e.preventDefault();
        playSound(mainAudio);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate, exitTo, mainAudio, tips, heartsInfo]);

  // The verdict rises over the foot of the page, so what was answered, and the right option when it was another, are kept
  // in view above it: the lowest of them is brought clear of the sheet, and the header stays where it is.
  useEffect(() => {
    if (state.status !== 'feedback') return;
    const frame = requestAnimationFrame(() => {
      const answered = document.querySelectorAll<HTMLElement>(
        '.tile.is-chosen, .lesson-options .tile.is-right, .lesson-pictures .tile.is-right, .lesson-chips .tile.is-right, .lesson-input, .lesson-answer-line, .lesson-match, .lesson-rate',
      );
      let lowest: HTMLElement | null = null;
      for (const el of answered) if (!lowest || el.getBoundingClientRect().bottom > lowest.getBoundingClientRect().bottom) lowest = el;
      lowest?.scrollIntoView?.({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [state.status]);

  // The end: finish the session on the server and show what it says; a lesson out of hearts waits for them first.
  const completing = useRef(false);
  useEffect(() => {
    if (state.status !== 'finished' || results || completing.current || outOfHearts) return;
    completing.current = true;
    void client.post<SessionResults>(paths.complete(sessionId)).then((res) => {
      completing.current = false;
      if (res.ok) {
        // Path, streak, goal, review count and league have all moved, so remembered answers are dropped.
        forgetAnswers();
        // A perfect lesson is known from the results alone; the rest waits for the new standing.
        const outcome = { kind, accuracy: res.data.accuracy, skipped: state.skipped.length };
        setResults(res.data);
        setElapsedMs(Date.now() - startedAt);
        setMoments(lessonMoments(null, null, null, outcome));
        setProblem(null);
        writeReasked(sessionId, null);
        // What else it did: a goal met, the streak kept, a new level, the league.
        const streakNow = { current: res.data.streak.current, lastActiveOn: res.data.streak.lastActiveOn ?? null };
        void readStanding(client, guest).then((after) => setMoments(lessonMoments(before.current, after, streakNow, outcome)));
        // What comes next: the course map as it is now, this lesson counted.
        if (kind === 'lesson' && courseId) {
          void client.get<CourseMap>(`/courses/${encodeURIComponent(courseId)}/map`).then((map) => {
            if (map.ok) setNextLesson(nextLaunch(map.data, lessonId ?? null));
          });
        }
      } else if (res.error.code === 'OUT_OF_HEARTS' && state.hearts) {
        dispatch({ type: 'REFILL', hearts: { ...state.hearts, left: 0 } });
      } else {
        setProblem({ message: describeError(res.error, t), retry: () => setCompleteTry((n) => n + 1) });
      }
    });
  }, [state.status, state.skipped.length, state.hearts, outOfHearts, results, client, paths, sessionId, t, completeTry, kind, courseId, lessonId, startedAt, guest]);

  const feedback: Feedback | null = state.status === 'feedback' ? state.feedback : null;
  // The answer just given cost the lesson's last heart: the verdict says so, calmly.
  const lastHeart = !!feedback?.heartLost && state.hearts?.left === 0;
  // Which of the session's costly first misses this verdict is, for its light word; 0 when it is none.
  const misses = feedback && ex && !feedback.reask && costsHeart(ex.type, feedback.accepted, ex.review) ? missedFirst.size : 0;
  const shownFeedback = feedback && ex ? verdictShown(ex, feedback) : feedback;
  const heading = title ?? (kind === 'lesson' ? t('lesson.title') : t('review.title'));
  const tone = feedback ? (!feedback.accepted ? 'notyet' : feedback.verdict === 'correct' ? 'right' : 'almost') : null;
  const putOffKind: PutAwayType | null = ex?.type === 'speaking' ? 'speaking' : ex?.type === 'listening' && ex.audioUrl ? 'listening' : null;
  // Pairs answered as made: the last one answers, so there is no Check.
  const liveMatch = ex?.type === 'match_pairs' && pairKey(ex.lefts ?? [], ex.rights ?? [], ex.pairOf) !== null;
  const { lang } = kurdishText(exDialect);

  // The end: the results take the screen and the lesson's header goes.
  if (results && state.status === 'finished' && !closed) {
    if (renderResults) return <div className="lesson is-done">{renderResults(results)}</div>;
    return (
      <div className="lesson is-done">
        <Results
          title={heading}
          // The name the map showed, if the page was given it; a lesson opened by address has none.
          lessonName={kind === 'lesson' ? title : null}
          results={results}
          heartsLost={state.hearts ? missedFirst.size : undefined}
          exercises={state.exercises}
          skipped={state.skipped.length}
          kind={kind}
          dialect={dialect}
          moments={moments}
          next={nextLesson}
          elapsedMs={elapsedMs}
          exitTo={exitTo}
          exitLabel={exitLabel}
          onNext={(lesson) =>
            navigate(`/app/learn/lesson/${encodeURIComponent(lesson.lessonId)}${courseId ? `?course=${encodeURIComponent(courseId)}` : ''}`, {
              // And from there back to where this one would have gone.
              state: { title: lesson.title, from: exitTo },
            })
          }
          onPractise={onPractise}
          onFinished={onFinished}
        />
      </div>
    );
  }

  return (
    <div className="lesson">
      <div className="lesson-body">
        <h1 className="sr-only">{heading}</h1>
        <header className="lesson-top">
          <Link to={exitTo} className="lesson-leave" aria-label={t('lesson.leave')}>
            <CloseIcon size={20} />
          </Link>
          <ProgressBar value={progress(state)} label={t('lesson.progress')} run={run} />
          {state.hearts && <HeartsMeter hearts={state.hearts} fillOnMount={startedAgain} onOpen={() => setHeartsInfo(true)} />}
          {/* a lit glass bulb beside the glass hearts, as on the phone: the word took room the bar needs on a narrow screen */}
          {grammarMd && (
            <button type="button" className="lesson-tips-btn" onClick={() => setTips(true)} aria-label={t('lesson.tips')} title={t('lesson.tips')}>
              <TipsBulb />
            </button>
          )}
        </header>

        {/* Announced once per answer; the region is always present so the change is heard. */}
        <p className="sr-only" aria-live="polite">
          {shownFeedback ? announce(shownFeedback, t) : ''}
          {feedback && extras.praise && <span lang={lang}> {extras.praise}</span>}
          {feedback?.heartLost && state.hearts && ` ${lastHeart ? t('lesson.hearts.last') : heartsLabel(state.hearts)}`}
        </p>

        {closed ? (
          <ErrorState
            title={t('lesson.closed.title')}
            // A lesson's session lapses after a day (SESSION_TTL_HOURS); a review's closes only when finished.
            message={kind === 'lesson' ? t('lesson.closed.body') : t('review.closed.body')}
            onRetry={onRestart}
          />
        ) : outOfHearts && state.hearts && paths.potion && paths.restart ? (
          <OutOfHearts
            hearts={state.hearts}
            potions={potions}
            rightFirst={rightFirst.size}
            potionPath={paths.potion(sessionId)}
            restartPath={paths.restart(sessionId)}
            exitTo={exitTo}
            onPotions={setPotions}
            // With hearts back the lesson goes on, or is finished if its last answer spent the last one.
            onRefill={(hearts: Hearts) => dispatch({ type: 'REFILL', hearts })}
            onStartedAgain={(view) => {
              writeReasked(sessionId, null);
              if (onStartedAgain) onStartedAgain(view);
              else onRestart?.();
            }}
            onClosed={() => setClosed(true)}
          />
        ) : state.status !== 'finished' && ex ? (
          // Keyed by the turn, so each exercise rises into place as it comes (styles/motion.css).
          <div className="lesson-stage" key={`stage-${state.index}`}>
            {reask ? (
              <p className="lesson-badge">{t('lesson.secondTry')}</p>
            ) : ex.review ? (
              <p className="lesson-badge">{t('lesson.reviewItem')}</p>
            ) : (
              ex.hard && <p className="lesson-badge">{t('lesson.hardOne')}</p>
            )}
            {/* The lesson's name in small capitals over each question (the h1 says it to screen readers), or a new-words badge. */}
            {ex.newWords?.length && !reask ? (
              <NewWordBadge count={ex.newWords.length} />
            ) : (
              <p className="lesson-kicker" aria-hidden="true">
                {heading}
              </p>
            )}
            <ExerciseView
              // Each turn starts afresh, a second try too.
              key={`exercise-${state.index}`}
              exercise={ex}
              dialect={exDialect}
              locked={state.status === 'feedback'}
              busy={busy}
              feedback={feedback}
              formId={formId}
              onReady={onReady}
              onAnswer={(answer, given) => void submit(answer, given)}
              onSkip={skip}
            />
            {problem && (
              <div className="msg msg-error lesson-problem" role="alert">
                <span>{problem.message}</span>
                {problem.retry && (
                  <Button variant="secondary" size="sm" onClick={problem.retry}>
                    {t('common.retry')}
                  </Button>
                )}
              </div>
            )}
            {savedNote && state.index === 0 && <p className="lesson-saved">{t('lesson.savedAsYouGo')}</p>}
          </div>
        ) : problem ? (
          <ErrorState message={problem.message} onRetry={problem.retry ?? undefined} />
        ) : (
          <Loading label={t('lesson.tallying')} />
        )}
      </div>

      {shownFeedback && ex && !closed ? (
        <ActionBar tone={tone}>
          <FeedbackPanel
            key={`feedback-${state.index}`}
            feedback={shownFeedback}
            answerInPlace={answerMarkedInPlace(ex, shownFeedback)}
            kurdishAnswer={KURDISH_ASKS.has(ex.ask)}
            dialect={exDialect}
            meaningAnswer={MEANING_ASKS.has(ex.ask) ? (ex.meaningLang ?? 'en') : null}
            speaker={feedbackClip(ex, shownFeedback)}
            hevalo={extras.hevalo}
            praise={extras.praise}
            run={extras.run}
            lastHeart={lastHeart}
            misses={misses}
            hardWon={!!ex.hard && shownFeedback.accepted && !reask}
            onWhy={grammarMd ? () => setTips(true) : null}
            onContinue={next}
          />
        </ActionBar>
      ) : answering && !(liveMatch && !awayNote) ? (
        <ActionBar>
          <BarRow
            start={
              <>
                {/* Announced as it changes: what was put off, and how to undo it. */}
                <p className="lesson-bar-note" role="status">
                  {awayNote && (
                    <>
                      {t(awayNote === 'listening' ? 'lesson.skipAll.listening' : 'lesson.skipAll.speaking')}
                      {state.putAway && (
                        <button type="button" className="link-btn" onClick={undoPutAway}>
                          {t('common.undo')}
                        </button>
                      )}
                    </>
                  )}
                </p>
                {!awayNote && putOffKind && (
                  <button type="button" className="link-btn lesson-skip" onClick={() => putAway(putOffKind)} disabled={busy}>
                    {t(putOffKind === 'listening' ? 'lesson.listen.skip' : 'lesson.speak.skip')}
                  </button>
                )}
              </>
            }
          >
            {!liveMatch && (
              <Button type="submit" form={formId} size="lg" className="lesson-bar-go" disabled={!ready || busy}>
                {busy ? t('lesson.checking') : t('lesson.check')}
              </Button>
            )}
          </BarRow>
        </ActionBar>
      ) : null}

      {moment !== null && <RunMoment count={moment} onDone={momentOver} />}

      {state.hearts && (
        <Modal open={heartsInfo} onClose={() => setHeartsInfo(false)} label={t('lesson.hearts.title')}>
          <HeartsInfo potions={potions} />
        </Modal>
      )}

      {grammarMd && (
        <Modal open={tips} onClose={() => setTips(false)} label={t('lesson.tips')}>
          {/* The dialog is portalled outside the lesson; this tells it to use the lesson's paper. */}
          <div className="lesson-tips">
            <h2 className="grammar-title">{t('lesson.tips')}</h2>
            <GrammarNote source={grammarMd} lang={grammarLang} kurdish={grammarLang ? kurdishText(dialect) : undefined} />
          </div>
        </Modal>
      )}
    </div>
  );
}
