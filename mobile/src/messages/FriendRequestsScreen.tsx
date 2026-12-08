import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Alert, FlatList, StyleSheet, View } from 'react-native';
import { useAuth } from '../auth/AuthContext';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { ErrorRetry, GradientBackground } from '../theme/glass';
import { describeError } from '../api/errors';
import { useIntents, useSayNotSaved } from '../api/optimistic';
import { limitErrorText } from '../limits/limitCopy';
import type { ApiError } from '../api/types';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { EmptyState } from '../theme/EmptyState';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { DECLINE_FOLD_MS, FriendRequestTicket, type RequestAnswer } from '../social/FriendTicket';
import { useAnnouncer } from '../stories/ui';
import { useUnread } from './unread';
import { usePullRefresh } from '../net/usePullRefresh';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { heldDim } from '../theme/MotionParts';
import { Avatar } from '../profile/Avatar';
import { ParentalNote } from '../parental/ParentalNote';
import { useParentalOff } from '../parental/supervision';

interface RequestRow {
  userId: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
}

/**
 * Friend requests waiting on you, each with Accept and Decline, opened from the row at the top of Messages.
 * Answers show at once, as tickets (social/FriendTicket): Accept tears the stub and stamps "Friends", and the ticket
 * stays with Say hi into the new friend's conversation until the list is read again; Decline folds it away. Tapping
 * the person opens their profile first.
 */
export function FriendRequestsScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client } = useAuth();
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const { refresh, report } = useUnread();
  // A parent switched friend requests off: who asked still shows, with the calm line in place of Accept and Decline.
  const friendsOff = useParentalOff('friends');
  const [requests, setRequests] = useState<RequestRow[] | null>(null);
  // A list that could not be loaded says so, rather than passing for an empty one.
  const [error, setError] = useState<ApiError | null>(null);
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      let live = true;
      setError(null);
      void client.get<{ requests: RequestRow[] }>('/friends/requests').then((r) => {
        if (!live) return;
        if (r.ok) {
          setRequests(r.data.requests);
          // The badge counts the same list, so it is told rather than asked again.
          report({ requests: r.data.requests.length });
        } else setError(r.error);
      });
      return () => {
        live = false;
      };
      // A retry asks again.
    }, [client, attempt, report]),
  );
  // Pulled down, the requests are read again; a failure keeps the list that is there.
  const pull = usePullRefresh(() =>
    client.get<{ requests: RequestRow[] }>('/friends/requests').then((r) => {
      if (r.ok) {
        setRequests(r.data.requests);
        report({ requests: r.data.requests.length });
        setError(null);
      }
    }),
  );

  const reduce = useReducedMotion();
  const { announce, region } = useAnnouncer();
  /** Answered on this phone: stamped "Friends" or folding away, until it leaves the list. */
  const [answers, setAnswers] = useState<Record<string, RequestAnswer>>({});
  const leaving = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => () => leaving.current.forEach(clearTimeout), []);
  const unanswer = (userId: string): void =>
    setAnswers((a) => {
      const rest = { ...a };
      delete rest[userId];
      return rest;
    });

  /*
   * The answer shows at once and the request count with it; the server is told after. A refusal brings the request back
   * to its place to be answered again, counted again, and says why: a full friend list (theirs or yours) will not clear
   * on retry (limits/limitCopy.ts).
   */
  const say = useSayNotSaved();
  const asked = useRef(new Map<string, { row: RequestRow; at: number }>());
  const answering = useIntents<string, RequestAnswer | null>(
    async (userId, answer) => {
      const res = await client.post(`/friends/requests/${userId}/${answer === 'accepted' ? 'accept' : 'decline'}`);
      if (res.ok) refresh();
      return res;
    },
    {
      failed: (error, userId) => {
        haptic('error');
        const limit = limitErrorText(error, t);
        if (limit) Alert.alert(limit);
        else say(error);
        clearTimeout(leaving.current.get(userId));
        leaving.current.delete(userId);
        unanswer(userId);
        report((now) => ({ requests: now.requests + 1 }));
        const was = asked.current.get(userId);
        if (!was) return;
        setRequests((list) => {
          if ((list ?? []).some((r) => r.userId === userId)) return list;
          const next = [...(list ?? [])];
          next.splice(was.at < 0 ? next.length : Math.min(was.at, next.length), 0, was.row);
          return next;
        });
      },
    },
  );

  const respond = useCallback(
    (row: RequestRow, accept: boolean) => {
      if (accept) haptic('tap');
      if (accept) announce(t('friends.nowFriends', { name: row.displayName ?? row.username }));
      asked.current.set(row.userId, { row, at: (requests ?? []).findIndex((r) => r.userId === row.userId) });
      setAnswers((a) => ({ ...a, [row.userId]: accept ? 'accepted' : 'declined' }));
      report((now) => ({ requests: Math.max(0, now.requests - 1) }));
      // Folded away and then out of the list; an accepted one stays stamped, offering the first message.
      const drop = (): void => {
        leaving.current.delete(row.userId);
        setRequests((list) => (list ?? []).filter((r) => r.userId !== row.userId));
        unanswer(row.userId);
      };
      if (!accept) {
        if (reduce) drop();
        else leaving.current.set(row.userId, setTimeout(drop, DECLINE_FOLD_MS));
      }
      answering.want(row.userId, accept ? 'accepted' : 'declined', null);
    },
    [requests, t, reduce, announce, report, answering],
  );

  return (
    <GradientBackground>
      <ScreenHeader title={t('messages.requestsTitle')} onBack={onExit} hairline />
      <FlatList
        data={requests ?? []}
        keyExtractor={(r) => r.userId}
        contentContainerStyle={styles.list}
        refreshControl={pull}
        ListEmptyComponent={
          requests === null ? (
            error ? (
              <ErrorRetry message={describeError(error, t)} onRetry={() => setAttempt((n) => n + 1)} />
            ) : (
              <RequestsSkeleton />
            )
          ) : (
            <EmptyState title={t('messages.requestsEmpty')} body={t('messages.requestsEmpty.body')} />
          )
        }
        renderItem={({ item: r }) =>
          friendsOff ? (
            <RequestSwitchedOff person={r} onOpen={() => navigation.navigate('UserProfile', { userId: r.userId })} />
          ) : (
            <FriendRequestTicket
              person={r}
              answer={answers[r.userId] ?? null}
              onOpen={() => navigation.navigate('UserProfile', { userId: r.userId })}
              onAccept={() => respond(r, true)}
              onDecline={() => respond(r, false)}
              acceptLabel={t('friends.acceptFrom', { username: r.username })}
              declineLabel={t('friends.declineFrom', { username: r.username })}
              onSayHi={() => navigation.navigate('Chat', { userId: r.userId, username: r.username, displayName: r.displayName ?? null })}
            />
          )
        }
      />
      {region}
    </GradientBackground>
  );
}

/** A request while friend requests are switched off: who asked, opening their profile, and the parental line under them. */
function RequestSwitchedOff({ person, onOpen }: { person: RequestRow; onOpen: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]}>
      <Pressable
        onPress={onOpen}
        accessibilityRole="button"
        accessibilityLabel={person.displayName ? `${person.username}, ${person.displayName}` : person.username}
        style={({ pressed }) => [styles.who, { flexDirection: dir.row }, pressed && heldDim]}
      >
        <Avatar name={person.username} size={44} photoUrl={person.avatarUrl ?? undefined} />
        <View style={styles.names}>
          <Text style={[styles.name, dir.free, { color: colors.textPrimary }]} numberOfLines={1}>
            {person.username}
          </Text>
          <Text style={[styles.wants, dir.text, { color: colors.textSecondary }]} numberOfLines={2}>
            {person.displayName ? t('rail.wantsToBeFriendsWith', { name: person.displayName }) : t('rail.wantsToBeFriends')}
          </Text>
        </View>
      </Pressable>
      <ParentalNote />
    </View>
  );
}

/** The requests while they load: each card's face, name and two buttons, in grey. */
function RequestsSkeleton(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const start = { alignItems: dir.row === 'row-reverse' ? 'flex-end' : 'flex-start' } as const;
  return (
    <View style={styles.skeleton} accessibilityLabel={t('common.loading')}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={[styles.who, { flexDirection: dir.row }]}>
            <Skeleton width={44} height={44} radius={radii.pill} />
            <View style={styles.names}>
              <SkeletonText size={typography.sizes.text} width={i % 2 ? '34%' : '46%'} style={start} />
              <SkeletonText size={typography.sizes.text} width="28%" style={start} />
            </View>
          </View>
          <View style={[styles.actions, { flexDirection: dir.row }]}>
            <Skeleton height={MIN_TOUCH_TARGET} radius={radii.pill} style={styles.action} />
            <Skeleton height={MIN_TOUCH_TARGET} radius={radii.pill} style={styles.action} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: { gap: layout.rowGap },
  list: { padding: layout.gutter, gap: layout.rowGap },
  card: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.md - 4 },
  who: { alignItems: 'center', gap: spacing.md - 4 },
  names: { flex: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  wants: { fontSize: typography.sizes.text },
  actions: { gap: spacing.sm },
  action: { flex: 1 },
});
