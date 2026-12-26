import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { FOLLOW_LISTS, isFollowedBy, type FollowList, type FollowPerson } from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { useUnread } from '../messages/unread';
import { usePullRefresh } from '../net/usePullRefresh';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useScreenBottomInset } from '../navigation/tabBarLayout';
import { useRealtimeListener } from '../realtime/RealtimeProvider';
import { ReportSheet } from '../reports/ReportSheet';
import { EmptyState } from '../theme/EmptyState';
import { FlatList } from '../theme/Scroll';
import { ErrorRetry, GradientBackground, Segmented } from '../theme/glass';
import { PageFoot } from '../theme/PageFoot';
import { SearchField } from '../theme/SearchField';
import { layout, spacing } from '../theme/tokens';
import { useHiddenByBlock } from './blocks';
import { FollowButton } from './FollowButton';
import { shownName } from './format';
import { FriendMenu } from './FriendMenu';
import { PeopleSkeleton } from './PeopleSkeleton';
import { PersonRow } from './PersonRow';
import { useFollow, type Followed } from './useFollow';
import { usePeople } from './usePeople';

const LABEL = { followers: 'follow.followers', following: 'follow.following', friends: 'follow.friends' } as const;
const NONE = { followers: 'follow.none.followers', following: 'follow.none.following', friends: 'follow.none.friends' } as const;

const asked = (p: FollowPerson): Followed => ({ userId: p.userId, name: shownName(p), status: p.status });

/**
 * Who follows somebody, whom they follow and who their friends are, behind the numbers of their profile: one list at a
 * time, the latest first, each row with the button that follows them. Your own rows also have a "⋯", where a follower is
 * taken off your list.
 */
export function PeopleScreen({ userId, name, list: first, onExit }: { userId: string; name: string; list: FollowList; onExit: () => void }): React.JSX.Element {
  const { user, client } = useAuth();
  const { t } = useI18n();
  const { report } = useUnread();
  const navigation = useNavigation<RootNavigation>();
  const bottom = useScreenBottomInset(spacing.lg);
  const own = user?.id === userId;
  const [list, setList] = useState<FollowList>(first);
  const [query, setQuery] = useState('');
  const { people, error, foot, more, reload, mark } = usePeople(userId, list, query.trim());
  const following = useFollow(mark);
  const pull = usePullRefresh(reload);
  // Whom the report is about stays after it closes, so the sheet keeps its words while it leaves.
  const [reported, setReported] = useState<{ person: Followed; open: boolean } | null>(null);
  const closeReport = (): void => setReported((r) => r && { ...r, open: false });

  // Somebody began to follow you while you look at your followers.
  useRealtimeListener((event) => {
    if (own && event.type === 'friends_changed') void reload();
  });

  // Looked at, the new followers are new no longer.
  const seen = own && list === 'followers' && people !== null;
  useEffect(() => {
    if (!seen) return;
    report({ followers: 0 });
    void client.post('/me/followers/seen');
  }, [seen, client, report]);

  const gone = useHiddenByBlock();
  const { standing } = following;
  // A follower taken off the list leaves it at once; whoever is no longer followed stays, to be followed again.
  const shown = (people ?? []).filter((p) => !gone.has(p.userId) && !(own && list === 'followers' && !isFollowedBy(standing(p))));

  const findPeople = useCallback(() => navigation.navigate('Search'), [navigation]);
  const empty = useMemo(() => {
    if (query.trim() !== '') return <EmptyState title={t('friends.noResults')} />;
    if (!own || list === 'followers') return <EmptyState title={t(NONE[list])} />;
    return <EmptyState title={t(NONE[list])} body={list === 'friends' ? t('follow.howFriends') : undefined} action={{ label: t('messages.findFriends'), onPress: findPeople }} />;
  }, [query, own, list, t, findPeople]);

  return (
    <GradientBackground>
      <ScreenHeader title={name} onBack={onExit} />
      <View style={styles.screen}>
        <Segmented options={FOLLOW_LISTS} value={list} onChange={setList} labelOf={(l) => t(own && l === 'following' ? 'follow.mine' : LABEL[l])} size="large" wrap />
        <SearchField value={query} onChangeText={setQuery} label={t('friends.searchPlaceholder')} returnKeyType="done" maxLength={30} />
        <FlatList
          data={shown}
          keyExtractor={(p) => p.userId}
          contentContainerStyle={[styles.list, { paddingBottom: bottom }]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={pull}
          onEndReached={more}
          onEndReachedThreshold={0.6}
          testID="people-list"
          renderItem={({ item }) => (
            <PersonRow person={item} onOpen={() => navigation.navigate('UserProfile', { userId: item.userId })}>
              {item.status === 'self' ? null : (
                <>
                  <FollowButton person={asked(item)} following={following} />
                  {own ? <FriendMenu person={asked(item)} following={following} onReport={() => setReported({ person: asked(item), open: true })} /> : null}
                </>
              )}
            </PersonRow>
          )}
          ListEmptyComponent={
            people !== null ? empty : error ? <ErrorRetry message={describeError(error, t)} onRetry={() => void reload()} /> : <PeopleSkeleton buttons={[104]} tall={MIN_TOUCH_TARGET} />
          }
          ListFooterComponent={shown.length > 0 ? <PageFoot state={foot} onRetry={more} /> : null}
        />
      </View>
      {reported ? (
        <ReportSheet
          visible={reported.open}
          target={{ type: 'user', userId: reported.person.userId }}
          name={reported.person.name}
          blockable={{ userId: reported.person.userId, name: reported.person.name }}
          onClose={closeReport}
          onBlocked={closeReport}
        />
      ) : null}
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: layout.gutter, paddingTop: spacing.xs, gap: spacing.sm },
  list: { paddingTop: spacing.xs, gap: spacing.sm },
});
