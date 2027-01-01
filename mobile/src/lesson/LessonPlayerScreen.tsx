import { useCallback, useEffect, useEffectEvent, useMemo, useReducer, useRef, useState, type RefObject } from 'react';
import { Animated, AppState, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { PressAtOnce, Pressable, ReachReset } from '../theme/Pressable';
import { useListening } from '../recording/audioSession';
import { fetchRecordings } from '../recording/kept';
import { SubmitAnswerContext } from './components/submitAnswer';
import { AnswerSaid } from './components/AnswerSaid';
import { LessonTip, boxOf, useLessonTip } from './components/LessonTip';
import { TipSpots } from './components/TipSpot';
import { MeltsUnderBar, PageEdge, PageSlid } from './components/UnderBar';
import {
  answerMarkedInPlace,
  costsHeart,
  feedbackKind,
  isSoraniDialect,
  nextLaunch,
  pairKey,
  praiseFor,
  practisableMistakes,
  reactionDelayMs,
  typedHint,
  verdictMoment,
  verdictVoice,
  LESSON_HEARTS,
  type LessonLang,
  type NewWord,
  type ResumeMemory,
  type SpeakerId,
  type TypedHint,
} from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useCelebrationHold } from '../badges/celebrationGate';
import { describeError, isOffline } from '../api/errors';
import { GrammarTips } from '../grammar/GrammarTips';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { Skeleton, SkeletonLines } from '../theme/Skeleton';
import { BottomSheet } from '../theme/BottomSheet';
import { SlideSwap } from '../theme/SlideSwap';
import { useBarRoom, useScreenTopInset } from '../navigation/tabBarLayout';
import { useHardwareBack } from '../navigation/hardwareBack';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useModalSlide, useReducedMotion } from '../a11y/useReducedMotion';
import { encodeAnswer } from './answers';
import { AskNoteBadge, KICKER, NewWordBadge, type AskNote } from './components/AskParts';
import { ExerciseSlide } from './components/ExerciseSlide';
import { FeedbackFooter } from './components/FeedbackFooter';
import type { WindowSpeech } from '../characters/CharacterWindow';
import { knownVoice, type CharacterReaction } from '../characters/SpeakingCharacter';
import { conversationCast } from '../characters/ConversationStage';
import { hushReactions, sayReactionLater, stopReaction } from '../characters/reactions';
import { autoplayOn } from '../feedback/autoplayPref';
import { LessonResults } from './components/LessonResults';
import { ProgressBar } from './components/ProgressBar';
import { RunLabel, RunMoment } from './components/RunCount';
import { TipsBulb } from './components/TipsBulb';
import { emptyMatch, type MatchState } from './match';
import {
  RUN_SHOWN_FROM,
  answerFeel,
  currentExercise,
  initPlayer,
  isReask,
  lastVerdict,
  missLine,
  nextRun,
  progress,
  reduce,
  runMilestone,
  type Feedback,
  type PutAwayType,
} from './player';
import { leaveWindowLesson } from '../widget/windowDay';
import { lineSpeaker, saidFromMemory } from './asks';
import { NO_MOMENTS, lessonMoments, type LessonMoments, type Standing, type StreakMark } from './moments';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { AnswerQueue } from './queue';
import type { Exercise, SelfRating, SessionResults, SessionView } from './types';
import type { ApiClient } from '../api/client';
import type { ApiError, ApiResult } from '../api/types';
import type { CourseMap } from '../coursemap/types';
import { useI18n } from '../i18n/I18nContext';
import { formatNumber } from '../i18n/format';
import type { TranslationKey } from '../i18n/translations';
import { deviceStore } from '../keyboard/deviceStore';
import { useQuietInvites } from '../play/quietInvites';
import { useDirection } from '../reports/direction';
import { Loading } from '../theme/Loading';
import { EmptyState } from '../theme/EmptyState';
import { pressedDim } from '../theme/motion';
import { PressableScale } from '../theme/MotionParts';
import { useValley } from './ValleyScope';
import { Hills } from './components/Hills';
import { lessonTitle } from './lessonTitle';
import { CARD } from './valley';
import { LessonLanguageSheet, asksForLessonLang } from './LessonLanguage';
import { isJudged, judgedTransport, withUnsent } from './judged';
import { isClosed, serverTransport, type SessionPaths, type SessionTransport } from './transport';
import { useIsOnline } from '../net/useNetworkStatus';
import { AskWhenBack } from '../net/backOnline';
import { useSaysOffline } from '../net/saysOffline';
import { useOffline } from '../offline/OfflineContext';
import { OfflineLesson } from '../offline/OfflineLesson';
import { KeyboardFollow } from '../theme/KeyboardFollow';
import { Modal } from '../theme/Modal';
import { useAnimated } from '../theme/useAnimated';
import { HeartsButton, HeartsSheet, useHeartsUntold } from '../hearts/HeartsBar';
import { OutOfHearts } from '../hearts/OutOfHearts';
import { buyPotion, readPotions } from '../hearts/potions';
import type { PotionResult } from './transport';

export type { SessionPaths } from './transport';

const LESSON_PATHS: SessionPaths = {
  answers: (id) => `/sessions/${id}/answers`,
  retry: (id) => `/sessions/${id}/retry`,
  complete: (id) => `/sessions/${id}/complete`,
  potion: (id) => `/sessions/${id}/potion`,
  restart: (id) => `/sessions/${id}/restart`,
};

/*
 * The server keeps every answer for resuming but not the second tries, which count for nothing. Which were asked is
 * kept on the phone per session (the shared player's `ResumeMemory`), as the website keeps it per tab, so a reopened
 * lesson does not ask one twice. Losing it costs one extra question, never an answer.
 */
const reaskedKey = (sessionId: string): string => `hevalo:reasked:${sessionId}`;

/** The server's word that the lesson has no hearts left, as when they ran out on another device: it waits as the player's own `out` does. */
const isOutOfHearts = (error: ApiError): boolean => error.kind === 'client' && error.code === 'OUT_OF_HEARTS';

async function readReasked(sessionId: string): Promise<string[]> {
  try {
    const raw = await deviceStore.get(reaskedKey(sessionId));
    const list: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeReasked(sessionId: string, ids: readonly string[] | null): void {
  if (ids === null || ids.length === 0) void deviceStore.remove(reaskedKey(sessionId));
  else void deviceStore.set(reaskedKey(sessionId), JSON.stringify(ids));
}

/** Where a finished lesson can go next, given by whoever opened it. */
interface LessonWaysOn {
  /** Opens another lesson in this one's place ("Next lesson"). */
  onNext?: (lessonId: string) => void;
  /** Practises these exercises now, in this one's place. */
  onPractise?: (exerciseIds: string[]) => void;
  /** Back to the lesson path. */
  onPath?: () => void;
  /** Opens the account form over the lesson, for a guest's offer to save their progress. */
  onSaveProgress?: () => void;
}

/**
 * The lesson player: loads a session and plays it through SessionPlayer, which it shares with practice. `courseId`
 * is the course it was opened from, so the results can offer the course's next lesson. An account in Kurmancî with no
 * lesson language is asked for one first, once (lesson/LessonLanguage.tsx), and the lesson loads after.
 */
export function LessonPlayerScreen(props: { lessonId: string; courseId?: string; onExit: () => void } & LessonWaysOn) {
  const { user } = useAuth();
  // A lesson is listened to: its words, chimes and characters play with the ring switch on silent.
  useListening();
  if (asksForLessonLang(user)) {
    return (
      <>
        <SessionLoading onExit={props.onExit} />
        <LessonLanguageSheet onClose={props.onExit} />
      </>
    );
  }
  return <LessonSession {...props} />;
}

function LessonSession({
  lessonId,
  courseId,
  onExit,
  ...waysOn
}: { lessonId: string; courseId?: string; onExit: () => void } & LessonWaysOn) {
  const { client } = useAuth();
  const { t } = useI18n();
  const offline = useOffline();
  // The downloaded unit holding this lesson: played from this phone while Hevalo cannot be reached (offline/).
  const kept = offline?.unitOf(lessonId) ?? null;
  // The unit it is played from, held until the lesson is left, so one begun as membership ends can be finished.
  const [onPhone, setOnPhone] = useState(() => (offline?.online === false ? kept : null));
  const [loaded, setLoaded] = useState<{ view: SessionView; memory: ResumeMemory } | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  // The lesson's name from its course map: null while loading, undefined if unavailable.
  const [title, setTitle] = useState<string | null | undefined>(courseId ? null : undefined);

  // Gone offline before the lesson arrived: the downloaded copy, rather than a wait for a server out of reach.
  if (!onPhone && !loaded && kept && offline?.online === false) setOnPhone(kept);

  useEffect(() => {
    if (!courseId || onPhone) {
      setTitle(undefined);
      return;
    }
    let active = true;
    setTitle(null);
    void client.get<CourseMap>(`/courses/${encodeURIComponent(courseId)}/map`).then((res) => {
      if (active) setTitle((res.ok ? lessonTitle(res.data, lessonId) : null) ?? undefined);
    });
    return () => {
      active = false;
    };
  }, [client, courseId, lessonId, onPhone]);

  const canKeep = offline?.supported === true;
  // Read as things are when the load fails (a download may have finished meanwhile), without asking again.
  const loadFailed = useEffectEvent((error: ApiError) => {
    if (error.kind === 'network' && kept) setOnPhone(kept);
    else setLoadError(error);
  });
  useEffect(() => {
    if (onPhone) return;
    let active = true;
    setLoadError(null);
    // A lesson is played with hearts; practice, reviews and jump tests load elsewhere and have none.
    void client.get<SessionView>(`/lessons/${encodeURIComponent(lessonId)}/session?hearts=1&checks=1`).then(async (res) => {
      if (!active) return;
      if (!res.ok) {
        loadFailed(res.error);
        return;
      }
      const [reasked, view] = await Promise.all([readReasked(res.data.sessionId), withUnsent(res.data)]);
      if (active) setLoaded({ view, memory: { reasked } });
    });
    return () => {
      active = false;
    };
  }, [client, lessonId, attempt, onPhone]);

  if (onPhone) return <OfflineLesson unit={kept ?? onPhone} lessonId={lessonId} onExit={onExit} onNext={waysOn.onNext} />;
  if (loadError) {
    return (
      <GradientBackground>
        <Stuck
          title={t('lesson.loadFailed')}
          detail={describeError(loadError, t)}
          // With no connection it is said as what it is, a lesson that needs one, rather than a failure.
          offline={isOffline(loadError) ? t(canKeep ? 'offline.needsConnection' : 'net.offline.body') : undefined}
          onRetry={() => setAttempt((n) => n + 1)}
          onExit={onExit}
        />
      </GradientBackground>
    );
  }
  if (!loaded) return <SessionLoading onExit={onExit} />;
  // A session the server closed is replaced by a new one, read afresh.
  const restart = () => {
    setLoaded(null);
    setAttempt((n) => n + 1);
  };
  return (
    <SessionPlayer
      view={loaded.view}
      memory={loaded.memory}
      paths={LESSON_PATHS}
      onExit={onExit}
      onRestart={restart}
      offerReminders
      courseId={courseId}
      title={title}
      {...waysOn}
    />
  );
}

/**
 * A lesson or practice session loading: the exercise's shape in grey under the hills, and the ✕ where the player
 * will have it. Both open as headerless full-screen modals, so this is the only way out of a slow load.
 */
export function SessionLoading({ onExit }: { onExit: () => void }): React.JSX.Element {
  // As in the lesson it waits for: nothing opens over the way from one to the next.
  useQuietInvites(true);
  useCelebrationHold(true);
  return (
    <GradientBackground>
      <PlayerTop onExit={onExit} />
      <View style={styles.loading}>
        <Skeleton width="55%" height={22} />
        <SkeletonLines count={3} />
        <Skeleton height={140} radius={radii.lg} />
      </View>
    </GradientBackground>
  );
}

/** Every recording a session's exercises play, in the order they come. */
const recordingsOf = (exercises: readonly Exercise[]): string[] =>
  exercises.flatMap((e) => [e.audioUrl, e.modelAudioUrl, e.afterAnswer?.modelAudioUrl, ...Object.values(e.audio ?? {}), ...(e.lineAudio ?? [])]).filter((url): url is string => !!url);

/** A first answer to this exercise that was wrong where a miss costs a heart, with or without hearts in play. */
function costlyMiss(exercises: readonly Exercise[], id: string, accepted: boolean): boolean {
  const item = exercises.find((e) => e.id === id);
  return !!item && costsHeart(item.type, accepted, item.review);
}

/** The hills and the ✕ where the player has them, for the screens before and after its exercises. */
function PlayerTop({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const topInset = useScreenTopInset();
  const dir = useDirection();
  return (
    <>
      <Hills top={topInset - HILLS_ABOVE} />
      <View style={[styles.header, { flexDirection: dir.row, paddingTop: topInset }]}>
        <CloseButton label={t('common.close')} onPress={onExit} />
      </View>
    </>
  );
}

/** The way out of a lesson, at the start of its bar: a round cream button reaching a fingertip round a smaller circle. */
function CloseButton({ label, onPress }: { label: string; onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const valley = useValley();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
    >
      <View style={[styles.round, { backgroundColor: valley.card, borderColor: valley.line }]}>
        <Icon name="close" size={16} color={colors.textSecondary} />
      </View>
    </Pressable>
  );
}

/** How far above the lesson's bar its hills start, so the bar sits on the far ridge. */
const HILLS_ABOVE = 18;

/** How long "No more listening in this lesson" stays, with its Undo. */
const UNDO_MS = 5000;

/**
 * The playable session core shared by lessons and practice: given an initial view and endpoint paths, it drives the
 * reducer, renders exercises, grades answers (queueing them offline), and shows results. Invites wait while it is
 * open (play/quietInvites.ts).
 */
export function SessionPlayer(props: SessionPlayerProps): React.JSX.Element {
  // A lesson started again from its out-of-hearts sheet plays the fresh session in this one's place, from its start.
  const [again, setAgain] = useState<{ from: SessionView; view: SessionView; round: number } | null>(null);
  const fresh = again !== null && again.from === props.view ? again : null;
  const view = fresh?.view ?? props.view;
  return (
    <SessionPlayerBody
      key={`${view.sessionId}:${fresh?.round ?? 0}`}
      {...props}
      view={view}
      memory={fresh ? undefined : props.memory}
      again={fresh !== null}
      onAgain={(next) => setAgain({ from: props.view, view: next, round: (fresh?.round ?? 0) + 1 })}
    />
  );
}

type SessionPlayerProps = {
  view: SessionView;
  paths: SessionPaths;
  onExit: () => void;
  /** A finished lesson may offer reminders; practice does not. */
  offerReminders?: boolean;
  /** A lesson, or a practice session (never called a perfect lesson). */
  kind?: 'lesson' | 'practice';
  /** What this phone remembers of the session from before (`ResumeMemory`). */
  memory?: ResumeMemory;
  /** The course a lesson was opened from, for its next lesson. */
  courseId?: string;
  /**
   * The lesson's name, written small in red over each question. Null while still loading, with its line kept so
   * nothing moves when it arrives; absent where there is none (practice).
   */
  title?: string | null;
  /** What a finished session shows instead of a lesson's results (a jump test says whether it passed). */
  renderResults?: (results: SessionResults) => React.ReactNode;
  /** Who grades the answers, given for a downloaded lesson played offline; otherwise this phone, or the server for a session without checks. */
  transport?: SessionTransport;
  /** Starts the session afresh once the server has closed this one; without it, a closed session offers only the way out. */
  onRestart?: () => void;
} & LessonWaysOn;

/** The player itself, inside the lesson's valley (`SessionPlayer`): `again` for a lesson just started again, `onAgain` to start one. */
function SessionPlayerBody({
  view,
  paths,
  onExit,
  offerReminders = false,
  kind = 'lesson',
  memory,
  courseId,
  title,
  onNext,
  onPractise,
  onPath,
  onSaveProgress,
  renderResults,
  transport,
  onRestart,
  again = false,
  onAgain,
}: SessionPlayerProps & { again?: boolean; onAgain?: (view: SessionView) => void }) {
  const { client, isGuest, isChild } = useAuth();
  // Guests and children's profiles race in no league, and the server refuses them its read.
  const leagueless = isGuest || isChild;
  // Made once: it holds the answers not sent yet.
  const [judge] = useState(() => (!transport && isJudged(view) ? judgedTransport(client, paths, view) : null));
  const send = useMemo(() => transport ?? judge ?? serverTransport(client, paths), [transport, judge, client, paths]);
  // What is kept on this phone is sent as the learner leaves, or puts the app away.
  useEffect(() => {
    const put = AppState.addEventListener('change', (now) => {
      if (now === 'background') void send.leave?.();
    });
    return () => {
      put.remove();
      void send.leave?.();
    };
  }, [send]);
  const { colors } = useTheme();
  const valley = useValley();
  const { t, locale } = useI18n();
  const topInset = useScreenTopInset();
  const { bottom, behind } = useBarRoom(spacing.lg);
  // The way out and the bar mirror for right-to-left languages, like every screen's header.
  const dir = useDirection();
  const [state, dispatch] = useReducer(reduce, view, (v) => initPlayer(v, memory));
  const queue = useRef(new AnswerQueue());
  // Right answers in a row (shared `nextRun`): the chime climbs with it, the banner names it from the third, and the bar warms.
  const run = useRef(0);
  const [inARow, setInARow] = useState(0);
  // How the verdict on screen is met: the run milestone it reached, if any, and whether it was the first answer given
  // this time (when Hevalo reacts where nobody else is on screen).
  const answers = useRef(0);
  const [reacting, setReacting] = useState<{ milestone: number | null; first: boolean }>({ milestone: null, first: false });
  // The run either side of the last verdict, for its reaction line.
  const verdictRun = useRef({ before: 0, after: 0 });
  const reduceMotion = useReducedMotion();
  // The last Kurdish praise used, so the next right answer gets a different one.
  const praised = useRef<string | null>(null);
  const [praise, setPraise] = useState<string | null>(null);
  // A run milestone, shown between this exercise and the next.
  const [celebrating, setCelebrating] = useState<number | null>(null);
  useQuietInvites(true);

  const [choice, setChoice] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [match, setMatch] = useState<MatchState>(emptyMatch);
  const [recorded, setRecorded] = useState(false);
  const [selfRating, setSelfRating] = useState<SelfRating | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // An answer that did not get through: 'offline' (queued) or 'failed' (the server could not take it). Each says which,
  // since telling an online learner "you're offline" would blame their phone for the app's hiccup.
  const [stall, setStall] = useState<'offline' | 'failed' | null>(null);
  // The server closed the session (`isClosed`): it says so with a restart, rather than retrying an answer it will refuse.
  const [closed, setClosed] = useState(false);
  const [results, setResults] = useState<SessionResults | null>(null);
  // A badge waits until the lesson is left, so it never covers a question, the results or the way on to the next lesson.
  useCelebrationHold(!closed);
  const [skipSpeaking, setSkipSpeaking] = useState(false);
  const [showTips, setShowTips] = useState(false);
  const tipsSlide = useModalSlide();
  const [leaving, setLeaving] = useState(false);
  // The finished lesson could not be totalled (offline, a server hiccup): say so with a retry, never an endless spinner.
  const [completeFailed, setCompleteFailed] = useState(false);
  const [completeAttempt, setCompleteAttempt] = useState(0);
  // A lesson's hearts: the potions the learner holds (null until known), the sheet saying what hearts are, and how
  // many first answers were right, which the out-of-hearts sheet says first.
  const [potions, setPotions] = useState<number | null>(view.potions ?? null);
  const [heartsOpen, setHeartsOpen] = useState(false);
  const [heartsUntold, heartsTold] = useHeartsUntold();
  const [firstRight, setFirstRight] = useState(() => Object.values(view.answered ?? {}).filter((a) => a.accepted).length);
  // First answers this session that were wrong where a miss costs a heart, which turn the light line under each miss.
  const [misses, setMisses] = useState(() => Object.entries(view.answered ?? {}).filter(([id, a]) => costlyMiss(view.exercises, id, a.accepted)).length);
  // No hearts left and nothing on screen to answer: the lesson waits on the out-of-hearts sheet.
  const outOfHearts = state.hearts !== null && state.hearts.left === 0 && state.status !== 'feedback' && !results;
  const emptied = useCallback(() => dispatch({ type: 'REFILL', hearts: { left: 0, max: LESSON_HEARTS } }), []);

  const ex = currentExercise(state);

  // This sitting, for the results' time: from the first exercise shown to the last answer (only this time, if resumed).
  const shownAt = useRef<number | null>(null);
  const [sitting, setSitting] = useState<{ ms: number; answers: number } | null>(null);
  useEffect(() => {
    if (ex && shownAt.current === null) shownAt.current = Date.now();
    if (state.status === 'finished' && shownAt.current !== null) {
      const from = shownAt.current;
      setSitting((was) => was ?? { ms: Date.now() - from, answers: answers.current });
    }
  }, [ex, state.status]);

  // What a finished lesson is compared with (moments.ts): level, streak, today's goal and league as they stood at the start.
  const before = useRef<Standing | null>(null);
  const [moments, setMoments] = useState<LessonMoments>(NO_MOMENTS);
  // Where a finished lesson can go next: the course's next lesson, and whether today's goal is met.
  const [next, setNext] = useState<{ lessonId: string; title: string } | null>(null);
  const [goalDone, setGoalDone] = useState(false);
  // "No more listening in this lesson", shown with its Undo for a few seconds after it was chosen.
  const [awayAt, setAwayAt] = useState<number | null>(null);
  // Listening put off: the characters' reaction lines stay quiet too, as they do through a Soranî lesson.
  const [unheard, setUnheard] = useState(false);
  const hushed = unheard || isSoraniDialect(view.dialect);
  useEffect(() => hushReactions(hushed), [hushed]);
  useEffect(() => () => hushReactions(false), []);
  // Its recordings come while the first question is read, so each starts at once and a lost connection takes none away.
  useEffect(() => {
    let going = true;
    if (!hushed) void fetchRecordings(recordingsOf(view.exercises), () => going);
    return () => {
      going = false;
    };
  }, [hushed, view.exercises]);

  // The second tries asked so far, kept on the phone until the lesson is finished.
  useEffect(() => {
    if (kind === 'lesson') writeReasked(view.sessionId, state.status === 'finished' ? null : state.reasked);
  }, [kind, view.sessionId, state.reasked, state.status]);

  useEffect(() => {
    if (awayAt === null) return;
    const id = setTimeout(() => setAwayAt(null), UNDO_MS);
    return () => clearTimeout(id);
  }, [awayAt]);

  // The learner's course-wide "skip speaking" preference, and their standing.
  useEffect(() => {
    void readStanding(client, leagueless).then(({ standing, skipSpeaking: skip }) => {
      before.current = standing;
      setSkipSpeaking(skip);
    });
  }, [client, leagueless]);

  // Speaking exercises are skipped when the learner opted out. One about to be skipped is never drawn, since it would
  // open its microphone for a frame and then slide away as if it had been asked.
  const passedOver = ex?.type === 'speaking' && skipSpeaking && state.status === 'answering' && !outOfHearts;
  useEffect(() => {
    if (passedOver) dispatch({ type: 'SKIP' });
  }, [ex, passedOver]);

  // Reset the input whenever a new exercise comes on screen.
  useEffect(() => {
    setChoice(null);
    setText('');
    setMatch(emptyMatch);
    setRecorded(false);
    setSelfRating(null);
    setStall(null);
  }, [state.index]);

  const draft = useMemo(() => {
    if (!ex) return null;
    switch (ex.type) {
      case 'multiple_choice':
        return { type: 'multiple_choice' as const, choice };
      case 'conversation':
        // The question after it is answered like a multiple-choice item.
        return { type: 'conversation' as const, choice };
      case 'translate':
        return { type: 'translate' as const, text };
      case 'listening':
        return { type: 'listening' as const, text };
      case 'writing':
        return { type: 'writing' as const, text };
      case 'speaking':
        return { type: 'speaking' as const, recorded, selfRating };
      case 'match_pairs':
        return { type: 'match_pairs' as const, matches: match.matches };
    }
  }, [ex, choice, text, match, recorded, selfRating]);

  const canCheck = useMemo(() => {
    if (!ex || !draft) return false;
    switch (draft.type) {
      case 'multiple_choice':
      case 'conversation':
        return draft.choice !== null;
      case 'translate':
      case 'listening':
      case 'writing':
        return draft.text.trim().length > 0;
      case 'speaking':
        // Recorded, heard beside the model, and rated.
        return draft.recorded && draft.selfRating !== null;
      case 'match_pairs':
        return draft.matches.length === (ex.lefts?.length ?? 0);
    }
  }, [ex, draft]);

  // Completed: re-read the standing for what else the lesson did (a goal met, a new level, the league), and the
  // course map for the next lesson, then show the results.
  const completed = useEffectEvent((data: SessionResults) => {
    // Custom results compare no lesson moments.
    if (renderResults) {
      setResults(data);
      return;
    }
    void leaveWindowLesson(data.streak);
    const streakNow: StreakMark = { current: data.streak.current, lastActiveOn: data.streak.lastActiveOn };
    const outcome = { kind, accuracy: data.accuracy, skipped: state.skipped.length };
    const standingRead = readStanding(client, leagueless).then(({ standing }) => {
      setMoments(lessonMoments(before.current, standing, streakNow, outcome));
      setGoalDone(standing?.goalCompleted === true);
    });
    const mapRead =
      kind === 'lesson' && courseId && onNext
        ? client.get<CourseMap>(`/courses/${encodeURIComponent(courseId)}/map`).then((map) => {
            if (map.ok) setNext(nextLaunch(map.data, view.lessonId));
          })
        : null;
    // The results arrive whole: what the lesson did and where it leads are read first, for a moment at most, so
    // the title and the buttons never change under a thumb once shown.
    void Promise.race([Promise.allSettled([standingRead, mapRead]), new Promise((done) => setTimeout(done, SETTLE_MS))]).then(() =>
      setResults(data),
    );
  });

  const ended = useEffectEvent((res: ApiResult<SessionResults>) => {
    if (res.ok) completed(res.data);
    else if (isOutOfHearts(res.error)) emptied();
    // A verdict still being read stays: what went wrong is told, after another try, once the learner goes on.
    else if (isClosed(res.error) && state.status === 'finished') setClosed(true);
    else setCompleteFailed(true);
  });
  const over = state.status === 'finished' || lastVerdict(state);
  // Over: complete the session while the last verdict is read, so its results are there at Continue, and again on a retry
  // or once a potion has filled its hearts.
  useEffect(() => {
    if (!over || results || outOfHearts) return;
    setCompleteFailed(false);
    void send.complete(view.sessionId).then((res) => ended(res));
  }, [over, results, outOfHearts, view.sessionId, send, completeAttempt]);
  // A finish that failed without a connection is tried again as soon as there is one.
  const online = useIsOnline();
  const connected = useEffectEvent(() => {
    if (completeFailed) setCompleteAttempt((n) => n + 1);
  });
  useEffect(() => (online ? undefined : () => connected()), [online]);

  // The potions are read when the hearts ask for them, unless the session brought them.
  const potionsWanted = state.hearts !== null && potions === null && !!send.potion && (outOfHearts || heartsOpen);
  useEffect(() => {
    if (!potionsWanted) return;
    let live = true;
    void readPotions(client).then((n) => {
      if (live && n !== null) setPotions(n);
    });
    return () => {
      live = false;
    };
  }, [potionsWanted, client]);

  /** Drinks a potion for the hearts on screen; on a refusal or a lost answer the count is read again, and null says it did not work. */
  const drinkPotion = useCallback(async (): Promise<PotionResult | null> => {
    if (!send.potion || !state.hearts) return null;
    const res = await send.potion(view.sessionId, { left: state.hearts.left });
    if (res.ok) {
      setPotions(res.data.potions);
      return res.data;
    }
    const now = await readPotions(client);
    if (now !== null) setPotions(now);
    return null;
  }, [send, state.hearts, view.sessionId, client]);

  /** Buys a potion for gems when none is left; says what went wrong, or null once it is held. */
  const buyOne = useCallback(async (): Promise<string | null> => {
    const res = await buyPotion(client);
    if (res.ok) {
      setPotions(res.potions);
      return null;
    }
    return res.error.code === 'INSUFFICIENT_FUNDS' ? t('potions.buyShort') : describeError(res.error, t);
  }, [client, t]);

  /** The lesson again from its start with every heart, in a fresh session; says what went wrong if it could not. */
  const startAgain = async (): Promise<string | null> => {
    if (!send.restart || !onAgain) return t('lesson.loadFailed');
    const res = await send.restart(view.sessionId);
    if (!res.ok) return describeError(res.error, t);
    writeReasked(view.sessionId, null);
    onAgain(res.data);
    return null;
  };

  // What was typed, so the feedback can show it beside the right answer.
  const given =
    draft?.type === 'translate' || draft?.type === 'listening' || draft?.type === 'writing' ? draft.text.trim() : undefined;
  const reask = isReask(state);
  // How the answer on screen was graded, for the exercise to react to.
  const verdict = state.feedback ? (state.feedback.accepted ? 'right' : 'wrong') : null;
  // A picture answer is already checked where it stands; its name in the bar would be a catalogue id.
  const picture = ex?.ask === 'picture';
  const shownFeedback = useMemo(() => (state.feedback && picture ? { ...state.feedback, correction: undefined } : state.feedback), [state.feedback, picture]);
  // A miss whose right answer is an option on screen is marked there, so the bar does not say it again.
  const answerInPlace = !!ex && !!state.feedback && answerMarkedInPlace(ex, state.feedback);

  // The verdict rises over the exercise's foot, so the page is given that much more room under it and scrolls to its end,
  // where the options and the answer are: neither the choice nor the right one is left hidden. The next starts at its top.
  const scroller = useRef<ScrollView>(null);
  const page = useRef<View>(null);
  const seen = useRef<View>(null);
  // Over a question being asked, never over one asked again or something else on the page.
  const asking = state.status === 'answering' && !reask && !outOfHearts && celebrating === null && !leaving && !showTips && !heartsOpen;
  const [covered, setCovered] = useState(0);
  const [answerSaid, setAnswerSaid] = useState<WindowSpeech | null>(null);
  const { slid, onSlide, slide } = usePageSlide(scroller);
  const tip = useLessonTip(asking ? ex : null, { page, window: seen, slide });
  const grading = state.status === 'feedback';
  // The verdict makes the page shorter, and a take brings its questions under it. A line said from memory appears with
  // them, to compare with: on a small phone the page then moves no further than leaves it in sight.
  const compares = !!ex && saidFromMemory(ex);
  const { spots } = tip;
  const keepAnswerInView = useCallback(() => {
    if (grading || (recorded && !compares)) scroller.current?.scrollToEnd({ animated: !reduceMotion });
    else if (recorded)
      void Promise.all([boxOf(seen.current), boxOf(spots.get('line'))]).then(([window, line]) => {
        if (window && line) slide(line.y - window.y - spacing.sm);
      });
  }, [grading, recorded, compares, spots, slide, reduceMotion]);
  useEffect(() => scroller.current?.scrollTo({ y: 0, animated: !reduceMotion }), [state.index, reduceMotion]);

  // A verdict arriving: haptic and sound (`feelAnswer`), the run updated, and its reaction chosen: a run milestone,
  // Hevalo on the first answer, or Kurdish praise for a right one.
  const heard = useCallback(
    (feedback: Pick<Feedback, 'exerciseType' | 'accepted' | 'verdict'>): void => {
      const before = run.current;
      feelAnswer(feedback, run);
      verdictRun.current = { before, after: run.current };
      setInARow(run.current);
      const right = feedbackKind(feedback) === 'correct';
      setReacting({ milestone: right ? runMilestone(run.current) : null, first: answers.current === 0 });
      answers.current += 1;
      const word = right ? praiseFor(ex?.dialect ?? view.dialect, { index: state.index, run: run.current, previous: praised.current }) : null;
      if (word) praised.current = word;
      setPraise(word);
    },
    [ex?.dialect, view.dialect, state.index],
  );

  /** "Can't listen now" / "Can't speak now": this exercise and every one of its kind left in the lesson. */
  const putOff = (type: PutAwayType): void => {
    dispatch({ type: 'SKIP', all: type });
    setAwayAt(Date.now());
    if (type === 'listening') setUnheard(true);
  };

  // A line from whoever stands beside the verdict (shared reactions.ts), after its own recording; going on stops it.
  const sayVerdict = useEffectEvent((fb: Feedback) => {
    const { before, after } = verdictRun.current;
    const spoken = fb.exerciseType === 'speaking';
    const said = verdictMoment({ accepted: fb.accepted, spoken, run: after, before });
    const { staged, standIn } = besideVerdict(ex, fb, reacting);
    // Beside the verdict: Hevalo at his window, the model's speaker over "Hear it", or Hevalo's portrait; else whoever is on the stage.
    const model = fb.modelAudioUrl && !staged ? knownVoice(fb.modelAudioVoice) : null;
    const by = verdictVoice({ shown: standIn ? 'hevalo' : model ? model.speaker : staged && ex ? stageSpeaker(ex) : 'hevalo', staged });
    if (!said || !by || isSoraniDialect(ex?.dialect ?? view.dialect)) return;
    // The answer's own recording, when it plays by itself, is heard first.
    const modelDue = !!fb.modelAudioUrl && !spoken && autoplayOn();
    const cancel = sayReactionLater(reactionDelayMs('verdict', reduceMotion), { moment: said, ...by }, modelDue);
    return () => {
      cancel();
      stopReaction();
    };
  });
  // Once per verdict.
  useEffect(() => (state.feedback ? sayVerdict(state.feedback) : undefined), [state.feedback]);

  const check = useCallback(async () => {
    if (!ex || !draft || submitting) return;
    setSubmitting(true);
    const body = { exerciseId: ex.id, answer: encodeAnswer(draft) };
    // A second try is graded and never recorded, so it is not queued either; offline, the learner simply tries again.
    if (reask) {
      const res = await send.retry(view.sessionId, body);
      setSubmitting(false);
      if (res.ok) {
        setStall(null);
        heard({ exerciseType: ex.type, accepted: res.data.accepted, verdict: res.data.verdict });
        dispatch({ type: 'ANSWERED', result: res.data, given });
      } else if (isOutOfHearts(res.error)) emptied();
      // Refused (the session ended, say): the second try counts for nothing, so it is dropped rather than retried.
      else if (res.error.kind === 'client') dispatch({ type: 'SKIP' });
      else setStall(res.error.kind === 'network' ? 'offline' : 'failed');
      return;
    }
    const res = await send.answer(view.sessionId, body);
    setSubmitting(false);
    if (res.ok) {
      // A retry that went through puts the verdict back where the retry was.
      setStall(null);
      if (res.data.accepted && !res.data.duplicate) setFirstRight((n) => n + 1);
      if (!res.data.duplicate && costsHeart(ex.type, res.data.accepted, ex.review)) setMisses((n) => n + 1);
      heard({ exerciseType: ex.type, accepted: res.data.accepted, verdict: res.data.verdict });
      dispatch({ type: 'ANSWERED', result: res.data, given });
    } else if (res.error.kind === 'network') {
      queue.current.enqueue({ exerciseId: ex.id, answer: body.answer });
      setStall('offline');
    } else if (isOutOfHearts(res.error)) {
      emptied();
    } else if (isClosed(res.error)) {
      setClosed(true);
    } else {
      setStall('failed'); // Offer a retry for transient server errors too.
    }
  }, [ex, draft, submitting, send, view.sessionId, reask, given, heard, emptied]);

  const retry = useCallback(async () => {
    if (queue.current.isEmpty()) {
      await check();
      return;
    }
    setSubmitting(true);
    // Why the flush stopped, when the server answered: only a network failure leaves the learner offline.
    let refused = null as ApiError | null;
    const sent = await queue.current.flush(async (pending) => {
      const res = await send.answer(view.sessionId, { exerciseId: pending.exerciseId, answer: pending.answer });
      if (res.ok) {
        if (res.data.accepted && !res.data.duplicate) setFirstRight((n) => n + 1);
        if (!res.data.duplicate && costlyMiss(view.exercises, pending.exerciseId, res.data.accepted)) setMisses((n) => n + 1);
        return res.data;
      }
      if (res.error.kind !== 'network') refused = res.error;
      return null;
    });
    setSubmitting(false);
    const last = sent[sent.length - 1];
    if (last) {
      setStall(null);
      heard({ exerciseType: ex?.type, accepted: last.accepted, verdict: last.verdict });
      dispatch({ type: 'ANSWERED', result: last, given });
    }
    if (!refused) return;
    // An answer refused outright (the session closed, or gone) means none of what waits will be taken, so it is
    // dropped; a server hiccup is retried. With no hearts left, what waits is asked again once a potion fills them.
    if (isOutOfHearts(refused)) {
      queue.current = new AnswerQueue();
      setStall(null);
      emptied();
    } else if (refused.kind === 'client') {
      queue.current = new AnswerQueue();
      setClosed(true);
    } else setStall('failed');
  }, [send, view.sessionId, view.exercises, check, given, ex, heard, emptied]);

  // Pairs graded as made (`pairOf`): the last pair submits the answer itself, once, with no Check.
  const answersItself = ex?.type === 'match_pairs' && pairKey(ex.lefts ?? [], ex.rights ?? [], ex.pairOf) !== null;
  const sentItself = useRef<number | null>(null);
  // Return on a typed answer checks it, as the Check button would.
  const submitTyped = useCallback(() => {
    if (canCheck && state.status === 'answering') void check();
  }, [canCheck, state.status, check]);

  useEffect(() => {
    if (!answersItself || !canCheck || state.status !== 'answering' || sentItself.current === state.index) return;
    sentItself.current = state.index;
    void check();
  }, [answersItself, canCheck, state.status, state.index, check]);

  const proceed = (): void => {
    // The results asked for ahead did not come: once more, now that they are waited for.
    if (completeFailed) {
      setCompleteFailed(false);
      setCompleteAttempt((n) => n + 1);
    }
    dispatch({ type: 'CONTINUE' });
  };
  /** On from a verdict, via a run milestone when one was reached. */
  const goOn = (): void => {
    if (firstHeart) heartsTold();
    if (reacting.milestone !== null && celebrating === null) setCelebrating(reacting.milestone);
    else proceed();
  };

  /*
   * The ✕ before any answer just leaves, as it does once the lesson is over. In between it asks once, saying how far
   * the lesson has come and that nothing is lost (answers stay on the server and the lesson resumes), so a stray tap
   * does not end it.
   */
  const quit = () => {
    if (state.answeredCount === 0 || (over && !completeFailed)) {
      onExit();
      return;
    }
    // Sent while they decide, so the road already knows how far the lesson came.
    void send.leave?.();
    setLeaving(true);
  };
  // Android's back acts as the ✕, asking the same once something is answered; a finished or closed session leaves freely,
  // as does one out of hearts, whose answers are kept.
  useHardwareBack(state.status === 'finished' || closed ? null : outOfHearts ? onExit : quit);

  if (closed) {
    return (
      <GradientBackground>
        <Stuck
          scene="gone"
          title={t('lesson.closed.title')}
          // A lesson's session lapses after a day; a review's closes only when it is finished.
          detail={t(kind === 'lesson' ? 'lesson.closed.body' : 'review.closed.body')}
          onRetry={onRestart}
          onExit={onExit}
        />
      </GradientBackground>
    );
  }

  if (state.status === 'finished' && results && renderResults) return <GradientBackground>{renderResults(results)}</GradientBackground>;
  if (state.status === 'finished' && results && !outOfHearts) {
    return (
      <GradientBackground>
        <LessonResults
          results={results}
          exercises={state.exercises}
          skipped={state.skipped.length}
          // A finished lesson can be shared by its name where the map gave it; a review is practice and cannot.
          lesson={kind === 'lesson' ? { id: view.lessonId ?? null, title: title ?? null } : null}
          moments={moments}
          offerReminders={offerReminders}
          next={next}
          goalDone={goalDone}
          practise={practisableMistakes(results.mistakes ?? [], state.exercises)}
          sitting={sitting}
          onDone={onExit}
          onNext={onNext}
          onPractise={onPractise}
          onPath={onPath}
          onSave={kind === 'lesson' ? onSaveProgress : undefined}
        />
      </GradientBackground>
    );
  }
  if (state.status === 'finished' && completeFailed) {
    return (
      <GradientBackground>
        <Stuck title={t('lesson.resultsFailed')} onRetry={() => setCompleteAttempt((n) => n + 1)} onExit={onExit} />
      </GradientBackground>
    );
  }
  if (state.status === 'finished' && !outOfHearts) {
    return (
      <GradientBackground>
        {/* The answers are in, so leaving here loses nothing; the ✕ stays where it was for a slow connection. */}
        <PlayerTop onExit={onExit} />
        <View style={styles.centered}>
          <Loading size="large" />
          <Text style={[styles.tallying, { color: colors.textSecondary }]}>{t('lesson.tallying')}</Text>
        </View>
      </GradientBackground>
    );
  }

  const fb = state.feedback;
  const lastHeart = !!fb?.heartLost && state.hearts?.left === 0;
  // What hearts are is said once on a phone, with the first one that goes.
  const firstHeart = heartsUntold && !!fb?.heartLost && !lastHeart;
  // The words this question introduces, shown in the lesson name's place: in a lesson, the first time it is asked.
  const fresh: NewWord[] | null = kind === 'lesson' && !reask && ex?.newWords && ex.newWords.length > 0 ? ex.newWords : null;
  const note: AskNote | null = reask ? 'again' : ex?.review ? 'earlier' : ex?.hard ? 'hard' : null;
  const { staged, standIn } = besideVerdict(ex, fb, reacting);
  // The kind of slip a typed answer was, when it was a single one (shared `typedHint`).
  const typed = fb?.exerciseType === 'translate' || fb?.exerciseType === 'writing' || fb?.exerciseType === 'listening';
  const hint =
    fb && typed && fb.verdict !== 'correct' && fb.given !== undefined && fb.correction
      ? hintWords(typedHint(fb.given, fb.correction, ex?.dialect ?? view.dialect, meaningAnswerOf(ex) ?? undefined), t)
      : null;
  // A run long enough to be named and to warm the bar.
  const running = inARow >= RUN_SHOWN_FROM;
  // Somebody who has said it has done what the link would put off.
  const putOffLink =
    (ex?.type === 'listening' || (ex?.type === 'speaking' && !recorded)) && state.status === 'answering'
      ? { label: t(ex.type === 'listening' ? 'lesson.listen.skip' : 'lesson.speak.skip'), onPress: () => putOff(ex.type as PutAwayType) }
      : null;

  return (
    <GradientBackground>
      <TipSpots.Provider value={tip.spots}>
      {/* Out of a screen reader's way while a tip lies over it. A touch on the part the tip leaves lit is that part's own,
          and closes the tip on its way there. */}
      <View ref={page} collapsable={false} style={styles.page} aria-hidden={tip.given !== null} onStartShouldSetResponderCapture={tip.passed}>
      {/* Check rides above the keyboard while an answer is typed. */}
      <KeyboardFollow behind={behind}>
        {/* The hills behind the bar and the lesson's name, drawn first so everything sits over them. */}
        <Hills top={topInset - HILLS_ABOVE} />
        <View style={[styles.header, { flexDirection: dir.row, paddingTop: topInset }]}>
          <CloseButton label={t('lesson.quit')} onPress={quit} />
          <View style={styles.progressWrap}>
            {/* A run of right answers, named from the third over the bar it warms. */}
            {running ? <RunLabel count={inARow} end={dir.row === 'row-reverse'} /> : null}
            <ProgressBar value={progress(state)} warm={running} />
          </View>
          {/* A lesson's hearts at the end of the bar; a lesson started again fills them as it opens. */}
          {state.hearts ? <HeartsButton hearts={state.hearts} fillFrom={again ? 0 : undefined} onPress={() => setHeartsOpen(true)} /> : null}
          {view.grammarMd ? (
            <Pressable
              onPress={() => setShowTips(true)}
              accessibilityRole="button"
              accessibilityLabel={t('lesson.grammarTips')}
              style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
            >
              {/* A lit glass bulb beside the glass hearts, the same size to the eye. */}
              <TipsBulb />
            </Pressable>
          ) : null}
        </View>

      {state.hearts ? (
        <>
          <HeartsSheet visible={heartsOpen} potions={potions} onClose={() => setHeartsOpen(false)} />
          <OutOfHearts
            visible={outOfHearts}
            hearts={state.hearts}
            potions={potions}
            right={firstRight}
            drink={send.potion ? drinkPotion : undefined}
            buy={send.potion ? buyOne : undefined}
            onRefilled={(hearts) => dispatch({ type: 'REFILL', hearts })}
            startAgain={startAgain}
            onLeave={onExit}
          />
        </>
      ) : null}

      <BottomSheet visible={leaving} onClose={() => setLeaving(false)} title={t('lesson.leave.title')} testID="lesson-leave">
        <Text style={[styles.leaveBody, dir.text, { color: colors.textSecondary }]}>
          {t('lesson.leave.body', { done: formatNumber(state.answeredCount, locale), total: formatNumber(state.exercises.length, locale) })}
        </Text>
        <View style={styles.leaveActions}>
          <ClayButton label={t('lesson.leave.stay')} tone="primary" onPress={() => setLeaving(false)} />
          <ClayButton label={t('lesson.leave.go')} variant="outline" onPress={onExit} />
        </View>
      </BottomSheet>

      {view.grammarMd ? (
        <Modal visible={showTips} animationType={tipsSlide} onRequestClose={() => setShowTips(false)}>
          {/* The tips are a screen of their own over the lesson, so nothing in it caps their reach. */}
          <ReachReset>
            <GrammarTips source={view.grammarMd} lang={view.lessonLang} onClose={() => setShowTips(false)} />
          </ReachReset>
        </Modal>
      ) : null}

      <AnswerSaid.Provider value={answerSaid}>
      <PageSlid.Provider value={slid}>
        <View ref={seen} collapsable={false} style={styles.page}>
        <ScrollView
          ref={scroller}
          onLayout={keepAnswerInView}
          onContentSizeChange={keepAnswerInView}
          onScroll={onSlide}
          scrollEventThrottle={16}
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
        >
          {/* One line over the questions: the lesson's name, or what this one is. It is always kept, so nothing under it moves. */}
          <MeltsUnderBar from={KICKER_MELT.from} to={KICKER_MELT.to}>
            <View style={styles.kickerRow}>
              {note ? (
                <AskNoteBadge note={note} />
              ) : fresh ? (
                <NewWordBadge words={fresh} />
              ) : title ? (
                <Text style={[styles.kicker, dir.free, { color: valley.redText }]} numberOfLines={1} maxFontSizeMultiplier={fontScaleCap.heading} testID="lesson-title">
                  {title}
                </Text>
              ) : null}
            </View>
          </MeltsUnderBar>
          {/*
            Only the exercise turns, as the intro's slides do; the bar above and the footer below stay. Each step is its own
            slide, held as it leaves rather than redrawn, so it goes exactly as it stood (ExerciseSlide).
          */}
          <SubmitAnswerContext.Provider value={submitTyped}>
            <SlideSwap id={String(state.index)} direction="forward" mirrored={dir.rtl} held>
              {ex && !passedOver && !outOfHearts ? (
                <ExerciseSlide
                  exercise={ex}
                  dialect={view.dialect}
                  answering={state.status === 'answering'}
                  feedback={state.feedback}
                  verdict={verdict}
                  draft={{
                    choice,
                    onChoice: setChoice,
                    text,
                    onText: setText,
                    match,
                    onMatch: setMatch,
                    selfRating,
                    onRate: setSelfRating,
                    onRecorded: setRecorded,
                  }}
                />
              ) : null}
            </SlideSwap>
          </SubmitAnswerContext.Provider>
          <View style={{ height: covered }} />
        </ScrollView>
        <PageEdge ground={valley.paper} />
        </View>
      </PageSlid.Provider>
      </AnswerSaid.Provider>

        {outOfHearts ? null : stall ? (
          // It gives under the finger, so the tap is answered before the server is.
          <PressableScale
            onPress={retry}
            disabled={submitting}
            accessibilityRole="button"
            accessibilityState={{ disabled: submitting, busy: submitting }}
            style={[styles.offline, { backgroundColor: colors.controlTrack, marginBottom: bottom }]}
          >
            <Text style={[styles.offlineText, { color: colors.textSecondary }]}>
              {submitting ? t('lesson.syncing') : stall === 'offline' ? t('lesson.offlineRetry') : t('lesson.failedRetry')}
            </Text>
          </PressableScale>
        ) : (
          <PressAtOnce>
            <FeedbackFooter
              feedback={shownFeedback}
              answersItself={answersItself}
              staged={staged}
              standIn={standIn}
              answerInPlace={answerInPlace}
              dialect={ex?.dialect ?? view.dialect}
              meaningAnswer={meaningAnswerOf(ex)}
              hint={hint}
              praise={praise}
              onWhy={view.grammarMd && ex && aboutGrammar(ex) ? () => setShowTips(true) : undefined}
              putOff={putOffLink}
              putAway={
                awayAt !== null && state.putAway
                  ? {
                      label: t(state.putAway.type === 'listening' ? 'lesson.skipAll.listening' : 'lesson.skipAll.speaking'),
                      onUndo: () => {
                        dispatch({ type: 'UNSKIP' });
                        if (state.putAway?.type === 'listening') setUnheard(false);
                        setAwayAt(null);
                      },
                    }
                  : null
              }
              canCheck={canCheck}
              submitting={submitting}
              onCheck={check}
              onContinue={goOn}
              lastHeart={lastHeart}
              missLine={firstHeart ? 'hearts.hint' : missLine(state.feedback, misses, lastHeart)}
              hardWon={!!ex?.hard && !!state.feedback?.accepted && !reask}
              onCover={setCovered}
              onSaid={setAnswerSaid}
            />
          </PressAtOnce>
        )}
        {celebrating !== null ? (
          // A run milestone, over the lesson between this exercise and the next.
          <RunMoment
            count={celebrating}
            onDone={() => {
              setCelebrating(null);
              proceed();
            }}
          />
        ) : null}
      </KeyboardFollow>
      </View>
      </TipSpots.Provider>
      {tip.given ? <LessonTip given={tip.given} touched={tip.touched} onClose={tip.close} /> : null}
    </GradientBackground>
  );
}

/** A lesson that cannot go on as it is, said as the app says every such screen: a scene, the words, another try and a way back. */
function Stuck({
  title,
  detail,
  offline,
  scene = 'stork',
  onRetry,
  onExit,
}: {
  title: string;
  detail?: string;
  /** What to say instead of `detail` while the phone has no connection, under the words that it has none. */
  offline?: string;
  /** The stork for something that failed, `gone` for a session that simply ended. */
  scene?: 'stork' | 'gone';
  onRetry?: () => void;
  onExit: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const away = !useIsOnline() && offline !== undefined;
  useSaysOffline(away);
  const back = { label: t('common.back'), onPress: onExit };
  return (
    <View style={styles.centered}>
      {onRetry ? <AskWhenBack ask={onRetry} /> : null}
      <EmptyState
        scene={scene}
        title={away ? t('net.offline.title') : title}
        body={away ? offline : detail}
        action={onRetry ? { label: t('common.retry'), onPress: onRetry } : back}
        secondary={onRetry ? back : undefined}
      />
    </View>
  );
}

/** How far the page is scrolled, for what is drawn by it, and a way to move it on by so much. */
function usePageSlide(scroller: RefObject<ScrollView | null>): { slid: Animated.Value; onSlide: ReturnType<typeof Animated.event>; slide: (by: number) => void } {
  const reduceMotion = useReducedMotion();
  const slid = useAnimated(0);
  const slidTo = useRef(0);
  const onSlide = useMemo(
    () =>
      Animated.event([{ nativeEvent: { contentOffset: { y: slid } } }], {
        useNativeDriver: false,
        listener: (e: NativeSyntheticEvent<NativeScrollEvent>) => {
          slidTo.current = e.nativeEvent.contentOffset.y;
        },
      }),
    [slid],
  );
  const slide = useCallback((by: number) => scroller.current?.scrollTo({ y: slidTo.current + by, animated: !reduceMotion }), [scroller, reduceMotion]);
  return { slid, onSlide, slide };
}

/**
 * Who is beside the verdict. Someone on screen already reacts when the exercise has its own character (`staged`): the
 * asker beside a speech bubble, a speaking model on its stage, a conversation's cast, or the banner's "Hear it"
 * speaker. Otherwise Hevalo comes in (`standIn`) on the first answer, at every miss and at run milestones, but not at
 * every right answer, so it keeps its value. A spoken answer is the learner's own rating and gets no reaction.
 */
function besideVerdict(
  ex: Exercise | null | undefined,
  fb: Feedback | null | undefined,
  reacting: { milestone: number | null; first: boolean },
): { staged: boolean; standIn: CharacterReaction | null } {
  const staged =
    ex?.type === 'listening' ||
    ((ex?.type === 'multiple_choice' || ex?.type === 'translate') && !!ex.prompt) ||
    (ex?.type === 'writing' && !!ex.ask && !!ex.prompt) ||
    (ex?.type === 'speaking' && lineSpeaker(ex) !== null) ||
    (ex?.type === 'conversation' && conversationCast(ex.speakers ?? []) !== null);
  if (!fb || staged || fb.exerciseType === 'speaking') return { staged, standIn: null };
  if (!fb.accepted) return { staged, standIn: 'hmm' };
  return { staged, standIn: reacting.first || reacting.milestone !== null ? 'cheer' : null };
}

/**
 * Who stands on an exercise's own stage (PromptScene in components/SpeechBubble.tsx, the listening and speaking
 * stages): whoever's line it is, else Hevalo at his window; a conversation has a cast, so nobody alone.
 */
function stageSpeaker(ex: Exercise): SpeakerId | null {
  if (ex.type === 'conversation') return null;
  return lineSpeaker(ex) ?? 'hevalo';
}

/** The longest the finished lesson waits for its standing and the next lesson before its results show anyway. */
const SETTLE_MS = 1500;

/**
 * The verdict's haptic and sound (`answerFeel`): crisp when right, a gentle double when not. The right-answer chime
 * climbs a step per answer in a row (`run`, via shared `nextRun`); a miss resets the run, and a spoken answer leaves
 * it unchanged.
 */
function feelAnswer(feedback: Pick<Feedback, 'exerciseType' | 'accepted'>, run: { current: number }): void {
  const feel = answerFeel(feedback.exerciseType, feedback.accepted);
  if (feel) haptic(feel);
  if (feel === 'correct') playSound('correct', run.current);
  else if (feel === 'wrong') playSound('wrong');
  run.current = nextRun(run.current, feedback);
}

/** The lesson language an item's right answer is a meaning in (a to-English item, a meaning chosen), or null for a Kurdish one. */
function meaningAnswerOf(ex: Exercise | null | undefined): LessonLang | null {
  return ex?.ask === 'to-english' || ex?.ask === 'meaning' ? (ex.meaningLang ?? 'en') : null;
}

function hintWords(hint: TypedHint | null, t: (key: TranslationKey, params?: Record<string, string | number>) => string): string | null {
  if (!hint) return null;
  switch (hint.kind) {
    case 'marks':
    case 'lookalike':
      return t(hint.kind === 'marks' ? 'lesson.hint.marks' : 'lesson.hint.lookalike', { pairs: hint.pairs.map(pairText).join(', ') });
    case 'order':
      return t('lesson.hint.order');
    case 'missing':
      return t('lesson.hint.missing', { word: hint.word });
    case 'extra':
      return t('lesson.hint.extra', { word: hint.word });
  }
}

/** "e → ê": the letter written and the one expected, with the arrow following the letters' script so it points right in Soranî. */
function pairText([from, to]: [string, string]): string {
  return ARABIC_SCRIPT.test(to) ? `${from} ← ${to}` : `${from} → ${to}`;
}

const ARABIC_SCRIPT = /[\u0600-\u06FF]/;

interface DailyGoalReply {
  completed?: boolean;
  earnedXp?: number;
  goal?: number;
  effectiveGoal?: number;
}

interface LeagueReply {
  mode?: 'league' | 'personal';
  optedOut?: boolean;
  joined?: boolean;
  tier?: string | null;
  rank?: number;
  weeklyXp?: number;
}

/**
 * `/me`, `/me/daily-goal` and `/me/league` read together, for `lessonMoments`. The league counts only while the
 * learner races in one. Guests and children are refused the league, so for them it is not requested.
 */
async function readStanding(client: ApiClient, leagueless = false): Promise<{ standing: Standing | null; skipSpeaking: boolean }> {
  const [me, goal, league] = await Promise.all([
    client.get<{ user: { skipSpeaking?: boolean; level?: { level?: number; progress?: number }; streak?: StreakMark } }>('/me'),
    client.get<DailyGoalReply>('/me/daily-goal'),
    leagueless ? Promise.resolve(null) : client.get<LeagueReply>('/me/league'),
  ]);
  if (!me.ok) return { standing: null, skipSpeaking: false };
  const user = me.data.user;
  const target = goal.ok ? goal.data.effectiveGoal || goal.data.goal : undefined;
  const racing = league?.ok && league.data.mode === 'league' && league.data.joined === true && !league.data.optedOut ? league.data : null;
  return {
    skipSpeaking: !!user.skipSpeaking,
    standing: {
      level: typeof user.level?.level === 'number' ? user.level.level : null,
      streak: user.streak ? { current: user.streak.current, lastActiveOn: user.streak.lastActiveOn ?? null } : null,
      goalCompleted: goal.ok && typeof goal.data.completed === 'boolean' ? goal.data.completed : null,
      goal: goal.ok && typeof goal.data.earnedXp === 'number' && target ? { earned: goal.data.earnedXp, target } : null,
      league:
        racing && typeof racing.rank === 'number' && typeof racing.weeklyXp === 'number' && racing.tier
          ? { rank: racing.rank, weeklyXp: racing.weeklyXp, tier: racing.tier }
          : null,
      levelProgress: typeof user.level?.progress === 'number' ? user.level.progress : null,
    },
  };
}

/**
 * Whether the lesson's page of grammar can say why an answer is right: for a gap or a line to translate, never for what a
 * word means, a picture, what was heard or how to answer somebody.
 */
const aboutGrammar = ({ ask, type }: Exercise): boolean => (ask ? ask === 'missing' || ask === 'to-english' || ask === 'to-kurdish' : type !== 'speaking');

/** The page's slide over which the line above the question melts: gone by the time it reaches the bar. */
const KICKER_MELT = { from: 4, to: 20 };

const styles = StyleSheet.create({
  page: { flex: 1 },
  screen: { flex: 1 },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, padding: spacing.xl },
  // Under the ✕, where the player's exercise will start.
  loading: { flex: 1, gap: spacing.lg, padding: spacing.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    // Over a run milestone, which covers the rest of the lesson.
    zIndex: 2,
    gap: spacing.ms,
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.xl,
    paddingBottom: spacing.sm,
  },
  // A fingertip's reach round the 36-point circle or pill; the row's own gap does the spacing.
  headerButton: { minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginHorizontal: -spacing.xs },
  round: { width: 36, height: 36, borderRadius: radii.pill, borderWidth: CARD.edge, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: pressedDim },
  progressWrap: { flex: 1 },
  body: { paddingHorizontal: layout.gutter, paddingTop: spacing.md + 6, paddingBottom: spacing.lg, flexGrow: 1 },
  // The lesson's name: small tracked capitals in red, just over the question.
  kicker: { fontSize: typography.sizes.text, lineHeight: 23, fontWeight: typography.weights.bold },
  kickerRow: { justifyContent: 'center', minHeight: KICKER, marginBottom: spacing.xs },
  tallying: { fontSize: typography.sizes.text },
  leaveBody: { fontSize: typography.sizes.text, lineHeight: 23 },
  leaveActions: { gap: spacing.sm, marginTop: spacing.sm },
  offline: {
    margin: spacing.lg,
    padding: spacing.md,
    borderRadius: radii.md,
    alignItems: 'center',
  },
  offlineText: { fontSize: typography.sizes.text, textAlign: 'center' },
});
