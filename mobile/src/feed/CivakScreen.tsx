import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useFocusEffect, useIsFocused, useNavigation, useScrollToTop } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { Animated, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DEFAULT_FEED_PERIOD, plainFeedSort, type FeedSort, type HomeScope, type PostTag } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useAccountGate } from '../auth/AccountGate';
import { useAuth } from '../auth/AuthContext';
import { useNewPost } from '../composer/newPost';
import { learnedToday } from '../daily/today';
import { refreshFelt } from '../feedback/haptics';
import { TodayDaySheet, useHomeDay } from '../home/TodayRow';
import { useI18n } from '../i18n/I18nContext';
import { useUnread } from '../messages/unread';
import type { TabNavigation } from '../navigation/rootStack';
import { useTabBarRoom } from '../navigation/tabBarLayout';
import { resetTabBar, useTabBarScroll } from '../navigation/tabBarScroll';
import { AsyncBoundary } from '../net/AsyncBoundary';
import { ParentalWallBody } from '../parental/ParentalNote';
import { useClosedHere } from '../parental/supervision';
import { useEventTheme } from '../theme/EventThemeContext';
import { FlatList } from '../theme/Scroll';
import { timing } from '../theme/animate';
import { EmptyState } from '../theme/EmptyState';
import { duration } from '../theme/motion';
import { fetchAhead } from '../theme/Picture';
import { RefreshControl } from '../theme/RefreshControl';
import { SheetSlot } from '../theme/SheetSlot';
import { useTheme } from '../theme/ThemeProvider';
import { layout, spacing } from '../theme/tokens';
import { listMoves } from '../theme/wheelFinger';
import { useAnimated } from '../theme/useAnimated';
import { useNewest } from '../theme/useNewest';
import { CommunityGrid } from './community/CommunityGrid';
import type { PostGridRef } from './community/PostGrid';
import { FeedFilterSheet, filterLabel, isDefaultFilter, normalise, plainFilter, sortLabel, type FeedFilterValue } from './FeedFilter';
import { NewPostsPill } from './NewPostsPill';
import { PAGE_INK, inkOver } from './PaperPage';
import { BUILT_AFTER_TURN } from './page/afterTurn';
import { HOME_HEADER, HomeHeader } from './page/HomeHeader';
import { leadOf, leads } from './page/lead';
import { DayPage } from './page/DayPage';
import { LearnPageView } from './page/LearnPageView';
import { PageComments } from './page/PageComments';
import { PageSkeleton } from './page/PageSkeleton';
import { PostPage, type PageRoom } from './page/PostPage';
import { shutFaces } from './usePostEngagement';
import { RestPage } from './page/RestPage';
import { useScreenSize } from './page/screenSize';
import { TodayPage } from './page/TodayPage';
import { groundOf, useHomePages, type HomePageItem, type HomeQuery } from './page/useHomePages';
import { useTurned } from './page/useTurned';
import { follow, type Way } from './page/way';
import { asSection, feedImages, type FeedItem } from './types';

/**
 * Home, one page to a screen: today first (friends' days, the one thing to do next, and the first post under them where
 * there is room), then what people shared, swiped through one at a time with a page from Hevalo now and then, to an
 * honest end. The header over the pages starts a post, chooses whose posts and which, and opens search. Community, the
 * second of its sides, is a grid laid over the pages, which stay where they were left.
 *
 * `section` and `kind` open Home on one half or kind (a link, or the menu's Writing and Pictures); the screen applies
 * them once and calls `onFilterShown`.
 */

/** How many pages below the one shown have their pictures fetched ahead. */
const PICTURES_AHEAD = 3;

/** What a page is recognised by before anything on it is read. */
const aheadOf = (page: Page): (string | null)[] =>
  page.type === 'post' ? feedImages(page.post).slice(0, 1).map(({ url }) => url) : page.type === 'day' ? [page.day.item.picture, page.day.item.face] : [];

type Below = { type: 'state'; key: 'state'; loading: boolean } | HomePageItem;
type Page = { type: 'today'; key: 'today' } | Below;
const TODAY: Page = { type: 'today', key: 'today' };
/** Room over the words of what stands under today, whose header is above it. */
const UNDER_TOP = spacing.ml;

export function CivakScreen({
  section,
  kind,
  tag,
  onFilterShown,
}: {
  section?: string;
  kind?: string;
  /** Opens Community on the posts that carry it. */
  tag?: PostTag;
  onFilterShown?: () => void;
} = {}): React.JSX.Element {
  const { user, isGuest, isChild } = useAuth();
  const { colors, scheme } = useTheme();
  const { t } = useI18n();
  const { refresh: refreshBadges } = useUnread();
  const day = useHomeDay();
  const navigation = useNavigation<TabNavigation>();
  const compose = useNewPost();
  const { require: mayDo } = useAccountGate();
  const reduce = useReducedMotion();
  const focused = useIsFocused();

  /*
   * Where the law keeps the wall from a teen's age, the wall is not read at all; where it asks for a wall with an end,
   * it reads newest first only and stops at the last few days (shared/src/country-rules.ts).
   */
  const wallClosed = useClosedHere('posts') !== null;
  const wallEnds = user?.here?.social?.feedEnds === true;
  const plainSort: FeedSort = wallEnds ? 'newest' : plainFeedSort(user?.knownAdult === true);
  const [chosen, setChosen] = useState<FeedFilterValue | null>(null);
  const filter = useMemo<FeedFilterValue>(() => {
    const value = chosen ?? plainFilter(plainSort);
    return wallEnds ? { ...value, sort: 'newest', period: DEFAULT_FEED_PERIOD } : value;
  }, [chosen, plainSort, wallEnds]);
  const plain = isDefaultFilter(filter, plainSort);
  // Whose posts the pages are, and whether Community stands over them; it is read when it is first chosen.
  const [scope, setScope] = useState<Exclude<HomeScope, 'community'>>('all');
  const [community, setCommunity] = useState(false);
  const inGrid = community && !wallClosed;
  const [met, setMet] = useState(false);
  const grid = useRef<PostGridRef>(null);
  // Unless the reader chose an order, none is asked for: the server's own is the plain one.
  const query = useMemo<HomeQuery>(
    () => ({ scope, section: filter.section, kind: filter.kind, ...(filter.sort === plainSort ? {} : { sort: filter.sort, period: filter.period }) }),
    [scope, filter, plainSort],
  );
  const listRef = useRef<FlatList<Page>>(null);
  useEffect(() => {
    console.warn('HOMETRACE screen made');
    return () => console.warn('HOMETRACE screen gone');
  }, []);
  const tall = useRef(0);
  const [index, setIndex] = useState(0);
  const at = useRef({ index: 0 });
  const way = useRef<Way>({ from: 0, back: false });
  // The page Home opens on, when one is asked for before the screen has been measured.
  const [start, setStart] = useState(0);
  const [headed, setHeaded] = useState(true);
  const toPage = useCallback((to: number, animated: boolean) => {
    console.warn(`HOMETRACE toPage ${to} ${animated}`);
    if (tall.current > 0) {
      // Being put on a page is no way on: the header whose side was just chosen stays.
      if (!animated) {
        way.current = { from: to * tall.current, back: true };
        setHeaded(true);
      }
      listRef.current?.scrollToOffset({ offset: to * tall.current, animated });
      return;
    }
    at.current.index = to;
    setIndex(to);
    setStart(to);
  }, []);
  // Asked to stand on the first post, which is only known once the posts are.
  const land = useRef<{ animated: boolean } | null>(null);
  // What somebody just shared stands in front, and Home is on it when the composer closes.
  const home = useHomePages(
    query,
    wallClosed,
    useCallback(() => {
      land.current = { animated: false };
    }, []),
  );
  const { pages: read, standing, replace, loadMore } = home;
  const loading = !wallClosed && read === null && !home.error;
  const below = useMemo<Below[]>(
    () => (read && read.length > 0 && !(read.length === 1 && read[0]!.type === 'rest' && scope === 'following') ? read : [{ type: 'state', key: 'state', loading }]),
    [read, scope, loading],
  );

  // The room a page has, exactly as the phone measured it, so every page is one swipe and none drifts.
  const [size, measure] = useScreenSize();
  useLayoutEffect(() => {
    tall.current = size?.height ?? 0;
  }, [size]);
  const insets = useSafeAreaInsets();
  const bar = useTabBarRoom();
  const room = useMemo<PageRoom>(() => ({ top: insets.top + HOME_HEADER, bottom: bar + spacing.sm }), [insets.top, bar]);

  // Tapping Home while on Home goes back to today's page, or to the top of the grid.
  const gridUp = useRef(inGrid);
  useNewest(gridUp, inGrid);
  useScrollToTop(useRef({ scrollToTop: () => (console.warn('HOMETRACE scrollToTop'), gridUp.current ? grid.current?.toTop(true) : listRef.current?.scrollToOffset({ offset: 0, animated: true })) }));
  const [gridHeaded, setGridHeaded] = useState(true);

  // The room under today's own part, for the first post. Settled only while today is on screen, so the pages never move
  // under somebody further on, and only once the day and what stands over its row are known, since they take that room.
  const [top, setTop] = useState<number | null>(null);
  const events = useEventTheme().read;
  const dayKnown = events && (!day || (day.row !== null && !day.waiting) || day.today.failed);
  const settled = top !== null && dayKnown;
  const [left, setLeft] = useState(0);
  useEffect(() => {
    if (index === 0) setLeft(size && settled ? Math.max(0, size.height - room.top - top) : 0);
  }, [index, size, top, settled, room.top]);
  const free = left - room.bottom;
  // Word of new posts keeps clear of the friends' days on today's page.
  const underDays = index === 0 && left > 0 ? (top ?? 0) : 0;
  const lead = leadOf(below, free);
  const first = lead >= 0 ? below[lead]! : null;
  const pages = useMemo<Page[]>(() => [TODAY, ...below.filter((page) => page !== first)], [below, first]);
  const underRoom = useMemo<PageRoom>(() => ({ top: UNDER_TOP, bottom: room.bottom, open: true }), [room.bottom]);

  useEffect(() => {
    if (!land.current || loading) return;
    toPage(lead === 0 ? 0 : 1, land.current.animated);
    land.current = null;
  }, [below, loading, lead, toPage]);
  /** Goes to the first post: at once to where it will most likely be, and there once it is known. */
  const toFirst = useCallback(
    (animated: boolean) => {
      land.current = { animated };
      toPage(leads(free) ? 0 : 1, animated);
    },
    [toPage, free],
  );
  const choose = useCallback(
    (next: FeedFilterValue) => {
      setCommunity(false);
      setChosen(normalise(next));
      toFirst(false);
    },
    [toFirst],
  );
  const openOn = useEffectEvent((asked: string) => {
    choose({ ...plainFilter(plainSort), section: asSection(asked), kind: kind ?? null });
    onFilterShown?.();
  });
  // Once per request: the caller clears the params it came with.
  useEffect(() => {
    if (section) openOn(section);
  }, [section, kind]);
  // A tag tapped on a post: Community, narrowed to it.
  const [asked, setAsked] = useState<PostTag | null>(null);
  const openOnTag = useEffectEvent((next: PostTag) => {
    setAsked(next);
    setCommunity(true);
    setMet(true);
    onFilterShown?.();
  });
  useEffect(() => {
    if (tag) openOnTag(tag);
  }, [tag]);
  const tagShown = useCallback(() => setAsked(null), []);
  const [filtering, setFiltering] = useState(false);

  // Home is where the app opens, so the Messages tab's count is worth getting right here.
  useFocusEffect(
    useCallback(() => {
      refreshBadges({ soon: true });
    }, [refreshBadges]),
  );

  const height = size?.height ?? 0;
  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (height <= 0) return;
      listMoves();
      const y = e.nativeEvent.contentOffset.y;
      follow(way.current, y);
      setHeaded(way.current.back || y < height / 2);
      const page = Math.max(0, Math.round(y / height));
      if (page !== at.current.index) {
        console.warn(`HOMETRACE page ${at.current.index} to ${page}, y ${Math.round(y)} of ${Math.round(e.nativeEvent.contentSize.height)}`);
        at.current.index = page;
        setIndex(page);
        shutFaces();
      }
    },
    [height],
  );
  const tabScroll = useTabBarScroll(onScroll);

  // Faces left out on a post are away on coming back.
  useEffect(() => {
    if (!focused) shutFaces();
  }, [focused]);

  // What the page shown means for the rest: its post is noted as seen, and the next pictures are on their way.
  useEffect(() => {
    const shown = index === 0 ? first : pages[index];
    const posts = read ?? [];
    if (focused) standing(inGrid || shown?.type === 'state' || shown?.type === 'today' || (!shown && index === 0) ? -1 : shown ? posts.indexOf(shown) : posts.length);
    fetchAhead(
      pages
        .slice(index + 1, index + 1 + PICTURES_AHEAD)
        .flatMap((page) => aheadOf(page)),
    );
  }, [index, pages, first, read, standing, focused, inGrid]);

  // A pull asks the friends row again too: who is online moves faster than the posts.
  const [pulls, setPulls] = useState(0);
  const { refresh } = home;
  const onPull = useCallback(async () => {
    setPulls((n) => n + 1);
    await refresh();
  }, [refresh]);

  // The posts turned to their other side, and whether a finger is moving a small side now.
  const { turned, onTurned } = useTurned();
  const [holding, setHolding] = useState(false);

  const [talk, setTalk] = useState<FeedItem | null>(null);
  const view = day?.today.view ?? null;
  const offerLesson = !isGuest && user?.knownAdult === true && view !== null && !learnedToday(view);
  const toLesson = useCallback(() => navigation.navigate('NextLesson'), [navigation]);

  /** One of the pages under today, in the box it is given: a screen of its own, or what today leaves. */
  const draw = (page: Below, box: { width: number; height: number; room: PageRoom }, near: boolean, front: boolean, byItself: boolean): React.JSX.Element => {
    switch (page.type) {
      case 'post':
        return <PostPage item={page.post} {...box} near={near} front={front} byItself={byItself} turned={turned.has(page.key)} onTurned={onTurned} onHold={setHolding} onComments={setTalk} />;
      case 'day':
        return <DayPage day={page.day} {...box} near={near} front={front} onHold={setHolding} />;
      case 'learn':
        return <LearnPageView learn={page.learn} {...box} />;
      case 'rest':
        return <RestPage why={page.why} {...box} onLesson={offerLesson ? toLesson : null} />;
      case 'state':
        return (
          <View style={[styles.state, { width: box.width, height: box.height, paddingTop: box.room.top, paddingBottom: box.room.bottom }]}>
            {wallClosed ? (
              <ParentalWallBody part="posts" />
            ) : read === null ? (
              <AsyncBoundary loading={!home.error} error={home.error} onRetry={() => void refresh()} skeleton={<PageSkeleton />}>
                {null}
              </AsyncBoundary>
            ) : home.cleared ? (
              home.more === 'end' ? <EmptyState scene="tortoise" title={t('feed.caughtUp.title')} /> : <PageSkeleton />
            ) : scope === 'following' ? (
              <EmptyState scene="cat" title={t('page.following.empty')} action={{ label: t('civak.empty.findPeople'), onPress: () => navigation.navigate('Search') }} />
            ) : plain ? (
              <EmptyState
                scene="hare"
                title={t('civak.empty.welcome')}
                action={{ label: t('civak.empty.findPeople'), onPress: () => navigation.navigate('Search') }}
                secondary={{ label: t('civak.empty.write'), onPress: compose }}
              />
            ) : (
              <EmptyState
                scene="duck"
                title={t('empty.noMatch')}
                action={{ label: t('civak.filter.clear'), onPress: () => choose(plainFilter(plainSort)) }}
                secondary={{ label: t('post.open'), onPress: compose }}
              />
            )}
          </View>
        );
    }
  };
  // An opening pays only for the page people see: the posts after it are built once it has stood for as long as a turn takes.
  const [further, setFurther] = useState(false);
  useEffect(() => {
    if (further || read === null) return;
    const timer = setTimeout(() => setFurther(true), BUILT_AFTER_TURN.updateCellsBatchingPeriod);
    return () => clearTimeout(timer);
  }, [further, read]);
  const renderPage = ({ item: page, index: i }: { item: Page; index: number }): React.JSX.Element | null => {
    if (!size) return null;
    if (!further && i > index && page.type !== 'state') return <View style={size} />;
    if (page.type !== 'today') return draw(page, { ...size, room }, Math.abs(i - index) <= 1, i === index && !inGrid, true);
    // Nothing sounds as Home opens: a voice under the friends' days waits to be pressed.
    return (
      <TodayPage day={day} {...size} room={room} refreshKey={pulls} known={dayKnown} onPosts={settled ? () => toPage(1, !reduce) : null} onTop={setTop} left={left}>
        {first ? draw(first, { width: size.width, height: left, room: underRoom }, index <= 1, index === 0 && !inGrid, false) : null}
      </TodayPage>
    );
  };

  // Past the last page while more are on their way, or did not come: a page as the others are, clear of the bars.
  const foot =
    read !== null && (home.more === 'loading' || home.more === 'failed') ? (
      <View style={[styles.state, { ...size, paddingTop: room.top, paddingBottom: room.bottom }]} testID="civak-foot">
        {index >= pages.length - 1 ? (
          <AsyncBoundary loading={home.more === 'loading'} error={home.error} onRetry={() => loadMore(true)} skeleton={<PageSkeleton />}>
            {null}
          </AsyncBoundary>
        ) : null}
      </View>
    ) : null;

  const front = pages[index];
  const ground = inGrid || !front ? null : groundOf(front, turned.has(front.key));
  const ink = ground === null ? colors.textPrimary : ground === 'pictures' ? PAGE_INK.light : inkOver(ground);
  const light = ground === null ? scheme === 'dark' : ink === PAGE_INK.light;

  const toSide = (next: HomeScope): void => {
    if (next === (inGrid ? 'community' : scope)) {
      if (inGrid) grid.current?.toTop(!reduce);
      else setFiltering(true);
      return;
    }
    if (next === 'following' && !mayDo('friends')) return;
    resetTabBar();
    setCommunity(next === 'community');
    if (next === 'community') {
      setMet(true);
    } else if (next !== scope) {
      setScope(next);
      toFirst(false);
    }
  };

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} onLayout={measure} testID="home">
      {focused ? <StatusBar style={light ? 'light' : 'dark'} animated /> : null}
      {size && height > 0 ? (
        <FlatList
          ref={listRef}
          testID="civak-list"
          data={pages}
          extraData={turned}
          scrollEnabled={!holding}
          keyExtractor={(page) => page.key}
          renderItem={renderPage}
          pagingEnabled
          initialScrollIndex={start}
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          initialNumToRender={2}
          maxToRenderPerBatch={2}
          windowSize={5}
          {...BUILT_AFTER_TURN}
          refreshControl={<RefreshControl refreshing={home.refreshing} onRefresh={refreshFelt(onPull)} progressViewOffset={room.top} />}
          onScroll={tabScroll}
          onContentSizeChange={(_w, h) => console.warn(`HOMETRACE content ${Math.round(h)}, ${pages.length} pages, at ${index}`)}
          onLayout={(e) => console.warn(`HOMETRACE list ${Math.round(e.nativeEvent.layout.height)}`)}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          scrollsToTop={!inGrid}
          accessibilityElementsHidden={inGrid}
          importantForAccessibility={inGrid ? 'no-hide-descendants' : 'auto'}
          ListFooterComponent={foot}
        />
      ) : null}
      {size && met && !wallClosed ? (
        <Over shown={inGrid}>
          <CommunityGrid ref={grid} size={size} room={room} shown={inGrid} ranked={plainSort !== 'newest'} asked={asked} onAsked={tagShown} onHeaded={setGridHeaded} onCompose={compose} />
        </Over>
      ) : null}
      <HomeHeader
        shown={inGrid ? gridHeaded : headed}
        ink={ink}
        ground={inGrid ? colors.background : undefined}
        scopes={
          wallClosed
            ? null
            : {
                value: inGrid ? 'community' : scope,
                first: t(plainSort === 'newest' ? 'feed.sort.newest' : 'feed.sort.foryou'),
                onChange: toSide,
              }
        }
        narrowed={
          plain || wallClosed || inGrid
            ? null
            : {
                label: [scope === 'following' ? t('page.following') : null, filterLabel(t, filter), sortLabel(t, filter, plainSort)].filter(Boolean).join(' · '),
                clearLabel: t('civak.filter.clear'),
                onOpen: () => setFiltering(true),
                onClear: () => choose(plainFilter(plainSort)),
              }
        }
        onNew={compose}
        onSearch={isChild ? null : () => navigation.navigate('Search')}
      />
      <View style={[styles.pill, { top: room.top + underDays }]} pointerEvents="box-none" testID="home-new-posts">
        <NewPostsPill
          count={home.waiting && !inGrid ? 1 : 0}
          onPress={() => {
            home.showWaiting();
            toFirst(!reduce);
          }}
        />
      </View>
      <SheetSlot>{talk ? <PageComments item={talk} onChanged={replace} onClose={() => setTalk(null)} /> : null}</SheetSlot>
      <FeedFilterSheet visible={filtering} value={filter} plain={plainSort} ends={wallEnds} onApply={choose} onClose={() => setFiltering(false)} />
      {day ? <TodayDaySheet day={day} /> : null}
    </View>
  );
}

/** Lays one of Home's sides over the pages, which stay as they are under it; out of sight it takes no touch and says nothing. */
function Over({ shown, children }: { shown: boolean; children: ReactNode }): React.JSX.Element {
  const reduce = useReducedMotion();
  const at = useAnimated(0);
  useEffect(() => {
    if (reduce) {
      at.setValue(shown ? 1 : 0);
      return undefined;
    }
    const run = timing(at, shown ? 1 : 0, duration.quick);
    run.start();
    return () => run.stop();
  }, [shown, reduce, at]);
  return (
    <Animated.View
      style={[styles.over, { opacity: at }]}
      pointerEvents={shown ? 'auto' : 'none'}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      collapsable={false}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  over: { ...StyleSheet.absoluteFill },
  state: { justifyContent: 'center', paddingHorizontal: layout.gutter },
  pill: { position: 'absolute', left: 0, right: 0, height: 0 },
});
