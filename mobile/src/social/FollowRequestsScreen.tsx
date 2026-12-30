import { useState } from 'react';
import { AccessibilityInfo, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { FollowPerson, FriendStatus } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useUnread } from '../messages/unread';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { usePullRefresh } from '../net/usePullRefresh';
import { EmptyState } from '../theme/EmptyState';
import { ErrorRetry, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { showNotice } from '../theme/notice';
import { PageFoot } from '../theme/PageFoot';
import { FlatList } from '../theme/Scroll';
import { usePageWidth } from '../theme/pageWidth';
import { showSnack } from '../theme/snack';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useHiddenByBlock } from './blocks';
import { FollowButton } from './FollowButton';
import { shownName } from './format';
import { PeopleSkeleton } from './PeopleSkeleton';
import { PersonRow } from './PersonRow';
import { useFollow } from './useFollow';
import { usePeople } from './usePeople';

/**
 * Who asked to follow the reader's private account, the latest first. Somebody let in stays where they are, with the
 * button that follows them back; somebody turned down leaves the list, is not told, and can be put back.
 */
export function FollowRequestsScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { user, client } = useAuth();
  const { t } = useI18n();
  const { report } = useUnread();
  const navigation = useNavigation<RootNavigation>();
  const bottom = useScreenBottomInset(spacing.lg);
  const { people, error, foot, more, reload, mark } = usePeople(user?.id ?? '', 'requests', '');
  const following = useFollow(mark);
  const pull = usePullRefresh(reload);
  const gone = useHiddenByBlock();
  // What was answered on this visit, shown before the server has it.
  const [answers, setAnswers] = useState<ReadonlyMap<string, 'in' | 'out'>>(new Map());

  const settle = (id: string, answer: 'in' | 'out' | null): void => {
    setAnswers((now) => {
      const next = new Map(now);
      if (answer) next.set(id, answer);
      else next.delete(id);
      return next;
    });
    report((now) => ({ requests: Math.max(0, now.requests + (answer ? -1 : 1)) }));
  };
  const address = (p: FollowPerson): string => `/me/follow-requests/${encodeURIComponent(p.userId)}`;

  const letIn = async (p: FollowPerson): Promise<void> => {
    haptic('tap');
    settle(p.userId, 'in');
    const res = await client.post<{ status: FriendStatus }>(address(p));
    if (res.ok) mark(p.userId, res.data.status);
    // Taken back in the meantime: there is nobody to let in, so the row goes.
    else if (res.error.code === 'REQUEST_GONE') setAnswers((now) => new Map(now).set(p.userId, 'out'));
    else {
      settle(p.userId, null);
      showNotice(describeError(res.error, t));
    }
  };
  const turnDown = async (p: FollowPerson): Promise<void> => {
    settle(p.userId, 'out');
    AccessibilityInfo.announceForAccessibility?.(t('follow.declined'));
    const res = await client.delete(address(p));
    if (!res.ok) {
      settle(p.userId, null);
      showNotice(describeError(res.error, t));
      return;
    }
    const undo = async (): Promise<void> => {
      settle(p.userId, null);
      const back = await client.put(address(p));
      if (!back.ok) settle(p.userId, 'out');
    };
    showSnack({ icon: 'check', text: t('follow.declined'), action: { label: t('common.undo'), onPress: () => void undo() } });
  };

  const shown = (people ?? []).filter((p) => !gone.has(p.userId) && answers.get(p.userId) !== 'out');
  return (
    <GradientBackground>
      <ScreenHeader title={t('follow.requests')} onBack={onExit} />
      <View style={styles.screen}>
        <FlatList
          data={shown}
          keyExtractor={(p) => p.userId}
          contentContainerStyle={[styles.list, { paddingBottom: bottom }]}
          refreshControl={pull}
          onEndReached={more}
          onEndReachedThreshold={0.6}
          testID="follow-requests"
          renderItem={({ item }) => (
            <PersonRow person={item} onOpen={() => navigation.navigate('UserProfile', { userId: item.userId })}>
              {answers.get(item.userId) === 'in' ? (
                <FollowButton person={{ userId: item.userId, name: shownName(item), status: item.status, asks: item.asks }} following={following} />
              ) : (
                <Answers name={shownName(item)} onLetIn={() => void letIn(item)} onTurnDown={() => void turnDown(item)} />
              )}
            </PersonRow>
          )}
          ListEmptyComponent={
            people !== null ? (
              <EmptyState scene="hare" title={t('follow.none.requests')} />
            ) : error ? (
              <ErrorRetry message={describeError(error, t)} onRetry={() => void reload()} />
            ) : (
              <PeopleSkeleton buttons={[MIN_TOUCH_TARGET, 96]} tall={MIN_TOUCH_TARGET} />
            )
          }
          ListFooterComponent={shown.length > 0 ? <PageFoot state={foot} onRetry={more} /> : null}
        />
      </View>
    </GradientBackground>
  );
}

/** What a row leaves beside the word: its edges, the face, the cross and the gaps between them. */
const TAKEN = 176;
/** A name needs this much of its row before the yes is said in a word rather than with a tick. */
const NAME_NEEDS = 90;

/** Yes in a word, or with a tick where a name would have no room beside it, and no in a cross, quiet and next to it. */
function Answers({ name, onLetIn, onTurnDown }: { name: string; onLetIn: () => void; onTurnDown: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const width = usePageWidth();
  const { fontScale } = useWindowDimensions();
  const word = t('follow.accept');
  const said = width - TAKEN - (word.length * 10 + 2 * spacing.md) * Math.max(1, fontScale) >= NAME_NEEDS;
  return (
    <>
      <PressableScale
        onPress={onLetIn}
        accessibilityRole="button"
        accessibilityLabel={`${word}, ${name}`}
        testID="request-accept"
        style={[said ? styles.accept : styles.round, { backgroundColor: colors.primary }]}
      >
        {said ? (
          <Text style={[styles.word, { color: colors.textOnPrimary }]} numberOfLines={1}>
            {word}
          </Text>
        ) : (
          <Icon name="check" size={22} color={colors.textOnPrimary} />
        )}
      </PressableScale>
      <PressableScale
        onPress={onTurnDown}
        accessibilityRole="button"
        accessibilityLabel={`${t('groups.requests.decline')}, ${name}`}
        testID="request-decline"
        style={[styles.round, { backgroundColor: colors.controlTrack }]}
      >
        <Icon name="close" size={20} color={colors.textPrimary} />
      </PressableScale>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: layout.gutter },
  list: { paddingTop: spacing.sm, gap: spacing.sm },
  accept: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md, borderRadius: radii.pill },
  round: { width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', borderRadius: radii.pill },
  word: { fontWeight: typography.weights.semibold, fontSize: typography.sizes.text },
});
