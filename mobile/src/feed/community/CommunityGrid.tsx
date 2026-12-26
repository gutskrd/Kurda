import { useCallback, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import {
  LayoutAnimation,
  RefreshControl,
  StyleSheet,
  View,
  useWindowDimensions,
  type LayoutAnimationConfig,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { haptic, refreshFelt } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import type { RootNavigation } from '../../navigation/rootStack';
import { useTabBarScroll } from '../../navigation/tabBarScroll';
import { isPostTag, type PostTag } from '@kurda/shared';
import { AsyncBoundary } from '../../net/AsyncBoundary';
import { useDirection } from '../../reports/direction';
import { Chips } from '../../theme/Chips';
import { EmptyState } from '../../theme/EmptyState';
import { duration } from '../../theme/motion';
import { PageFoot } from '../../theme/PageFoot';
import { FlatList } from '../../theme/Scroll';
import { Skeleton } from '../../theme/Skeleton';
import { useTheme } from '../../theme/ThemeProvider';
import { useSteady } from '../../theme/useSteady';
import type { Spot } from '../../theme/wheelShape';
import { layout, radii, spacing } from '../../theme/tokens';
import { NewPostsPill } from '../NewPostsPill';
import { usePageLetters } from '../page/letters';
import type { PageRoom } from '../page/PostPage';
import { useHomePages, type HomePageItem, type HomeQuery } from '../page/useHomePages';
import { follow, type Way } from '../page/way';
import type { Bloomed } from '../Bloom';
import { beforeQuieting, useTurnedDown } from '../quiet';
import { DIMEN_KINDS, GOTIN_KINDS, type FeedItem } from '../types';
import { CommunityCard } from './CommunityCard';
import { tagIcon, tagLabel } from '../postTags';
import { HeldCard } from './HeldCard';
import { BETWEEN, EDGE, UNDER, layOut, type Block } from './layout';
import { keepGrid, takeLookedAt } from './open';

/**
 * Community, the first of Home's three sides: what everybody shares, two cards side by side in an order that gives new
 * people a turn, to an honest end. The kinds over it narrow it. A tap opens a post on a page of its own that goes on
 * through the grid; a finger held on a card opens the post's round menu (HeldCard.tsx). What is turned down leaves, and
 * the cards beside it take its room.
 */

type Post = Extract<HomePageItem, { type: 'post' }>;
/** What the chips narrow the grid to: everything, everything with the newest first, one kind, or one tag. */
type Narrow = 'all' | 'newest' | PostTag | (string & {});

/** Letters set this large need a card the width of the page. */
const ONE_COLUMN_FROM = 1.5;
/** The cards beside one that left slide and grow into its room; one let back comes in quietly. */
const CLOSING_UP: LayoutAnimationConfig = {
  duration: duration.base,
  update: { type: 'easeInEaseOut' },
  create: { type: 'easeInEaseOut', property: 'opacity' },
};
/** The chips' row with the room round it, until it has been measured. */
const CHIPS = 52;
/** Poems are one of the tags, which finds the posts written as one too. */
const KINDS = [...GOTIN_KINDS.filter((k) => k.key !== 'helbest').map((k) => ({ ...k, section: 'gotin' as const })), ...DIMEN_KINDS.map((k) => ({ ...k, section: 'dimen' as const }))];

export interface CommunityGridRef {
  toTop: (animated: boolean) => void;
}

/** The card last held down, and where the finger is while its menu is up. */
interface Held {
  item: FeedItem;
  at: Spot | null;
}

export function CommunityGrid({
  ref,
  size,
  room,
  shown: up,
  ranked,
  asked,
  onAsked,
  onHeaded,
  onCompose,
}: {
  ref?: Ref<CommunityGridRef>;
  size: { width: number; height: number };
  /** What stands over the top and foot: the header, the tab bar. */
  room: PageRoom;
  /** Out of sight it keeps its place and answers no tap on the clock. */
  shown: boolean;
  /** The reader's grid has an order of its own, so the newest first is a choice. */
  ranked: boolean;
  /** A tag to be narrowed to, tapped on a post; `onAsked` tells it has been taken. */
  asked?: PostTag | null;
  onAsked?: () => void;
  /** The header stands, or goes on the way down. */
  onHeaded: (headed: boolean) => void;
  onCompose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const insets = useSafeAreaInsets();
  const letters = usePageLetters();
  const { fontScale } = useWindowDimensions();
  const list = useRef<FlatList<Block<Post>>>(null);
  const way = useRef<Way>({ from: 0, back: false });
  const y = useRef(0);

  const [chosen, setChosen] = useState<Narrow>('all');
  const query = useMemo<HomeQuery>(() => {
    const kind = KINDS.find((k) => k.key === chosen);
    return { scope: 'community', section: kind?.section ?? 'all', kind: kind?.key ?? null, tag: isPostTag(chosen) ? chosen : null, ...(chosen === 'newest' ? { sort: 'newest' } : {}) };
  }, [chosen]);
  const toTop = useCallback((animated: boolean) => list.current?.scrollToOffset({ offset: 0, animated }), []);
  useImperativeHandle(ref, () => ({ toTop }), [toTop]);
  const read = useHomePages(query, false, useCallback(() => toTop(false), [toTop]), true);
  const { pages, more, loadMore, replace, standing, refresh } = read;
  const taken = useEffectEvent((tag: PostTag) => {
    setChosen(tag);
    toTop(false);
    onAsked?.();
  });
  useEffect(() => {
    if (asked) taken(asked);
  }, [asked]);

  // What is turned down while the grid stands leaves its six to the cards beside it, so nothing further down moves
  // across; what was turned down before it was shown never counts.
  const turnedDown = useTurnedDown();
  const shown = useRef(new Set<string>());
  const posts = pages?.filter((page): page is Post => page.type === 'post' && (!turnedDown(page.post) || shown.current.has(page.key))) ?? null;
  for (const page of posts ?? []) shown.current.add(page.key);

  const columns = fontScale >= ONE_COLUMN_FROM ? 1 : 2;
  const laid = layOut(posts ?? [], { width: size.width, columns, letters, rtl: dir.rtl, out: (page) => turnedDown(page.post) !== null });
  const blocks = laid.some((block) => block.cards.length > 0) ? laid : [];
  const reduce = useReducedMotion();
  useEffect(() => (up && !reduce ? beforeQuieting(() => LayoutAnimation.configureNext(CLOSING_UP)) : undefined), [up, reduce]);
  const [chips, setChips] = useState(CHIPS);
  const above = room.top + chips;

  // The pages opened from the grid turn through what it shows.
  const place = useSteady((key: string) => standing(pages?.findIndex((page) => page.key === key) ?? -1));
  const further = useSteady(loadMore);
  const open = posts?.filter((page) => !turnedDown(page.post)).map((page) => page.post) ?? [];
  const openKeys = open.map((post) => post.key).join();
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    keepGrid({ posts: latest.current, more, loadMore: further, replace, standing: place });
  }, [openKeys, pages, more, further, replace, place]);
  useEffect(() => () => keepGrid(null), []);

  // Back from a page: the card looked at last is in sight.
  const show = useSteady((key: string) => {
    const block = blocks.find((b) => b.cards.some((card) => card.item.key === key));
    const card = block?.cards.find((c) => c.item.key === key);
    if (!block || !card) return;
    const top = above + block.top + card.y;
    const inSight = top >= y.current + room.top && top + card.picture <= y.current + size.height - room.bottom;
    if (!inSight) list.current?.scrollToOffset({ offset: Math.max(0, top - room.top - spacing.sm), animated: false });
  });
  useFocusEffect(
    useCallback(() => {
      const key = takeLookedAt();
      if (key) show(key);
    }, [show]),
  );

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      y.current = e.nativeEvent.contentOffset.y;
      follow(way.current, y.current);
      onHeaded(way.current.back || y.current < room.top);
    },
    [onHeaded, room.top],
  );
  const tabScroll = useTabBarScroll(onScroll);

  const openPost = useSteady((item: FeedItem) => navigation.navigate('CommunityPost', { postKey: item.key }));
  const [held, setHeld] = useState<Held | null>(null);
  const hold = useSteady((item: FeedItem, at: Spot) => {
    haptic('tap');
    setHeld({ item, at });
  });
  const [bloomed, setBloomed] = useState<(Bloomed & { key: string }) | null>(null);
  // The held post as the grid has it now: it may have changed since, or have been turned down from its menu.
  const holding = held && (pages?.find((page): page is Post => page.type === 'post' && page.post.key === held.item.key)?.post ?? held.item);

  const narrows: Narrow[] = ['all', ...(ranked ? (['newest'] as const) : []), ...KINDS.filter((k) => read.kinds.includes(k.key)).map((k) => k.key), ...read.tags];
  // One tapped on a post may be too rare to be offered: it stands first among the tags while it is chosen.
  if (isPostTag(chosen) && !narrows.includes(chosen)) narrows.splice(narrows.length - read.tags.length, 0, chosen);
  const nameOf = (one: Narrow): string => t(isPostTag(one) ? tagLabel(one) : one === 'newest' ? 'feed.sort.newest' : (KINDS.find((k) => k.key === one)?.labelKey ?? 'civak.filter.everything'));

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} testID="community">
      <FlatList
        ref={list}
        testID="community-list"
        data={blocks}
        keyExtractor={(block) => block.key}
        getItemLayout={(_, i) => ({ length: blocks[i]?.height ?? 0, offset: above + (blocks[i]?.top ?? 0), index: i })}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={5}
        renderItem={({ item: block }) => (
          <View style={{ height: block.height }}>
            {block.cards.map(({ item: page, ...card }) => (
              <CommunityCard
                key={page.key}
                item={page.post}
                {...card}
                bloomed={bloomed?.key === page.post.key ? bloomed : null}
                onOpen={openPost}
                onHold={hold}
              />
            ))}
          </View>
        )}
        ListHeaderComponent={
          <View style={{ paddingTop: room.top }}>
            <View style={styles.chips} onLayout={(e) => setChips(e.nativeEvent.layout.height)}>
              <Chips options={narrows} value={chosen} onChange={setChosen} labelOf={nameOf} iconOf={(one) => (isPostTag(one) ? tagIcon(one) : null)} />
            </View>
          </View>
        }
        ListEmptyComponent={
          read.pages === null ? (
            <AsyncBoundary loading={!read.error} error={read.error} onRetry={() => void refresh()} skeleton={<GridSkeleton width={size.width} letters={letters} />}>
              {null}
            </AsyncBoundary>
          ) : (
            <View style={styles.empty}>
              <EmptyState scene="ladybird" title={t('civak.empty')} action={{ label: t('post.open'), onPress: onCompose }} />
            </View>
          )
        }
        ListFooterComponent={blocks.length > 0 ? <PageFoot state={more} onRetry={() => loadMore(true)} endLabel={t('feed.caughtUp.title')} /> : null}
        contentContainerStyle={{ paddingBottom: room.bottom + spacing.md }}
        refreshControl={<RefreshControl refreshing={read.refreshing} onRefresh={refreshFelt(refresh)} tintColor={colors.textSecondary} progressViewOffset={room.top} />}
        onEndReached={() => loadMore()}
        onEndReachedThreshold={1.5}
        onScroll={tabScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        scrollsToTop={up}
      />
      <View style={[styles.clock, { height: insets.top, backgroundColor: colors.background }]} pointerEvents="none" />
      <View style={[styles.pill, { top: room.top }]} pointerEvents="box-none">
        <NewPostsPill
          count={read.waiting ? 1 : 0}
          onPress={() => {
            read.showWaiting();
            toTop(false);
          }}
        />
      </View>
      {held && holding ? (
        <HeldCard
          key={held.item.key}
          item={holding}
          at={held.at}
          onReact={(mine) => setBloomed((was) => ({ key: held.item.key, n: (was?.n ?? 0) + 1, mine }))}
          onChanged={replace}
          onClose={() => setHeld({ item: held.item, at: null })}
        />
      ) : null}
    </View>
  );
}

/** Cards while the first are on their way, where they will stand. */
function GridSkeleton({ width, letters }: { width: number; letters: number }): React.JSX.Element {
  const wide = Math.floor((width - 2 * EDGE - BETWEEN) / 2);
  return (
    <View style={styles.skeleton}>
      {[4 / 3, 4 / 3, 1, 1].map((shape, i) => (
        <View key={i} style={{ width: wide, gap: spacing.sm, marginBottom: UNDER }}>
          <Skeleton width={wide} height={Math.round(wide * shape)} radius={radii.md} />
          <Skeleton width={wide * 0.6} height={14 * letters} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill },
  chips: { paddingHorizontal: layout.gutter, paddingBottom: spacing.sm },
  empty: { paddingTop: spacing.xxl, paddingHorizontal: layout.gutter },
  skeleton: { flexDirection: 'row', flexWrap: 'wrap', columnGap: BETWEEN, paddingHorizontal: EDGE },
  // The clock stays readable over the cards when the header is away.
  clock: { position: 'absolute', top: 0, left: 0, right: 0 },
  pill: { position: 'absolute', left: 0, right: 0, height: 0 },
});
