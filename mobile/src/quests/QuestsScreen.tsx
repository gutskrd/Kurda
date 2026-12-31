import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { questRows, waitingRows, type QuestDay } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { usePullRefresh } from '../net/usePullRefresh';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { useDirection } from '../reports/direction';
import { EmptyState } from '../theme/EmptyState';
import { sectionLabel } from '../theme/fonts';
import { ClayButton, ErrorRetry, GradientBackground } from '../theme/glass';
import { Skeleton } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing } from '../theme/tokens';
import { CHEST_RATIO } from './ChestArt';
import { ChestScreen } from './ChestScreen';
import { MonthlyQuests } from './MonthlyQuests';
import { QuestRows } from './QuestRows';
import { PotionCount } from '../hearts/HeartsBar';
import { readPotions } from '../hearts/potions';
import { useChestRun } from './useChestRun';

/**
 * Today's three quests as they stand, headed by the month's tally (MonthlyQuests). Below them "Earlier" lists last
 * week's unopened chests, and "Open chest" opens each waiting chest in turn (ChestScreen). Loaded from
 * `GET /me/quests`. The potions held close the list, since brass and gold chests are where they come from.
 */
export function QuestsScreen({
  openChest = false,
  onDone,
}: {
  /** Opened from Home's day to open the waiting chests: they open at once, and the last one goes back. */
  openChest?: boolean;
  onDone: () => void;
}): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const bottom = useScreenBottomInset(spacing.lg);
  const [day, setDay] = useState<QuestDay | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [attempt, setAttempt] = useState(0);
  // Asked to open the chests: until the quests are read, and while one waits, nothing else is drawn first.
  const [opening, setOpening] = useState(openChest);
  // Today's come first, then earlier days', and their chests open in that order.
  const read = useMemo(() => [...questRows(day), ...waitingRows(day)], [day]);
  const run = useChestRun(read, openChest ? onDone : undefined);
  const { waiting, chest, opened } = run;
  const today = run.rows.slice(0, day?.quests.length ?? 0);
  const earlier = run.rows.slice(today.length);
  // The potions held (null until read, or when they could not be), read again after a chest opens.
  const [potions, setPotions] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void readPotions(client).then((n) => {
      if (live && n !== null) setPotions(n);
    });
    return () => {
      live = false;
    };
  }, [client, opened]);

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
  // Pulled down, the day's quests are read again; a failure keeps the list that is there.
  const pull = usePullRefresh(() =>
    client.get<QuestDay>('/me/quests').then((res) => {
      if (!res.ok) return;
      setDay(res.data);
      setStatus('ready');
    }),
  );

  // The bars fill from empty the first time; back from a chest they stand still.
  const listSeen = useRef(false);
  useEffect(() => {
    if (status !== 'loading') listSeen.current = true;
  }, [status]);

  // Opened for the chests: the first waiting one opens as soon as the quests are read; with none, or none read, the list shows.
  if (opening && status !== 'loading') {
    setOpening(false);
    if (waiting) run.open(waiting);
  }

  if (chest) return <ChestScreen key={chest.id} questId={chest.id} tier={chest.chest} onDone={run.close} />;
  if (opening) return <GradientBackground />;

  const body =
    status === 'failed' ? (
      <ErrorRetry onRetry={() => setAttempt((n) => n + 1)} />
    ) : status === 'loading' ? (
      <RowsSkeleton />
    ) : run.rows.length === 0 ? (
      <EmptyState scene="hen" title={t('quests.empty')} />
    ) : (
      <>
        {day ? <MonthlyQuests day={day} cheer={waiting !== null} /> : null}
        <QuestRows rows={today} arrive={!listSeen.current} />
        {earlier.length > 0 ? (
          <>
            <Text style={[styles.earlier, dir.text, { color: colors.textSecondary }]} accessibilityRole="header">
              {t('quests.earlier')}
            </Text>
            <QuestRows rows={earlier} />
          </>
        ) : null}
      </>
    );

  return (
    <GradientBackground>
      <View style={styles.screen} testID="quests-screen">
        <ScreenHeader title={t('quests.title')} leading="close" backLabel={t('common.close')} onBack={onDone} />
        <ScrollView style={styles.screen} contentContainerStyle={styles.column} refreshControl={pull}>
          {body}
          {status === 'ready' && potions !== null ? <PotionCount potions={potions} note={t('potions.foundIn')} /> : null}
        </ScrollView>
        {waiting ? (
          <View style={[styles.bar, { paddingBottom: bottom }]}>
            <ClayButton label={t('quests.openChest')} tone="primary" size="large" icon="gift" onPress={() => run.open(waiting)} />
          </View>
        ) : null}
      </View>
    </GradientBackground>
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
  column: {
    paddingHorizontal: layout.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.xl,
    gap: spacing.md,
    maxWidth: layout.column,
    width: '100%',
    alignSelf: 'center',
  },
  earlier: { ...sectionLabel, marginTop: spacing.sm },
  skeletons: { gap: spacing.ms },
  bar: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm },
});
