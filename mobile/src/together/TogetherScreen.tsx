/**
 * Learning together on the phone, as on the website (web/src/together/TogetherPage.tsx): the learner's circles with
 * their shared weekly goal, asks waiting for an answer, starting a circle with family or friends, and friends' milestones
 * to cheer. Every answer from the server is the whole view again, so the screen shows exactly what was saved.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  CIRCLE_MAX,
  CIRCLES_EACH,
  TOGETHER_GEWHER,
  type Cheer,
  type FriendMilestone,
  type TogetherCircle,
  type TogetherClaimAnswer,
  type TogetherView,
} from '@kurda/shared';
import type { ApiError, ApiResult } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { usePullRefresh } from '../net/usePullRefresh';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { display, sectionLabel } from '../theme/fonts';
import { ClayButton, GradientBackground } from '../theme/glass';
import { ReachGroup } from '../theme/Pressable';
import { Skeleton } from '../theme/Skeleton';
import { showSnack } from '../theme/snack';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { CheerList, ReceivedList } from './Cheers';
import { AskedCard, CircleCard } from './CircleCard';
import { PeoplePicker } from './PeoplePicker';
import { refusalText, viewOf } from './words';

/** Who the picker is choosing for: a new circle, or one more person for a circle the learner is in. */
type Picking = { circle: TogetherCircle | null } | null;

export function TogetherScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [view, setView] = useState<TogetherView | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [picking, setPicking] = useState<Picking>(null);
  const [leaving, setLeaving] = useState<TogetherCircle | null>(null);
  // One request at a time, so a double tap never sends a claim or an ask twice.
  const going = useRef(false);

  const load = useCallback(async (): Promise<void> => {
    const res = await client.get<TogetherView>('/me/together');
    if (res.ok) {
      setView(viewOf(res.data));
      setError(null);
    } else setError(res.error);
  }, [client]);
  useEffect(() => {
    void load();
  }, [load, attempt]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const pull = usePullRefresh(load);

  /**
   * Sends one change and shows the view it answers with, or what `fold` makes of the answer for those that answer less;
   * a refusal is said in the screen's own words.
   */
  const send = async <T,>(key: string, request: () => Promise<ApiResult<T>>, fold?: (answer: T, before: TogetherView) => TogetherView): Promise<T | null> => {
    if (going.current) return null;
    going.current = true;
    setBusy(key);
    setFailed(null);
    try {
      const res = await request();
      if (!res.ok) {
        setFailed(refusalText(res.error, t));
        haptic('error');
        return null;
      }
      setView((before) => (fold ? (before ? fold(res.data, before) : before) : viewOf(res.data as TogetherView)));
      return res.data;
    } finally {
      going.current = false;
      setBusy(null);
    }
  };

  const claim = async (circle: TogetherCircle, week: string): Promise<void> => {
    const done = await send(`claim:${circle.id}:${week}`, () => client.post<TogetherClaimAnswer>(`/me/together/circles/${circle.id}/claim`, { week }));
    if (!done) return;
    haptic('celebrate');
    playSound('reward');
    showSnack({ text: done.granted > 0 ? t('together.got', { count: done.granted }) : t('together.gotNone'), icon: 'gem' });
  };

  const pick = async (ids: string[]): Promise<void> => {
    const circle = picking?.circle ?? null;
    if (!circle) {
      const made = await send('start', () => client.post<TogetherView>('/me/together/circles', { friends: ids }));
      if (!made) return;
      haptic('tap');
      setPicking(null);
      return;
    }
    // One ask a person, in turn, so a refusal names the right one and those before it stay asked.
    for (const id of ids) {
      const asked = await send('ask', () => client.post<TogetherView>(`/me/together/circles/${circle.id}/ask`, { friend: id }));
      if (!asked) return;
    }
    haptic('tap');
    setPicking(null);
  };

  const cheer = async (m: FriendMilestone, word: Cheer): Promise<void> => {
    if (m.mine === word) return;
    const done = await send(
      `cheer:${m.id}`,
      () => client.post<{ mine: Cheer }>(`/me/together/milestones/${m.id}/cheer`, { cheer: word }),
      (answer, before) => ({ ...before, milestones: before.milestones.map((x) => (x.id === m.id ? { ...x, mine: answer.mine } : x)) }),
    );
    if (done) haptic('tap');
  };

  const join = async (c: TogetherCircle): Promise<void> => {
    if (await send(`join:${c.id}`, () => client.post<TogetherView>(`/me/together/circles/${c.id}/join`, {}))) haptic('tap');
  };
  const leave = async (c: TogetherCircle): Promise<void> => {
    if (await send(`leave:${c.id}`, () => client.post<TogetherView>(`/me/together/circles/${c.id}/leave`, {}))) setLeaving(null);
  };

  // A sheet opens without an earlier refusal in it.
  const openPicker = (circle: TogetherCircle | null): void => {
    setFailed(null);
    setPicking({ circle });
  };
  const askLeave = (circle: TogetherCircle): void => {
    setFailed(null);
    setLeaving(circle);
  };
  const findFriends = (): void => {
    setPicking(null);
    navigation.navigate('Friends');
  };

  const inCircle = useMemo(() => new Set(picking?.circle?.people.map((p) => p.id) ?? []), [picking]);
  const room = picking?.circle ? CIRCLE_MAX - picking.circle.people.length : CIRCLE_MAX - 1;
  const leavingBusy = leaving !== null && busy === `leave:${leaving.id}`;

  const body = (shown: TogetherView): React.JSX.Element => {
    const asked = shown.circles.filter((c) => c.asked);
    const mine = shown.circles.filter((c) => !c.asked);
    return (
      <>
        <Text style={[styles.line, dir.text, { color: colors.textPrimary }]}>{t('together.how', { gems: TOGETHER_GEWHER })}</Text>
        {failed && !picking && !leaving ? (
          <Text style={[styles.line, dir.text, { color: colors.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="together-failed">
            {failed}
          </Text>
        ) : null}

        {asked.map((c) => (
          <AskedCard key={c.id} circle={c} busy={busy} onJoin={() => void join(c)} onDecline={() => void leave(c)} />
        ))}

        <View style={styles.section}>
          <View style={[styles.sectionHead, { flexDirection: dir.row }]}>
            <Text style={[styles.heading, styles.grow, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
              {t('together.circles')}
            </Text>
            {mine.length > 0 && shown.canStart ? (
              <ClayButton label={t('together.start')} variant="outline" size="compact" onPress={() => openPicker(null)} testID="together-start" />
            ) : null}
          </View>
          {mine.length === 0 ? (
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <Text style={[styles.line, styles.strong, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
                {t('together.empty.title')}
              </Text>
              <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('together.empty.sub')}</Text>
              <View style={[styles.actions, { flexDirection: dir.row }]}>
                <ReachGroup gap={spacing.sm}>
                  <ClayButton label={t('together.start')} tone="primary" disabled={!shown.canStart} onPress={() => openPicker(null)} testID="together-start" />
                  <ClayButton label={t('together.empty.findFriends')} variant="outline" onPress={() => navigation.navigate('Friends')} testID="together-find" />
                </ReachGroup>
              </View>
            </View>
          ) : (
            mine.map((c) => (
              <CircleCard key={c.id} circle={c} busy={busy} onClaim={(week) => void claim(c, week)} onAsk={() => openPicker(c)} onLeave={() => askLeave(c)} />
            ))
          )}
          {!shown.canStart && mine.length > 0 ? (
            <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('together.atMost', { max: CIRCLES_EACH })}</Text>
          ) : null}
        </View>

        <CheerList milestones={shown.milestones} busy={busy} onCheer={(m, c) => void cheer(m, c)} />
        <ReceivedList received={shown.received} />
      </>
    );
  };

  return (
    <GradientBackground>
      <ScreenHeader onBack={onExit} browse />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={view ? pull : undefined}>
        <View style={styles.head}>
          <Text style={[sectionLabel, dir.text, { color: colors.textSecondary }]}>{t('together.eyebrow')}</Text>
          <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('together.title')}
          </Text>
          <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('together.sub')}</Text>
        </View>
        <AsyncBoundary loading={!view && !error} error={view ? null : error} onRetry={retry} skeleton={<TogetherSkeleton />}>
          {() => (view ? body(view) : null)}
        </AsyncBoundary>
      </ScrollView>

      <PeoplePicker
        open={picking !== null}
        asking={Boolean(picking?.circle)}
        room={room}
        inCircle={inCircle}
        busy={busy === 'start' || busy === 'ask'}
        failed={picking ? failed : null}
        onClose={() => setPicking(null)}
        onPick={(ids) => void pick(ids)}
        onFindFriends={findFriends}
      />
      <BottomSheet
        visible={leaving !== null}
        onClose={() => setLeaving(null)}
        dismissible={!leavingBusy}
        title={t('together.leave')}
        testID="together-leave-sheet"
      >
        <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('together.leaveConfirm')}</Text>
        {failed && leaving ? (
          <Text style={[styles.line, dir.text, { color: colors.danger }]} accessibilityRole="alert">
            {failed}
          </Text>
        ) : null}
        <View style={styles.sheetActions}>
          {/* Leaving is said in red, as every action that undoes something is. */}
          <ClayButton
            label={t('together.leaveYes')}
            tone="danger"
            variant="outline"
            size="large"
            busy={leavingBusy}
            onPress={() => {
              if (leaving) void leave(leaving);
            }}
            testID="together-leave-yes"
          />
          <ClayButton label={t('together.stay')} variant="outline" size="large" disabled={leavingBusy} onPress={() => setLeaving(null)} />
        </View>
      </BottomSheet>
    </GradientBackground>
  );
}

/** The circles and the cheers, in their shapes, while the first answer is on its way. */
function TogetherSkeleton(): React.JSX.Element {
  const { t } = useI18n();
  return (
    <View style={styles.skeleton} accessibilityLabel={t('common.loading')} testID="together-loading">
      <Skeleton height={180} radius={radii.lg} />
      <Skeleton height={120} radius={radii.lg} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingBottom: spacing.xxl, gap: spacing.lg, width: '100%', maxWidth: layout.page, alignSelf: 'center' },
  head: { gap: spacing.xs },
  title: { ...display(typography.sizes.title) },
  line: { fontSize: typography.sizes.text },
  strong: { fontWeight: typography.weights.semibold },
  grow: { flex: 1 },
  heading: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  section: { gap: spacing.ms },
  sectionHead: { alignItems: 'center', gap: spacing.sm, minHeight: 44 },
  card: { gap: spacing.ms, padding: spacing.md, borderRadius: radii.lg },
  actions: { flexWrap: 'wrap', gap: spacing.sm },
  sheetActions: { gap: spacing.sm, marginTop: spacing.xs },
  skeleton: { gap: spacing.md },
});
