import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { SvgXml } from 'react-native-svg';
import { TODAY_SCENE_LIFE, homeGreetingAt, homeStep, todaySceneSvg, treeSkyAt, type HomeGreeting, type HomeStep, type TreeSky } from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useAuth } from '../auth/AuthContext';
import { DailySheet } from '../daily/DailySheet';
import { StreakStat } from '../daily/StreakStat';
import { useToday, type TodayView } from '../daily/today';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { LeagueStat } from '../leagues/LeagueStat';
import type { RootNavigation } from '../navigation/rootStack';
import { QuestsStat, useQuestToday } from '../quests/QuestsStat';
import { useDirection } from '../reports/direction';
import { dailyAction, hasDailyZer } from '../rewards/daily';
import { floating } from '../theme/floating';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Skeleton } from '../theme/Skeleton';
import { DarkScheme, useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { radii, spacing, typography } from '../theme/tokens';
import { StatArtContext } from './TodayStat';
import { MomentsProvider } from './moments';

/** The drawings' square: 56 on the narrowest phone, 68 at 390 wide, 72 from about 410, as on the website. */
const ART_MIN = 56;
const ART_MAX = 72;

/** How strongly the painting's land shows through the card's surface, so the words over it read. */
const LAND_SHOWS = { dark: 0.5, light: 0.55 } as const;
/** The sun or moon and its glow, over the land and nearly at full strength, so the sky is lit. */
const LIGHT_SHOWS = 0.92;
/** How far below the card's top the sun or moon sits: the middle of the greeting's line. */
const ORB_LINE = 26;
/** How long a star takes to brighten and dim, and a mote to drift up and back: slow enough to go unnoticed. */
const TWINKLE_MS = 5200;
const DRIFT_MS = 16000;

const GREETING: Record<HomeGreeting, TranslationKey> = {
  morning: 'home.today.morning',
  afternoon: 'home.today.afternoon',
  evening: 'home.today.evening',
};

/** The same, by the name the learner put on their road. */
const GREETING_NAMED: Record<HomeGreeting, TranslationKey> = {
  morning: 'home.today.morningName',
  afternoon: 'home.today.afternoonName',
  evening: 'home.today.eveningName',
};

/**
 * The top of Home for a signed-in reader, as on the website: one "Today" card over a quiet painting of the road's valley
 * under the hour's sky (shared `todaySceneSvg`), with a greeting, the streak, today's quests and the week's league as
 * three columns parted by hairlines, and one next step with at most one button (shared `homeStep`). Each column is its
 * own tap; the card is not one. Nothing for a guest, who has no streak, quests or league yet.
 */
export function TodayCard({ onLearn }: { onLearn?: () => void }): React.JSX.Element | null {
  const { isGuest } = useAuth();
  const width = usePageWidth();
  const art = Math.round(Math.min(ART_MAX, Math.max(ART_MIN, width * 0.175)));
  if (isGuest) return null;
  return (
    <MomentsProvider>
      <StatArtContext.Provider value={art}>
        <Today onLearn={onLearn} />
      </StatArtContext.Provider>
    </MomentsProvider>
  );
}

/** Whether a lesson or practice was finished today: the day's own row, or the daily reward's word on an older server. */
function learnedToday(view: TodayView): boolean {
  return view.days.find((d) => d.date === view.today)?.learned ?? view.daily.learnedToday ?? false;
}

function Today({ onLearn }: { onLearn?: () => void }): React.JSX.Element {
  const today = useToday();
  const quests = useQuestToday();
  const [daily, setDaily] = useState(false);
  // The first focus is the first load; each later one asks again, since a lesson may have changed the day.
  const { reload } = today;
  const seen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (seen.current) reload();
      seen.current = true;
    }, [reload]),
  );
  const hour = new Date().getHours();

  const view = today.view;
  const step: HomeStep | null =
    view && quests.status !== 'loading'
      ? homeStep({
          chests: quests.chests.length,
          zer: hasDailyZer(view.daily) && dailyAction(view.daily) === 'claim',
          learnedToday: learnedToday(view),
          streak: view.streak.current,
          questsLeft: quests.day ? Math.max(0, quests.day.quests.length - quests.done) : 0,
        })
      : null;
  // The next step's line is held in grey while what it depends on loads, and given up if the day cannot be read.
  const waiting = !step && (view ? quests.status === 'loading' : !today.failed);
  // At night the card is the night's in either scheme: the moon over a dark field, with the night's words and buttons.
  // The streak's sheet stays in the screen's own.
  const Scheme = treeSkyAt(hour) === 'night' ? DarkScheme : Fragment;

  return (
    <>
      <Scheme>
        <TodayFace hour={hour} today={today} quests={quests} step={step} waiting={waiting} onDaily={() => setDaily(true)} />
      </Scheme>
      <DailySheet visible={daily} onClose={() => setDaily(false)} today={today} onLearn={onLearn} />
    </>
  );
}

/** The card itself, in whichever scheme it is drawn in, with the greeting, the three columns and the next step. */
function TodayFace({
  hour,
  today,
  quests,
  step,
  waiting,
  onDaily,
}: {
  hour: number;
  today: ReturnType<typeof useToday>;
  quests: ReturnType<typeof useQuestToday>;
  step: HomeStep | null;
  waiting: boolean;
  onDaily: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const { user } = useAuth();
  const [box, setBox] = useState({ width: 0, height: 0 });
  return (
    <>
      {/* The card rests a little above the page: the lift is on a frame round it, since the card clips its painting. */}
      <View style={[styles.lift, floating.control, { shadowColor: colors.softShadow }]}>
        <View
          style={[styles.card, { backgroundColor: colors.surface }]}
          onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
          testID="today-card"
        >
          <TodayScene width={box.width} height={box.height} hour={hour} />
          {/* A highlight along the top edge, as light catches a raised card. */}
          <View pointerEvents="none" style={[styles.rim, { backgroundColor: colors.glassRim }]} />
          <Text accessibilityRole="header" style={[styles.hello, dir.text, { color: colors.textSecondary }]}>
            {user?.road ? t(GREETING_NAMED[homeGreetingAt(hour)], { name: user.road.name }) : t(GREETING[homeGreetingAt(hour)])}
          </Text>
          <View style={[styles.stats, { flexDirection: dir.row }]}>
            <StreakStat today={today} onOpen={onDaily} />
            <View style={[styles.divider, { backgroundColor: colors.separator }]} />
            <QuestsStat quests={quests} onOpen={() => navigation.navigate('Quests')} />
            <View style={[styles.divider, { backgroundColor: colors.separator }]} />
            <LeagueStat />
          </View>
          {step ? (
            <NextStep
              step={step}
              onChest={() => navigation.navigate('Quests')}
              onZer={onDaily}
              onLesson={() => navigation.navigate('NextLesson')}
            />
          ) : waiting ? (
            <View style={[styles.next, { borderTopColor: colors.separator }]} testID="today-next-loading">
              <Skeleton width="58%" height={typography.sizes.text} radius={radii.sm} />
            </View>
          ) : null}
        </View>
      </View>
    </>
  );
}

/** The card's one next step, in words, with its one button; nothing to press once the day is done. */
function NextStep({ step, onChest, onZer, onLesson }: { step: HomeStep; onChest: () => void; onZer: () => void; onLesson: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  if (step.kind === 'done') {
    return (
      <View style={[styles.next, styles.done, { flexDirection: dir.row, borderTopColor: colors.separator }]} testID="today-next">
        <Icon name="check" size={18} color={colors.success} />
        <Text style={[styles.nextText, styles.doneText, { color: colors.success }]}>{t('home.today.done')}</Text>
      </View>
    );
  }
  const words =
    step.kind === 'chest'
      ? t('home.today.chest')
      : step.kind === 'zer'
        ? t('home.today.zer')
        : step.kind === 'lesson'
          ? step.keep
            ? t('home.today.keepStreak')
            : t('learn.today.streakStart')
          : step.left === 1
            ? t('home.today.questsLeftOne')
            : t('home.today.questsLeft', { count: step.left });
  const [label, onPress] =
    step.kind === 'chest' ? [t('quests.openChest'), onChest] : step.kind === 'zer' ? [t('daily.claimNow'), onZer] : [t('learn.continue.button'), onLesson];
  return (
    <View style={[styles.next, { flexDirection: dir.row, borderTopColor: colors.separator }]} testID="today-next">
      <Text style={[styles.nextText, dir.text, { color: colors.textPrimary }]}>{words}</Text>
      <ClayButton label={label} tone="primary" onPress={onPress} testID="today-next-button" />
    </View>
  );
}

let scenes = 0;
/** An id prefix of this painting's own, so its gradients are never another drawing's. */
function useSceneId(): string {
  const id = useRef<string | null>(null);
  if (id.current === null) {
    scenes += 1;
    id.current = `tds${scenes.toString(36)}`;
  }
  return id.current;
}

/**
 * The painting behind the card under the reader's hour, in the screen's own light, laid across the card's width and
 * seen through its middle: its land dimmed under the card's words, its sun or moon over that, lit, and its slow life.
 * Mirrored with the page so the sun keeps to the far end of the greeting. Decorative.
 */
function TodayScene({ width, height, hour }: { width: number; height: number; hour: number }): React.JSX.Element | null {
  const { scheme } = useTheme();
  const dir = useDirection();
  const id = useSceneId();
  const sky = treeSkyAt(hour);
  const dark = scheme === 'dark';
  // A card not laid out yet has no width: it is painted once it has one.
  const land = useMemo(
    () => (width > 0 ? todaySceneSvg({ sky, dark, layer: 'land', life: false, size: width, idPrefix: `${id}l` }) : null),
    [sky, dark, width, id],
  );
  const light = useMemo(
    () => (width > 0 ? todaySceneSvg({ sky, dark, layer: 'light', life: false, size: width, idPrefix: `${id}s` }) : null),
    [sky, dark, width, id],
  );
  if (!land || !light) return null;
  // The land is seen through the card's middle; the light is pinned to its top, so the sun or moon (a quarter of the
  // way down the drawing) sits on the greeting's line whatever the card's height.
  const top = (height - width) / 2;
  const lightTop = ORB_LINE - width * 0.25;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, dir.rtl ? styles.mirrored : null]}
      testID="today-scene"
    >
      <View style={{ position: 'absolute', left: 0, top, opacity: LAND_SHOWS[scheme] }}>
        <SvgXml xml={land} width={width} height={width} />
      </View>
      <View style={{ position: 'absolute', left: 0, top: lightTop, opacity: LIGHT_SHOWS }}>
        <SvgXml xml={light} width={width} height={width} />
      </View>
      {/* The stars are the light's and the motes the land's, so each keeps to its own layer's place. */}
      <SceneLife sky={sky} width={width} top={sky === 'night' ? lightTop : top} />
    </View>
  );
}

/**
 * The scene's slow life where the shared drawing puts it (`TODAY_SCENE_LIFE`): three stars that brighten and dim at night,
 * three motes of light that drift up off the land by day, each on its own slow clock. Under Reduce Motion, or while Home
 * is out of sight, they are still.
 */
function SceneLife({ sky, width, top }: { sky: TreeSky; width: number; top: number }): React.JSX.Element {
  const { colors } = useTheme();
  const alive = useMotionAlive();
  const night = sky === 'night';
  const clocks = useRef([0, 1, 2].map(() => new Animated.Value(0))).current;
  useEffect(() => {
    if (!alive) return;
    const runs = clocks.map((clock, i) => {
      const ms = (night ? TWINKLE_MS : DRIFT_MS) * (1 + i * 0.37);
      const run = Animated.loop(
        Animated.sequence([
          Animated.timing(clock, { toValue: 1, duration: ms / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(clock, { toValue: 0, duration: ms / 2, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ]),
      );
      run.start();
      return run;
    });
    return () => runs.forEach((run) => run.stop());
  }, [alive, night, clocks]);
  const unit = width / 120;
  const points = night ? TODAY_SCENE_LIFE.stars : TODAY_SCENE_LIFE.motes;
  return (
    <>
      {points.map(([x, y], i) => {
        const clock = clocks[i]!;
        const motion = night
          ? { opacity: clock.interpolate({ inputRange: [0, 1], outputRange: [1, 0.35] }) }
          : {
              opacity: clock.interpolate({ inputRange: [0, 1], outputRange: [0.7, 0.25] }),
              transform: [{ translateY: clock.interpolate({ inputRange: [0, 1], outputRange: [0, -4 * unit] }) }],
            };
        const size = Math.max(2, unit * (night ? 1 : 0.9));
        return (
          <Animated.View
            key={`${x}-${y}`}
            style={[
              styles.dot,
              { left: x * unit - size / 2, top: top + y * unit - size / 2, width: size, height: size, backgroundColor: colors.textOnScrim },
              motion,
            ]}
            testID={night ? 'today-scene-star' : 'today-scene-mote'}
          />
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  lift: { borderRadius: radii.xl },
  card: { overflow: 'hidden', borderRadius: radii.xl, paddingTop: spacing.md, paddingBottom: spacing.md, paddingHorizontal: spacing.ms },
  rim: { position: 'absolute', top: 0, left: spacing.lg, right: spacing.lg, height: StyleSheet.hairlineWidth },
  // Quiet beside the drawings and numbers: the base size, the secondary ink, a lighter weight.
  hello: { paddingHorizontal: spacing.xs, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  stats: { alignItems: 'stretch' },
  // The hairline between two columns: shorter than the columns and centred on them, so the three read as one row.
  divider: { width: StyleSheet.hairlineWidth, marginVertical: spacing.xl },
  dot: { position: 'absolute', borderRadius: radii.pill },
  // The words and their button on one line; where the words would be left too narrow a column, the button goes under them.
  next: {
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.ms,
    rowGap: spacing.sm,
    minHeight: 52,
    marginTop: spacing.sm,
    marginHorizontal: spacing.xs,
    paddingTop: spacing.ms,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  nextText: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 120,
    fontSize: typography.sizes.text,
    lineHeight: typography.sizes.text + 5,
    fontWeight: typography.weights.semibold,
  },
  done: { justifyContent: 'center', columnGap: spacing.sm },
  doneText: { flexGrow: 0, flexBasis: 'auto' },
  mirrored: { transform: [{ scaleX: -1 }] },
});
