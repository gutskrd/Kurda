import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { pollLeaders, pollPercents, pollResultsShown, pollTimeLeft, type PostPollView } from '@kurda/shared';
import { Text } from '../theme/Text';
import { MIN_TOUCH_TARGET, decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { describeError, type Translate } from '../api/errors';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber } from '../i18n/format';
import { getPost } from '../library/api';
import { useDirection } from '../reports/direction';
import { ease } from '../theme/animate';
import { Icon } from '../theme/Icon';
import { showNotice } from '../theme/notice';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { keepPoll, usePoll, votePoll } from './postAnswers';

/**
 * A post's poll under its words. Until the reader may see the counts it is a button per choice; a vote shows at once as
 * results with that row ticked, the bars growing in as the server counts it, and goes back with a word if refused. The
 * vote is kept by post (postAnswers.ts), so the wall and the post's page agree.
 */

/** How long a bar takes to grow to its share. */
const GROW_MS = 250;

/** The foot under a poll: how many voted (`count` writes the number), and how long it has left or that it is final. */
export function pollFoot(poll: Pick<PostPollView, 'voters' | 'endsAt' | 'ended'>, t: Translate, count: (n: number) => string, now: number = Date.now()): string {
  const votes = poll.voters === 1 ? t('poll.voteOne') : t('poll.votes', { count: count(poll.voters) });
  const left = poll.ended ? null : pollTimeLeft(poll.endsAt, now);
  if (!left) return `${votes} · ${t('poll.final')}`;
  const one = left.n === 1;
  const when =
    left.unit === 'day'
      ? one ? t('poll.dayLeft') : t('poll.daysLeft', { count: left.n })
      : left.unit === 'hour'
        ? one ? t('poll.hourLeft') : t('poll.hoursLeft', { count: left.n })
        : one ? t('poll.minuteLeft') : t('poll.minutesLeft', { count: left.n });
  return `${votes} · ${when}`;
}

export function PollBlock({ postId, poll: read }: { postId: string; poll: PostPollView }): React.JSX.Element {
  const { client, user } = useAuth();
  const { require } = useAccountGate();
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const poll = usePoll(postId, read) ?? read;
  // The choice voted for here while the server has not yet answered.
  const [voting, setVoting] = useState<number | null>(null);

  const counted = voting === null && pollResultsShown(poll);
  const mine = voting ?? poll.mine;
  const results = counted || mine !== null || poll.ended;
  const shown = voting === null ? poll : { ...poll, voters: poll.voters + 1 };

  /** The post read again, for a poll the server knows more about than this card. */
  const reread = async () => {
    const res = await getPost(client, postId);
    if (res.ok && res.data.poll && user) keepPoll(user.id, postId, res.data.poll);
  };

  const vote = async (choice: number) => {
    if (voting !== null || !require('react') || !user) return;
    const owner = user.id;
    setVoting(choice);
    const res = await votePoll(client, postId, choice);
    if (res.ok) {
      haptic('correct');
      keepPoll(owner, postId, res.data.poll);
      setVoting(null);
      return;
    }
    setVoting(null);
    haptic('wrong');
    if (res.error.code === 'POLL_ENDED') {
      showNotice(t('poll.closed'));
      keepPoll(owner, postId, { ...poll, ended: true, canVote: false });
      void reread();
    } else if (res.error.code === 'ALREADY_VOTED') {
      void reread();
    } else if (res.error.code === 'NOT_FOUND') {
      showNotice(t('poll.gone'));
    } else {
      showNotice(describeError(res.error, t));
    }
  };

  const votes = poll.choices.map((c) => c.votes ?? 0);
  const percents = pollPercents(votes);
  const leaders = counted ? pollLeaders(votes) : [];

  return (
    <View style={styles.poll} testID="post-poll">
      {poll.choices.map((choice, i) =>
        results ? (
          <ResultRow key={i} text={choice.text} percent={counted ? percents[i]! : null} leading={leaders.includes(i)} chosen={mine === i} />
        ) : (
          <Pressable
            key={i}
            onPress={() => void vote(i)}
            accessibilityRole="button"
            accessibilityLabel={t('poll.voteFor', { choice: choice.text })}
            style={({ pressed }) => [styles.choice, { borderColor: colors.btnEdge }, pressed && { backgroundColor: colors.controlTrack }]}
          >
            <Text style={[dir.free, styles.choiceText, { color: colors.textPrimary }]}>{choice.text}</Text>
          </Pressable>
        ),
      )}
      <Text
        style={[styles.foot, dir.text, { color: colors.textSecondary }]}
        accessibilityLabel={pollFoot(shown, t, (n) => formatNumber(n, locale))}
        testID="post-poll-foot"
      >
        {pollFoot(shown, t, (n) => formatCompact(n, locale))}
      </Text>
    </View>
  );
}

/**
 * One choice's result: its share as a bar behind its words with the percent at the end, the reader's own ticked and
 * the leaders a shade stronger. Its share is unknown (null) while a vote is on its way, and the bar waits at nothing.
 */
function ResultRow({ text, percent, leading, chosen }: { text: string; percent: number | null; leading: boolean; chosen: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const label = percent === null ? text : t(chosen ? 'poll.resultMine' : 'poll.result', { choice: text, percent: formatNumber(percent, locale) });
  return (
    <View style={styles.result} accessible accessibilityLabel={label} testID="post-poll-result">
      <Bar percent={percent ?? 0} strong={leading} />
      <View style={[styles.resultLine, { flexDirection: dir.row }]} {...decorative()}>
        <Text style={[styles.resultText, dir.free, { color: colors.textPrimary }, leading && styles.leading]} numberOfLines={2}>
          {text}
        </Text>
        {chosen ? <Icon name="check" size={16} color={colors.textPrimary} /> : null}
        <View style={styles.flex} />
        <Text style={[styles.percent, { color: colors.textPrimary }, leading && styles.leading]}>
          {percent === null ? '' : formatNumber(percent / 100, locale, { style: 'percent' })}
        </Text>
      </View>
    </View>
  );
}

/**
 * A choice's share as a bar from the reading side's start. A share known as it appears stands at once; one that
 * changes (a vote counted) grows to it, at once under Reduce Motion.
 */
function Bar({ percent, strong }: { percent: number; strong: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const grown = useRef(new Animated.Value(percent)).current;
  useEffect(() => {
    if (reduce) {
      grown.setValue(percent);
      return;
    }
    const run = Animated.timing(grown, { toValue: percent, duration: GROW_MS, easing: ease.out, useNativeDriver: false });
    run.start();
    return () => run.stop();
  }, [percent, reduce, grown]);
  const width = grown.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'], extrapolate: 'clamp' });
  return (
    <View style={[StyleSheet.absoluteFill, { flexDirection: dir.row }]} {...decorative()}>
      <Animated.View style={[styles.bar, { width, backgroundColor: strong ? colors.accentSoft : colors.controlTrack }]} testID="post-poll-bar" />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  poll: { gap: spacing.xs },
  choice: { minHeight: MIN_TOUCH_TARGET, justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radii.md, borderWidth: 1.5 },
  choiceText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  result: { minHeight: 36, justifyContent: 'center', borderRadius: radii.sm, overflow: 'hidden' },
  bar: { height: '100%', borderRadius: radii.sm },
  resultLine: { alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.ms, paddingVertical: spacing.xs },
  resultText: { flexShrink: 1, fontSize: typography.sizes.text },
  leading: { fontWeight: typography.weights.semibold },
  percent: { fontSize: typography.sizes.text, fontVariant: ['tabular-nums'] },
  foot: { fontSize: typography.sizes.text, marginTop: 2 },
});
