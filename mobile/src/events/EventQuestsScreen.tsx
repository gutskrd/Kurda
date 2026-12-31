import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import type { ApiError } from '../api/types';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { describeError, describeErrorOr, isMaintenance } from '../api/errors';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { usePullRefresh } from '../net/usePullRefresh';
import { AskWhenBack } from '../net/backOnline';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatCountdown, formatNumber, remainingUntil } from '../i18n/format';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { timing } from '../theme/animate';
import { ConfettiBurst } from '../theme/CelebrationParts';
import { duration } from '../theme/motion';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { ClayButton, GradientBackground } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { EmptyState } from '../theme/EmptyState';
import {
  claimState,
  progressPct,
  questTitle,
  rewardParts,
  rewardSpoken,
  sortQuests,
  type EventQuestsView,
  type QuestView,
} from './quests.js';
import { heldDim } from '../theme/MotionParts';
import { useAnimated } from '../theme/useAnimated';
import { useNavigation } from '@react-navigation/native';
import type { RootNavigation } from '../navigation/rootStack';

interface ActiveEvent {
  key: string;
  name: string;
}

/**
 * Event quest progress with explicit claim buttons. Rewards use the app's coin art, and a successful
 * claim gets the usual reward feedback (`haptic('celebrate')`, the reward chime) and a few sparks off the quest.
 */
export function EventQuestsScreen({ onExit }: { onExit: () => void }) {
  const { client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const [events, setEvents] = useState<EventQuestsView[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [claiming, setClaiming] = useState<string | null>(null);
  // The quest just claimed, whose row throws its sparks once.
  const [justClaimed, setJustClaimed] = useState<string | null>(null);

  /*
   * Events whose quests failed to load are kept: the loaded ones show with a note about the rest and a retry, and
   * when none loaded the screen shows a failed load with its retry.
   */
  const [missing, setMissing] = useState<ApiError | null>(null);
  // A claim that did not go through, said above the quests rather than not at all.
  const [claimError, setClaimError] = useState<ApiError | null>(null);

  const load = useCallback(async () => {
    const active = await client.get<{ events: ActiveEvent[] }>('/events/active');
    if (!active.ok) {
      setError(active.error);
      return;
    }
    const views = await Promise.all(
      active.data.events.map((e) => client.get<EventQuestsView>(`/events/${e.key}/quests`)),
    );
    const loaded = views.flatMap((v) => (v.ok ? [v.data] : []));
    const failed = views.find((v) => !v.ok);
    const failure = failed && !failed.ok ? failed.error : null;
    if (failure && loaded.length === 0) {
      setEvents(null);
      setError(failure);
      return;
    }
    setEvents(loaded);
    setMissing(failure);
    setError(null);
  }, [client]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  // Pulled down, the events and their quests are read again.
  const pull = usePullRefresh(load);

  const claim = useCallback(
    async (eventKey: string, quest: QuestView) => {
      setClaiming(quest.id);
      setClaimError(null);
      const res = await client.post(`/events/${eventKey}/quests/${quest.id}/claim`);
      setClaiming(null);
      if (res.ok) {
        haptic('celebrate');
        playSound('reward');
        setJustClaimed(quest.id);
      }
      // Hevalo offline for a while is said by the screen over the app.
      if (!res.ok && !isMaintenance(res.error)) {
        haptic('error');
        setClaimError(res.error);
      }
      // Either way the quests are read again: a refusal usually means the server sees them differently.
      await load();
    },
    [client, load],
  );

  return (
    <GradientBackground>
      <View style={styles.screen}>
        <ScreenHeader title={t('events.title')} onBack={onExit} browse />

        <AsyncBoundary
          loading={events === null}
          error={events === null ? error : null}
          isEmpty={events?.length === 0}
          onRetry={() => void load()}
          // Between events the page says where the next one will show, and offers today's quests meanwhile.
          empty={<EmptyState scene="hen" title={t('events.none')} body={t('events.noneWhat')} action={{ label: t('quests.title'), onPress: () => navigation.navigate('Quests') }} />}
        >
          {() => events == null ? null : (
          <ScrollView contentContainerStyle={styles.content} refreshControl={pull}>
            {claimError ? (
              <Notice text={describeErrorOr(claimError, t, 'events.claimFailed')} onDismiss={() => setClaimError(null)} />
            ) : null}
            {missing ? <Notice title={t('events.someMissing')} text={describeError(missing, t)} onRetry={() => void load()} /> : null}
            {events.map((event) => (
              <View key={event.eventKey} style={styles.eventBlock}>
                <View style={[styles.eventHeader, { flexDirection: dir.row }]}>
                  <Text style={[styles.eventName, { color: colors.textSecondary }]}>{event.name}</Text>
                  <EndsIn at={event.endsAt} />
                </View>
                {event.zerForMembers ? <Text style={[styles.members, { color: colors.textSecondary }]}>{t('events.membersZer')}</Text> : null}
                {sortQuests(event.quests).map((q) => (
                  <QuestRow
                    key={q.id}
                    quest={q}
                    busy={claiming === q.id}
                    fresh={justClaimed === q.id}
                    onClaim={() => claim(event.eventKey, q)}
                  />
                ))}
              </View>
            ))}
          </ScrollView>
          )}
        </AsyncBoundary>
      </View>
    </GradientBackground>
  );
}

/** How long an event still runs. It looks at the clock every second, and is drawn again only when its words change. */
function EndsIn({ at }: { at: string }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const read = (): string => formatCountdown(remainingUntil(at, Date.now()), t);
  const [left, setLeft] = useState(read);
  const look = useEffectEvent(() => setLeft(read()));
  useEffect(() => {
    const id = setInterval(look, 1000);
    return () => clearInterval(id);
  }, []);
  return left ? <Text style={[styles.countdown, { color: colors.textSecondary }]}>{t('events.endsIn', { time: left })}</Text> : null;
}

/**
 * A notice above the list: a failed claim (dismissable) or events that failed to load (retry), styled like the
 * app's other failure notices.
 */
function Notice({ title, text, onDismiss, onRetry }: { title?: string; text: string; onDismiss?: () => void; onRetry?: () => void }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.notice, { backgroundColor: colors.dangerFill }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <View style={[styles.noticeRow, { flexDirection: dir.row }]}>
        <Icon name="alert" size={18} color={colors.danger} />
        <View style={styles.noticeWords}>
          {title ? <Text style={[styles.noticeTitle, dir.text, { color: colors.danger }]}>{title}</Text> : null}
          <Text style={[styles.noticeText, dir.text, { color: colors.danger }]}>{text}</Text>
        </View>
        {onDismiss ? (
          /* The 16 pt cross answers over 48: sideways within the notice's padding, upward into the list's padding above it. */
          <Pressable
            onPress={onDismiss}
            reachSize={CLOSE_SIZE}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            style={({ pressed }) => pressed && heldDim}
          >
            <Icon name="close" size={CLOSE_SIZE.width} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {onRetry ? <AskWhenBack ask={onRetry} /> : null}
      {onRetry ? <ClayButton label={t('common.retry')} onPress={onRetry} /> : null}
    </View>
  );
}

/** The notice's close cross, drawn without padding. */
const CLOSE_SIZE = { width: 16, height: 16 };

function QuestRow({ quest, busy, fresh, onClaim }: { quest: QuestView; busy: boolean; fresh: boolean; onClaim: () => void }) {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const state = claimState(quest);
  const parts = rewardParts(quest.reward);
  return (
    <View style={[styles.card, { backgroundColor: colors.controlTrack }]}>
      <View style={[styles.rowTop, { flexDirection: dir.row }]}>
        <Text style={[styles.questTitle, { color: colors.textPrimary }]}>{questTitle(quest, t)}</Text>
        {parts.length > 0 ? (
          // The shop's coin, read out as what the quest pays.
          <View style={[styles.reward, { flexDirection: dir.row }]} accessible accessibilityLabel={rewardSpoken(quest.reward, t, (n) => formatNumber(n, locale))}>
            {parts.map((p) => (
              <View key={p.currency} style={[styles.rewardPart, { flexDirection: dir.row }]}>
                <Icon name="coin" size={16} color={colors.gold} grows />
                <Text style={[styles.rewardText, { color: colors.textSecondary }]}>{formatCompact(p.amount, locale)}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>
      <View style={[styles.track, { backgroundColor: colors.glassBorder }]}>
        <View style={[styles.fill, { width: `${Math.round(progressPct(quest) * 100)}%`, backgroundColor: colors.primary }, dir.rtl && styles.fillEnd]} />
      </View>
      <View style={[styles.rowBottom, { flexDirection: dir.row }]}>
        <Text style={[styles.count, { color: colors.textSecondary }]}>
          {quest.current} / {quest.target}
        </Text>
        {state === 'claimed' ? (
          <ClaimedMark fresh={fresh} seed={quest.target * 13 + (quest.reward.zer ?? 0)} />
        ) : state === 'claimable' ? (
          // The app's own button, a fingertip tall; a spinner in place of the word while the claim is out.
          <ClayButton label={t('events.claim')} tone="primary" busy={busy} onPress={onClaim} style={styles.claimBtn} />
        ) : (
          <Text style={[styles.locked, { color: colors.textSecondary }]}>{t('events.inProgress')}</Text>
        )}
      </View>
    </View>
  );
}

/** "Claimed", with a few gold sparks when the claim was just made (as QuestRows does). No sparks under Reduce Motion. */
function ClaimedMark({ fresh, seed }: { fresh: boolean; seed: number }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const sparks = useAnimated(0);
  const burst = fresh && !reduce;
  useEffect(() => {
    if (!burst) return;
    const run = timing(sparks, 1, duration.celebrate);
    run.start();
    return () => run.stop();
  }, [burst, sparks]);
  return (
    <View style={styles.claimedWrap}>
      {burst ? <ConfettiBurst progress={sparks} count={8} seed={seed} colours={[colors.gold, '#FFE16A', '#FFBD1F']} reach={44} testID="event-claim-sparks" /> : null}
      <View style={[styles.claimedRow, { flexDirection: dir.row }]}>
        <Icon name="check" size={14} color={colors.success} grows />
        <Text style={[styles.claimed, { color: colors.success }]}>{t('events.claimed')}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: spacing.lg, paddingHorizontal: layout.gutter, paddingVertical: spacing.lg, paddingBottom: spacing.xl },
  notice: { borderRadius: radii.md, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, gap: spacing.sm },
  noticeRow: { alignItems: 'flex-start', gap: spacing.sm },
  noticeWords: { flex: 1, gap: 2 },
  noticeTitle: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  noticeText: { fontSize: typography.sizes.text, lineHeight: 21 },
  eventBlock: { gap: spacing.sm },
  members: { fontSize: typography.sizes.text },
  // A long name or a countdown spelled out in full (Soranî writes the units as words) drops the countdown under the name rather than off the screen.
  eventHeader: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: spacing.sm },
  eventName: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  countdown: { flexShrink: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  card: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  questTitle: { flex: 1, fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  reward: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  rewardPart: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  rewardText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: radii.pill, overflow: 'hidden' },
  fill: { height: 8, borderRadius: radii.pill },
  fillEnd: { alignSelf: 'flex-end' },
  rowBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  count: { fontSize: typography.sizes.text },
  claimBtn: { minWidth: 96 },
  claimedWrap: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', alignItems: 'center' },
  claimedRow: { alignItems: 'center', gap: spacing.xs },
  claimed: { fontWeight: typography.weights.bold, fontSize: typography.sizes.text },
  locked: { fontSize: typography.sizes.text },
});
