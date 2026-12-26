import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { FriendStatus } from '@kurda/shared';
import { StyleSheet, View } from 'react-native';
import { FlatList } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { Rise } from '../theme/MotionParts';
import { useListEntrance } from '../theme/animate';
import { useAuth } from '../auth/AuthContext';
import type { RootNavigation } from '../navigation/rootStack';
import { layout, spacing } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { sectionLabel } from '../theme/fonts';
import { ErrorRetry, GradientBackground } from '../theme/glass';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { kept, useKept } from '../api/kept';
import type { ApiError } from '../api/types';
import { describeError } from '../api/errors';
import { PlayWithButton } from '../play/PlayWithButton';
import type { TranslationKey } from '../i18n/translations';
import { useTabBarInset } from '../navigation/tabBarLayout';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { EmptyState } from '../theme/EmptyState';
import { PICTURE_BUTTON, PictureButton } from '../theme/PictureButton';
import { ReportSheet } from '../reports/ReportSheet';
import { AddFriendWays } from './AddFriendWays';
import { FriendMenu } from './FriendMenu';
import { PeopleSkeleton } from './PeopleSkeleton';
import { PersonRow, type Person } from './PersonRow';
import { FollowButton } from './FollowButton';
import { mutualText, shownName } from './format';
import { NO_FOLLOWERS, NewFollowersRow, type FreshFollowers } from './NewFollowers';
import { useFollow, type Followed } from './useFollow';
import { SearchField } from '../theme/SearchField';
import { usePullRefresh } from '../net/usePullRefresh';
import { useUnread } from '../messages/unread';
import { useHiddenByBlock } from './blocks';
import { useRealtimeListener } from '../realtime/RealtimeProvider';
import { TogetherLink } from '../together/TogetherCard';
import { ParentalNote } from '../parental/ParentalNote';
import { useClosedHere, useParentalOff } from '../parental/supervision';

/** The pause in typing a people search waits for, since the search is rate-limited, as Search's is. */
const SEARCH_PAUSE_MS = 250;
const NOBODY: Person[] = [];

/** Someone you may know, and the reason to think so. */
interface Suggestion extends Person {
  mutualCount: number;
  /** Where the reader stands with them now; the server suggests only strangers. */
  status?: FriendStatus;
}

/** Somebody a search found, and where the reader stands with them. */
interface Hit extends Person {
  status: FriendStatus;
}

/**
 * Friends: everyone who follows you and whom you follow, with a button to write to them, one to play, and the rest behind
 * a "⋯". New followers come first; then the ways to add someone (their code, yours, or a name typed), your friends, and
 * people you may know. A pushed screen, opened from the menu on your profile.
 */
export function SocialScreen({ onExit }: { onExit: () => void }) {
  const { client } = useAuth();
  const { report } = useUnread();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();

  const { t, locale } = useI18n();
  // In right-to-left languages the headings start on the right, as the rows do.
  const dir = useDirection();
  const tabBarInset = useTabBarInset();
  const [query, setQuery] = useState('');
  // Where the country keeps friends from this age, the friends already made stay listed, and finding new ones waits.
  const friendsClosed = useClosedHere('friends') !== null;
  const chatOff = useParentalOff('chat');
  const [results, setResults] = useState<Hit[] | null>(null);
  const [friends, setFriends] = useKept<Person[]>('friends', NOBODY);
  const [fresh, setFresh] = useKept<FreshFollowers>('friends:new', NO_FOLLOWERS);
  const [suggestions, setSuggestions] = useKept<Suggestion[]>('friends:suggestions', []);
  const [searching, setSearching] = useState(false);
  // A search the server could not answer, which is not the same as one that found nobody.
  const [searchError, setSearchError] = useState<ApiError | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Counts searches, so an answer arriving after a later search, or after the field was cleared, is ignored.
  const searchSeq = useRef(0);
  const [failed, setFailed] = useState(false);
  // The list's place is held until the first answer, rather than "search to start" showing to somebody with friends.
  const [settled, setSettled] = useState(() => kept('friends') !== undefined);
  // Your friends rise in once as the list first arrives, as the website's do (theme/animate.ts).
  const enter = useListEntrance(settled && friends.length > 0);
  const loadLists = useCallback(() => {
    const lists = client.get<{ friends: Person[] }>('/friends').then((r) => {
      setSettled(true);
      if (r.ok) {
        setFriends(r.data.friends);
        setFailed(false);
      } else {
        setFailed(true);
      }
    });
    const followers = client.get<FreshFollowers>('/me/followers/new').then((r) => {
      if (!r.ok) return;
      setFresh(r.data);
      // The badge counts the same people, so it is told rather than asked again.
      report({ followers: r.data.total });
    });
    return Promise.all([lists, followers]);
  }, [client, report, setFriends, setFresh]);

  useFocusEffect(
    useCallback(() => {
      void loadLists();
    }, [loadLists]),
  );
  // Somebody following you, or stopping, shows here at once, not on the next visit.
  useRealtimeListener((event) => {
    if (event.type === 'friends_changed') void loadLists();
  });
  // Pulled down, both lists are read again (the suggestions stay: they change far more slowly).
  const pull = usePullRefresh(loadLists);

  /*
   * Suggestions load once, not on every focus like the lists above: it is a friends-of-friends query the API rate
   * limits to 30/min, and its answer hardly changes between visits.
   */
  useEffect(() => {
    if (friendsClosed) return;
    void client
      .get<{ suggestions: Suggestion[] }>('/friends/suggestions')
      .then((r) => r.ok && setSuggestions(r.data.suggestions));
  }, [client, friendsClosed, setSuggestions]);

  const runSearch = useCallback(
    async (term: string) => {
      const mine = ++searchSeq.current;
      setSearching(true);
      setSearchError(null);
      const res = await client.get<{ results: Hit[] }>(`/users/search?q=${encodeURIComponent(term)}`);
      if (mine !== searchSeq.current) return;
      setSearching(false);
      setResults(res.ok ? res.data.results : []);
      if (!res.ok) setSearchError(res.error);
    },
    [client],
  );

  const search = useCallback(
    (q: string) => {
      setQuery(q);
      if (searchTimer.current) clearTimeout(searchTimer.current);
      const term = q.trim();
      if (term.length < 2) {
        searchSeq.current++;
        setSearching(false);
        setSearchError(null);
        setResults(null);
        return;
      }
      searchTimer.current = setTimeout(() => void runSearch(term), SEARCH_PAUSE_MS);
    },
    [runSearch],
  );
  useEffect(
    () => () => {
      if (searchTimer.current) clearTimeout(searchTimer.current);
    },
    [],
  );

  const following = useFollow(
    useCallback(
      (userId, status) => {
        const stands = <T extends Person>(list: T[]): T[] => list.map((u) => (u.userId === userId ? { ...u, status } : u));
        setSuggestions(stands);
        setResults((list) => list && stands(list));
        if (status === 'friends') void loadLists();
        else setFriends((list) => list.filter((f) => f.userId !== userId));
      },
      [loadLists, setFriends, setSuggestions],
    ),
  );
  const asFollowed = (u: Person, status: FriendStatus): Followed => ({ userId: u.userId, name: shownName(u), status });
  // Whom the report is about stays after it closes, so the sheet keeps its words while it leaves.
  const [reported, setReported] = useState<{ person: Person; open: boolean } | null>(null);
  const closeReport = (): void => setReported((r) => r && { ...r, open: false });

  const openProfile = (userId: string) => navigation.navigate('UserProfile', { userId });

  const row = (u: Person, right?: React.ReactNode, line?: string) => (
    <PersonRow key={u.userId} person={u} line={line} onOpen={() => openProfile(u.userId)}>
      {right}
    </PersonRow>
  );

  /** Write to them, play any game with them picked (play/InviteSheet), or open the menu about them. */
  const friendButtons = (u: Person) => (
    <>
      {chatOff ? null : (
        <PictureButton
          icon="chat"
          label={t('rail.messageWho', { name: u.displayName ?? u.username })}
          onPress={() => navigation.navigate('Chat', { userId: u.userId, username: u.username, displayName: u.displayName ?? null })}
        />
      )}
      <PlayWithButton friendId={u.userId} name={u.displayName ?? u.username} compact />
      <FriendMenu person={asFollowed(u, 'friends')} following={following} onReport={() => setReported({ person: u, open: true })} />
    </>
  );

  /** Takes a catalogue key, so the heading is visible to the i18n check. */
  const section = (key: TranslationKey) => (
    <Text style={[styles.section, dir.text, { color: colors.textSecondary }]}>{t(key)}</Text>
  );

  // Somebody just blocked from another screen leaves these lists at once (social/blocks.ts).
  const gone = useHiddenByBlock();
  const without = <T extends { userId: string }>(list: T[]): T[] => (gone.size === 0 ? list : list.filter((u) => !gone.has(u.userId)));
  // A friend stopped or removed leaves the list with the tap; the answer to it takes them off for good.
  const known = without(friends).filter((u) => following.standing(asFollowed(u, 'friends')) === 'friends');
  const showingSearch = results !== null;

  return (
    <GradientBackground>
      <ScreenHeader title={t('nav.friends')} onBack={onExit} />
      <View style={styles.screen}>
        {friendsClosed ? (
          <ParentalNote part="friends" />
        ) : (
          <SearchField value={query} onChangeText={search} label={t('friends.searchPlaceholder')} returnKeyType="done" />
        )}

        {showingSearch ? (
          <FlatList
            data={without(results ?? [])}
            keyExtractor={(u) => u.userId}
            contentContainerStyle={[styles.list, { paddingBottom: tabBarInset }]}
            // The keyboard is up while results come in: a tap on one opens it, rather than only dismissing the
            // keyboard.
            keyboardShouldPersistTaps="handled"
            renderItem={({ item }) => row(item, <FollowButton person={asFollowed(item, item.status)} following={following} />)}
            ListEmptyComponent={
              searching ? (
                <PeopleSkeleton buttons={[104]} tall={MIN_TOUCH_TARGET} />
              ) : searchError ? (
                <ErrorRetry message={describeError(searchError, t)} onRetry={() => void runSearch(query.trim())} />
              ) : (
                <EmptyState title={t('friends.noResults')} />
              )
            }
          />
        ) : failed && friends.length === 0 ? (
          <ErrorRetry onRetry={() => void loadLists()} />
        ) : (
          <FlatList
            data={known}
            keyExtractor={(u) => u.userId}
            contentContainerStyle={[styles.list, { paddingBottom: tabBarInset }]}
            keyboardShouldPersistTaps="handled"
            refreshControl={pull}
            ListHeaderComponent={
              <View style={styles.group}>
                <NewFollowersRow fresh={fresh} />
                {friendsClosed ? null : <AddFriendWays />}
                {/* Learning together is made of friends, so its way in waits until there is one. */}
                {known.length > 0 ? <TogetherLink /> : null}
                {known.length > 0 || !settled ? section('friends.title') : null}
              </View>
            }
            renderItem={({ item, index }) => <Rise delay={enter(index)}>{row(item, friendButtons(item))}</Rise>}
            ListEmptyComponent={
              settled ? <EmptyState title={t('play.sheet.noFriends')} /> : <PeopleSkeleton buttons={[PICTURE_BUTTON, PICTURE_BUTTON]} />
            }
            ListFooterComponent={
              <View style={styles.group}>
                {without(suggestions).length > 0 ? section('friends.suggestions') : null}
                {without(suggestions).map((s) =>
                  row(s, <FollowButton person={asFollowed(s, s.status ?? 'none')} following={following} />, mutualText(t, s.mutualCount, locale)),
                )}
              </View>
            }
          />
        )}
      </View>
      {reported ? (
        <ReportSheet
          visible={reported.open}
          target={{ type: 'user', userId: reported.person.userId }}
          name={reported.person.displayName ?? reported.person.username}
          blockable={{ userId: reported.person.userId, name: reported.person.displayName ?? reported.person.username }}
          onClose={closeReport}
          onBlocked={closeReport}
        />
      ) : null}
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: layout.gutter, paddingTop: spacing.xs },
  list: { paddingVertical: spacing.md, gap: spacing.sm },
  group: { gap: spacing.sm },
  section: { ...sectionLabel, marginTop: spacing.md },
});
