import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { StyleSheet, Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { homeGreetingAt, homeStep, todaySceneSvg, treeSkyAt, type HomeGreeting, type HomeStep } from '@kurda/shared';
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
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { usePageWidth } from '../theme/pageWidth';
import { radii, spacing, typography } from '../theme/tokens';
import { StatArtContext } from './TodayStat';
import { MomentsProvider } from './moments';

/** The drawings' square: 34 on the narrowest phone, 44 from about 420 wide, as on the website. */
const ART_MIN = 34;
const ART_MAX = 44;

/** How strongly the painting shows through the card's surface, so the words over it read. */
const SCENE_SHOWS = { dark: 0.42, light: 0.5 } as const;

const GREETING: Record<HomeGreeting, TranslationKey> = {
  morning: 'home.today.morning',
  afternoon: 'home.today.afternoon',
  evening: 'home.today.evening',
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
  const art = Math.round(Math.min(ART_MAX, Math.max(ART_MIN, width * 0.105)));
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
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const today = useToday();
  const quests = useQuestToday();
  const [daily, setDaily] = useState(false);
  const [box, setBox] = useState({ width: 0, height: 0 });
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

  return (
    <>
      <View
        style={[styles.card, { backgroundColor: colors.surface }]}
        onLayout={(e) => setBox({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}
        testID="today-card"
      >
        <TodayScene width={box.width} height={box.height} hour={hour} />
        <Text accessibilityRole="header" style={[styles.hello, dir.text, { color: colors.textPrimary }]}>
          {t(GREETING[homeGreetingAt(hour)])}
        </Text>
        <View style={[styles.stats, { flexDirection: dir.row }]}>
          <StreakStat today={today} onOpen={() => setDaily(true)} />
          <View style={[styles.divider, { backgroundColor: colors.separator }]} />
          <QuestsStat quests={quests} onOpen={() => navigation.navigate('Quests')} />
          <View style={[styles.divider, { backgroundColor: colors.separator }]} />
          <LeagueStat />
        </View>
        {step ? (
          <NextStep step={step} onChest={() => navigation.navigate('Quests')} onZer={() => setDaily(true)} onLesson={() => navigation.navigate('NextLesson')} />
        ) : waiting ? (
          <View style={[styles.next, { borderTopColor: colors.separator }]} testID="today-next-loading">
            <Skeleton width="58%" height={typography.sizes.text} radius={radii.sm} />
          </View>
        ) : null}
      </View>
      <DailySheet visible={daily} onClose={() => setDaily(false)} today={today} onLearn={onLearn} />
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
 * seen through its middle; mirrored with the page so the sun keeps to the far end of the greeting. Decorative.
 */
function TodayScene({ width, height, hour }: { width: number; height: number; hour: number }): React.JSX.Element | null {
  const { scheme } = useTheme();
  const dir = useDirection();
  const id = useSceneId();
  const sky = treeSkyAt(hour);
  // A card not laid out yet has no width: it is painted once it has one.
  const xml = useMemo(() => (width > 0 ? todaySceneSvg({ sky, dark: scheme === 'dark', size: width, idPrefix: id }) : null), [sky, scheme, width, id]);
  if (!xml) return null;
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { opacity: SCENE_SHOWS[scheme] }, dir.rtl ? styles.mirrored : null]}
      testID="today-scene"
    >
      <View style={{ position: 'absolute', left: 0, top: (height - width) / 2 }}>
        <SvgXml xml={xml} width={width} height={width} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { overflow: 'hidden', borderRadius: radii.xl, paddingTop: spacing.sm + 4, paddingBottom: spacing.sm + 4, paddingHorizontal: spacing.sm },
  hello: { paddingHorizontal: spacing.sm, marginBottom: spacing.xs, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  stats: { alignItems: 'stretch' },
  // The hairline between two columns, short of the card's edges so the three read as one row.
  divider: { width: StyleSheet.hairlineWidth, marginVertical: spacing.md },
  // The words and their button on one line; where the words would be left too narrow a column, the button goes under them.
  next: {
    flexWrap: 'wrap',
    alignItems: 'center',
    columnGap: spacing.sm + 4,
    rowGap: spacing.sm,
    minHeight: 52,
    marginTop: spacing.xs,
    marginHorizontal: spacing.sm,
    paddingTop: spacing.sm + 4,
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
