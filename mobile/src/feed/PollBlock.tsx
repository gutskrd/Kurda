import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { linesOf, pollLeaders, pollPercents, pollResultsShown, pollTimeLeft, type PostPollView } from '@kurda/shared';
import { Text } from '../theme/Text';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { describeError, type Translate } from '../api/errors';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { formatCompact, formatNumber, sideBySide } from '../i18n/format';
import type { Locale } from '../i18n/translations';
import { useClock } from '../i18n/useClock';
import { getPost } from '../library/api';
import { useDirection } from '../reports/direction';
import { ease } from '../theme/animate';
import { Icon } from '../theme/Icon';
import { inked } from '../theme/inked';
import { showNotice } from '../theme/notice';
import { Pressable } from '../theme/Pressable';
import { useSteady } from '../theme/useSteady';
import { useTheme } from '../theme/ThemeProvider';
import { fitted, fontScaleCap, radii, spacing, typography } from '../theme/tokens';
import { useAnimated } from '../theme/useAnimated';
import { keepPoll, usePoll, votePoll } from './postAnswers';

/**
 * A post's poll under its words. Until the reader may see the counts each choice is a button; a vote shows at once, its
 * row ticked and the bars growing in as the server counts it, and goes back with a word if refused. A choice keeps its
 * place, its height and its lines through all of that, so nothing moves under the finger. The vote is kept by post
 * (postAnswers.ts), so every place the post stands agrees.
 */

/** How long a bar takes to grow to its share. */
const GROW_MS = 250;
/** How far text shrinks on a small phone's page, and in the foot, which is the size of the small line under the writer's name. */
const SMALL = 0.88;
/**
 * A choice's words and their line, the room over and under them, what is kept free at its end for its share and the tick,
 * before there is one too, the gap to the next choice, and the most lines: three hold the longest choice there may be on
 * the narrowest phone. `tight` is for a small phone's page, and `short`, with a way to read on, for one that is smaller yet.
 */
const TIGHT = { shrink: SMALL, line: 19, above: 10, share: 62, gap: 5, lines: 3 };
const SIZES = {
  roomy: { shrink: 1, line: 22, above: 12, share: 72, gap: spacing.sm, lines: 3 },
  tight: TIGHT,
  short: { ...TIGHT, lines: 1 },
};
export type PollSize = keyof typeof SIZES;
const FOOT_LINE = 20;
/** How strongly the ink fills a bar, a leading one and a pressed choice, and how strongly it draws an edge. */
const FILL = { bar: 0.07, leading: 0.14, pressed: 0.1 } as const;
const EDGE = { asked: 0.45, counted: 0.22 } as const;
const EDGE_WIDE = 1.5;
/** The ink of the foot under the choices, where the poll stands on a page's paper. */
const SOFT = 0.82;

/** The foot under a poll: how many voted (`count` writes the number), and how long it has left or that it is final. */
export function pollFoot(poll: Pick<PostPollView, 'voters' | 'endsAt' | 'ended'>, t: Translate, locale: Locale, count: (n: number) => string, now: number = Date.now()): string {
  const votes = poll.voters === 1 ? t('poll.voteOne') : t('poll.votes', { count: count(poll.voters) });
  const left = poll.ended ? null : pollTimeLeft(poll.endsAt, now);
  if (!left) return sideBySide([votes, t('poll.final')], locale);
  const one = left.n === 1;
  const when =
    left.unit === 'day'
      ? one ? t('poll.dayLeft') : t('poll.daysLeft', { count: left.n })
      : left.unit === 'hour'
        ? one ? t('poll.hourLeft') : t('poll.hoursLeft', { count: left.n })
        : one ? t('poll.minuteLeft') : t('poll.minutesLeft', { count: left.n });
  return sideBySide([votes, when], locale);
}

/** How tall a poll stands on a page of Home `width` wide, whose letters are `letters` times as large as drawn. */
export function pollTall(choices: readonly string[], foot: string, { width, letters, size }: { width: number; letters: number; size: PollSize }): number {
  const { shrink, line, above, share, gap, lines: each } = SIZES[size];
  const lines = (said: string, set: number, wide: number, most: number): number => Math.min(most, linesOf(said, fitted(typography.sizes.text, set) * letters, wide));
  const rows = choices.reduce((sum, choice) => sum + lines(choice, shrink, width - 2 * spacing.ms - share, each) * line * letters + 2 * above + gap, 0);
  return Math.ceil(rows + lines(foot, SMALL, width, 2) * FOOT_LINE * letters);
}

export function PollBlock({
  postId,
  poll: read,
  ink,
  size = 'roomy',
}: {
  postId: string;
  poll: PostPollView;
  /** The ink of the page it stands on, where that is not the app's own. */
  ink?: string;
  size?: PollSize;
}): React.JSX.Element {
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
  const reread = useSteady(async () => {
    const res = await getPost(client, postId);
    if (res.ok && res.data.poll && user) keepPoll(user.id, postId, res.data.poll);
  });
  // Closed since it was read: its counts may be seen now.
  const late = useClock((now) => !poll.ended && pollTimeLeft(poll.endsAt, now) === null);
  const foot = useClock((now) => pollFoot(shown, t, locale, (n) => formatCompact(n, locale), now));
  const saidFoot = useClock((now) => pollFoot(shown, t, locale, (n) => formatNumber(n, locale), now));
  useEffect(() => {
    if (late) void reread();
  }, [late, reread]);

  const vote = async (choice: number) => {
    if (voting !== null || !require('react') || !user) return;
    const owner = user.id;
    haptic('select');
    setVoting(choice);
    const res = await votePoll(client, postId, choice);
    if (res.ok) {
      keepPoll(owner, postId, res.data.poll);
      setVoting(null);
      return;
    }
    setVoting(null);
    haptic('error');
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
  const onPage = ink !== undefined;
  const strong = ink ?? colors.textPrimary;
  const { gap, share } = SIZES[size];
  const say = { ink: strong, onPage, size };

  return (
    <View style={{ gap }} testID="post-poll" pointerEvents="box-none">
      {poll.choices.map((choice, i) =>
        results ? (
          <Result key={i} text={choice.text} {...say} percent={counted ? percents[i]! : null} leading={leaders.includes(i)} mine={mine === i} />
        ) : (
          <Pressable
            key={i}
            onPress={() => void vote(i)}
            accessibilityRole="button"
            accessibilityLabel={t('poll.voteFor', { choice: choice.text })}
            style={({ pressed }) => [styles.row, { flexDirection: dir.row, borderColor: inked(strong, EDGE.asked) }, pressed && { backgroundColor: inked(strong, FILL.pressed) }]}
          >
            <ChoiceWords text={choice.text} {...say} />
            <View style={{ width: share }} />
          </Pressable>
        ),
      )}
      <Text
        maxFontSizeMultiplier={onPage ? fontScaleCap.page : undefined}
        numberOfLines={2}
        style={[styles.foot, dir.text, { color: onPage ? inked(strong, SOFT) : colors.textSecondary }]}
        accessibilityLabel={saidFoot}
        testID="post-poll-foot"
      >
        {foot}
      </Text>
    </View>
  );
}

interface Said {
  text: string;
  ink: string;
  onPage: boolean;
  size: PollSize;
}

/** What a choice says. All of it shows, since people vote on what they read. */
function ChoiceWords({ text, ink, onPage, size }: Said): React.JSX.Element {
  const dir = useDirection();
  const { shrink, line, above, lines } = SIZES[size];
  return (
    <Text
      maxFontSizeMultiplier={onPage ? fontScaleCap.page : undefined}
      numberOfLines={lines}
      style={[styles.text, dir.own, { color: ink, fontSize: fitted(typography.sizes.text, shrink), lineHeight: line, marginVertical: above - EDGE_WIDE }]}
    >
      {text}
    </Text>
  );
}

/**
 * A choice once it is counted: its share as a bar behind its words with the percent at the end, the leaders a shade
 * stronger, the reader's own ticked with a full edge. Its share is unknown (null) while a vote is on its way, and the
 * bar waits at nothing. Touches go through it to the page.
 */
function Result({ percent, leading, mine, ...said }: Said & { percent: number | null; leading: boolean; mine: boolean }): React.JSX.Element {
  const { text, ink, onPage, size } = said;
  const { share, shrink } = SIZES[size];
  const { t, locale } = useI18n();
  const dir = useDirection();
  const label = percent === null ? text : t(mine ? 'poll.resultMine' : 'poll.result', { choice: text, percent: formatNumber(percent, locale) });
  return (
    <View
      style={[styles.row, { flexDirection: dir.row, borderColor: mine ? ink : inked(ink, EDGE.counted) }]}
      pointerEvents="none"
      accessible
      accessibilityLabel={label}
      testID="post-poll-result"
    >
      <Bar percent={percent ?? 0} colour={inked(ink, leading ? FILL.leading : FILL.bar)} />
      <ChoiceWords {...said} />
      <View style={[styles.share, { width: share, flexDirection: dir.row }]} {...decorative()}>
        {mine ? <Icon name="check" size={18} color={ink} weight="bold" /> : null}
        <Text maxFontSizeMultiplier={onPage ? fontScaleCap.page : undefined} style={[styles.percent, { color: ink, fontSize: fitted(typography.sizes.text, shrink) }]}>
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
function Bar({ percent, colour }: { percent: number; colour: string }): React.JSX.Element {
  const dir = useDirection();
  const reduce = useReducedMotion();
  const grown = useAnimated(percent);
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
      <Animated.View style={[styles.bar, { width, backgroundColor: colour }]} testID="post-poll-bar" />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', paddingHorizontal: spacing.ms, borderRadius: radii.md, borderWidth: EDGE_WIDE, overflow: 'hidden' },
  text: { flex: 1, minWidth: 0, fontWeight: typography.weights.semibold },
  share: { alignItems: 'center', justifyContent: 'flex-end', gap: spacing.xs },
  percent: { fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  bar: { height: '100%' },
  foot: { fontSize: fitted(typography.sizes.text, SMALL), lineHeight: FOOT_LINE },
});
