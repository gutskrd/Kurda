/**
 * Learning together on the phone: the learner's circles, each building something small from a Kurdish village out of the
 * days its people learn; asks waiting for an answer; and friends' milestones to cheer. Every answer from the server is
 * the whole view again, so the screen shows exactly what was saved.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import {
  CIRCLE_MAX,
  type Cheer,
  type CircleWorkKey,
  type FriendMilestone,
  type TogetherCircle,
  type TogetherCollectAnswer,
  type TogetherView,
  type TogetherWork,
} from '@kurda/shared';
import { useIntents } from '../api/optimistic';
import { useKept } from '../api/kept';
import type { ApiError, ApiResult } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { useI18n } from '../i18n/I18nContext';
import { HeaderButton } from '../navigation/HeaderButton';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { usePullRefresh } from '../net/usePullRefresh';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { ScrollView } from '../theme/Scroll';
import { display } from '../theme/fonts';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Skeleton } from '../theme/Skeleton';
import { showSnack } from '../theme/snack';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { CheerList, ReceivedList } from './Cheers';
import { AskedCard, CircleCard } from './CircleCard';
import { PeoplePicker } from './PeoplePicker';
import { refusalText, viewOf } from './words';
import { WorkWhole } from './WorkArt';

/** Who the picker is choosing for: a new circle, or one more person for a circle the learner is in. */
type Picking = { circle: TogetherCircle | null } | null;

/** The picture over the start of a first circle. */
const START_ART = 220;

/** What the learner has picked for their circle, as the server has it. */
function pickedBy(circle: TogetherCircle, work: TogetherWork): CircleWorkKey | null {
  const me = circle.people.find((p) => p.you)?.id;
  return work.choices.find((c) => c.id === me)?.kind ?? null;
}

export function TogetherScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [view, setView] = useKept<TogetherView | null>('together', null);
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
  }, [client, setView]);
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

  // A pick shows at once and can be changed as fast as it is tapped; the last tap is the one that counts.
  const picks = useIntents<string, CircleWorkKey | null, TogetherView>(
    async (key, kind) => {
      const [id, n] = key.split(':');
      const res = await client.post<TogetherView>(`/me/together/circles/${id}/choose`, { n: Number(n), kind });
      if (res.ok) setView(viewOf(res.data));
      return res;
    },
    {
      failed: (refused) => {
        setFailed(refusalText(refused, t));
        haptic('error');
        void load();
      },
    },
  );
  const choose = (circle: TogetherCircle, work: TogetherWork, kind: CircleWorkKey): void => {
    const key = `${circle.id}:${work.n}`;
    const now = pickedBy(circle, work);
    if (picks.shown(key, now) === kind) return;
    setFailed(null);
    haptic('select');
    picks.want(key, kind, now);
  };

  /** Takes the finished work and goes with it to the garden, where it stands waiting for a place. */
  const collect = async (circle: TogetherCircle, work: TogetherWork): Promise<void> => {
    const done = await send(`collect:${circle.id}`, () => client.post<TogetherCollectAnswer>(`/me/together/circles/${circle.id}/collect`, { n: work.n }));
    if (!done) {
      // Taken on another phone, or by the garden itself: what the circle does next is shown under the refusal.
      void load();
      return;
    }
    haptic('celebrate');
    playSound('reward');
    if (done.granted > 0) showSnack({ text: t('together.got', { count: done.granted }), icon: 'gem' });
    navigation.popTo('Tabs', { screen: 'Garden' });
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

  const mine = view?.circles.filter((c) => !c.asked) ?? [];
  const body = (shown: TogetherView): React.JSX.Element => (
    <>
      {failed && !picking && !leaving ? (
        <Text style={[styles.line, dir.text, { color: colors.danger }]} accessibilityRole="alert" accessibilityLiveRegion="polite" testID="together-failed">
          {failed}
        </Text>
      ) : null}

      {shown.circles
        .filter((c) => c.asked)
        .map((c) => (
          <AskedCard key={c.id} circle={c} busy={busy} onJoin={() => void join(c)} onDecline={() => void leave(c)} />
        ))}

      {mine.map((c, i) => {
        const work = c.work ?? null;
        return (
          <CircleCard
            key={c.id}
            first={i === 0}
            circle={c}
            chosen={work ? picks.shown(`${c.id}:${work.n}`, pickedBy(c, work)) : null}
            busy={busy}
            onChoose={(kind) => work && choose(c, work, kind)}
            onCollect={() => work && void collect(c, work)}
            onAsk={() => openPicker(c)}
            onLeave={() => askLeave(c)}
          />
        );
      })}

      {mine.length === 0 && shown.canStart ? (
        <View style={styles.start}>
          <WorkWhole kind="kepir" width={START_ART} />
          <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('together.work.start')}
          </Text>
          <Text style={[styles.line, styles.middle, { color: colors.textSecondary }]}>{t('together.work.how')}</Text>
          <View style={styles.wide}>
            <ClayButton label={t('together.start')} icon="people" tone="primary" size="large" onPress={() => openPicker(null)} testID="together-start" />
          </View>
        </View>
      ) : null}

      <CheerList milestones={shown.milestones} busy={busy} onCheer={(m, c) => void cheer(m, c)} />
      <ReceivedList received={shown.received} />
    </>
  );

  return (
    <GradientBackground>
      <ScreenHeader
        title={t('together.eyebrow')}
        onBack={onExit}
        browse
        right={
          view?.canStart && mine.length > 0 ? <HeaderButton icon="plus" label={t('together.start')} onPress={() => openPicker(null)} testID="together-start" /> : undefined
        }
      />
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} refreshControl={view ? pull : undefined}>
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

/** A circle in its shape, while the first answer is on its way. */
function TogetherSkeleton(): React.JSX.Element {
  const { t } = useI18n();
  return (
    <View style={styles.skeleton} accessibilityLabel={t('common.loading')} testID="together-loading">
      <Skeleton height={460} radius={radii.lg} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: layout.gutter, paddingTop: spacing.sm, paddingBottom: spacing.xxl, gap: spacing.lg, width: '100%', maxWidth: layout.page, alignSelf: 'center' },
  title: { ...display(typography.sizes.title), textAlign: 'center' },
  line: { fontSize: typography.sizes.text },
  middle: { textAlign: 'center' },
  start: { alignItems: 'center', gap: spacing.ms, paddingTop: spacing.lg },
  wide: { alignSelf: 'stretch', marginTop: spacing.sm },
  sheetActions: { gap: spacing.sm, marginTop: spacing.xs },
  skeleton: { gap: spacing.md },
});
