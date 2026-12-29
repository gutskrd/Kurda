import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref } from 'react';
import { RefreshControl, StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { haptic, refreshFelt } from '../../feedback/haptics';
import { useI18n } from '../../i18n/I18nContext';
import type { RootNavigation } from '../../navigation/rootStack';
import { AsyncBoundary } from '../../net/AsyncBoundary';
import { useDirection } from '../../reports/direction';
import { PageFoot } from '../../theme/PageFoot';
import { FlatList } from '../../theme/Scroll';
import { Skeleton } from '../../theme/Skeleton';
import { useTheme } from '../../theme/ThemeProvider';
import { useSteady } from '../../theme/useSteady';
import type { Spot } from '../../theme/wheelShape';
import { radii, spacing } from '../../theme/tokens';
import { listMoves } from '../../theme/wheelFinger';
import type { Bloomed } from '../Bloom';
import { usePageLetters } from '../page/letters';
import type { PageRoom } from '../page/PostPage';
import type { HomePageItem, HomePagesState } from '../page/useHomePages';
import { useTurnedDown } from '../quiet';
import type { FeedItem } from '../types';
import { CommunityCard } from './CommunityCard';
import { HeldCard } from './HeldCard';
import { BETWEEN, EDGE, UNDER, layOut, type Block } from './layout';
import { keepGrid, takeLookedAt, type GridName } from './open';

/**
 * Posts as cards, two side by side, for Community and for what a search found. A tap opens a post on a page of its own
 * that goes on through the grid; a finger held on a card opens the post's round menu (HeldCard.tsx). What is turned down
 * leaves, and the cards beside it take its room.
 */

type Post = Extract<HomePageItem, { type: 'post' }>;

/** Letters set this large need a card the width of the page. */
const ONE_COLUMN_FROM = 1.5;

/** What a grid draws of the pages read for it. */
export type GridPages = Pick<HomePagesState, 'pages' | 'more' | 'loadMore' | 'replace' | 'standing'>;

export interface CardGrid {
  blocks: Block<Post>[];
  /** A block's cards, where they stand in it. */
  row: (block: Block<Post>) => React.JSX.Element;
  /** The menu of the card held down. */
  menu: React.JSX.Element | null;
}

/** The cards of a grid called `name`; with `most`, only that many are drawn, and the pages opened from them still go on through all. */
export function useCardGrid({ name, read, width, most, onOpened }: { name: GridName; read: GridPages; width: number; most?: number; onOpened?: () => void }): CardGrid {
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const letters = usePageLetters();
  const { fontScale } = useWindowDimensions();
  const { pages, more, loadMore, replace, standing } = read;

  // What is turned down while the grid stands leaves its six to the cards beside it, so nothing further down moves
  // across; what was turned down before it was shown never counts.
  const turnedDown = useTurnedDown();
  const shown = useRef(new Set<string>());
  const posts = pages?.filter((page): page is Post => page.type === 'post' && (!turnedDown(page.post) || shown.current.has(page.key))) ?? [];
  for (const page of posts) shown.current.add(page.key);

  const columns = fontScale >= ONE_COLUMN_FROM ? 1 : 2;
  const laid = layOut(most ? posts.slice(0, most) : posts, { width, columns, letters, rtl: dir.rtl, cards: most, out: (page) => turnedDown(page.post) !== null });
  const blocks = laid.some((block) => block.cards.length > 0) ? laid : [];

  // The pages opened from the grid turn through what it shows.
  const place = useSteady((key: string) => standing(pages?.findIndex((page) => page.key === key) ?? -1));
  const further = useSteady(loadMore);
  const open = posts.filter((page) => !turnedDown(page.post)).map((page) => page.post);
  const openKeys = open.map((post) => post.key).join();
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    keepGrid(name, { posts: latest.current, more, loadMore: further, replace, standing: place });
  }, [name, openKeys, pages, more, further, replace, place]);
  useEffect(() => () => keepGrid(name, null), [name]);

  const openPost = useSteady((item: FeedItem) => {
    onOpened?.();
    navigation.navigate('CommunityPost', { postKey: item.key, grid: name });
  });
  const [held, setHeld] = useState<{ item: FeedItem; at: Spot | null } | null>(null);
  const hold = useSteady((item: FeedItem, at: Spot) => {
    haptic('hold');
    setHeld({ item, at });
  });
  const [bloomed, setBloomed] = useState<(Bloomed & { key: string }) | null>(null);
  // The held post as the grid has it now: it may have changed since, or have been turned down from its menu.
  const holding = held && (pages?.find((page): page is Post => page.type === 'post' && page.post.key === held.item.key)?.post ?? held.item);

  return {
    blocks,
    row: (block) => (
      <View key={block.key} style={{ height: block.height }}>
        {block.cards.map(({ item: page, ...card }) => (
          <CommunityCard key={page.key} item={page.post} {...card} bloomed={bloomed?.key === page.post.key ? bloomed : null} onOpen={openPost} onHold={hold} />
        ))}
      </View>
    ),
    menu:
      held && holding ? (
        <HeldCard
          key={held.item.key}
          item={holding}
          at={held.at}
          onReact={(mine) => setBloomed((was) => ({ key: held.item.key, n: (was?.n ?? 0) + 1, mine }))}
          onChanged={replace}
          onClose={() => setHeld({ item: held.item, at: null })}
        />
      ) : null,
  };
}

export interface PostGridRef {
  toTop: (animated: boolean) => void;
}

/** The grid as a page's own list, to its end. */
export function PostGrid({
  ref,
  name,
  read,
  size,
  room,
  head,
  headRoom = 0,
  empty,
  endLabel,
  refreshing,
  onRefresh,
  onScroll,
  onOpened,
  scrollsToTop,
}: {
  ref?: Ref<PostGridRef>;
  name: GridName;
  read: GridPages & Pick<HomePagesState, 'error' | 'refresh'>;
  size: { width: number; height: number };
  /** What stands over the top and foot of the list. */
  room: PageRoom;
  /** Above the first cards, and its height until it has been measured. */
  head?: ReactNode;
  headRoom?: number;
  empty: ReactNode;
  /** What is said once everything has been seen; a search has nothing to say there. */
  endLabel?: string;
  refreshing?: boolean;
  onRefresh?: () => Promise<void>;
  onScroll?: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  /** A post is being opened from it. */
  onOpened?: () => void;
  scrollsToTop?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const list = useRef<FlatList<Block<Post>>>(null);
  const y = useRef(0);
  const { blocks, row, menu } = useCardGrid({ name, read, width: size.width, onOpened });
  const [headed, setHeaded] = useState(headRoom);
  const above = room.top + (head ? headed : 0);
  useImperativeHandle(ref, () => ({ toTop: (animated) => list.current?.scrollToOffset({ offset: 0, animated }) }), []);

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
      const key = takeLookedAt(name);
      if (key) show(key);
    }, [name, show]),
  );

  return (
    <>
      <FlatList
        ref={list}
        testID={`${name}-list`}
        data={blocks}
        keyExtractor={(block) => block.key}
        getItemLayout={(_, i) => ({ length: blocks[i]?.height ?? 0, offset: above + (blocks[i]?.top ?? 0), index: i })}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={5}
        renderItem={({ item: block }) => row(block)}
        ListHeaderComponent={
          <View style={{ paddingTop: room.top }}>{head ? <View onLayout={(e) => setHeaded(e.nativeEvent.layout.height)}>{head}</View> : null}</View>
        }
        ListEmptyComponent={
          read.pages === null ? (
            <AsyncBoundary loading={!read.error} error={read.error} onRetry={() => void read.refresh()} skeleton={<GridSkeleton width={size.width} cards={4} />}>
              {null}
            </AsyncBoundary>
          ) : (
            <>{empty}</>
          )
        }
        ListFooterComponent={blocks.length > 0 ? <PageFoot state={read.more} onRetry={() => read.loadMore(true)} endLabel={endLabel} /> : null}
        contentContainerStyle={{ paddingBottom: room.bottom + spacing.md }}
        refreshControl={
          onRefresh ? <RefreshControl refreshing={refreshing ?? false} onRefresh={refreshFelt(onRefresh)} tintColor={colors.textSecondary} progressViewOffset={room.top} /> : undefined
        }
        onEndReached={() => read.loadMore()}
        onEndReachedThreshold={1.5}
        onScroll={(e) => {
          y.current = e.nativeEvent.contentOffset.y;
          listMoves();
          onScroll?.(e);
        }}
        scrollEventThrottle={16}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        scrollsToTop={scrollsToTop}
      />
      {menu}
    </>
  );
}

/** Cards while the first are on their way, where they will stand. */
export function GridSkeleton({ width, cards }: { width: number; cards: 2 | 4 }): React.JSX.Element {
  const { t } = useI18n();
  const letters = usePageLetters();
  const wide = Math.floor((width - 2 * EDGE - BETWEEN) / 2);
  return (
    <View style={styles.skeleton} accessibilityLabel={t('common.loading')}>
      {[4 / 3, 4 / 3, 1, 1].slice(0, cards).map((shape, i) => (
        <View key={i} style={{ width: wide, gap: spacing.sm, marginBottom: UNDER }}>
          <Skeleton width={wide} height={Math.round(wide * shape)} radius={radii.md} />
          <Skeleton width={wide * 0.6} height={14 * letters} />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: { flexDirection: 'row', flexWrap: 'wrap', columnGap: BETWEEN, paddingHorizontal: EDGE },
});
