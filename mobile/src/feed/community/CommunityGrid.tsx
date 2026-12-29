import { useCallback, useEffect, useEffectEvent, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { LayoutAnimation, StyleSheet, View, type LayoutAnimationConfig, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isPostTag, type PostTag } from '@kurda/shared';
import { useReducedMotion } from '../../a11y/useReducedMotion';
import { useI18n } from '../../i18n/I18nContext';
import { useTabBarScroll } from '../../navigation/tabBarScroll';
import { Chips } from '../../theme/Chips';
import { EmptyState } from '../../theme/EmptyState';
import { duration } from '../../theme/motion';
import { useTheme } from '../../theme/ThemeProvider';
import { layout, spacing } from '../../theme/tokens';
import { NewPostsPill } from '../NewPostsPill';
import type { PageRoom } from '../page/PostPage';
import { useHomePages, type HomeQuery } from '../page/useHomePages';
import { follow, type Way } from '../page/way';
import { tagIcon, tagLabel } from '../postTags';
import { beforeQuieting } from '../quiet';
import { DIMEN_KINDS } from '../types';
import { PostGrid, type PostGridRef } from './PostGrid';

/**
 * Community, the first of Home's three sides: what everybody shares, two cards side by side in an order that gives new
 * people a turn, to an honest end. The kinds over it narrow it; the cards themselves are PostGrid.tsx.
 */

/** What the chips narrow the grid to: everything, everything with the newest first, one kind, or one tag. */
type Narrow = 'all' | 'newest' | PostTag | (string & {});

/** The cards beside one that left slide and grow into its room; one let back comes in quietly. */
const CLOSING_UP: LayoutAnimationConfig = {
  duration: duration.base,
  update: { type: 'easeInEaseOut' },
  create: { type: 'easeInEaseOut', property: 'opacity' },
};
/** The chips' row with the room round it, until it has been measured. */
const CHIPS = 52;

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
  ref?: Ref<PostGridRef>;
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
  const insets = useSafeAreaInsets();
  const list = useRef<PostGridRef>(null);
  const way = useRef<Way>({ from: 0, back: false });

  const [chosen, setChosen] = useState<Narrow>('all');
  const query = useMemo<HomeQuery>(() => {
    const kind = DIMEN_KINDS.find((k) => k.key === chosen);
    return { scope: 'community', section: kind ? 'dimen' : 'all', kind: kind?.key ?? null, tag: isPostTag(chosen) ? chosen : null, ...(chosen === 'newest' ? { sort: 'newest' } : {}) };
  }, [chosen]);
  const toTop = useCallback((animated: boolean) => list.current?.toTop(animated), []);
  useImperativeHandle(ref, () => ({ toTop }), [toTop]);
  const read = useHomePages(query, false, useCallback(() => toTop(false), [toTop]), true);
  const taken = useEffectEvent((tag: PostTag) => {
    setChosen(tag);
    toTop(false);
    onAsked?.();
  });
  useEffect(() => {
    if (asked) taken(asked);
  }, [asked]);

  const reduce = useReducedMotion();
  useEffect(() => (up && !reduce ? beforeQuieting(() => LayoutAnimation.configureNext(CLOSING_UP)) : undefined), [up, reduce]);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const y = e.nativeEvent.contentOffset.y;
      follow(way.current, y);
      onHeaded(way.current.back || y < room.top);
    },
    [onHeaded, room.top],
  );
  const tabScroll = useTabBarScroll(onScroll);

  const narrows: Narrow[] = ['all', ...(ranked ? (['newest'] as const) : []), ...DIMEN_KINDS.filter((k) => read.kinds.includes(k.key)).map((k) => k.key), ...read.tags];
  // One tapped on a post may be too rare to be offered: it stands first among the tags while it is chosen.
  if (isPostTag(chosen) && !narrows.includes(chosen)) narrows.splice(narrows.length - read.tags.length, 0, chosen);
  const nameOf = (one: Narrow): string => t(isPostTag(one) ? tagLabel(one) : one === 'newest' ? 'feed.sort.newest' : (DIMEN_KINDS.find((k) => k.key === one)?.labelKey ?? 'civak.filter.everything'));

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} testID="community">
      <PostGrid
        ref={list}
        name="community"
        read={read}
        size={size}
        room={room}
        head={
          <View style={styles.chips}>
            <Chips options={narrows} value={chosen} onChange={setChosen} labelOf={nameOf} iconOf={(one) => (isPostTag(one) ? tagIcon(one) : null)} />
          </View>
        }
        headRoom={CHIPS}
        empty={
          <View style={styles.empty}>
            <EmptyState scene="ladybird" title={t('civak.empty')} action={{ label: t('post.open'), onPress: onCompose }} />
          </View>
        }
        endLabel={t('feed.caughtUp.title')}
        refreshing={read.refreshing}
        onRefresh={read.refresh}
        onScroll={tabScroll}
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
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { ...StyleSheet.absoluteFill },
  chips: { paddingHorizontal: layout.gutter, paddingBottom: spacing.sm },
  empty: { paddingTop: spacing.xxl, paddingHorizontal: layout.gutter },
  // The clock stays readable over the cards when the header is away.
  clock: { position: 'absolute', top: 0, left: 0, right: 0 },
  pill: { position: 'absolute', left: 0, right: 0, height: 0 },
});
