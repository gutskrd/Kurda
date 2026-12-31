import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, View } from 'react-native';
import { ScrollView } from '../../theme/Scroll';
import { Text } from '../../theme/Text';
import { WordRuler } from '../../theme/WordRuler';
import { Pressable } from '../../theme/Pressable';
import { Reveal } from '../../theme/Reveal';
import {
  numberText,
  questRows,
  RESULTS_TIMING,
  WORD_PICTURES,
  afterResults,
  costsHeart,
  endMoment,
  hueSteps,
  isGardenGood,
  isPostcard,
  isVisitor,
  reactionDelayMs,
  resultsActions,
  resultsGrade,
  resultsLine,
  resultsOutcome,
  sittingClock,
  sittingPace,
  visitorAlbumPictureOf,
  wantPictureOf,
  wordPictureName,
  type AfterResults,
  type GardenLesson,
  type Hearts,
  type ResultsAction,
  type WordPictureId,
} from '@kurda/shared';
import { fitted, radii, spacing, typography } from '../../theme/tokens';
import { display } from '../../theme/fonts';
import { Icon, type IconName } from '../../theme/Icon';
import { useTheme } from '../../theme/ThemeProvider';
import { ClayButton } from '../../theme/glass';
import { useI18n } from '../../i18n/I18nContext';
import { formatNumber, countedWord } from '../../i18n/format';
import { ConfettiBurst, GlowRing, useCelebration } from '../../theme/CelebrationParts';
import { BURST } from '../../theme/celebration';
import { timing, useCountUp } from '../../theme/animate';
import { duration, pressedDim } from '../../theme/motion';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import type { ToneColors } from '../../coursemap/path';
import { NO_MOMENTS, lessonMoments, type LessonMoments } from '../moments';
import { useDirection } from '../../reports/direction';
import { ReminderOffer, useReminderOffer } from '../../push/ReminderOffer';
import { SaveProgressOffer, useSaveOffer } from './SaveProgressOffer';
import { useScreenBottomInset, useScreenTopInset } from '../../navigation/tabBarLayout';
import { HevaloWindow } from '../../characters/HevaloWindow';
import { sayReactionLater } from '../../characters/reactions';
import { GoalRing } from '../../leagues/GoalRing';
import { knownTier, leagueName } from '../../leagues/format';
import { ChestScreen } from '../../quests/ChestScreen';
import { LessonChest } from '../../quests/LessonChest';
import { useChestRun } from '../../quests/useChestRun';
import { useAuth } from '../../auth/AuthContext';
import type { Locale, TranslationKey } from '../../i18n/translations';
import type { Exercise, SessionResults } from '../types';
import { kindNamed, newOnDay, visitorCame, wantNamed } from '../../garden/names';
import { GARDEN_PICTURE_FILES } from '../../garden/pictureFiles';
import { ShareCardWin } from '../../share/ShareCard';
import { ShareWin } from '../../share/ShareWin';
import { lessonShare } from '../../share/winText';
import { ChapterMoment } from './ChapterMoment';
import { StreakMoment } from './StreakMoment';
import { PlayDisc } from './ModelButton';
import { useAudio } from '../useAudio';
import { CARD } from '../valley';
import { usePageWidth } from '../../theme/pageWidth';
import { useAnimated } from '../../theme/useAnimated';
import { useHardwareBack } from '../../navigation/hardwareBack';
import { reportGameFinished } from '../../feedback/gameFinished';
import { HeartRow } from '../../hearts/art';

interface Props {
  results: SessionResults;
  exercises: Exercise[];
  /** Exercises put off ("can't listen now") and never answered this time. */
  skipped?: number;
  /** The lesson these results are for, named for its Share; absent for a review, which has no Share. */
  lesson?: { id: string | null; title: string | null } | null;
  /** What else the lesson did: today's goal, the streak, a new level, the league. */
  moments?: LessonMoments;
  /** A lesson (not practice) may end with the screen before the phone's notification question (push/ReminderOffer.tsx). */
  offerReminders?: boolean;
  /** Opens the account form over the lesson; given, a guest's lesson offers to save its progress on the days it is due (SaveProgressOffer). */
  onSave?: () => void;
  /** The course's next lesson, when there is one to offer. */
  next?: { lessonId: string; title: string } | null;
  /** Today's goal is met, so the results suggest stopping and "Done" leads. */
  goalDone?: boolean;
  /** The mistakes practice can take ("Practise these now"); empty for none. */
  practise?: string[];
  /** This sitting: time from the first exercise shown to the last answer, and the answer count; null when not measured. */
  sitting?: { ms: number; answers: number } | null;
  onDone: () => void;
  onNext?: (lessonId: string) => void;
  onPractise?: (exerciseIds: string[]) => void;
  /** To the lesson path, wherever the lesson was opened from. */
  onPath?: () => void;
}

/** The stage Hevalo arrives on, and his window's height on it. */
const STAGE = { width: 280, height: 232 };
const WINDOW = 224;

/** Mistake lists up to this long start open; longer ones start folded so the results fit one screen. */
const MISTAKES_OPEN = 3;

/** A heart in the results' "Hearts kept" row. */
const KEPT_HEART = 28;

/** A keepsake's picture in the row that says it came to the garden. */
const KEEPSAKE = 28;

const ACTION_WORDS: Record<ResultsAction, TranslationKey> = {
  next: 'lesson.results.next',
  practise: 'lesson.results.practise',
  done: 'common.done',
};

/**
 * The end of a lesson on one screen. It opens as the app's one celebration (theme/celebration.ts): Hevalo's window
 * springs in and he cheers as the haptic lands, however many things the lesson did. The title says how it went and the
 * line under it what was new (shared `resultsLine`), then three cards count up the XP (gold), first-time right answers
 * (green, always with a kind word) and the sitting's time (blue). Under them stands the chest of a quest the lesson
 * finished (quests/LessonChest.tsx), which opens over the results when the learner wants it; then today's goal moves to
 * its new place and the league place and any new level arrive. A tap on Hevalo skips to the end, and a badge earned
 * waits its turn.
 *
 * The ways on sit at the foot where Check was: the next lesson, or "Done" once today's goal is met. Practising the
 * mistakes stands under them. Before the first of them come the after-results moments (shared `afterResults`), each once
 * and two at most: a finished chapter (ChapterMoment), the streak (StreakMoment), a guest's offer to save their progress
 * (SaveProgressOffer) or, on a phone never asked, the screen before the notification question (push/ReminderOffer.tsx),
 * which is a screen of its own so the ways on cannot sit beside it.
 * Nothing moves on by itself, and nothing asks for money. A lesson's results have a quiet Share (share/ShareWin.tsx)
 * in the top corner.
 *
 * A lesson played with hearts says how many it kept, and with any lost, that each mistake taught something. Keeping
 * all three without a miss that cost one is the lesson's moment: the hearts fill one after another with their shine
 * on gold, and only then may the store prompt come (feedback/gameFinished.ts); no other end of a lesson is reported.
 *
 * Every mistake is listed with its question and right answer, folded when there are more than three; a listening
 * mistake shows its clip to replay. Put-off exercises are left out of the score and counted in a note, as on the
 * website.
 */
export function LessonResults({
  results,
  exercises,
  skipped = 0,
  lesson = null,
  moments = NO_MOMENTS,
  offerReminders = false,
  onSave,
  next = null,
  goalDone = false,
  practise = [],
  sitting = null,
  onDone,
  onNext,
  onPractise,
  onPath,
}: Props) {
  const { colors } = useTheme();
  const { t, locale, digits } = useI18n();
  // In right-to-left languages the cards and the lines under them start from the right.
  const dir = useDirection();
  const top = useScreenTopInset();
  const bottom = useScreenBottomInset(spacing.lg);
  const moment = useCelebration({ sound: 'complete' });
  const { plan } = moment;
  const pct = Math.round(results.accuracy * 100);
  const mistakes = results.mistakes ?? [];
  const promptFor = (id: string, prompt?: string) => prompt ?? exercises.find((e) => e.id === id)?.prompt ?? '';
  // A picture answer is named by its catalogue id, so say what it shows instead, in the lesson's language.
  const answerFor = (id: string, correction: string): string => {
    const exercise = exercises.find((e) => e.id === id);
    return exercise?.ask === 'picture' && Object.prototype.hasOwnProperty.call(WORD_PICTURES, correction)
      ? wordPictureName(correction as WordPictureId, exercise.meaningLang)
      : correction;
  };
  const [folded, setFolded] = useState(mistakes.length > MISTAKES_OPEN);
  // By card: every band as tall as the tallest, so the numbers stay level when one band's label wraps, and every label
  // as small as the one whose longest word needs it most, so the three match and none splits a word.
  const [bands, setBands] = useState<ByCard>({});
  const [fits, setFits] = useState<ByCard>({});
  const fitBand = useCallback((index: number, height: number) => setBands((was) => withCard(was, index, Math.ceil(height))), []);
  const fitLabel = useCallback((index: number, fit: number) => setFits((was) => withCard(was, index, fit)), []);
  const band = Math.max(0, ...Object.values(bands));
  const labelFit = Math.min(1, ...Object.values(fits));

  // Hevalo cheers as the haptic lands (`hapticAtMs`), or at once when the moment is skipped.
  const [cheer, setCheer] = useState(false);
  useEffect(() => {
    if (!moment.playing) {
      setCheer(true);
      return;
    }
    const id = setTimeout(() => setCheer(true), plan.hapticAtMs);
    return () => clearTimeout(id);
  }, [moment.playing, plan.hapticAtMs]);
  // And says his word for the lesson once the title has landed (shared reactions.ts); a perfect lesson is known from the results alone.
  const [perfect] = useState(() => lessonMoments(null, null, null, { kind: lesson ? 'lesson' : 'practice', accuracy: results.accuracy, skipped }).perfect === true);
  useEffect(() => sayReactionLater(reactionDelayMs('celebration', !plan.travel), { moment: endMoment(perfect), character: 'hevalo', drawn: true }), [perfect, plan.travel]);
  // Known from the results once, so the moment is reported as they first show and never again.
  const [lost] = useState(() => (results.hearts ? heartsLost(results.hearts, mistakes, exercises) : 0));
  const keptAll = !!results.hearts && lost === 0;
  useEffect(() => {
    if (keptAll) reportGameFinished({ moment: 'won', lesson: true });
  }, [keptAll]);

  // Whether the notification question is due, found out while the results are read (null until known).
  const remindersDue = useReminderOffer(offerReminders);
  // Likewise whether this guest is offered to save their progress, which only a lesson that can open the form does.
  const saveDue = useSaveOffer(lesson !== null && onSave !== undefined);
  // The after-results moments, opened on the way to whichever way on is chosen first.
  const [after, setAfter] = useState<{ steps: AfterResults[]; then: () => void } | null>(null);
  const afterShown = useRef(false);
  // A child has no quests or chests to come back to, so quests an older server still sends are not shown.
  const { isChild } = useAuth();
  const chests = useChestRun(useMemo(() => questRows(null, isChild ? [] : results.quests).filter((row) => row.claimable), [isChild, results.quests]));
  const go = (then: () => void) => () => {
    const steps = afterShown.current
      ? []
      : afterResults({
          chapterDone: results.chapter !== undefined,
          streakKept: moments.streakKept,
          saveDue: saveDue === true,
          remindersDue: remindersDue === true,
        });
    afterShown.current = true;
    if (steps.length > 0) setAfter({ steps, then });
    else then();
  };
  const onward = () => {
    if (!after) return;
    if (after.steps.length > 1) setAfter({ ...after, steps: after.steps.slice(1) });
    else after.then();
  };
  // Android's back leaves as Done does, by way of the after-results moments, and goes on from one of them.
  useHardwareBack(after ? onward : go(onDone));

  const scale = plan.travel ? moment.art.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) : 1;
  const opacity = moment.art.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  const lift = plan.travel ? moment.details.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) : 0;
  // The sun's golds (the website's tone-zer), and a little of the right-answer green.
  const flecks = [colors.gold, '#FFE16A', '#FFBD1F', colors.success];

  if (after?.steps[0] === 'chapter' && results.chapter) {
    return <ChapterMoment chapter={results.chapter} text={lessonShare(t, locale, lesson?.title)} onContinue={onward} />;
  }
  if (after?.steps[0] === 'streak') return <StreakMoment streak={results.streak} goalDone={goalDone} onContinue={onward} />;
  if (after?.steps[0] === 'save' && onSave) return <SaveProgressOffer streak={results.streak.current} onSave={onSave} onNotNow={onward} />;
  if (after?.steps[0] === 'reminders') return <ReminderOffer onDone={onward} />;

  // Its card, once the server has said where the lesson sits.
  const lessonCard = lesson?.id && results.place ? { id: lesson.id, card: { of: 'lesson' as const, ...results.place, garden: null } } : null;
  const canPractise = practise.length > 0 && !!onPractise;
  const actions = resultsActions({ next: next !== null && !!onNext, practise: canPractise, goalDone });
  // Practising the mistakes is offered under them, so the foot keeps to the ways on. It moves there only as the one thing left to do.
  const practiseHere = canPractise && actions.primary !== 'practise' && mistakes.length > 0;
  const secondary = practiseHere && actions.secondary === 'practise' ? null : actions.secondary;
  // The goal row above already says the day's goal is done, so the note under it need not say it again.
  const goalRowSaysDone = moments.goal ? moments.goal.to >= moments.goal.target : moments.goalMet;
  // "Back to your path", where the results offer it and there is a path.
  const backLink = actions.backLink && onPath ? onPath : null;
  const run = (action: ResultsAction): (() => void) =>
    go(() => {
      if (action === 'next' && next && onNext) onNext(next.lessonId);
      else if (action === 'practise' && onPractise) onPractise(practise);
      else onDone();
    });
  const grade = resultsGrade(results.accuracy);
  const gradeWord = t(`lesson.results.grade.${grade}` as TranslationKey);
  // Known from the results alone, so the title never changes once the standing arrives.
  const outcome = resultsOutcome({ perfect: perfect || moments.perfect === true, accuracy: results.accuracy });
  // A review is practice: it finishes as a review, never as a lesson.
  const title = t(
    outcome === 'perfect' ? 'lesson.results.perfect' : outcome === 'great' ? 'lesson.results.great' : lesson ? 'lesson.complete' : 'lesson.results.reviewDone',
  );
  const line = resultsLine({ lesson: lesson !== null, firstCompletion: results.firstCompletion === true, outcome, exercises });
  const ink: ToneColors = { fill: colors.accent, lip: colors.accentLip, ink: colors.textOnAccent, text: colors.accentText };
  const gold: ToneColors = { fill: colors.gold, lip: colors.gold, ink: colors.textOnGold, text: colors.goldText };
  const clock = sitting ? sittingClock(sitting.ms) : null;

  const covered = chests.chest !== null;
  return (
    <View style={styles.screen}>
      <View
        style={[styles.screen, { paddingTop: top }]}
        accessibilityElementsHidden={covered}
        importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}
      >
        <ScrollView contentContainerStyle={styles.body}>
          <Pressable
            onPress={moment.playing ? moment.skip : undefined}
            disabled={!moment.playing}
            accessible={moment.playing}
            accessibilityRole={moment.playing ? 'button' : undefined}
            accessibilityLabel={moment.playing ? t('common.skip') : undefined}
            style={styles.stage}
          >
            {plan.travel ? <GlowRing progress={moment.ring} colour={colors.gold} size={STAGE.height * 0.6} /> : null}
            {plan.travel ? <ConfettiBurst progress={moment.burst} count={BURST.lesson} seed={results.correct * 31 + results.total} colours={flecks} reach={130} /> : null}
            <Animated.View style={{ opacity, transform: [{ scale }] }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <HevaloWindow size={WINDOW} flip={dir.rtl} reaction={cheer ? 'cheer' : null} />
            </Animated.View>
          </Pressable>

          <Animated.View style={[styles.details, { opacity: moment.details, transform: [{ translateY: lift }] }]}>
            <View style={styles.heading}>
              <Text style={[styles.title, { color: colors.goldText }]} accessibilityRole="header">
                {title}
              </Text>
              {line ? (
                <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                  {line.line === 'perfect'
                    ? t('lesson.results.sub.perfect')
                    : line.count === 1
                      ? t('lesson.results.sub.newWords.one')
                      : t('lesson.results.sub.newWords', { count: formatNumber(line.count, locale) })}
                </Text>
              ) : null}
            </View>

            <View style={[styles.cards, { flexDirection: dir.row }]}>
              <StatCard
                index={0}
                band={band}
                onBand={fitBand}
                labelFit={labelFit}
                onLabelFit={fitLabel}
                travel={plan.travel}
                tone={gold}
                icon="bolt"
                label={t('lesson.results.xp')}
                to={results.xpAwarded}
                show={(n) => formatNumber(n, locale)}
                a11yValue={`+${formatNumber(results.xpAwarded, locale)}`}
              />
              {/* With every exercise skipped nothing was scored, so there is no accuracy to show, not a 0%. */}
              {results.total > 0 ? (
                <StatCard
                  index={1}
                  band={band}
                  onBand={fitBand}
                  labelFit={labelFit}
                  onLabelFit={fitLabel}
                  travel={plan.travel}
                  tone={ink}
                  icon="target"
                  label={gradeWord}
                  to={pct}
                  show={(n) => digits(`${n}%`)}
                  a11yLabel={t('lesson.results.accuracy')}
                  a11yValue={`${pct}%, ${gradeWord}, ${t('lesson.results.firstTries', { correct: formatNumber(results.correct, locale), total: formatNumber(results.total, locale) })}`}
                />
              ) : null}
              {sitting && clock ? (
                <StatCard
                  index={results.total > 0 ? 2 : 1}
                  band={band}
                  onBand={fitBand}
                  labelFit={labelFit}
                  onLabelFit={fitLabel}
                  travel={plan.travel}
                  tone={ink}
                  icon="clock"
                  label={t(sittingPace(sitting.ms, sitting.answers) === 'quick' ? 'lesson.results.quick' : 'lesson.results.time')}
                  to={clock.minutes * 60 + clock.seconds}
                  show={(n) => clockWords(n, locale)}
                  a11yValue={t('lesson.results.timeSpoken', { minutes: formatNumber(clock.minutes, locale), seconds: formatNumber(clock.seconds, locale) })}
                />
              ) : null}
            </View>

            <LessonChest run={chests} />
            <Rows moments={moments} travel={plan.travel} garden={results.garden ?? null} hearts={results.hearts ?? null} keptAll={keptAll} lost={lost} />

            {actions.stopHere ? (
              <Text style={[styles.note, { color: colors.textPrimary }]}>{t(goalRowSaysDone ? 'lesson.results.stopOrGo' : 'lesson.results.goalDoneStop')}</Text>
            ) : null}

            {skipped > 0 ? <Text style={[styles.note, { color: colors.textSecondary }]}>{skipped === 1 ? t('lesson.skipped.one') : t('lesson.skipped', { count: formatNumber(skipped, locale) })}</Text> : null}

            {mistakes.length > 0 ? (
              <View style={[styles.mistakes, { backgroundColor: colors.controlTrack }]}>
                <Pressable
                  onPress={() => setFolded((f) => !f)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !folded }}
                  style={({ pressed }) => [styles.mistakesHead, { flexDirection: dir.row }, pressed && styles.pressed]}
                >
                  <Text style={[styles.mistakesTitle, dir.text, { color: colors.textPrimary }]}>
                    {countedWord(t('lesson.review'), formatNumber(mistakes.length, locale))}
                  </Text>
                  <View style={folded ? null : styles.turned}>
                    <Icon name="chevron-down" size={18} color={colors.textSecondary} />
                  </View>
                </Pressable>
                <Reveal open={!folded} gap={spacing.md}>
                  <View style={styles.mistakeRows}>
                    {mistakes.map((m) => {
                      const prompt = promptFor(m.exerciseId, m.prompt);
                      const exercise = exercises.find((e) => e.id === m.exerciseId);
                      const clip = exercise?.type === 'listening' ? exercise.audioUrl : undefined;
                      return (
                        <View key={m.exerciseId} style={styles.mistakeRow}>
                          {prompt ? <Text style={[styles.mistakePrompt, dir.free, { color: colors.textSecondary }]}>{prompt}</Text> : null}
                          {m.correction ? (
                            <View style={[styles.answerLine, { flexDirection: dir.row }]}>
                              {clip ? <HearAgain url={clip} /> : null}
                              <Text style={[styles.mistakeAnswer, styles.answerWords, dir.text, { color: colors.textPrimary }]}>
                                {/* The answer is isolated from the words round it, so an English answer in a Soranî line keeps its full stop at its end. */}
                                {t('lesson.answer')} <Text style={styles.mistakeAnswerValue}>{`⁨${answerFor(m.exerciseId, m.correction)}⁩`}</Text>
                              </Text>
                            </View>
                          ) : null}
                        </View>
                      );
                    })}
                  </View>
                </Reveal>
                {practiseHere ? (
                  <View style={styles.practise}>
                    <ClayButton label={t(ACTION_WORDS.practise)} tone="primary" variant="outline" onPress={run('practise')} />
                  </View>
                ) : null}
              </View>
            ) : null}
          </Animated.View>

          {/* Beside Hevalo's window, where a page keeps its icon buttons; it scrolls away with him. */}
          {lesson ? (
            <Animated.View style={[styles.share, dir.rtl ? { left: spacing.md } : { right: spacing.md }, { opacity: moment.details }]}>
              {lessonCard ? (
                <ShareCardWin text={lessonShare(t, locale, lesson.title)} card={lessonCard} corner testID="lesson-share" />
              ) : (
                <ShareWin text={lessonShare(t, locale, lesson.title)} corner testID="lesson-share" />
              )}
            </Animated.View>
          ) : null}
        </ScrollView>

        {/* Where Check was: the main way on at the foot, under the other. */}
        <View style={[styles.bar, { paddingBottom: bottom, backgroundColor: colors.barFill, borderTopColor: colors.separator }]}>
          {backLink ? (
            <Pressable onPress={go(backLink)} accessibilityRole="button" hitSlop={4} style={({ pressed }) => [styles.back, pressed && styles.pressed]}>
              <Text style={[styles.backText, { color: colors.textSecondary }]}>{t('lesson.results.backToPath')}</Text>
            </Pressable>
          ) : null}
          {secondary ? <ClayButton label={t(ACTION_WORDS[secondary])} tone="primary" variant="outline" size="large" onPress={run(secondary)} /> : null}
          <ClayButton label={t(ACTION_WORDS[actions.primary])} tone="primary" size="large" onPress={run(actions.primary)} />
        </View>
      </View>
      {/* Over the results, which stay as they were read underneath. */}
      {chests.chest ? (
        <View style={StyleSheet.absoluteFill}>
          <ChestScreen key={chests.chest.id} questId={chests.chest.id} tier={chests.chest.chest} onDone={chests.close} />
        </View>
      ) : null}
    </View>
  );
}

/**
 * How many hearts a lesson lost on the way: every miss that cost one, even where a potion filled them again, and never
 * fewer than are missing now. None lost is the moment of keeping them all. A mistake whose exercise is not known is
 * taken to have cost one.
 */
function heartsLost(hearts: Hearts, mistakes: readonly { exerciseId: string }[], exercises: readonly Exercise[]): number {
  const costly = mistakes.filter((m) => {
    const item = exercises.find((e) => e.id === m.exerciseId);
    return !item || costsHeart(item.type, false, item.review);
  }).length;
  return Math.max(costly, hearts.max - hearts.left);
}

/** Whole seconds as m:ss, in the reader's own digits. */
function clockWords(totalSeconds: number, locale: Locale): string {
  const { minutes, seconds } = sittingClock(totalSeconds * 1000);
  let ss: string;
  try {
    ss = numberText(seconds, locale, { minimumIntegerDigits: 2 });
  } catch {
    ss = String(seconds).padStart(2, '0');
  }
  return `${formatNumber(minutes, locale)}:${ss}`;
}

/** The narrowest phone whose cards have room for an icon beside a number as wide as "100%". */
const ICON_ROOM = 360;

/** The play mark beside a listening mistake's answer, drawn smaller than a fingertip but reaching one. */
const HEAR = 32;

/** A listening mistake's clip as a play mark beside its answer. Nothing where this host cannot play it or it fails to load. */
function HearAgain({ url }: { url: string }): React.JSX.Element | null {
  const { t } = useI18n();
  const audio = useAudio(url);
  if (!audio.supported || audio.error) return null;
  return (
    <Pressable
      onPress={() => audio.play(1)}
      accessibilityRole="button"
      accessibilityLabel={t('lesson.listen.play')}
      reachSize={{ width: HEAR, height: HEAR }}
      style={({ pressed }) => pressed && styles.pressed}
      testID="mistake-hear"
    >
      <PlayDisc size={HEAR} playing={audio.playing} />
    </Pressable>
  );
}

/** A number per card, by its index. */
type ByCard = Readonly<Record<number, number>>;

/** `was` with card `index` set to `value`, or `was` itself where it already holds it, so nothing renders again. */
function withCard(was: ByCard, index: number, value: number): ByCard {
  return was[index] === value ? was : { ...was, [index]: value };
}

/** The band's padding: above and below its label, and either side of it. */
const BAND_PAD = 5;
const BAND_SIDE = 4;
/** A point to spare, so rounding never sends a last letter onto a line of its own. */
const LABEL_SLACK = 1;

/**
 * One of the three cards: a coloured band naming what it counts, over a framed icon and number counting up. They
 * rise in one after another; under Reduce Motion they show the final number at once. A band label wraps only between
 * words: each card measures its longest word unseen and reports how far its label must shrink for that word to fit,
 * and every label takes the smallest of those (`labelFit`). Every band matches the tallest, below `ICON_ROOM` the icon
 * steps aside so "100%" is never cut, and a number still too wide is set a little smaller.
 */
function StatCard({
  index,
  band,
  onBand,
  labelFit,
  onLabelFit,
  travel,
  tone,
  icon,
  label,
  to,
  show,
  a11yLabel,
  a11yValue,
}: {
  index: number;
  /** The height every band is given: the tallest one's. */
  band: number;
  /** Reports this band's own height, its label's and its padding, whatever height the band is given. */
  onBand: (index: number, height: number) => void;
  /** How far every label is shrunk: the smallest any card needs. */
  labelFit: number;
  /** Reports how far this label must shrink for its longest word to fit on a line. */
  onLabelFit: (index: number, fit: number) => void;
  travel: boolean;
  tone: ToneColors;
  icon: IconName;
  label: string;
  /** The number it counts up to. */
  to: number;
  /** How a number in progress is written. */
  show: (n: number) => string;
  /** The screen-reader name, where the band's label is not enough. */
  a11yLabel?: string;
  /** Read as the final number, not the one it is counting through. */
  a11yValue: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const roomy = usePageWidth() >= ICON_ROOM;
  const words = useMemo(() => [...new Set(label.split(/\s+/).filter(Boolean))], [label]);
  const [room, setRoom] = useState(0);
  const [widest, setWidest] = useState(0);
  useEffect(() => {
    if (room <= 0 || widest <= 0) return;
    onLabelFit(index, widest + LABEL_SLACK > room ? Math.floor(((room - LABEL_SLACK) / widest) * 100) / 100 : 1);
  }, [widest, room, index, onLabelFit]);
  const delayMs = RESULTS_TIMING.tilesAtMs + index * RESULTS_TIMING.tileStaggerMs;
  const shown = useCountUp(to, { delayMs: travel ? delayMs : 0 });
  const rise = useAnimated(travel ? 0 : 1);
  useEffect(() => {
    // Under Reduce Motion (the answer may arrive just after the results open) it is simply there.
    if (!travel) {
      rise.setValue(1);
      return;
    }
    const run = timing(rise, 1, duration.slow, { delay: delayMs });
    run.start();
    return () => run.stop();
  }, [travel, delayMs, rise]);
  const translateY = rise.interpolate({ inputRange: [0, 1], outputRange: [12, 0] });
  return (
    <Animated.View
      style={[styles.card, { backgroundColor: tone.fill, opacity: rise, transform: [{ translateY }] }]}
      accessible
      accessibilityLabel={`${a11yLabel ?? label}: ${a11yValue}`}
    >
      <View style={[styles.cardBand, { minHeight: band }]} onLayout={(e) => setRoom(e.nativeEvent.layout.width - BAND_SIDE * 2)}>
        <Text
          style={[styles.cardLabel, { color: tone.ink, fontSize: fitted(typography.sizes.text, labelFit) }]}
          numberOfLines={2}
          // The measured fit can fall short where a script's letters join wider than the word measured alone (a Soranî
          // label on a narrow phone); the phone then shrinks the label rather than cut a word.
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={1.2}
          onLayout={(e) => onBand(index, e.nativeEvent.layout.height + BAND_PAD * 2)}
        >
          {label}
        </Text>
        <WordRuler words={words} style={styles.cardLabel} maxFontSizeMultiplier={1.2} onWidths={(widths) => setWidest(Math.max(...widths))} />
      </View>
      <View style={[styles.cardBody, { flexDirection: dir.row, backgroundColor: colors.surface }]}>
        {roomy ? <Icon name={icon} size={20} color={tone.text} /> : null}
        <Text style={[styles.cardValue, { color: tone.text }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} maxFontSizeMultiplier={1.3}>
          {show(shown)}
        </Text>
      </View>
    </Animated.View>
  );
}

/**
 * What else the lesson moved: the hearts it kept (and, with any lost, that each miss taught something), today's goal from its old to its new place (at `goalAtMs`), then the
 * league place, a new level, a child's gems, any keepsake it set down in the garden and what its learning day brought there fading in. A row whose
 * numbers could not be read is left out, never guessed.
 */
function Rows({
  moments,
  travel,
  garden,
  hearts,
  keptAll,
  lost,
}: {
  moments: LessonMoments;
  travel: boolean;
  /** What the lesson did in the garden; null on a replay or from a server without gardens. */
  garden: GardenLesson | null;
  hearts: Hearts | null;
  keptAll: boolean;
  /** Hearts lost on the way, potions or not. */
  lost: number;
}): React.JSX.Element | null {
  const { colors, scheme } = useTheme();
  // A goal met is earned, so it is gold.
  const gold = hueSteps(scheme, 'gold');
  const { t, locale } = useI18n();
  const dir = useDirection();
  const goal = moments.goal ?? null;
  const keepsakes = garden?.keepsakes ?? [];
  // The gems it paid a child's profile.
  const gems = garden?.gewher ?? 0;
  // What the oven and the mill finished with it.
  const made = (garden?.made ?? []).filter(isGardenGood);
  // The animal that found what it likes there.
  const came = isVisitor(garden?.came) ? garden.came : null;
  // The postcard the pigeon brought with it.
  const mail = isPostcard(garden?.card) ? garden.card : null;
  // What the learning day this lesson counted brought to the garden in its first week.
  const news = garden?.days ? newOnDay(t, garden.days, (n) => formatNumber(n, locale)) : [];
  const tier = moments.league ? knownTier(moments.league.tier) : null;
  const league = moments.league && tier ? moments.league : null;
  const opened = useRef(Date.now());
  const [goalXp, setGoalXp] = useState<number | null>(goal ? (travel ? goal.from : goal.to) : null);
  const rows = useAnimated(travel ? 0 : 1);

  // The goal ring moves on once the tiles are in, or as soon as the numbers arrive after that.
  const from = goal?.from ?? null;
  const to = goal?.to ?? null;
  useEffect(() => {
    if (from === null || to === null) return;
    if (!travel) {
      setGoalXp(to);
      return;
    }
    setGoalXp((was) => was ?? from);
    const id = setTimeout(() => setGoalXp(to), Math.max(duration.progress, RESULTS_TIMING.goalAtMs - (Date.now() - opened.current)));
    return () => clearTimeout(id);
  }, [from, to, travel]);

  // The league, the level and the garden fade in after the goal, whenever their numbers arrive.
  const later = league !== null || moments.level !== null || gems > 0 || made.length > 0 || came !== null || mail !== null || keepsakes.length > 0 || news.length > 0;
  useEffect(() => {
    if (!later) return;
    if (!travel) {
      rows.setValue(1);
      return;
    }
    const run = timing(rows, 1, RESULTS_TIMING.rowsMs, { delay: Math.max(0, RESULTS_TIMING.rowsAtMs - (Date.now() - opened.current)) });
    run.start();
    return () => run.stop();
  }, [later, travel, rows]);

  if (!hearts && !goal && !moments.goalMet && !league && moments.level === null && gems === 0 && made.length === 0 && came === null && mail === null && keepsakes.length === 0 && news.length === 0) return null;
  const met = goal ? goal.to >= goal.target : moments.goalMet;
  const goalWords = met
    ? t('learn.today.goalMet')
    : goal
      ? t('lesson.results.goal', { earned: formatNumber(goal.to, locale), goal: formatNumber(goal.target, locale) })
      : null;
  const leagueWords = league
    ? t('lesson.results.league', {
        xp: formatNumber(league.gainedXp, locale),
        rank: formatNumber(league.toRank, locale),
        league: t('leagues.leagueName', { tier: leagueName(t, tier!) }),
      })
    : null;
  const learned = hearts && !keptAll && lost > 0 ? (lost === 1 ? t('hearts.lost.one') : t('hearts.lost', { count: formatNumber(lost, locale) })) : null;

  return (
    <View style={styles.rows} accessibilityLiveRegion="polite">
      {hearts ? (
        <View
          style={[styles.row, { flexDirection: dir.row, backgroundColor: keptAll ? gold.wash : colors.controlTrack }]}
          accessible
          accessibilityLabel={
            keptAll
              ? t('hearts.keptAll')
              : [`${t('hearts.kept')}: ${t('hearts.left', { left: formatNumber(hearts.left, locale), max: formatNumber(hearts.max, locale) })}`, learned]
                  .filter(Boolean)
                  .join('. ')
          }
          testID={keptAll ? 'lesson-hearts-kept-all' : 'lesson-hearts-kept'}
        >
          {/* Every heart kept fills again with its shine as the rows arrive; any other count simply stands. */}
          <HeartRow hearts={hearts} size={KEPT_HEART} fillFrom={keptAll && travel ? 0 : undefined} startMs={RESULTS_TIMING.rowsAtMs} testID="kept-heart" />
          <View style={styles.rowStack}>
            <Text style={[styles.rowHead, dir.text, { color: colors.textPrimary }]}>{t(keptAll ? 'hearts.keptAll' : 'hearts.kept')}</Text>
            {learned ? (
              <Text style={[styles.rowNote, dir.text, { color: colors.textSecondary }]} testID="lesson-hearts-learned">
                {learned}
              </Text>
            ) : null}
          </View>
        </View>
      ) : null}
      {goalWords ? (
        <View style={[styles.row, { flexDirection: dir.row, backgroundColor: met ? gold.wash : colors.controlTrack }]} accessible accessibilityLabel={goalWords}>
          {goal && goalXp !== null ? (
            <GoalRing xp={goalXp} goal={goal.target} size={36} tint={[colors.gold, colors.goldText]} showNumbers={false} period="day" />
          ) : (
            <Icon name="seal-check" size={18} color={gold.deep} />
          )}
          <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]}>{goalWords}</Text>
        </View>
      ) : null}
      {league ? (
        <Animated.View style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack, opacity: rows }]} accessible accessibilityLabel={leagueWords!}>
          <Icon name="trophy" size={18} color={colors.goldText} grows />
          <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]}>{leagueWords}</Text>
          {league.toRank < league.fromRank ? (
            // A place won is earned, in the trophy's gold beside it.
            <Text style={[styles.rowUp, { color: colors.goldText }]}>{t('lesson.results.leagueUp', { rank: formatNumber(league.toRank, locale) })}</Text>
          ) : null}
        </Animated.View>
      ) : null}
      {moments.level !== null ? (
        <Animated.View style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack, opacity: rows }]}>
          <Icon name="star-fill" size={18} color={colors.gold} grows />
          <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]}>{t('lesson.levelUp', { level: formatNumber(moments.level, locale) })}</Text>
        </Animated.View>
      ) : null}
      {gems > 0 ? (
        <Animated.View style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack, opacity: rows }]} testID="lesson-gems">
          <Icon name="gem" size={22} />
          <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]}>{t('garden.harvested', { count: formatNumber(gems, locale) })}</Text>
        </Animated.View>
      ) : null}
      {made.map((good) => (
        <Animated.View key={good} style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack, opacity: rows }]} testID={`lesson-made-${good}`}>
          <Image
            source={GARDEN_PICTURE_FILES[wantPictureOf(good)]}
            style={styles.keepsake}
            resizeMode="contain"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]}>{t('garden.made', { name: wantNamed(t, good).name })}</Text>
        </Animated.View>
      ))}
      {came ? (
        <Animated.View style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack, opacity: rows }]} testID={`lesson-came-${came}`}>
          <Image
            source={GARDEN_PICTURE_FILES[visitorAlbumPictureOf(came)]}
            style={styles.keepsake}
            resizeMode="contain"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]}>{visitorCame(t, came)}</Text>
        </Animated.View>
      ) : null}
      {mail ? (
        <Animated.View style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack, opacity: rows }]} testID="lesson-card">
          <Image source={GARDEN_PICTURE_FILES['mail-pigeon']} style={styles.keepsake} resizeMode="contain" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
          <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]}>{t('garden.card.came')}</Text>
        </Animated.View>
      ) : null}
      {keepsakes.map((key) => (
        <Animated.View key={key} style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack, opacity: rows }]} testID={`lesson-keepsake-${key}`}>
          <Image
            source={GARDEN_PICTURE_FILES[key]}
            style={styles.keepsake}
            resizeMode="contain"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          />
          <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]}>{t('garden.keepsake.arrived', { name: kindNamed(t, key).name })}</Text>
        </Animated.View>
      ))}
      {news.map((line, i) => (
        <Animated.View key={line} style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.controlTrack, opacity: rows }]} testID={`lesson-garden-new-${i}`}>
          <Icon name="gift" size={18} color={colors.primary} grows />
          <Text style={[styles.rowText, dir.text, { color: colors.textPrimary }]}>{line}</Text>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  body: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: spacing.xs,
  },
  stage: { width: STAGE.width, height: STAGE.height, alignItems: 'center', justifyContent: 'flex-end' },
  share: { position: 'absolute', top: spacing.sm },
  details: { alignSelf: 'stretch', alignItems: 'center', gap: spacing.md },
  heading: { alignItems: 'center', gap: spacing.xs },
  title: { ...display(typography.sizes.title), textAlign: 'center' },
  subtitle: { fontSize: typography.sizes.text, lineHeight: 24, textAlign: 'center' },
  note: { fontSize: typography.sizes.text, textAlign: 'center' },
  cards: { alignSelf: 'stretch', gap: spacing.sm + 2, marginTop: spacing.xs },
  // A coloured band over the framed body; the band's fill is the frame.
  card: { flex: 1, minWidth: 0, borderRadius: radii.lg, padding: 3, paddingTop: 0 },
  cardBand: { justifyContent: 'center', paddingVertical: BAND_PAD, paddingHorizontal: BAND_SIDE },
  cardLabel: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  cardBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radii.lg - 3, paddingVertical: spacing.sm + 6, paddingHorizontal: spacing.xs },
  cardValue: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
  rows: { alignSelf: 'stretch', gap: spacing.sm },
  row: { alignItems: 'center', gap: spacing.sm, borderRadius: radii.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, minHeight: 48 },
  rowText: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  rowStack: { flex: 1, gap: 2 },
  keepsake: { width: KEEPSAKE, height: KEEPSAKE },
  rowHead: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  rowNote: { fontSize: typography.sizes.text },
  rowUp: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  mistakes: { alignSelf: 'stretch', gap: spacing.md, borderRadius: radii.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.md },
  mistakeRows: { gap: spacing.md },
  practise: { paddingBottom: spacing.xs },
  mistakesHead: { alignItems: 'center', justifyContent: 'space-between', minHeight: MIN_TOUCH_TARGET },
  turned: { transform: [{ rotate: '180deg' }] },
  mistakesTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  mistakeRow: { gap: spacing.xs },
  mistakePrompt: { fontSize: typography.sizes.text },
  mistakeAnswer: { fontSize: typography.sizes.text },
  // A listening mistake's play mark at the start of its answer, the words wrapping beside it.
  answerLine: { alignItems: 'center', gap: spacing.sm },
  answerWords: { flex: 1 },
  mistakeAnswerValue: { fontWeight: typography.weights.bold },
  pressed: { opacity: pressedDim },
  // The lesson's bar at the foot, under its hairline, where Check was.
  bar: { paddingHorizontal: spacing.md, paddingTop: spacing.md - 2, gap: spacing.sm, borderTopWidth: CARD.edge },
  // Side by side and centred, or stacked when the text size leaves no room.
  back: { alignSelf: 'center', minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.md },
  backText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textDecorationLine: 'underline' },
});
