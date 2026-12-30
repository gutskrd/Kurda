import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Platform, StyleSheet, View, type TextStyle, type ViewStyle } from 'react-native';
import { Text } from '../../theme/Text';
import { Pressable } from '../../theme/Pressable';
import { answerDiff, isSoraniDialect, type DiffSegment, type ExerciseType, type LessonLang, type RecordingVoice } from '@kurda/shared';
import { radii, spacing, typography } from '../../theme/tokens';
import { PaletteScope, useTheme } from '../../theme/ThemeProvider';
import { ClayButton } from '../../theme/glass';
import { TileButton } from '../../theme/Tile';
import { display } from '../../theme/fonts';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';
import { VERDICT_TIMING, feedbackTitle, type Feedback } from '../player';
import { useAudio, type AudioControls } from '../useAudio';
import { useFontScale } from '../../a11y/useFontScale';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { MIN_TOUCH_TARGET, decorative } from '../../a11y/a11y';
import { springTo, timing } from '../../theme/animate';
import { duration, pressedDim } from '../../theme/motion';
import { Icon } from '../../theme/Icon';
import { DrawnCheck } from '../../theme/MotionParts';
import { useBarRoom } from '../../navigation/tabBarLayout';
import { useDirection } from '../../reports/direction';
import { autoplayOn } from '../../feedback/autoplayPref';
import { CHARACTER_SIZE, SpeakingCharacter, knownVoice, type CharacterReaction } from '../../characters/SpeakingCharacter';
import type { WindowSpeech } from '../../characters/CharacterWindow';
import { HevaloWindow } from '../../characters/HevaloWindow';
import { useValley } from '../ValleyScope';
import { CARD, PORTRAIT_PALETTES } from '../valley';
import { usePageWidth } from '../../theme/pageWidth';
import { meaningText } from '../meaningText';
import { TipsBulb } from './TipsBulb';

/** Hevalo's window height in the sheet when he comes in to react: a little smaller than a voice's character. */
const STAND_IN = 96;

/** Hevalo's round portrait beside the verdict, with the verdict's mark pinned to its foot. */
const PORTRAIT = 58;
const MARK = 24;

/** The hairline along the bar's top, between the lesson and its foot. */
const EDGE = CARD.edge;

/** The tips' lamp beside the verdict, a little smaller than in the bar. */
const WHY_BULB = 30;

/** How wide the page is where the lamp's word fits beside the verdict in every language. */
const WORDED = 360;

/** A line of an answer, which its mark is centred on. */
const LINE = 24;

/** Answer types the learner types or builds, compared word by word with the right answer (`answerDiff`, as on the website). */
const TYPED: ReadonlySet<ExerciseType | undefined> = new Set<ExerciseType | undefined>(['translate', 'writing', 'listening']);

interface Props {
  /** Null while the learner is still answering. */
  feedback: Feedback | null;
  canCheck: boolean;
  submitting: boolean;
  onCheck: () => void;
  onContinue: () => void;
  /** The exercise submits itself as it completes (pairs graded as made), so there is no Check. */
  answersItself?: boolean;
  /** The exercise's character reacts on its own stage above, so the banner needs no second one. */
  staged?: boolean;
  /** Hevalo, reacting where nobody else is on screen: a cheer, or a curious tilt at a miss. */
  standIn?: CharacterReaction | null;
  /** The right answer is marked where it was chosen from (an option, a picture, a word), so the bar does not repeat it. */
  answerInPlace?: boolean;
  /** The course's variety of Kurdish, so answers are set in its direction. */
  dialect?: string | null;
  /**
   * The answer is a meaning in this lesson language rather than Kurdish (a to-English item, a meaning chosen): it is
   * compared as that language is graded and set its way, right to left for Arabic and Soranî.
   */
  meaningAnswer?: LessonLang | null;
  /** The kind of slip a typed miss was, in words: "Only the marks differ: e → ê". */
  hint?: string | null;
  /** A Kurdish word of praise for a right answer, with its meaning under it. */
  praise?: string | null;
  /** Opens the skill's tips after a miss: "Why? Read the tips". */
  onWhy?: () => void;
  /** "Can't listen now" / "Can't speak now", at the bar's start while answering. */
  putOff?: { label: string; onPress: () => void } | null;
  /** What was just put off for the rest of the lesson, shown for a few seconds with an undo. */
  putAway?: { label: string; onUndo: () => void } | null;
  /** This miss cost the lesson's last heart: said in one calm line, the way on still Continue. */
  lastHeart?: boolean;
  /** The one light line under a costly miss (player.ts `missLine`). */
  missLine?: TranslationKey | null;
  /** A right first answer to an item most learners at this level miss, which earns a word of its own. */
  hardWon?: boolean;
  /** How much of the page above the verdict lies over beyond what Check took, in points; 0 once it has gone. */
  onCover?: (points: number) => void;
  /** The answer's own recording while it plays, and null once it is over. */
  onSaid?: (speech: WindowSpeech | null) => void;
}

/**
 * The lesson's action bar along the foot under a hairline. While answering it holds Check and the put-off action;
 * once graded it springs up as the verdict bar in green or warm red with Continue exactly where Check was, so the
 * thumb never moves. Self-submitting exercises have no Check.
 *
 * The verdict sits beside Hevalo's small portrait in words and a mark (a check that pops and draws itself, or a quiet
 * cross), never colour alone, and is read as one sentence. A spoken answer the learner found not right yet is no
 * mistake: its bar is green like any other they judged, without a mark, and the line and its recording are still on the
 * page above. A typed answer is shown above the right one with what differs marked (a word left out, or the letters of
 * a near miss) and the kind of slip explained. Under it stands one line at most, and the tips are a small "Why?" beside
 * the verdict, so the panel leaves the question in sight. The native recording plays itself shortly after the verdict
 * unless turned off (Settings → Sounds).
 *
 * Hevalo pops up in his window instead of the portrait only where nobody else is on screen: on the first answer, on
 * a miss (curious, never sad) and at run milestones. Under Reduce Motion the bar fades in and the badge does not pop.
 * Both stay clear of the home indicator.
 */
export function FeedbackFooter(props: Props): React.JSX.Element {
  const { feedback, canCheck, submitting, onCheck, answersItself = false, putOff = null, putAway = null, onCover, onSaid } = props;
  // The last verdict goes on being drawn while it slides away, as it was.
  const last = useRef(props);
  if (feedback) last.current = props;
  const {
    feedback: shown,
    onContinue,
    staged = false,
    standIn = null,
    answerInPlace = false,
    dialect,
    meaningAnswer = null,
    hint = null,
    praise = null,
    onWhy,
    lastHeart = false,
    missLine = null,
    hardWon = false,
  } = last.current;
  const { colors } = useTheme();
  const valley = useValley();
  const { t } = useI18n();
  const reduce = useReducedMotion();
  const slide = useRef(new Animated.Value(0)).current;
  const [height, setHeight] = useState(0);
  const [barHeight, setBarHeight] = useState(0);
  const [stage, setStage] = useState<'away' | 'rising' | 'up' | 'leaving'>('away');
  const model = useAudio(feedback?.modelAudioUrl);
  const hears = useRef(false);
  if (feedback) hears.current = model.supported && feedback.exerciseType !== 'speaking';
  // Told to the question's window, where whoever says it stands.
  const { playing, clock, source } = model;
  const by = feedback?.modelAudioVoice;
  useEffect(() => {
    onSaid?.(playing && by ? { player: clock, playing, source, voice: by } : null);
  }, [playing, clock, source, by, onSaid]);
  useEffect(() => () => onSaid?.(null), [onSaid]);
  const { bottom } = useBarRoom(spacing.lg);
  const dir = useDirection();
  const kurdish: TextStyle = isSoraniDialect(dialect) ? { writingDirection: 'rtl' } : { writingDirection: 'ltr' };
  // a meaning is set as its own language reads, whatever the course's Kurdish does
  const meaning = meaningAnswer ? meaningText(meaningAnswer) : null;
  const answerStyle: TextStyle = meaning ? meaning.style : kurdish;

  // Springs up from below over Check as the verdict arrives, and slides back down off it; fades in place under Reduce Motion.
  const shownBefore = useRef(false);
  useEffect(() => {
    if (!feedback && !shownBefore.current) return;
    shownBefore.current = feedback !== null;
    setStage(feedback ? 'rising' : 'leaving');
    if (feedback) slide.setValue(0);
    const run = !feedback || reduce ? timing(slide, feedback ? 1 : 0, duration.base) : springTo(slide, 1, 'release');
    run.start(({ finished }) => {
      if (!finished) return;
      setStage(feedback ? 'up' : 'away');
      if (!feedback) setHeight(0);
    });
    return () => run.stop();
  }, [feedback, slide, reduce]);
  // The verdict lies over the page instead of pushing it up, so nothing in it is cut off before the verdict is there.
  const covered = Math.max(0, height - barHeight);
  useEffect(() => onCover?.(covered), [covered, onCover]);
  useEffect(() => () => onCover?.(0), [onCover]);

  // The native recording plays a moment after the verdict once loaded, except for a spoken answer (just heard beside
  // it) or when the learner asked for quiet.
  const verdictAt = useRef(0);
  const said = useRef<Feedback | null>(null);
  useEffect(() => {
    if (feedback) verdictAt.current = Date.now();
  }, [feedback]);
  const loaded = model.clock !== null;
  const { play } = model;
  useEffect(() => {
    if (!feedback || !loaded || said.current === feedback || feedback.exerciseType === 'speaking' || !autoplayOn()) return;
    const id = setTimeout(() => {
      said.current = feedback;
      play(1);
    }, Math.max(0, VERDICT_TIMING.modelAtMs - (Date.now() - verdictAt.current)));
    return () => clearTimeout(id);
  }, [feedback, loaded, play]);

  // One sentence for screen readers: the verdict in the reader's words, then the praise.
  const verdict = shown ? t(feedbackTitle(shown)) : '';
  const spoken = praise ? `${verdict}. ${praise}` : verdict;
  // Android reads the verdict's live region as it appears; iOS has no live regions, so VoiceOver is told the verdict.
  useEffect(() => {
    if (feedback && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility?.(spoken);
  }, [feedback, spoken]);

  // Nothing to show (self-submitting pairs): no bar, only the room at the foot.
  const bare = answersItself && !putAway && !putOff;
  const bar =
    feedback && stage === 'up' ? null : (
      <View
        key="bar"
        onLayout={(e) => setBarHeight(e.nativeEvent.layout.height)}
        style={[
          styles.footer,
          { paddingBottom: bottom },
          !bare && { backgroundColor: valley.bar, borderTopColor: valley.line, borderTopWidth: EDGE },
          feedback && styles.over,
          feedback && styles.untouched,
        ]}
        {...(feedback ? decorative() : null)}
      >
        {putAway ? (
          // Shown where the learner is looking, long enough to change their mind.
          <View style={[styles.aside, { flexDirection: dir.row }]} accessibilityLiveRegion="polite">
            <Text style={[styles.asideText, dir.text, { color: colors.textSecondary }]}>{putAway.label}</Text>
            <Pressable onPress={putAway.onUndo} accessibilityRole="button" hitSlop={6} style={({ pressed }) => [styles.link, pressed && styles.pressed]}>
              <Text style={[styles.undo, { color: colors.textPrimary }]}>{t('common.undo')}</Text>
            </Pressable>
          </View>
        ) : putOff ? (
          <View style={[styles.aside, styles.centred]}>
            <Pressable
              onPress={putOff.onPress}
              disabled={submitting}
              accessibilityRole="button"
              accessibilityState={{ disabled: submitting }}
              hitSlop={6}
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            >
              <Text style={[styles.linkText, { color: colors.textSecondary }]}>{putOff.label}</Text>
            </Pressable>
          </View>
        ) : null}
        {answersItself ? null : <TileButton label={t('lesson.check')} busy={submitting} disabled={!canCheck} onPress={onCheck} />}
      </View>
    );
  if (!shown || (!feedback && stage === 'away')) return <View>{bar}</View>;

  const spokenAnswer = shown.exerciseType === 'speaking';
  const good = shown.accepted || spokenAnswer;
  const mark = shown.accepted || !spokenAnswer;
  const tint = good ? colors.success : colors.danger;
  const headline = praise ?? verdict;
  // From just below the screen: its own height once measured, and further than any sheet until then.
  const translateY = reduce ? 0 : slide.interpolate({ inputRange: [0, 1], outputRange: [height || 600, 0] });
  // One line, the one that matters most: a heart gone, a hard one got right, a light word, or that it comes back.
  const line: TranslationKey | null = lastHeart ? 'hearts.last' : hardWon ? 'lesson.hardOneRight' : (missLine ?? (shown.comesBack ? 'lesson.comesBack' : null));
  const typed = TYPED.has(shown.exerciseType) && shown.given !== undefined && !!shown.correction;
  const diff = typed ? answerDiff(shown.given!, shown.correction!, meaningAnswer ?? undefined) : null;
  const voice = staged ? null : knownVoice(shown.modelAudioVoice);

  // Hevalo in his window when he comes in to react; otherwise quiet in his round portrait with the verdict's mark.
  const inWindow = !!standIn && !voice;
  const verdictBlock = (
    <View style={styles.verdict}>
      <View style={[styles.titleRow, { flexDirection: dir.row }]}>
        {!inWindow ? (
          <Portrait good={good} end={dir.rtl}>
            {mark ? <Badge good={good} size={MARK} rim={valley.card} /> : null}
          </Portrait>
        ) : mark ? (
          <Badge good={good} />
        ) : null}
        <View style={[styles.titles, dir.rtl && styles.titlesEnd]}>
          <Text accessibilityLiveRegion="polite" accessibilityLabel={spoken} style={[styles.bannerTitle, praise ? kurdish : dir.text, { color: tint }]}>
            {headline}
          </Text>
          {praise ? (
            <Text style={[styles.gloss, dir.text, { color: colors.textSecondary }]} importantForAccessibility="no" accessibilityElementsHidden>
              {t('lesson.fb.praiseGloss')}
            </Text>
          ) : null}
        </View>
        {onWhy && !good ? <WhyButton onPress={onWhy} /> : null}
      </View>
      {diff ? (
        <View style={styles.compare}>
          <Answer said={t('lesson.fb.yours')} right={false} segments={diff.given} style={answerStyle} lang={meaning?.lang} row={dir.row} />
          <Answer said={t('lesson.fb.right')} right segments={diff.expected} style={answerStyle} lang={meaning?.lang} row={dir.row} />
        </View>
      ) : shown.correction && !answerInPlace && !spokenAnswer ? (
        <Answer said={t('lesson.answer')} right segments={[{ text: shown.correction, differs: false }]} style={meaning ? meaning.style : dir.free} lang={meaning?.lang} row={dir.row} />
      ) : null}
      {hint ? <Text style={[styles.note, dir.text, { color: colors.textPrimary }]}>{hint}</Text> : null}
      {line ? <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t(line)}</Text> : null}
    </View>
  );

  const banner = (
    <Animated.View
      key="verdict"
      onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      style={[
        styles.banner,
        styles.over,
        !feedback && styles.untouched,
        {
          paddingBottom: bottom,
          backgroundColor: good ? valley.greenWash : valley.wrongWash,
          borderTopColor: good ? valley.greenLine : valley.wrongLine,
        },
        { opacity: reduce ? slide : 1, transform: [{ translateY }] },
      ]}
      testID="lesson-verdict"
      {...(feedback ? null : decorative())}
    >
      {inWindow ? (
        <View style={[styles.withFace, { flexDirection: dir.row }]}>
          {/* He reacts beside the verdict, which already says it in words, so screen readers skip him. */}
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="lesson-stand-in">
            <HevaloWindow size={STAND_IN} flip={dir.rtl} reaction={standIn} />
          </View>
          {verdictBlock}
        </View>
      ) : (
        verdictBlock
      )}
      {hears.current ? (
        <HearIt
          voice={voice}
          model={model}
          source={shown.modelAudioUrl}
          text={shown.correction}
          tone={good ? 'success' : 'danger'}
          row={dir.row}
          rtl={dir.rtl}
        />
      ) : null}
      <TileButton label={t('common.continue')} tone={good ? 'success' : 'danger'} onPress={onContinue} />
    </Animated.View>
  );
  return (
    <View style={feedback ? [styles.place, { height: Math.max(height, barHeight), marginTop: -covered }] : null}>
      {bar}
      {banner}
    </View>
  );
}

/**
 * Hevalo head and shoulders in a small round portrait, ringed in the verdict's colour with its mark pinned at the
 * foot on the words' side. Hidden from screen readers, since the words say the verdict.
 */
function Portrait({ good, end, children }: { good: boolean; end: boolean; children: React.ReactNode }): React.JSX.Element {
  const valley = useValley();
  return (
    <View style={styles.portraitWrap} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="lesson-portrait">
      <View style={[styles.portrait, { backgroundColor: valley.card, borderColor: good ? valley.greenLine : valley.wrongLine }]}>
        <View style={[styles.portraitFace, { backgroundColor: valley.portrait }]}>
          <PaletteScope palettes={PORTRAIT_PALETTES}>
            <SpeakingCharacter speaker="hevalo" crop="bust" size={PORTRAIT - 8} player={null} playing={false} quiet />
          </PaletteScope>
        </View>
      </View>
      <View style={[styles.portraitMark, end ? styles.markStart : styles.markEnd]}>{children}</View>
    </View>
  );
}

/** The verdict's mark: a check that pops and draws itself, or a cross that fades in; on a `rim` over a picture. */
function Badge({ good, size = 32, rim }: { good: boolean; size?: number; rim?: string }): React.JSX.Element {
  const valley = useValley();
  const reduce = useReducedMotion();
  const p = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => {
    if (reduce) {
      p.setValue(1);
      return;
    }
    const run = good ? springTo(p, 1, 'bouncy', VERDICT_TIMING.actAtMs) : timing(p, 1, duration.base, { delay: VERDICT_TIMING.actAtMs });
    run.start();
    return () => run.stop();
  }, [good, reduce, p]);
  const scale = good && !reduce ? p.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) : 1;
  const opacity = p.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' });
  const mark = Math.round(size * 0.56);
  const ink = good ? valley.onGreen : valley.onWrong;
  return (
    <Animated.View
      style={[
        styles.badge,
        { width: size, height: size, backgroundColor: good ? valley.green : valley.wrong, opacity, transform: [{ scale }] },
        rim !== undefined && { borderWidth: 2, borderColor: rim },
      ]}
      testID="lesson-mark"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {good ? <DrawnCheck size={mark} color={ink} delayMs={VERDICT_TIMING.actAtMs + 80} /> : <Icon name="close" size={mark} color={ink} />}
    </Animated.View>
  );
}

/** The way to the tips after a miss, beside the verdict: the lamp that opens them in the bar above, and "Why?" where the word fits. */
function WhyButton({ onPress }: { onPress: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const valley = useValley();
  const wide = usePageWidth() >= WORDED;
  const scale = useFontScale({ max: Infinity });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('lesson.fb.why')}
      style={({ pressed }) => [styles.why, { flexDirection: dir.row, backgroundColor: valley.card, borderColor: valley.wrongLine }, pressed && styles.pressed]}
    >
      <TipsBulb size={WHY_BULB} />
      {wide && scale <= 1.3 ? <Text style={[styles.whyText, { color: colors.textPrimary }]}>{t('lesson.fb.whyShort')}</Text> : null}
    </Pressable>
  );
}

/**
 * One answer under the verdict behind its mark, a cross for the learner's own and a check for the right one, so the two
 * stand under each other and read without words. What differs is underlined in the mark's colour, never colour alone.
 */
function Answer({ said, right, segments, style, lang, row }: { said: string; right: boolean; segments: DiffSegment[]; style: TextStyle; lang?: string; row: ViewStyle['flexDirection'] }): React.JSX.Element {
  const { colors } = useTheme();
  const scale = useFontScale({ max: Infinity });
  const tint = right ? colors.success : colors.danger;
  const whole = segments.map((s) => s.text).join('');
  return (
    <View style={[styles.answer, { flexDirection: row }]} accessible accessibilityLabel={`${said}: ${whole}`}>
      <View style={[styles.answerMark, { height: LINE * scale }]}>
        <Icon name={right ? 'check' : 'close'} size={18} color={tint} />
      </View>
      <Text style={[styles.answerText, style, { color: colors.textPrimary }]} accessibilityLanguage={lang} testID="lesson-compared">
        {segments.map((s, i) =>
          s.differs ? (
            <Text key={i} style={[styles.marked, { color: tint }]}>
              {s.text}
            </Text>
          ) : (
            s.text
          ),
        )}
      </Text>
    </View>
  );
}

/** The native recording, with its speaker beside the button when an editor chose one. */
function HearIt({
  voice,
  model,
  source,
  text,
  tone,
  row,
  rtl,
}: {
  voice: RecordingVoice | null;
  model: AudioControls;
  source?: string;
  /** What the recording says, when the answer shows it. */
  text?: string;
  tone: 'success' | 'danger';
  row: ViewStyle['flexDirection'];
  rtl: boolean;
}): React.JSX.Element {
  const { t } = useI18n();
  const button = <ClayButton label={t('lesson.hearIt')} icon="speaker" variant="outline" tone={tone} onPress={() => model.play(1)} style={voice ? styles.grow : null} />;
  if (!voice) return button;
  return (
    <View style={[styles.hearRow, { flexDirection: row }]}>
      {/* Head to waist, cheering a right answer and tilting its head at a miss; a tap replays it. */}
      <SpeakingCharacter
        speaker={voice.speaker}
        voice={voice}
        text={text}
        player={model.clock}
        playing={model.playing}
        source={source}
        crop="half"
        height={CHARACTER_SIZE.answer}
        flip={rtl}
        reaction={tone === 'success' ? 'cheer' : 'hmm'}
        onPress={() => model.play(1)}
      />
      {button}
    </View>
  );
}

const styles = StyleSheet.create({
  footer: { paddingHorizontal: spacing.md, paddingTop: spacing.md - 2, gap: spacing.sm },
  /** Where the verdict stands: the page keeps the room it had over Check, and its touches beside the verdict. */
  place: { pointerEvents: 'box-none' },
  over: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  untouched: { pointerEvents: 'none' },
  aside: { alignItems: 'center', gap: spacing.md, minHeight: MIN_TOUCH_TARGET },
  centred: { justifyContent: 'center' },
  asideText: { flexShrink: 1, fontSize: typography.sizes.text },
  link: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  linkText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.3 },
  undo: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textDecorationLine: 'underline' },
  pressed: { opacity: pressedDim },
  banner: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: spacing.ms,
    borderTopWidth: EDGE,
  },
  withFace: { alignItems: 'flex-end', gap: spacing.md },
  verdict: { flex: 1, gap: spacing.sm },
  titleRow: { alignItems: 'center', gap: spacing.ms },
  badge: { borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  portraitWrap: { width: PORTRAIT, height: PORTRAIT },
  // A cream rim, ringed outside in the verdict's colour.
  portrait: { flex: 1, borderRadius: radii.pill, borderWidth: EDGE, padding: 2.5 },
  portraitFace: { flex: 1, borderRadius: radii.pill, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  portraitMark: { position: 'absolute', bottom: -4 },
  markEnd: { right: -6 },
  markStart: { left: -6 },
  titles: { flex: 1, alignItems: 'flex-start' },
  // Praise is Kurdish in Latin letters, so its own text never moves to the right by itself.
  titlesEnd: { alignItems: 'flex-end' },
  bannerTitle: { ...display(typography.sizes.title) },
  gloss: { fontSize: typography.sizes.text },
  compare: { gap: spacing.xs },
  answer: { gap: spacing.sm },
  answerMark: { justifyContent: 'center' },
  answerText: { flexShrink: 1, fontSize: typography.sizes.text, lineHeight: LINE, fontWeight: typography.weights.semibold },
  marked: { textDecorationLine: 'underline', fontWeight: typography.weights.bold },
  note: { fontSize: typography.sizes.text },
  why: { alignItems: 'center', justifyContent: 'center', gap: 2, minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, paddingHorizontal: spacing.sm, borderRadius: radii.pill, borderWidth: EDGE },
  whyText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, paddingHorizontal: 4 },
  hearRow: { alignItems: 'flex-end', gap: spacing.md },
  grow: { flex: 1 },
});
