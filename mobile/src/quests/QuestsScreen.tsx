import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { justDone, nextChest, questRows, waitingRows, withOpened, type QuestDay, type QuestRow, type QuestStep } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { usePullRefresh } from '../net/usePullRefresh';
import { useScreenBottomInset, useScreenTopInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { EmptyState } from '../theme/EmptyState';
import { display, sectionLabel } from '../theme/fonts';
import { ClayButton, ErrorRetry, GradientBackground } from '../theme/glass';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { CHEST_RATIO } from './ChestArt';
import { ChestScreen } from './ChestScreen';
import { MonthlyQuests } from './MonthlyQuests';
import { QuestRows } from './QuestRows';
import { pressedDim } from '../theme/motion';
import { PotionCount } from '../hearts/HeartsBar';
import { readPotions } from '../hearts/potions';

/**
 * Today's three quests, in two places. After a lesson (`place: 'lesson'`, with the session's `steps`) it is a
 * moment of its own: bars move from where the lesson found them, with "Open chest" or "Later" when a chest waits.
 * From Learn (`place: 'learn'`) it is the list as it stands, headed by the month's tally (MonthlyQuests). Below
 * today's three, "Earlier" lists last week's unopened chests. "Open chest" opens each waiting chest in turn
 * (ChestScreen). Loaded from `GET /me/quests`; after a lesson, a failed load shows the quests the lesson moved.
 * From Learn the potions held close the list, since brass and gold chests are where they come from.
 */
export function QuestsScreen({
  place,
  steps = [],
  openChest = false,
  onDone,
}: {
  place: 'lesson' | 'learn';
  steps?: QuestStep[];
  /** Opened from Home's day to open the waiting chests: they open at once, and the last one goes back. */
  openChest?: boolean;
  onDone: () => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const top = useScreenTopInset();
  const bottom = useScreenBottomInset(spacing.lg);
  const [day, setDay] = useState<QuestDay | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [opened, setOpened] = useState<string[]>([]);
  const [chest, setChest] = useState<QuestRow | null>(null);
  // Asked to open the chests: until the quests are read, and while one waits, nothing else is drawn first.
  const [opening, setOpening] = useState(openChest);
  // From Learn, the potions held (null until read, or when they could not be), read again after a chest opens.
  const [potions, setPotions] = useState<number | null>(null);
  const [potionsRead, setPotionsRead] = useState(0);
  useEffect(() => {
    if (place !== 'learn') return;
    let live = true;
    void readPotions(client).then((n) => {
      if (live && n !== null) setPotions(n);
    });
    return () => {
      live = false;
    };
  }, [client, place, potionsRead]);

  useEffect(() => {
    let live = true;
    setStatus('loading');
    void client.get<QuestDay>('/me/quests').then((res) => {
      if (!live) return;
      if (res.ok) setDay(res.data);
      setStatus(res.ok ? 'ready' : 'failed');
    });
    return () => {
      live = false;
    };
  }, [client, attempt]);
  // From Learn, pulled down, the day's quests are read again; a failure keeps the list that is there.
  const pull = usePullRefresh(() =>
    client.get<QuestDay>('/me/quests').then((res) => {
      if (!res.ok) return;
      setDay(res.data);
      setStatus('ready');
    }),
  );

  const rows = useMemo(() => withOpened(questRows(day, place === 'lesson' ? steps : []), opened), [day, steps, place, opened]);
  const earlier = useMemo(() => withOpened(waitingRows(day), opened), [day, opened]);
  // Chests open in list order: today's, then earlier days'.
  const all = useMemo(() => [...rows, ...earlier], [rows, earlier]);
  // After a lesson the list waits for its answer; if none comes, the steps are what is known.
  const shown = status === 'loading' ? null : rows;
  const finishedNow = place === 'lesson' && (shown ?? []).some(justDone);
  const waiting = nextChest(all);
  // From Learn the bars fill from empty the first time; back from a chest they are static.
  const listSeen = useRef(false);
  useEffect(() => {
    if (shown) listSeen.current = true;
  }, [shown]);

  useEffect(() => {
    if (finishedNow) AccessibilityInfo.announceForAccessibility?.(t('quests.justDone'));
  }, [finishedNow, t]);

  // Opened for the chests: the first waiting one opens as soon as the quests are read; with none, or none read, the list shows.
  if (opening && status !== 'loading') {
    setOpening(false);
    if (waiting) setChest(waiting);
  }

  const chestDone = useCallback(
    (open: boolean) => {
      const was = chest;
      if (!was) return;
      const after = open ? withOpened(all, [was.id]) : all;
      if (open) {
        setOpened((ids) => [...ids, was.id]);
        setPotionsRead((n) => n + 1);
      }
      // A chest that stayed shut ends the run of them: it waits on Learn.
      const next = open ? nextChest(after, was.id) : null;
      setChest(next);
      if (!next && (place === 'lesson' || openChest)) onDone();
    },
    [chest, all, place, openChest, onDone],
  );

  if (chest) return <ChestScreen key={chest.id} questId={chest.id} tier={chest.chest} onDone={chestDone} />;
  if (opening) return <GradientBackground />;

  const month = day ? <MonthlyQuests day={day} cheer={waiting !== null} /> : null;
  const body =
    status === 'failed' && place === 'learn' ? (
      <ErrorRetry onRetry={() => setAttempt((n) => n + 1)} />
    ) : shown === null ? (
      <RowsSkeleton />
    ) : shown.length === 0 && earlier.length === 0 ? (
      <EmptyState scene="hen" title={t('quests.empty')} />
    ) : (
      <>
        {place === 'learn' ? month : null}
        <QuestRows rows={shown} play={place === 'lesson'} arrive={place === 'learn' && !listSeen.current} />
        {earlier.length > 0 ? (
          <>
            <Text style={[styles.earlier, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
              {t('quests.earlier')}
            </Text>
            <QuestRows rows={earlier} />
          </>
        ) : null}
        {place === 'lesson' ? month : null}
      </>
    );

  const actions = waiting ? (
    <>
      <ClayButton label={t('quests.openChest')} tone="primary" size="large" icon="gift" onPress={() => setChest(waiting)} />
      {place === 'lesson' ? (
        <Pressable onPress={onDone} accessibilityRole="button" style={({ pressed }) => [styles.later, pressed && styles.pressed]}>
          <Text style={[styles.laterText, { color: colors.textSecondary }]}>{t('quests.later')}</Text>
        </Pressable>
      ) : null}
    </>
  ) : place === 'lesson' && shown !== null ? (
    <ClayButton label={t('common.continue')} tone="primary" size="large" onPress={onDone} />
  ) : null;

  if (place === 'learn') {
    return (
      <GradientBackground>
        <View style={styles.screen} testID="quests-screen">
          <ScreenHeader title={t('quests.title')} leading="close" backLabel={t('common.close')} onBack={onDone} />
          <ScrollView style={styles.screen} contentContainerStyle={[styles.column, styles.learnColumn]} refreshControl={pull}>
            {body}
            {status === 'ready' && potions !== null ? <PotionCount potions={potions} note={t('potions.foundIn')} /> : null}
          </ScrollView>
          {actions ? <View style={[styles.bar, { paddingBottom: bottom }]}>{actions}</View> : null}
        </View>
      </GradientBackground>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: top }]} testID="quests-screen">
      <ScrollView style={styles.screen} contentContainerStyle={[styles.column, styles.lessonColumn]}>
        {finishedNow ? <Text style={[styles.kicker, { color: colors.goldText }]}>{t('quests.justDone')}</Text> : null}
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('quests.title')}
        </Text>
        {body}
      </ScrollView>
      <View style={[styles.bar, { paddingBottom: bottom }]}>{actions}</View>
    </View>
  );
}

/** Three rows in grey while the list is on its way, each the height a row will be. */
function RowsSkeleton(): React.JSX.Element {
  return (
    <View style={styles.skeletons}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} height={ROW_HEIGHT} radius={radii.lg} />
      ))}
    </View>
  );
}

/** A row: its words (17pt on a 22pt line), the bar under them, and the padding round both. */
const ROW_HEIGHT = 22 + spacing.sm + 46 * CHEST_RATIO + spacing.md + spacing.sm + 2;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  column: { paddingHorizontal: layout.gutter, gap: spacing.md, maxWidth: layout.column, width: '100%', alignSelf: 'center' },
  lessonColumn: { flexGrow: 1, justifyContent: 'center', paddingVertical: spacing.lg },
  learnColumn: { paddingTop: spacing.md, paddingBottom: spacing.xl },
  kicker: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textAlign: 'center' },
  title: { ...display(typography.sizes.title), textAlign: 'center', marginBottom: spacing.sm },
  earlier: { ...sectionLabel, marginTop: spacing.sm },
  skeletons: { gap: spacing.ms },
  bar: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, gap: spacing.xs },
  later: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  laterText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  pressed: { opacity: pressedDim },
});
