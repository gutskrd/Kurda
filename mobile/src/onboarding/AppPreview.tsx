import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  CHAT_GREETINGS,
  PRAISE,
  TREE_FOOT,
  TREE_GROW,
  TREE_WATER_LANDS,
  WORD_PICTURES,
  characterArt,
  characterName,
  characterSvg,
  cropBox,
  greetingDialect,
  treeColour,
  treeGrowFrom,
  treeLessonsTo,
  treeSceneSvg,
  treeSvg,
  type CharacterPoint,
  type GameDialect,
  type MessageReactionCount,
  type TreeStage,
} from '@kurda/shared';
import { useScreenAwake } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { Bubble, RUN_FACE, useBubbleInk } from '../chat/Bubble';
import { ReactionChips } from '../chat/ReactionChips';
import { DayPill } from '../chat/ThreadParts';
import { HevaloWindow } from '../characters/HevaloWindow';
import { SpeakingCharacter } from '../characters/SpeakingCharacter';
import { useI18n } from '../i18n/I18nContext';
import { PictureChoices } from '../lesson/components/AskChoices';
import { ExerciseHeadline } from '../lesson/components/ExerciseHeadline';
import { Hills } from '../lesson/components/Hills';
import { ProgressBar } from '../lesson/components/ProgressBar';
import { saidStyle } from '../lesson/components/SpeechBubble';
import { useValley } from '../lesson/ValleyScope';
import { CARD } from '../lesson/valley';
import { StickerArt } from '../letters/StickerArt';
import { formatNumber } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { timing } from '../theme/animate';
import { ConfettiBurst, GlowRing } from '../theme/CelebrationParts';
import { display } from '../theme/fonts';
import { Icon } from '../theme/Icon';
import { duration } from '../theme/motion';
import { DrawnCheck, HeartBurst, heldDim } from '../theme/MotionParts';
import { Text } from '../theme/Text';
import { TileButton } from '../theme/Tile';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { HIDDEN, TreeArt, WaterDrop, WateringCan } from '../tree/TreeArt';
import { stageName, treeNamed } from '../tree/names';

/**
 * The welcome's phone: three moments of the app playing on a loop inside a phone's frame, so the first screen shows
 * what Hevalo is rather than saying it. Each is drawn with the app's own parts, art and words, so it speaks the reader's
 * language: a picture question Hevalo watches being answered, an acorn growing into a great oak as he looks on, and a
 * warm chat with a friend. It is silent and cannot be touched; it rests while its screen is not in front, Reduce Motion
 * leaves the grown oak standing still, and a screen reader hears one sentence about it instead of the moving parts.
 *
 * All three moments are drawn once, when the welcome opens, and stay drawn: the tree and the chat move on a clock of
 * their own on the native thread and the lesson steps through a few beats, so no drawing is rebuilt while they play.
 */

/** The phone the moments are laid out on, in points, before the whole screen is scaled down into the frame. */
const SCREEN = { width: 360, height: 780 } as const;

/** How long the next moment takes to fade in over the last. */
const FADE_MS = 450;

/** The frame's edge, as a share of the screen's width, and its corner, as a share of the whole width. */
const BEZEL = 0.04;
const CORNER = 0.15;

/** The frame is a grey without a hue, so it reads as glass and metal in both themes. */
const FRAME = '#0C0E11';

/** The largest the screen grows, so a tablet shows a phone rather than a poster of one. */
const MAX_SCREEN_WIDTH = 250;

type Scene = 'lesson' | 'tree' | 'chat';
const SCENES: readonly Scene[] = ['lesson', 'tree', 'chat'];

/** How long each moment plays, the tree the longest: about seventeen seconds round. */
const LESSON_MS = 4400;
const TREE_MS = 7200;
const CHAT_MS = 5600;
const LENGTH: Record<Scene, number> = { lesson: LESSON_MS, tree: TREE_MS, chat: CHAT_MS };

/** The moment on screen, a count that changes each time one starts, and the one fading out beneath it. */
interface Showing {
  scene: number;
  take: number;
  was: number | null;
}

/** The phone's size for the room it is given: as tall as fits, never wider than most of the row. */
export function phoneSize(room: { width: number; height: number }): { width: number; height: number; screen: number; bezel: number } {
  const tall = SCREEN.height / SCREEN.width + 2 * BEZEL;
  const screen = Math.max(0, Math.floor(Math.min(room.height / tall, room.width * 0.68, MAX_SCREEN_WIDTH)));
  const bezel = Math.round(screen * BEZEL);
  return { width: screen + 2 * bezel, height: Math.round((screen * SCREEN.height) / SCREEN.width) + 2 * bezel, screen, bezel };
}

export function AppPreview({ room }: { room: { width: number; height: number } }): React.JSX.Element | null {
  const { t } = useI18n();
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const awake = useScreenAwake();
  const running = awake && !reduce;
  const size = phoneSize(room);
  const scale = size.screen / SCREEN.width;

  const [now, setNow] = useState<Showing>({ scene: 0, take: 0, was: null });
  // Each moment's own opacity, so fading one in never touches another.
  const shown = useRef(SCENES.map((_, i) => new Animated.Value(i === 0 ? 1 : 0))).current;

  // Coming back to the screen starts the moment showing again, rather than from wherever it was left.
  const wasRunning = useRef(running);
  useEffect(() => {
    if (running && !wasRunning.current) setNow((n) => ({ ...n, take: n.take + 1, was: null }));
    wasRunning.current = running;
  }, [running]);

  useEffect(() => {
    if (!running) return;
    const wait = setTimeout(() => setNow({ scene: (now.scene + 1) % SCENES.length, take: now.take + 1, was: now.scene }), LENGTH[SCENES[now.scene]!]);
    return () => clearTimeout(wait);
  }, [running, now.scene, now.take]);

  // The next moment fades in over the last, which stays whole beneath it until it is covered; then only it is shown.
  useEffect(() => {
    if (now.was === null) {
      shown.forEach((v, i) => v.setValue(i === now.scene ? 1 : 0));
      return;
    }
    const run = timing(shown[now.scene]!, 1, FADE_MS);
    run.start(({ finished }) => {
      if (finished) setNow((n) => (n.take === now.take ? { ...n, was: null } : n));
    });
    return () => run.stop();
  }, [now.scene, now.was, now.take, shown]);

  if (size.screen <= 0) return null;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('welcome.preview.label')}
      style={[styles.frame, { width: size.width, height: size.height, padding: size.bezel, borderRadius: size.width * CORNER, shadowColor: colors.softShadow }]}
      testID="app-preview"
    >
      <View
        pointerEvents="none"
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.screen, { borderRadius: size.width * CORNER - size.bezel, backgroundColor: colors.background }]}
      >
        <View
          style={[
            styles.page,
            { left: (size.screen - SCREEN.width) / 2, top: (size.height - 2 * size.bezel - SCREEN.height) / 2, transform: [{ scale }] },
          ]}
        >
          {SCENES.map((scene, i) => {
            // Under Reduce Motion only the grown tree is drawn, standing still.
            if (reduce && scene !== 'tree') return null;
            const current = reduce || i === now.scene;
            const under = !reduce && i === now.was;
            const opacity = reduce ? 1 : shown[i]!;
            return (
              <Animated.View
                key={scene}
                style={[StyleSheet.absoluteFill, { opacity, zIndex: current ? 2 : under ? 1 : 0, backgroundColor: colors.background }]}
                testID={current ? `app-preview-${scene}` : undefined}
              >
                <SceneOf scene={scene} take={current ? now.take : null} playing={running} still={reduce} />
              </Animated.View>
            );
          })}
          <View style={styles.island} />
        </View>
      </View>
    </View>
  );
}

/** What each moment is told: which showing of it this is (null while another plays), whether it may move, and whether it stands still. */
interface Cue {
  take: number | null;
  playing: boolean;
  still: boolean;
}

function SceneOf({ scene, ...cue }: Cue & { scene: Scene }): React.JSX.Element {
  if (scene === 'tree') return <TreeMoment {...cue} />;
  if (scene === 'chat') return <ChatMoment {...cue} />;
  return <LessonMoment {...cue} />;
}

/**
 * A moment's own clock, from 0 at its start to 1 at its end, run on the native thread each time it is shown. It holds
 * where it is while another moment plays or the phone rests, and stands at its end when still.
 */
function useClock({ take, playing, still }: Cue, ms: number): Animated.Value {
  const clock = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) {
      clock.setValue(1);
      return;
    }
    if (take === null || !playing) return;
    clock.setValue(0);
    const run = Animated.timing(clock, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true });
    run.start();
    return () => run.stop();
  }, [take, playing, still, ms, clock]);
  return clock;
}

/** How many of a moment's beats (milliseconds from its start) have come this showing: all of them when it stands still. */
function useBeats(beats: readonly number[], { take, playing, still }: Cue): number {
  const [n, setN] = useState(still ? beats.length : 0);
  useEffect(() => {
    if (still) {
      setN(beats.length);
      return;
    }
    if (take === null || !playing) return;
    setN(0);
    const timers = beats.map((ms, i) => setTimeout(() => setN((c) => Math.max(c, i + 1)), ms));
    return () => timers.forEach(clearTimeout);
  }, [beats, take, playing, still]);
  return n;
}

/** Keys on a moment's clock, each [milliseconds from its start, value], held before the first and after the last. */
type Keys = readonly (readonly [number, number])[];

function over(clock: Animated.Value, length: number, keys: Keys): Animated.AnimatedInterpolation<number> {
  return clock.interpolate({ inputRange: keys.map(([ms]) => ms / length), outputRange: keys.map(([, v]) => v), extrapolate: 'clamp' });
}

/** The same, for a turn in degrees. */
function turned(clock: Animated.Value, length: number, keys: Keys): Animated.AnimatedInterpolation<string> {
  return clock.interpolate({ inputRange: keys.map(([ms]) => ms / length), outputRange: keys.map(([, v]) => `${v}deg`), extrapolate: 'clamp' });
}

/** Fades in and rises a little from `ms`, as a new message or card does in the app. */
function arriving(clock: Animated.Value, length: number, ms: number): Animated.WithAnimatedValue<ViewStyle> {
  return {
    opacity: over(clock, length, [
      [ms, 0],
      [ms + duration.base, 1],
    ]),
    transform: [
      {
        translateY: over(clock, length, [
          [ms, 10],
          [ms + duration.slow, 0],
        ]),
      },
    ],
  };
}

/** Rises a little and fades in as it mounts, as a new message or a card does in the app; still, it is simply there. */
function Arrive({ still, children, style }: { still: boolean; children: ReactNode; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const p = useRef(new Animated.Value(still ? 1 : 0)).current;
  useEffect(() => {
    if (still) return;
    const run = timing(p, 1, duration.slow);
    run.start();
    return () => run.stop();
  }, [p, still]);
  const translateY = p.interpolate({ inputRange: [0, 1], outputRange: [10, 0] });
  return <Animated.View style={[style, { opacity: p, transform: [{ translateY }] }]}>{children}</Animated.View>;
}

/** The variety the moments speak: Soranî for a reader in Soranî, Kurmancî otherwise, as an empty chat greets. */
function useDialect(): GameDialect {
  const { locale } = useI18n();
  return greetingDialect(locale, null);
}

// ---- The lesson ----

/** "Which picture is it?" over the word for apple, in the reader's variety. */
const APPLE: Record<GameDialect, string> = { kmr: WORD_PICTURES.apple.ku, ckb: 'سێو' };
const PICTURES = ['apple', 'bread', 'water', 'tea'];

/** The lesson's beats: the bread is tried, Hevalo wonders, the apple is chosen instead, Check is pressed, and it is right. */
const LESSON_BEATS = [700, 1700, 2300, 2550] as const;

function LessonMoment(cue: Cue): React.JSX.Element {
  const { t } = useI18n();
  const valley = useValley();
  const dir = useDirection();
  const dialect = useDialect();
  const beat = useBeats(LESSON_BEATS, cue);
  const choice = beat >= 2 ? 0 : beat >= 1 ? 1 : null;
  const graded = beat >= 4;
  const word = APPLE[dialect];
  return (
    <View style={styles.fill} testID="app-preview-moment-lesson">
      <Hills top={0} />
      <View style={[styles.lessonBar, { flexDirection: dir.row }]}>
        <Icon name="close" size={24} tone="secondary" />
        <View style={styles.fill}>
          <ProgressBar value={graded ? 0.42 : 0.3} />
        </View>
      </View>
      <View style={[styles.body, styles.lessonBody]}>
        <ExerciseHeadline>{t('lesson.ask.picture')}</ExerciseHeadline>
        <View style={[styles.prompt, { flexDirection: dir.row }]}>
          {/* He tilts his head at the bread, nods at the apple, and lights up when it is right. */}
          <HevaloWindow size={96} flip={dir.rtl} reaction={graded ? 'cheer' : beat >= 2 ? 'nod' : beat >= 1 ? 'hmm' : null} />
          <View style={[styles.said, { backgroundColor: valley.card, borderColor: valley.line }, dir.rtl ? styles.tightRight : styles.tightLeft]}>
            <Text style={[saidStyle(word), { color: valley.ink }]}>{word}</Text>
            <Icon name="speaker" size={22} color={valley.red} />
          </View>
        </View>
        <PictureChoices options={PICTURES} choice={choice} onSelect={() => undefined} disabled isRight={(i) => graded && i === 0} graded={graded} />
      </View>
      {graded ? (
        <Verdict still={cue.still} />
      ) : (
        <View style={[styles.check, { backgroundColor: valley.bar, borderTopColor: valley.line }]}>
          {/* Pressed for a moment, as a finger would, just before the answer is checked. */}
          <View style={beat === 3 ? heldDim : null}>
            <TileButton label={t('lesson.check')} disabled={choice === null} onPress={() => undefined} />
          </View>
        </View>
      )}
    </View>
  );
}

/** The right answer's bar, its check popping with a small burst of sparks as it arrives. */
function Verdict({ still }: { still: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const valley = useValley();
  const dir = useDirection();
  const dialect = useDialect();
  const [fired, setFired] = useState(0);
  useEffect(() => {
    if (!still) setFired(1);
  }, [still]);
  return (
    <Arrive still={still} style={[styles.verdict, { backgroundColor: valley.greenWash, borderTopColor: valley.greenLine }]}>
      <View style={[styles.verdictRow, { flexDirection: dir.row }]}>
        <HeartBurst fired={fired} color={valley.green} size={BADGE}>
          <View style={[styles.badge, { backgroundColor: valley.green }]}>
            <DrawnCheck size={22} color={valley.onGreen} />
          </View>
        </HeartBurst>
        <View>
          <Text style={[styles.verdictTitle, dir.text, { color: colors.success }]}>{PRAISE[dialect][0]}</Text>
          <Text style={[styles.gloss, dir.text, { color: colors.textSecondary }]}>{t('lesson.fb.praiseGloss')}</Text>
        </View>
      </View>
      <TileButton label={t('common.continue')} tone="success" onPress={() => undefined} />
    </Arrive>
  );
}

/** How wide the verdict's check badge is. */
const BADGE = 44;

// ---- The tree ----

/** Where the tree moment's sky ends and the panel under it begins. */
const SKY = 548;
/** The oak's drawn square, and where its foot stands on the screen. */
const OAK = 380;
const FOOT = { x: 196, y: 500 } as const;
const OAK_BOX = { left: FOOT.x - OAK * TREE_FOOT.x, top: FOOT.y - OAK * TREE_FOOT.y } as const;
/** The kind grown: an oak, whose seed is an acorn and whose great tree has a swing. */
const SPECIES = 'beru';

/** Hevalo beside it: how tall he stands, and where his feet are. */
const DEER_TALL = 196;
const DEER_BOX = cropBox(characterArt('hevalo'), 'full');
const DEER_WIDE = (DEER_TALL * DEER_BOX.w) / DEER_BOX.h;
const DEER = { x: 64, y: 522 } as const;

/** The seven stages, each grown out of the last by one pour; the first comes once the can is in place. */
const STAGES: readonly TreeStage[] = [0, 1, 2, 3, 4, 5, 6];
const FIRST_POUR = 650;
const STEP_MS = 700;
/** From a pour's start to the water reaching the plant, which then grows (shared `TREE_GROW`, a little quicker). */
const LANDS_MS = 420;
const GROW_MS = STEP_MS;
const pourAt = (stage: number): number => FIRST_POUR + (stage - 1) * STEP_MS;
const growAt = (stage: number): number => pourAt(stage) + LANDS_MS;
const LAST_POUR_ENDS = pourAt(6) + STEP_MS;
/** When the new stage's name and lessons show, a moment into its growing. */
const namedAt = (stage: number): number => (stage === 0 ? 0 : growAt(stage) + 250);

/**
 * Hevalo's beats: he looks higher as each stage grows and hops when it is grown; his second hop shakes an acorn loose,
 * which lands on his head just as he does; it bounces off to his feet, and he looks down at it and giggles.
 */
const CHEER_AT = growAt(6) + 300;
const ACORN_FALLS = CHEER_AT + 700;
const ACORN_HITS = ACORN_FALLS + 350;
const ACORN_RESTS = ACORN_HITS + 420;
const TREE_BEATS = [...STAGES.slice(1).map((s) => growAt(s) + 150), CHEER_AT, ACORN_HITS, ACORN_RESTS - 80, ACORN_RESTS + 120] as const;
/** Where he looks as the plant grows: down at the acorn, then higher with each stage, across to the tree on his right. */
const GAZE: readonly CharacterPoint[] = [0.6, 0.45, 0.25, 0, -0.35, -0.6, -0.85].map((y) => ({ x: 0.85, y }));
const LOOK_UP: CharacterPoint = { x: 0.1, y: -1 };
const LOOK_DOWN: CharacterPoint = { x: 0.6, y: 0.9 };

/** The can, the size and order the tree page pours it in, and the drops of one pour, each a little after the last. */
const CAN = OAK * 0.31;
const CAN_AT = { left: OAK_BOX.left + OAK * 0.56, top: OAK_BOX.top } as const;
const ROSE = { left: OAK_BOX.left + OAK * 0.56, top: OAK_BOX.top + OAK * 0.22 } as const;
const DROPS = [
  { after: 100, aside: -0.03, size: 0.04 },
  { after: 170, aside: 0.02, size: 0.058 },
  { after: 240, aside: -0.01, size: 0.049 },
] as const;
const FALL_MS = 360;

/** The acorn, drawn from the oak's own seed: where it shows in its square, and where it falls from, lands and comes to rest. */
const ACORN_SQUARE = 90;
const ACORN_IN_SQUARE = { x: 0.48, y: 0.77 } as const;
const HEAD = { x: DEER.x + 2, y: DEER.y - DEER_TALL * 0.86 } as const;
const ACORN_FROM = { x: HEAD.x + 8, y: HEAD.y - 120 } as const;
const ACORN_REST = { x: DEER.x + 44, y: DEER.y - 6 } as const;

/** Where the grown tree's light and confetti go out from: the middle of its crown. */
const PARTY = { left: FOOT.x - 150, top: OAK_BOX.top + OAK * 0.3 - 150 } as const;

function TreeMoment(cue: Cue): React.JSX.Element {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const clock = useClock(cue, TREE_MS);
  const beat = useBeats(TREE_BEATS, cue);
  const art = useMemo(
    () => ({
      sky: treeSceneSvg({ sky: 'dawn', size: SKY, idPrefix: 'welcome-sky' }),
      acorn: treeSvg({ species: SPECIES, stage: 0, part: 'plant', size: ACORN_SQUARE, idPrefix: 'welcome-acorn' }),
    }),
    [],
  );

  // The grown tree's moment: a ring of light behind it and a burst of gold and colour over it, on a clock of its own.
  const party = useRef(new Animated.Value(cue.still ? 1 : 0)).current;
  const partying = beat >= 6 && !cue.still;
  useEffect(() => {
    if (!partying) {
      if (!cue.still) party.setValue(0);
      return;
    }
    const run = timing(party, 1, duration.celebrate);
    run.start();
    return () => run.stop();
  }, [partying, cue.still, party]);

  // The panel's names, counts and beads, each shown on the clock from a moment into its stage's growing.
  const panel = useMemo(
    () => ({
      named: STAGES.map((stage) => shownFor(clock, stage)),
      beads: STAGES.map((stage) => ({
        opacity: over(clock, TREE_MS, [
          [namedAt(stage) - 1, stage === 0 ? 1 : 0],
          [namedAt(stage), 1],
        ]),
        transform: [
          {
            scale: over(clock, TREE_MS, [
              [namedAt(stage), stage === 0 ? 1 : 0.3],
              [namedAt(stage) + 160, stage === 0 ? 1 : 1.3],
              [namedAt(stage) + 320, 1],
            ]),
          },
        ],
      })),
    }),
    [clock],
  );

  const stageSeen = Math.min(6, beat);
  const gaze = cue.still ? GAZE[6]! : beat >= 9 ? LOOK_DOWN : beat >= 8 ? LOOK_UP : GAZE[stageSeen]!;
  const act = cue.still
    ? null
    : beat >= 10
      ? { act: 'giggle' as const, at: 10 }
      : beat >= 8
        ? { act: 'surprised' as const, at: 8 }
        : beat >= 7
          ? { act: 'cheer' as const, at: 7 }
          : null;

  return (
    <View style={styles.fill} testID="app-preview-moment-tree">
      <View style={[styles.sky, { height: SKY }]}>
        <View style={[styles.skyArt, { left: (SCREEN.width - SKY) / 2, width: SKY, height: SKY }]} {...HIDDEN}>
          <SvgXml xml={art.sky} width={SKY} height={SKY} />
        </View>
        <View style={[styles.party, PARTY]}>
          <GlowRing progress={party} colour={colors.gold} size={260} />
        </View>
        {/* The seven stages, the last at the back, so a stage growing out of the one before stands behind it as it goes. */}
        {[...STAGES].reverse().map((stage) => (
          <Stage key={stage} stage={stage} clock={clock} />
        ))}
        <View style={[styles.party, PARTY]} pointerEvents="none">
          <ConfettiBurst progress={party} count={26} seed={7} colours={[colors.gold, colors.accent, treeColour(SPECIES), colors.success]} reach={170} />
        </View>
        <View style={[styles.deer, { left: DEER.x - DEER_WIDE / 2, top: DEER.y - DEER_TALL, width: DEER_WIDE, height: DEER_TALL }]}>
          <SpeakingCharacter speaker="hevalo" player={null} playing={false} crop="full" height={DEER_TALL} quiet gaze={gaze} cue={act} />
        </View>
        <Acorn clock={clock} xml={art.acorn} still={cue.still} />
        {cue.still ? null : <Pour clock={clock} />}
      </View>
      <View style={styles.panel}>
        <Text style={[styles.kind, dir.text, { color: colors.textSecondary }]} numberOfLines={1}>
          {[treeNamed(t, SPECIES).name, treeNamed(t, SPECIES).meaning].filter(Boolean).join(' · ')}
        </Text>
        <View style={[styles.panelRow, { flexDirection: dir.row }]}>
          <View style={styles.names}>
            {STAGES.map((stage) => (
              <Animated.View key={stage} style={[StyleSheet.absoluteFill, panel.named[stage]]}>
                <Text style={[styles.title, dir.text, { color: stage === 6 ? colors.accentText : colors.textPrimary }]} numberOfLines={1}>
                  {stageName(t, stage)}
                </Text>
              </Animated.View>
            ))}
          </View>
          <View style={styles.count}>
            <Text style={[styles.countLabel, { color: colors.textSecondary }]}>{t('daily.stats.lessons')}</Text>
            <View style={styles.countDigits}>
              {STAGES.map((stage) => (
                <Animated.View key={stage} style={[StyleSheet.absoluteFill, panel.named[stage]]}>
                  <Text style={[styles.title, styles.digits, { color: colors.textPrimary }]}>{formatNumber(treeLessonsTo(stage), locale)}</Text>
                </Animated.View>
              ))}
            </View>
          </View>
        </View>
        <View style={[styles.beads, { flexDirection: dir.row }]}>
          {STAGES.map((stage) => (
            <View key={stage} style={[styles.bead, { backgroundColor: colors.controlTrack }]}>
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  styles.beadFill,
                  { backgroundColor: colors.accent },
                  panel.beads[stage],
                ]}
              />
            </View>
          ))}
        </View>
        <Text style={[styles.how, dir.text, { color: colors.textSecondary }]}>{t('tree.choose.sub')}</Text>
      </View>
    </View>
  );
}

/** A stage's name or count, there from a moment into its growing until the next one's, rising a little as it comes. */
function shownFor(clock: Animated.Value, stage: TreeStage): Animated.WithAnimatedValue<ViewStyle> {
  const from = namedAt(stage);
  const until = stage === 6 ? null : namedAt(stage + 1);
  // The old one has gone before the new one comes, so the two never stand over each other.
  const opacity: Keys = [
    ...(stage === 0 ? [[0, 1] as const] : [[from, 0] as const, [from + duration.base, 1] as const]),
    ...(until === null ? [] : [[until - duration.quick, 1] as const, [until, 0] as const]),
  ];
  return {
    opacity: over(clock, TREE_MS, opacity),
    transform: [
      {
        translateY: over(clock, TREE_MS, [
          [from, stage === 0 ? 0 : 8],
          [from + duration.slow, 0],
        ]),
      },
    ],
  };
}

/**
 * One stage of the oak, as the tree page grows it (shared `TREE_GROW`): it rises out of the stage before from that one's
 * size, overshoots a little and settles, and then, as the next grows out of it, swells toward that one's size and fades.
 * Its ground only fades. Each stage is drawn in layers and sways in the breeze as on the tree page.
 */
function Stage({ stage, clock }: { stage: TreeStage; clock: Animated.Value }): React.JSX.Element {
  const motion = useMemo(() => {
    const from = stage === 0 ? 1 : treeGrowFrom((stage - 1) as TreeStage, stage);
    const next = stage === 6 ? null : treeGrowFrom(stage, (stage + 1) as TreeStage);
    const grows = growAt(stage);
    const goes = next === null ? null : growAt(stage + 1);
    const at = (start: number, share: number): number => start + share * GROW_MS;
    // Drawn from its own growing until it has faded behind the next.
    const there: Keys = [...(stage === 0 ? [[0, 1] as const] : [[grows - 1, 0] as const, [grows, 1] as const]), ...(goes === null ? [] : [[at(goes, TREE_GROW.outBy), 1] as const, [at(goes, TREE_GROW.outBy) + 1, 0] as const])];
    const shows: Keys = [
      ...(stage === 0 ? [[0, 1] as const] : [[grows, 0] as const, [at(grows, TREE_GROW.inBy), 1] as const]),
      ...(goes === null ? [] : [[at(goes, TREE_GROW.outFrom), 1] as const, [at(goes, TREE_GROW.outBy), 0] as const]),
    ];
    const size: Keys = [
      ...(stage === 0 ? [[0, 1] as const] : [[grows, from] as const, [at(grows, 0.72), TREE_GROW.past] as const, [at(grows, 1), 1] as const]),
      ...(goes === null || next === null ? [] : [[goes, 1] as const, [at(goes, TREE_GROW.outBy), 1 / next] as const]),
    ];
    const fades: Keys = goes === null ? [[0, 1]] : [[at(goes, TREE_GROW.outFrom), 1], [at(goes, TREE_GROW.outBy), 0]];
    return {
      there: over(clock, TREE_MS, there.length > 1 ? there : [...there, [TREE_MS, 1]]),
      plant: { opacity: over(clock, TREE_MS, shows.length > 1 ? shows : [...shows, [TREE_MS, 1]]), transform: [{ scale: over(clock, TREE_MS, size.length > 1 ? size : [...size, [TREE_MS, 1]]) }] },
      soil: { opacity: over(clock, TREE_MS, fades.length > 1 ? fades : [...fades, [TREE_MS, 1]]) },
    };
  }, [stage, clock]);
  return (
    <Animated.View style={[styles.oak, { opacity: motion.there }]} testID={`app-preview-stage-${stage}`}>
      <TreeArt species={SPECIES} stage={stage} season="summer" size={OAK} alive plant={motion.plant} soil={motion.soil} />
    </Animated.View>
  );
}

/**
 * The watering can, as the tree page pours it: in over the tree's shoulder, tipped once for each stage with three drops
 * falling to where that stage drinks (shared `TREE_WATER_LANDS`) and a ring going out from its foot, and away again.
 */
function Pour({ clock }: { clock: Animated.Value }): React.JSX.Element {
  const motion = useMemo(() => {
    const steps = STAGES.slice(1);
    const tips: Keys = steps.flatMap((s) => [
      [pourAt(s), 0],
      [pourAt(s) + 0.22 * STEP_MS, -40],
      [pourAt(s) + 0.65 * STEP_MS, -36],
      [pourAt(s) + 0.9 * STEP_MS, 0],
    ]);
    const can = {
      opacity: over(clock, TREE_MS, [
        [100, 0],
        [500, 1],
        [LAST_POUR_ENDS, 1],
        [LAST_POUR_ENDS + 400, 0],
      ]),
      transform: [
        {
          translateX: over(clock, TREE_MS, [
            [100, CAN * 0.46],
            [500, 0],
            [LAST_POUR_ENDS, 0],
            [LAST_POUR_ENDS + 400, CAN * 0.3],
          ]),
        },
        {
          translateY: over(clock, TREE_MS, [
            [100, -CAN * 0.34],
            [500, 0],
            [LAST_POUR_ENDS, CAN * 0.02],
            [LAST_POUR_ENDS + 400, -CAN * 0.3],
          ]),
        },
        { rotate: turned(clock, TREE_MS, [[100, 14], [500, 0], ...tips, [LAST_POUR_ENDS + 400, 6]]) },
      ],
    };
    const drops = DROPS.map((d) => {
      const each = (k: (s: TreeStage, start: number, end: number) => Keys): Keys => steps.flatMap((s) => k(s, pourAt(s) + d.after, pourAt(s) + d.after + FALL_MS));
      return {
        size: Math.round(OAK * d.size),
        style: {
          opacity: over(
            clock,
            TREE_MS,
            each((_, a, b) => [
              [a, 0],
              [a + 50, 1],
              [b - 50, 1],
              [b, 0],
            ]),
          ),
          transform: [
            {
              translateX: over(
                clock,
                TREE_MS,
                each((_, a, b) => [
                  [a, 0],
                  [b, OAK * (0.5 + d.aside - 0.56)],
                ]),
              ),
            },
            {
              // It gathers speed as it falls.
              translateY: over(
                clock,
                TREE_MS,
                each((s, a, b) => [
                  [a, 0],
                  [(a + b) / 2, OAK * (TREE_WATER_LANDS[s - 1]! - 0.22) * 0.3],
                  [b, OAK * (TREE_WATER_LANDS[s - 1]! - 0.22)],
                ]),
              ),
            },
            {
              scale: over(
                clock,
                TREE_MS,
                each((_, a, b) => [
                  [a, 0.6],
                  [a + 0.86 * FALL_MS, 1],
                  [b, 1.2],
                ]),
              ),
            },
          ],
        },
      };
    });
    // Where the water reaches the ground, a ring goes out from the foot of the tree.
    const ring = {
      opacity: over(
        clock,
        TREE_MS,
        steps.flatMap((s) => [
          [growAt(s), 0],
          [growAt(s) + 10, 0.9],
          [growAt(s) + 420, 0],
        ]),
      ),
      transform: [
        {
          scale: over(
            clock,
            TREE_MS,
            steps.flatMap((s) => [
              [growAt(s), 0.12],
              [growAt(s) + 420, 1],
            ]),
          ),
        },
      ],
    };
    return { can, drops, ring };
  }, [clock]);
  return (
    <View {...HIDDEN} pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[styles.ring, { left: FOOT.x - OAK * 0.26, top: FOOT.y - OAK * 0.045, width: OAK * 0.52, height: OAK * 0.09 }, motion.ring]} />
      {motion.drops.map((d, i) => (
        <Animated.View key={i} style={[styles.drop, { left: ROSE.left - d.size / 2, top: ROSE.top }, d.style]}>
          <WaterDrop size={d.size} />
        </Animated.View>
      ))}
      <Animated.View style={[styles.can, { left: CAN_AT.left, top: CAN_AT.top, width: CAN, height: CAN, transformOrigin: '52% 65%' }, motion.can]}>
        <WateringCan size={Math.round(CAN)} />
      </Animated.View>
    </View>
  );
}

/**
 * The great oak's first acorn: shaken loose by Hevalo's hop, it drops on his head, bounces off and comes to rest by his
 * feet. Still, it is already lying there.
 */
function Acorn({ clock, xml, still }: { clock: Animated.Value; xml: string; still: boolean }): React.JSX.Element {
  const motion = useMemo(() => {
    const dx = (x: number): number => x - ACORN_FROM.x;
    const dy = (y: number): number => y - ACORN_FROM.y;
    const top = ACORN_HITS + (ACORN_RESTS - ACORN_HITS) * 0.35;
    return {
      opacity: over(clock, TREE_MS, [
        [ACORN_FALLS - 1, 0],
        [ACORN_FALLS, 1],
      ]),
      transform: [
        {
          translateX: over(clock, TREE_MS, [
            [ACORN_HITS, dx(HEAD.x)],
            [ACORN_RESTS, dx(ACORN_REST.x)],
          ]),
        },
        {
          translateY: over(clock, TREE_MS, [
            [ACORN_FALLS, 0],
            [(ACORN_FALLS + ACORN_HITS) / 2, dy(HEAD.y) * 0.3],
            [ACORN_HITS, dy(HEAD.y)],
            [top, dy(HEAD.y - 34)],
            [ACORN_RESTS, dy(ACORN_REST.y)],
            [ACORN_RESTS + 90, dy(ACORN_REST.y - 6)],
            [ACORN_RESTS + 180, dy(ACORN_REST.y)],
          ]),
        },
        {
          rotate: turned(clock, TREE_MS, [
            [ACORN_FALLS, -20],
            [ACORN_HITS, 15],
            [ACORN_RESTS, 140],
            [ACORN_RESTS + 180, 120],
          ]),
        },
      ],
    };
  }, [clock]);
  const place = still ? ACORN_REST : ACORN_FROM;
  return (
    <Animated.View
      {...HIDDEN}
      pointerEvents="none"
      style={[
        styles.acorn,
        {
          left: place.x - ACORN_IN_SQUARE.x * ACORN_SQUARE,
          top: place.y - ACORN_IN_SQUARE.y * ACORN_SQUARE,
          width: ACORN_SQUARE,
          height: ACORN_SQUARE,
          // It turns about the acorn itself, not the middle of the square it is drawn in.
          transformOrigin: `${ACORN_IN_SQUARE.x * 100}% ${ACORN_IN_SQUARE.y * 100}%`,
        },
        still ? { transform: [{ rotate: '120deg' }] } : motion,
      ]}
      testID="app-preview-acorn"
    >
      <SvgXml xml={xml} width={ACORN_SQUARE} height={ACORN_SQUARE} />
    </Animated.View>
  );
}

// ---- The chat ----

/** When each part of the chat comes: her typing and then her question, your answer, her heart on it, her typing and a sticker, and her praise. */
const ASKS = { typing: 300, at: 1100 } as const;
const ANSWER_AT = 1800;
const HEART_AT = 2400;
const STICKER = { typing: 2800, at: 3400 } as const;
const PRAISED_AT = 4100;
const HEART: MessageReactionCount[] = [{ emoji: '❤️', count: 1, mine: false }];
const FINE: Record<GameDialect, string> = { kmr: 'Baş im, spas!', ckb: 'باشم، سوپاس!' };
/** How wide a friend's face is in the chat's header, and how large her sticker is. */
const FACE = 40;
const STICKER_SIZE = 190;

function ChatMoment(cue: Cue): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const dialect = useDialect();
  const clock = useClock(cue, CHAT_MS);
  const face = useMemo(() => characterSvg('xezo', { crop: 'head', width: FACE, idPrefix: 'welcome-xezo', title: '' }), []);
  const [hello, morning, howAreYou] = CHAT_GREETINGS[dialect];
  const name = characterName('xezo', locale);
  const motion = useMemo(
    () => ({
      asks: arriving(clock, CHAT_MS, ASKS.at),
      answer: arriving(clock, CHAT_MS, ANSWER_AT),
      sticker: {
        opacity: over(clock, CHAT_MS, [
          [STICKER.at, 0],
          [STICKER.at + 80, 1],
        ]),
        transform: [
          {
            scale: over(clock, CHAT_MS, [
              [STICKER.at, 0.4],
              [STICKER.at + 180, 1.12],
              [STICKER.at + 320, 0.96],
              [STICKER.at + 420, 1],
            ]),
          },
          { rotate: '-6deg' },
        ],
      },
      praised: arriving(clock, CHAT_MS, PRAISED_AT),
      // The heart pops on with a little bounce.
      heart: {
        opacity: over(clock, CHAT_MS, [
          [HEART_AT, 0],
          [HEART_AT + 60, 1],
        ]),
        transform: [
          {
            scale: over(clock, CHAT_MS, [
              [HEART_AT, 0.3],
              [HEART_AT + 140, 1.3],
              [HEART_AT + 280, 0.9],
              [HEART_AT + 400, 1],
            ]),
          },
        ],
      },
      // Her typing shows until the message it was for arrives in its place.
      typing: [ASKS, STICKER].map(({ typing, at }) => ({
        opacity: over(clock, CHAT_MS, [
          [typing, 0],
          [typing + 150, 1],
          [at - 100, 1],
          [at, 0],
        ]),
      })),
    }),
    [clock],
  );
  // Her words on the reading-start side and yours across from them, mirrored in a right-to-left language.
  const theirs = dir.rtl ? 'right' : 'left';
  const mine = dir.rtl ? 'left' : 'right';
  const hers = (words: ReactNode, last: boolean, first = true): React.JSX.Element => (
    <View style={[styles.hers, { flexDirection: dir.row }]}>
      <View style={styles.runFace}>{last ? <Face xml={face} size={RUN_FACE} /> : null}</View>
      {typeof words === 'string' ? <Said side={theirs} mine={false} first={first} last={last} words={words} /> : words}
    </View>
  );
  return (
    <View style={styles.fill} testID="app-preview-moment-chat">
      <View style={[styles.chatHead, { flexDirection: dir.row, borderBottomColor: colors.separator }]}>
        <View style={dir.flip}>
          <Icon name="chevron-left" size={26} tone="secondary" />
        </View>
        <Face xml={face} size={FACE} />
        <Text style={[styles.name, { color: colors.textPrimary }]}>{name}</Text>
      </View>
      <View style={styles.thread}>
        <DayPill label={t('chat.day.today')} />
        {hers(hello!, true)}
        <View style={[styles.mineRow, styles.run]}>
          <Said side={mine} mine first last words={morning!} />
        </View>
        <View style={styles.run}>
          <Animated.View style={motion.asks}>{hers(howAreYou!, true)}</Animated.View>
          <Animated.View style={[styles.typing, motion.typing[0]]}>{hers(<Typing clock={clock} from={ASKS.typing} side={theirs} />, true)}</Animated.View>
        </View>
        <Animated.View style={[styles.run, styles.mineRow, motion.answer]}>
          <Said side={mine} mine first last words={FINE[dialect]} />
          <Animated.View style={[styles.chips, { alignSelf: mine === 'right' ? 'flex-end' : 'flex-start' }, motion.heart]}>
            <ReactionChips reactions={HEART} />
          </Animated.View>
        </Animated.View>
        <View style={styles.run}>
          <Animated.View style={[motion.sticker, { alignSelf: theirs === 'left' ? 'flex-start' : 'flex-end' }]}>
            {hers(
              <View style={styles.sticker}>
                <StickerArt kind="tea" size={STICKER_SIZE} />
              </View>,
              false,
            )}
          </Animated.View>
          <Animated.View style={[styles.typing, motion.typing[1]]}>{hers(<Typing clock={clock} from={STICKER.typing} side={theirs} />, true)}</Animated.View>
        </View>
        <Animated.View style={[styles.close, motion.praised]}>{hers(PRAISE[dialect][0]!, true)}</Animated.View>
      </View>
      <View style={[styles.composer, { flexDirection: dir.row }]}>
        <View style={[styles.field, { backgroundColor: colors.surface }]}>
          <Text style={[styles.words, dir.text, { color: colors.textSecondary }]}>{t('chat.messagePlaceholder')}</Text>
        </View>
        <View style={[styles.send, { backgroundColor: colors.accent }]}>
          <Icon name="send-fill" size={22} color={colors.textOnAccent} />
        </View>
      </View>
    </View>
  );
}

/**
 * Her typing, drawn as the chat draws it (three dots dropping one after another into a bubble of hers), but on the
 * chat's clock rather than a loop of its own, so the dots are always mid-drop while she types.
 */
function Typing({ clock, from, side }: { clock: Animated.Value; from: number; side: 'left' | 'right' }): React.JSX.Element {
  const { colors } = useTheme();
  const dots = useMemo(
    () =>
      [0, 1, 2].map((i) => {
        const a = from + 120 + i * 110;
        const b = a + 420;
        return {
          opacity: over(clock, CHAT_MS, [
            [a, 0],
            [a + 90, 0.7],
            [a + 200, 0.55],
          ]),
          transform: [
            {
              translateY: over(clock, CHAT_MS, [
                [a, -10],
                [a + 90, 2],
                [a + 160, -3],
                [a + 230, 0],
                [b, 0],
                [b + 90, -4],
                [b + 180, 0],
              ]),
            },
            {
              scale: over(clock, CHAT_MS, [
                [a, 0.6],
                [a + 90, 1.08],
                [a + 160, 1],
              ]),
            },
          ],
        };
      }),
    [clock, from],
  );
  return (
    <View style={{ alignSelf: side === 'right' ? 'flex-end' : 'flex-start' }}>
      <Bubble mine={false} side={side} first last style={styles.typingBubble}>
        <View style={styles.dots}>
          {dots.map((style, i) => (
            <Animated.View key={i} style={[styles.dot, { backgroundColor: colors.bubbleTheirsInk }, style]} />
          ))}
        </View>
      </Bubble>
    </View>
  );
}

/** Xezo's face in a round, as in the chat's header and at the foot of her messages. */
function Face({ xml, size }: { xml: string; size: number }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={[styles.face, { width: size, height: size, backgroundColor: colors.surfaceRaised }]}>
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}

function Said({ side, mine, first, last, words }: { side: 'left' | 'right'; mine: boolean; first: boolean; last: boolean; words: string }): React.JSX.Element {
  const ink = useBubbleInk(mine);
  return (
    <View style={[styles.said1, { alignSelf: side === 'right' ? 'flex-end' : 'flex-start' }]}>
      <Bubble mine={mine} side={side} first={first} last={last}>
        <Text style={[styles.words, { color: ink }]}>{words}</Text>
      </Bubble>
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { backgroundColor: FRAME, shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  screen: { flex: 1, overflow: 'hidden' },
  page: { position: 'absolute', width: SCREEN.width, height: SCREEN.height },
  island: { position: 'absolute', top: 12, alignSelf: 'center', width: 104, height: 30, borderRadius: radii.pill, backgroundColor: FRAME, zIndex: 3 },
  fill: { flex: 1 },
  body: { flex: 1, paddingTop: 64, paddingHorizontal: spacing.ml, gap: spacing.md },
  // Room under the close button and the progress bar, which stand over the hills.
  lessonBody: { paddingTop: 100 },
  title: { ...display(typography.sizes.title) },
  lessonBar: { position: 'absolute', top: 58, left: spacing.ml, right: spacing.ml, alignItems: 'center', gap: spacing.md, zIndex: 1 },
  prompt: { alignItems: 'flex-end', gap: spacing.sm },
  said: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, borderWidth: CARD.edge, borderRadius: CARD.radius, paddingVertical: spacing.ms, paddingHorizontal: spacing.md, marginBottom: spacing.md },
  tightLeft: { borderBottomLeftRadius: radii.xs },
  tightRight: { borderBottomRightRadius: radii.xs },
  check: { borderTopWidth: CARD.edge, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xl },
  verdict: { borderTopWidth: CARD.edge, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
  verdictRow: { alignItems: 'center', gap: spacing.ms },
  badge: { width: BADGE, height: BADGE, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  verdictTitle: { ...display(typography.sizes.title) },
  gloss: { fontSize: typography.sizes.text },
  sky: { width: SCREEN.width, overflow: 'hidden' },
  skyArt: { position: 'absolute', top: 0 },
  party: { position: 'absolute', width: 300, height: 300 },
  oak: { position: 'absolute', left: OAK_BOX.left, top: OAK_BOX.top, width: OAK, height: OAK },
  deer: { position: 'absolute' },
  acorn: { position: 'absolute' },
  can: { position: 'absolute' },
  drop: { position: 'absolute' },
  ring: { position: 'absolute', borderRadius: radii.pill, borderWidth: 2, borderColor: 'rgba(255, 255, 255, 0.9)' },
  panel: { flex: 1, paddingHorizontal: spacing.ml, paddingTop: spacing.ml, gap: spacing.ms },
  kind: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, marginBottom: -spacing.xs },
  how: { fontSize: typography.sizes.text, lineHeight: 22, marginTop: spacing.xs },
  panelRow: { alignItems: 'flex-end', gap: spacing.md },
  names: { flex: 1, height: 36 },
  count: { alignItems: 'center' },
  countLabel: { fontSize: typography.sizes.text },
  countDigits: { width: 64, height: 36 },
  digits: { textAlign: 'center', fontVariant: ['tabular-nums'] },
  beads: { justifyContent: 'space-between', alignItems: 'center' },
  bead: { width: 34, height: 10, borderRadius: radii.pill, overflow: 'hidden' },
  beadFill: { borderRadius: radii.pill },
  chatHead: { paddingTop: 56, paddingBottom: spacing.ms, paddingHorizontal: spacing.md, alignItems: 'center', gap: spacing.ms, borderBottomWidth: StyleSheet.hairlineWidth },
  face: { borderRadius: radii.pill, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  thread: { flex: 1, paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.xs },
  hers: { alignItems: 'flex-end', gap: spacing.sm },
  runFace: { width: RUN_FACE },
  mineRow: { alignItems: 'stretch' },
  run: { marginTop: spacing.ms },
  close: { marginTop: spacing.xs },
  typing: { position: 'absolute', top: 0, left: 0, right: 0 },
  typingBubble: { paddingVertical: 14, paddingHorizontal: spacing.md },
  dots: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 7, height: 7, borderRadius: radii.pill },
  sticker: { padding: spacing.xs },
  said1: { maxWidth: '78%' },
  words: { fontSize: typography.sizes.text, lineHeight: 23 },
  chips: { marginTop: -spacing.xs },
  composer: { alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  field: { flex: 1, height: 44, borderRadius: radii.pill, justifyContent: 'center', paddingHorizontal: spacing.md },
  send: { width: 44, height: 44, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
