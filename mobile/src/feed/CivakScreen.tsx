import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useFocusEffect, useNavigation, useScrollToTop } from '@react-navigation/native';
import { FlatList, Image, Platform, RefreshControl, StyleSheet, View, type ViewToken } from 'react-native';
import { FEED_FIRST_PAGE } from '@kurda/shared';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { Icon } from '../theme/Icon';
import { Rise, heldDim } from '../theme/MotionParts';
import { useListEntrance } from '../theme/animate';
import { refreshFelt } from '../feedback/haptics';
import { useAuth } from '../auth/AuthContext';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { GradientBackground } from '../theme/glass';
import type { TabNavigation } from '../navigation/rootStack';
import { useTabBarInset } from '../navigation/tabBarLayout';
import { useTabBarScroll } from '../navigation/tabBarScroll';
import type { ApiError } from '../api/types';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { useTheme } from '../theme/ThemeProvider';
import { useI18n } from '../i18n/I18nContext';
import { TabHeader } from '../navigation/TopBar';
import { useUnread } from '../messages/unread';
import { useDirection } from '../reports/direction';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { getWallPage, lineAt, olderOn } from './api';
import { CaughtUp } from './CaughtUp';
import { useQuietRefocus } from './keep';
import { NewPostsPill } from './NewPostsPill';
import { FeedCard, FeedSkeleton } from './FeedCard';
import { FriendsRow } from './FriendsRow';
import { asSection, feedImages, type FeedItem } from './types';
import {
  DEFAULT_FILTER,
  FeedFilterSheet,
  filterLabel,
  isDefaultFilter,
  normalise,
  sortLabel,
  type FeedFilterValue,
} from './FeedFilter';
import { onPostDeleted, samePost, useDeleting } from '../composer/postDeleted';
import { quietKey, useMutedAuthors, useNotInterested } from './quiet';
import { EmptyState } from '../theme/EmptyState';
import { FilterChip, FilterChips } from '../theme/FilterSheet';
import { PageFoot } from '../theme/PageFoot';
import { EventBanner } from '../events/EventBanner';
import { TodayCard } from '../home/TodayCard';
import { HeldBanner } from '../reports/HeldNotice';
import { usePostChooser } from '../composer/PostChooser';
import { WhatsNewRow } from './WhatsNewRow';

/** How many posts below the last one in view have their pictures fetched ahead, so a picture is there as its post scrolls in. */
const PICTURES_AHEAD = 4;

/**
 * Home, laid out as the website's: the page's name and line, one "Today" card with the streak, today's quests and the
 * week's league, then the row of friends' faces, the filters and everything the community has written and posted, reading
 * the same `/feed`. Posts are at full screen width, so a picture is the size of the phone.
 *
 * `section` and `kind` open the wall on one half or kind (a link, or the menu's Writing and Pictures); the screen
 * applies them once and calls `onFilterShown`. The wall loads from its skeleton only on first open and when the way
 * of reading it changes; returning to it keeps the posts and position and refreshes silently.
 */
export function CivakScreen({
  section,
  kind,
  onFilterShown,
}: {
  section?: string;
  kind?: string;
  onFilterShown?: () => void;
} = {}): React.JSX.Element {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const { refresh: refreshBadges } = useUnread();

  const navigation = useNavigation<TabNavigation>();
  /*
   * Every way to a new post from here starts at the chooser: a photo taken now, photos chosen, or words. A guest reads
   * the wall, and writing on it is the account's, so the chooser offers a guest an account instead (auth/AccountGate).
   */
  const { open: compose, sheet: chooser } = usePostChooser();
  const listRef = useRef<FlatList<FeedItem>>(null);
  // Tapping Home while on Home goes back to the newest post.
  useScrollToTop(listRef);
  const tabBarInset = useTabBarInset();
  // In what order the wall is read, from how far back, and which posts.
  const [filter, setFilter] = useState<FeedFilterValue>(DEFAULT_FILTER);
  const [items, setItems] = useState<FeedItem[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  // Where the next page starts, as the server's last page said; null at the wall's end.
  const [next, setNext] = useState<string | null>(null);
  const end = next === null;
  const [moreFailed, setMoreFailed] = useState(false);
  // The first post past For you's last days, where the "all caught up" line goes.
  const [olderKey, setOlderKey] = useState<string | null>(null);

  const [filtering, setFiltering] = useState(false);

  /** A new way of reading the wall: from its top, the posts asked for again. */
  const choose = useCallback((next: FeedFilterValue) => {
    setFilter(normalise(next));
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, []);

  const filterShown = useEffectEvent(() => onFilterShown?.());
  // Once per request: the caller clears the params it came with.
  useEffect(() => {
    if (!section) return;
    choose({ ...DEFAULT_FILTER, section: asSection(section), kind: kind ?? null });
    filterShown();
  }, [section, kind, choose]);

  const fetchPage = useCallback(
    (cursor: string | null) => getWallPage(client, { section: filter.section, kind: filter.kind, sort: filter.sort, period: filter.period, cursor }),
    [client, filter],
  );

  /*
   * Returning to the wall (from a post, profile, composer or another tab) keeps the same posts at the same place
   * and refreshes silently (feed/keep.ts). A failed first load is retried in full.
   */
  const { onScroll, forget, waiting, showWaiting } = useQuietRefocus<FeedItem>({
    loaded: items !== null,
    shown: items,
    list: fetchPage,
    readFirst: async () => {
      const res = await fetchPage(null);
      return res.ok ? (res.data.items ?? []) : null;
    },
    keyOf: feedKey,
    pageSize: FEED_FIRST_PAGE,
    apply: (update) => setItems((prev) => (prev ? update(prev) : prev)),
    retry: error ? () => void refresh() : undefined,
  });
  // The tab bar shrinks as the feed scrolls down (tabBarScroll.ts).
  const tabScroll = useTabBarScroll(onScroll);
  // New posts that came while the wall was read further down go on top when asked for, and the wall goes up to them.
  const reduce = useReducedMotion();
  const toNew = useCallback(() => {
    showWaiting();
    listRef.current?.scrollToOffset({ offset: 0, animated: !reduce });
  }, [showWaiting, reduce]);

  // Home is where the app opens, so the Messages tab's count is worth getting right here.
  useFocusEffect(
    useCallback(() => {
      refreshBadges({ soon: true });
    }, [refreshBadges]),
  );

  /*
   * The wall's first load, and a fresh load from the skeleton when the order or kind changes, the two times
   * nothing on screen is worth keeping.
   */
  useEffect(() => {
    let active = true;
    setItems(null);
    forget();
    void (async () => {
      const res = await fetchPage(null);
      if (!active) return;
      if (res.ok) {
        setItems(res.data.items ?? []);
        setNext(res.data.next ?? null);
        setOlderKey(olderOn({ ...res.data, items: res.data.items ?? [] }));
        setMoreFailed(false);
        setError(null);
      } else {
        setError(res.error);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchPage, forget]);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const res = await fetchPage(null);
    if (res.ok) {
      forget();
      setItems(res.data.items ?? []);
      setNext(res.data.next ?? null);
      setOlderKey(olderOn({ ...res.data, items: res.data.items ?? [] }));
      setMoreFailed(false);
      setError(null);
    }
    setRefreshing(false);
  }, [fetchPage, forget]);

  // A pull asks the friends row again too: who is online moves faster than the wall.
  const [pulls, setPulls] = useState(0);
  const onPull = useCallback(async () => {
    setPulls((n) => n + 1);
    await refresh();
  }, [refresh]);

  // A page that did not come waits for Try again, rather than being asked for over and over as the list settles.
  const loadMore = useCallback(async (again = false) => {
    if (loadingMore || !next || !items || (moreFailed && !again)) return;
    setLoadingMore(true);
    setMoreFailed(false);
    const res = await fetchPage(next);
    if (res.ok) {
      const batch = res.data.items ?? [];
      // A ranked wall can shift between two pages: a post already shown is not shown twice.
      setItems((prev) => {
        if (!prev) return batch;
        const seen = new Set(prev.map((i) => i.key));
        return [...prev, ...batch.filter((i) => !seen.has(i.key))];
      });
      setNext(res.data.next ?? null);
      // The line is drawn once, on the page where the last days end.
      const older = olderOn({ ...res.data, items: batch });
      setOlderKey((was) => was ?? older);
    } else setMoreFailed(true);
    setLoadingMore(false);
  }, [fetchPage, loadingMore, next, items, moreFailed]);

  /** Replace one card in place, so a like does not reload the wall. */
  const replace = useCallback((next: FeedItem) => {
    setItems((prev) => (prev ?? []).map((i) => (i.key === next.key ? next : i)));
  }, []);

  // A post you deleted leaves the wall at once, reposts of it included; the last one gone leaves the empty wall.
  useEffect(() => onPostDeleted((gone) => setItems((prev) => prev && prev.filter((i) => !samePost(i, gone)))), []);
  const deleting = useDeleting();
  const muted = useMutedAuthors();
  const notInterested = useNotInterested();
  // Posts deleted, marked Not interested or by someone muted leave at once, before the server answers (feed/quiet.ts).
  const shown = (items ?? []).filter((i) => !deleting(i) && !muted.has(i.author.id) && !notInterested.has(quietKey(i)));
  const caughtUpAbove = lineAt(shown, olderKey);

  // The first screenful rises in once, as the wall arrives.
  const entering = useListEntrance(!!items && items.length > 0);
  const renderItem = useCallback(
    ({ item, index }: { item: FeedItem; index: number }) => (
      <Rise delay={entering(index)}>
        {/* For you's last days end here; older posts follow, newest first. */}
        {item.key === caughtUpAbove ? <CaughtUp /> : null}
        <FeedCard item={item} onChanged={replace} onWall />
      </Rise>
    ),
    [replace, entering, caughtUpAbove],
  );

  /*
   * The pictures of the next few posts are fetched while the reader is still above them, once each, so a picture is
   * already there as its post scrolls in. The list asks for a callback that never changes, so it reads the wall from a ref.
   */
  const wallNow = useRef<FeedItem[]>([]);
  useEffect(() => {
    wallNow.current = shown;
  });
  const fetchedAhead = useRef(new Set<string>());
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<FeedItem>[] }) => {
    if (typeof Image.prefetch !== 'function') return;
    const last = viewableItems.reduce((most, v) => Math.max(most, v.index ?? -1), -1);
    for (const post of wallNow.current.slice(last + 1, last + 1 + PICTURES_AHEAD)) {
      for (const picture of feedImages(post)) {
        if (fetchedAhead.current.has(picture.url)) continue;
        fetchedAhead.current.add(picture.url);
        void Image.prefetch(picture.url).catch(() => undefined);
      }
    }
  }, []);

  const plain = isDefaultFilter(filter);
  const narrowed = filterLabel(t, filter);
  const ordered = sortLabel(t, filter);

  return (
    <GradientBackground>
      <View style={styles.screen}>
        {/* The page's name alone: writing on the wall starts at the "What’s new?" row below and the + in the tab bar. */}
        <TabHeader title={t('civak.title')} />


        <View style={styles.screen}>
          <FlatList
            ref={listRef}
            testID="civak-list"
            data={shown}
            keyExtractor={(i) => i.key}
            renderItem={renderItem}
            contentContainerStyle={{ paddingBottom: tabBarInset }}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshFelt(onPull)} tintColor={colors.textSecondary} />}
            onEndReached={() => void loadMore()}
            // The next page is asked for two screens before the end, so it is there before the reader is.
            onEndReachedThreshold={2}
            // A small first screenful, then a few posts at a time, keeping about four screens around the reader drawn.
            initialNumToRender={4}
            maxToRenderPerBatch={4}
            windowSize={9}
            // Android can let go of the views of posts far out of sight; on iPhone that can blank a post as it returns.
            removeClippedSubviews={Platform.OS === 'android'}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={VIEWABLE}
            onScroll={tabScroll}
            scrollEventThrottle={64}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={
              <>
                <WhatsNewRow />
                <View style={styles.top}>
                  <Text style={[styles.subtitle, dir.text, { color: colors.textSecondary }]}>{t('civak.subtitle')}</Text>
                  {/* Where a held account lands: what waits and that learning does not. */}
                  <HeldBanner />
                  {/* An event while one runs, then the day's card: a greeting, the streak, today's quests, the league and one next step. */}
                  <EventBanner />
                  <TodayCard onLearn={() => navigation.navigate('Learn', { view: 'lessons' })} />
                </View>
                <FriendsRow refreshKey={pulls} />
                {plain ? (
                  /* Sorting and filtering: one quiet chip over the first post saying the current choice, offered only once there are posts to sort. */
                  shown.length > 0 ? (
                    <View style={[styles.filterChips, { flexDirection: dir.row }]}>
                      <Pressable
                        onPress={() => setFiltering(true)}
                        accessibilityRole="button"
                        accessibilityLabel={t('feed.sortFilter.button')}
                        testID="home-filter"
                        // Alone on its line, so it reaches a fingertip past every edge.
                        reach="open"
                        style={({ pressed }) => [styles.sortChip, { flexDirection: dir.row, backgroundColor: colors.controlTrack }, pressed && heldDim]}
                      >
                        <Icon name="filter" size={16} color={colors.textSecondary} />
                        <Text style={[styles.sortChipText, { color: colors.textSecondary }]} numberOfLines={1}>
                          {t('feed.sortFilter.button')}
                        </Text>
                      </Pressable>
                    </View>
                  ) : null
                ) : (
                  <FilterChips style={styles.filterChips}>
                    {ordered ? (
                      <FilterChip
                        icon="sort"
                        label={ordered}
                        clearLabel={t('feed.sort.clear')}
                        onOpen={() => setFiltering(true)}
                        onClear={() => choose({ ...filter, sort: DEFAULT_FILTER.sort, period: DEFAULT_FILTER.period })}
                      />
                    ) : null}
                    {narrowed ? (
                      <FilterChip
                        icon="filter-fill"
                        label={narrowed}
                        clearLabel={t('civak.filter.clear')}
                        onOpen={() => setFiltering(true)}
                        onClear={() => choose({ ...filter, section: 'all', kind: null })}
                      />
                    ) : null}
                  </FilterChips>
                )}
              </>
            }
            ListEmptyComponent={
              items === null ? (
                // The faces and the filters stay put while the posts load, or fail to.
                <View style={styles.waiting}>
                  <AsyncBoundary loading={!error} error={error} onRetry={() => void refresh()} skeleton={<FeedSkeleton />}>
                    {null}
                  </AsyncBoundary>
                </View>
              ) : plain ? (
                /*
                 * A new reader's wall is empty because they follow nobody and have written nothing, so it offers
                 * both, finding people first, since a wall of others' posts is what makes writing worth it.
                 */
                <EmptyState
                  title={t('civak.empty.welcome')}
                  body={t('civak.empty.body')}
                  action={{ label: t('civak.empty.findPeople'), onPress: () => navigation.navigate('Search') }}
                  secondary={{ label: t('civak.empty.write'), onPress: compose }}
                />
              ) : (
                // Nothing matches the filter: the way back to the whole wall comes first.
                <EmptyState
                  title={t('civak.empty')}
                  body={t('civak.empty.body')}
                  action={{ label: t('civak.filter.clear'), onPress: () => choose(DEFAULT_FILTER) }}
                  secondary={{ label: t('post.open'), onPress: compose }}
                />
              )
            }
            ListFooterComponent={
              items && items.length > 0 ? (
                <PageFoot
                  state={loadingMore ? 'loading' : moreFailed ? 'failed' : end ? 'end' : 'more'}
                  onRetry={() => void loadMore(true)}
                  endLabel={t('list.end')}
                />
              ) : null
            }
          />
          <NewPostsPill count={waiting} onPress={toNew} />
        </View>
        <FeedFilterSheet visible={filtering} value={filter} onApply={choose} onClose={() => setFiltering(false)} />
        {chooser}
      </View>
    </GradientBackground>
  );
}

/** The sort chip: drawn a fingertip less a little tall; the Pressable makes up its reach. */
const CHIP = MIN_TOUCH_TARGET - 8;

/** A post counts as in view once a fifth of it shows. */
const VIEWABLE = { itemVisiblePercentThreshold: 20 };

/** A post's own name on the wall: a repost and the post it repeats are two. */
const feedKey = (item: FeedItem): string => item.key;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  // The way into sorting and narrowing: a fingertip tall, as wide as its words.
  sortChip: { alignItems: 'center', gap: spacing.xs + 2, minHeight: CHIP, paddingHorizontal: spacing.ms, borderRadius: radii.pill },
  sortChipText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  waiting: { paddingHorizontal: layout.gutter },
  // The page's line, today's reward and the week, inside the gutter above the faces.
  top: { paddingHorizontal: layout.gutter, gap: spacing.sm, paddingBottom: spacing.md },
  subtitle: { fontSize: typography.sizes.text, lineHeight: 23 },
  // The chips under the faces, inside the page's gutter.
  filterChips: { paddingHorizontal: layout.gutter, paddingBottom: spacing.sm },
});
