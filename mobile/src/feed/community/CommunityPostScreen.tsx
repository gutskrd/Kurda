import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MIN_TOUCH_TARGET } from '../../a11y/a11y';
import { useI18n } from '../../i18n/I18nContext';
import { useDirection } from '../../reports/direction';
import { Icon } from '../../theme/Icon';
import { heldDim } from '../../theme/MotionParts';
import { clearEdges } from '../../theme/clearEdges';
import { PageFoot } from '../../theme/PageFoot';
import { fetchAhead } from '../../theme/Picture';
import { PressAtOnce, Pressable } from '../../theme/Pressable';
import { FlatList } from '../../theme/Scroll';
import { SheetSlot } from '../../theme/SheetSlot';
import { useTheme } from '../../theme/ThemeProvider';
import { spacing } from '../../theme/tokens';
import { listMoves } from '../../theme/wheelFinger';
import { PAGE_INK, inkOver } from '../PaperPage';
import { BUILT_AFTER_TURN } from '../page/afterTurn';
import { HOME_HEADER } from '../page/HomeHeader';
import { PageComments } from '../page/PageComments';
import { PostPage, type PagePost, type PageRoom } from '../page/PostPage';
import { RestPage } from '../page/RestPage';
import { useScreenSize } from '../page/screenSize';
import { groundOf } from '../page/useHomePages';
import { useTurned } from '../page/useTurned';
import { feedImages, type FeedItem } from '../types';
import { shutFaces } from '../usePostEngagement';
import { lookedAt, useOpenGrid, type GridName } from './open';

/**
 * A post opened from the Community grid, or from what a search found, one screen high as on Home, with the grid's next posts a swipe further. Going
 * back finds the grid at the post looked at last.
 */

const PICTURES_AHEAD = 2;
const REST = { type: 'rest', key: 'rest' } as const;
type Page = { type: 'post'; key: string; post: PagePost } | typeof REST;

export function CommunityPostScreen({ postKey, from, onExit }: { postKey: string; from: GridName; onExit: () => void }): React.JSX.Element {
  const { colors, scheme } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const grid = useOpenGrid(from);
  const { turned, onTurned } = useTurned();
  const [holding, setHolding] = useState(false);
  const [talk, setTalk] = useState<FeedItem | null>(null);

  const posts = grid?.posts;
  const more = grid?.more;
  const pages = useMemo<Page[]>(
    () => [...(posts ?? []).map((post) => ({ type: 'post' as const, key: post.key, post })), ...(more === 'end' ? [REST] : [])],
    [posts, more],
  );
  const [start] = useState(() => Math.max(0, pages.findIndex((page) => page.key === postKey)));
  const [index, setIndex] = useState(start);
  const front = pages[Math.min(index, pages.length - 1)];

  // Nothing is left to stand on: the last post was turned down or taken away here, or the grid itself is gone.
  const empty = !posts?.length;
  useEffect(() => {
    if (empty) onExit();
  }, [empty, onExit]);

  const [size, measure] = useScreenSize();
  const room = useMemo<PageRoom>(() => ({ top: insets.top + HOME_HEADER, bottom: Math.max(insets.bottom, spacing.md) }), [insets.top, insets.bottom]);
  const height = size?.height ?? 0;
  const list = useRef<FlatList<Page>>(null);
  const laid = size !== null && height > 0;
  useEffect(() => {
    if (laid) clearEdges(list.current);
  }, [laid]);

  const onScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (height <= 0) return;
      listMoves();
      const page = Math.max(0, Math.round(e.nativeEvent.contentOffset.y / height));
      setIndex((was) => {
        if (was !== page) shutFaces();
        return page;
      });
    },
    [height],
  );
  useEffect(() => {
    if (!focused) shutFaces();
  }, [focused]);

  const key = front?.key;
  const standing = grid?.standing;
  useEffect(() => {
    if (!key || key === REST.key || !focused) return;
    lookedAt(from, key);
    standing?.(key);
  }, [from, key, standing, focused]);
  useEffect(() => {
    fetchAhead(pages.slice(index + 1, index + 1 + PICTURES_AHEAD).flatMap((page) => (page.type === 'post' ? feedImages(page.post).slice(0, 1).map((picture) => picture.url) : [])));
  }, [index, pages]);

  const ground = front ? groundOf(front, turned.has(front.key)) : null;
  const ink = ground === null ? colors.textPrimary : ground === 'pictures' ? PAGE_INK.light : inkOver(ground);
  const light = ground === null ? scheme === 'dark' : ink === PAGE_INK.light;

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]} onLayout={measure} testID="community-post">
      {focused ? <StatusBar style={light ? 'light' : 'dark'} animated /> : null}
      {size && height > 0 ? (
        <FlatList
          ref={list}
          testID="community-pages"
          data={pages}
          extraData={turned}
          scrollEnabled={!holding}
          keyExtractor={(page) => page.key}
          renderItem={({ item: page, index: i }) =>
            page.type === 'post' ? (
              <PostPage item={page.post} {...size} room={room} near={Math.abs(i - index) <= 1} front={i === index} byItself turned={turned.has(page.key)} onTurned={onTurned} onHold={setHolding} onComments={setTalk} />
            ) : (
              <RestPage why="seen" {...size} room={room} onLesson={null} />
            )
          }
          pagingEnabled
          initialScrollIndex={start}
          getItemLayout={(_, i) => ({ length: height, offset: height * i, index: i })}
          initialNumToRender={1}
          maxToRenderPerBatch={2}
          windowSize={5}
          {...BUILT_AFTER_TURN}
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsVerticalScrollIndicator={false}
          ListFooterComponent={more === 'loading' || more === 'failed' ? <PageFoot state={more} onRetry={() => grid?.loadMore(true)} /> : null}
        />
      ) : null}
      <PressAtOnce>
        <View style={[styles.head, { paddingTop: insets.top, flexDirection: dir.row }]} pointerEvents="box-none">
          <Pressable onPress={onExit} accessibilityRole="button" accessibilityLabel={t('common.back')} reach="open" testID="community-back" style={({ pressed }) => [styles.back, pressed && heldDim]}>
            <Icon name="chevron-left" size={26} weight="bold" color={ink} style={dir.flip} />
          </Pressable>
        </View>
      </PressAtOnce>
      <SheetSlot>{talk ? <PageComments item={talk} onChanged={(next) => grid?.replace(next)} onClose={() => setTalk(null)} /> : null}</SheetSlot>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  head: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: spacing.xs },
  back: { width: MIN_TOUCH_TARGET, height: HOME_HEADER, alignItems: 'center', justifyContent: 'center' },
});
