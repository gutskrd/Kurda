import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  FlatList,
  Image,
  PanResponder,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../theme/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressable, ReachReset } from '../theme/Pressable';
import { Icon } from '../theme/Icon';
import { MediaGlassButton } from '../theme/MediaGlass';
import { reachRoom } from '../a11y/a11y';
import { radii, spacing, typography } from '../theme/tokens';
import { Modal } from '../theme/Modal';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { PictureStickerLayer, aspectOf } from '../letters/StickerArt';
import { Avatar } from '../profile/Avatar';
import type { SlideImage } from './PostPictures';

/** Whose pictures are shown. */
export interface PictureOwner {
  name: string;
  photoUrl?: string | null;
}

/**
 * A post's pictures full screen on black: swiped page by page in the reading direction, pinched or double-tapped to
 * zoom (and dragged about while zoomed, when the pages hold still) with its stickers, with whose it is, the position
 * and the picture's description. Nothing is written on the picture itself.
 * Each new picture shown gives a light tick. Close, or the phone's back, returns to the post on the picture
 * last shown. A picture taken down, which only its author is sent, is a gap here as in the post.
 */
export function PictureViewer({
  images,
  start,
  by,
  onClose,
}: {
  images: readonly SlideImage[];
  start: number;
  by?: PictureOwner;
  /** With the picture shown last, for the slideshow to land on. */
  onClose: (at: number) => void;
}): React.JSX.Element {
  const { t, digits } = useI18n();
  const dir = useDirection();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const [index, setIndex] = useState(start);
  const [zoomed, setZoomed] = useState(false);
  const mirror = dir.row === 'row-reverse';
  const total = images.length;
  const image = images[index]!;

  const shownAt = useRef(start);
  // a light tick each time another picture becomes the one shown
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width <= 0) return;
    const at = Math.min(total - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.x / width)));
    if (at === shownAt.current) return;
    shownAt.current = at;
    haptic('select');
    setIndex(at);
  };

  // the pictures either side are fetched ahead
  useEffect(() => {
    for (const near of [images[index - 1], images[index + 1]]) {
      if (near?.url && near.state !== 'removed' && typeof Image.prefetch === 'function') void Image.prefetch(near.url).catch(() => undefined);
    }
  }, [images, index]);

  return (
    <Modal visible animationType={reduced ? 'none' : 'fade'} onRequestClose={() => onClose(index)} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <ReachReset>
        {/* Light at the top over the black, whatever the app's own scheme. */}
        <StatusBar style="light" />
        <View style={styles.backdrop} accessibilityViewIsModal>
          <FlatList
            data={images}
            horizontal
            pagingEnabled
            // each page is the whole screen, so nothing it holds reaches past it
            style={PAGE_ROOM.scroller}
            contentContainerStyle={PAGE_ROOM.content}
            inverted={mirror}
            scrollEnabled={!zoomed && total > 1}
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={start}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            keyExtractor={(item, i) => `${i}-${item.url ?? 'gone'}`}
            initialNumToRender={1}
            maxToRenderPerBatch={2}
            windowSize={3}
            onScroll={onScroll}
            scrollEventThrottle={32}
            renderItem={({ item, index: i }) => (
              <View style={{ width, height }}>
                {item.url && item.state !== 'removed' ? (
                  <Zoomable
                    uri={item.url}
                    stickers={item.stickers}
                    aspect={aspectOf(item)}
                    width={width}
                    height={height}
                    reduced={reduced}
                    label={item.alt?.trim() || t('composer.picture.label', { n: i + 1, total })}
                    onZoom={setZoomed}
                  />
                ) : (
                  <View style={styles.gone} accessible accessibilityRole="image" accessibilityLabel={t('picture.removedSlide')}>
                    <Icon name="block" size={36} color={ON_DARK_SOFT} />
                    <Text style={styles.goneText}>{t('picture.removedSlide')}</Text>
                  </View>
                )}
              </View>
            )}
          />

          <View style={[styles.top, { paddingTop: insets.top + spacing.sm, flexDirection: dir.row }]} pointerEvents="box-none">
            <MediaGlassButton icon="close" label={t('common.close')} onPress={() => onClose(index)} testID="picture-viewer-close" />
            {by ? (
              <View style={[styles.by, { flexDirection: dir.row }]} pointerEvents="none" testID="picture-viewer-by">
                <Avatar name={by.name} size={BY_FACE} photoUrl={by.photoUrl} />
                <Text style={[styles.byName, dir.free]} numberOfLines={1}>
                  {by.name}
                </Text>
              </View>
            ) : null}
            {total > 1 ? (
              <View style={styles.counter} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Text style={styles.counterText}>{digits(`${index + 1}/${total}`)}</Text>
              </View>
            ) : null}
          </View>

          {image.alt?.trim() ? (
            <View style={[styles.caption, { paddingBottom: insets.bottom + spacing.md }]} pointerEvents="none">
              <Text style={[styles.captionText, dir.text]} numberOfLines={4}>
                {image.alt.trim()}
              </Text>
            </View>
          ) : null}
        </View>
      </ReachReset>
    </Modal>
  );
}

const PAGE_ROOM = reachRoom(0);

/** The most a picture is enlarged, and how far a double tap takes it. */
const MAX_SCALE = 4;
const TAP_SCALE = 2.5;
/** Two taps closer together than this are a double tap. */
const DOUBLE_TAP_MS = 280;

const distance = (e: GestureResponderEvent): number => {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
};

/**
 * One picture, its stickers on it, that two fingers enlarge and one finger then moves about. Unzoomed, a single finger is left to the pages
 * behind it, so swiping still turns them; zoomed, it pans the picture, never past its edges. A double tap zooms in or
 * back out. Under Reduce Motion it jumps rather than springs.
 */
function Zoomable({
  uri,
  stickers,
  aspect,
  width,
  height,
  label,
  reduced,
  onZoom,
}: {
  uri: string;
  stickers?: SlideImage['stickers'];
  aspect: number | null;
  width: number;
  height: number;
  label: string;
  reduced: boolean;
  onZoom: (zoomed: boolean) => void;
}): React.JSX.Element {
  const scale = useRef(new Animated.Value(1)).current;
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const now = useRef({ scale: 1, x: 0, y: 0 });
  const gesture = useRef({ startDistance: 0, startScale: 1, startX: 0, startY: 0, moved: false });
  const lastTap = useRef(0);

  // The picture's size decides how far it may be moved.
  const clampPan = useCallback(
    (x: number, y: number, s: number) => {
      const maxX = ((s - 1) * width) / 2;
      const maxY = ((s - 1) * height) / 2;
      return { x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) };
    },
    [width, height],
  );

  const settle = useCallback(
    (s: number, x: number, y: number) => {
      const next = s < 1.05 ? { s: 1, x: 0, y: 0 } : { s, ...clampPan(x, y, s) };
      now.current = { scale: next.s, x: next.x, y: next.y };
      onZoom(next.s > 1);
      if (reduced) {
        scale.setValue(next.s);
        pan.setValue({ x: next.x, y: next.y });
        return;
      }
      Animated.parallel([
        Animated.spring(scale, { toValue: next.s, useNativeDriver: true, friction: 8 }),
        Animated.spring(pan, { toValue: { x: next.x, y: next.y }, useNativeDriver: true, friction: 8 }),
      ]).start();
    },
    [clampPan, onZoom, reduced, scale, pan],
  );

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (e) => e.nativeEvent.touches.length === 2,
        onMoveShouldSetPanResponder: (e, g) => e.nativeEvent.touches.length === 2 || (now.current.scale > 1 && Math.hypot(g.dx, g.dy) > 2),
        onPanResponderGrant: (e) => {
          gesture.current = { startDistance: distance(e), startScale: now.current.scale, startX: now.current.x, startY: now.current.y, moved: false };
        },
        onPanResponderMove: (e, g) => {
          const g0 = gesture.current;
          g0.moved = true;
          if (e.nativeEvent.touches.length === 2) {
            const d = distance(e);
            if (g0.startDistance === 0) g0.startDistance = d;
            const s = Math.max(1, Math.min(MAX_SCALE, (g0.startScale * d) / (g0.startDistance || d)));
            now.current.scale = s;
            scale.setValue(s);
          } else if (now.current.scale > 1) {
            const p = clampPan(g0.startX + g.dx, g0.startY + g.dy, now.current.scale);
            now.current.x = p.x;
            now.current.y = p.y;
            pan.setValue(p);
          }
        },
        onPanResponderRelease: () => settle(now.current.scale, now.current.x, now.current.y),
        onPanResponderTerminate: () => settle(now.current.scale, now.current.x, now.current.y),
        // a pinch keeps hold of the picture rather than giving it to the pages
        onPanResponderTerminationRequest: () => false,
      }),
    [clampPan, settle, scale, pan],
  );

  const tap = () => {
    const at = Date.now();
    if (at - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      if (now.current.scale > 1) settle(1, 0, 0);
      else settle(TAP_SCALE, 0, 0);
      haptic('select');
    } else {
      lastTap.current = at;
    }
  };

  return (
    <View style={styles.fill} {...responder.panHandlers}>
      {/* A tap here may be the first of a double tap, so only the zoom it makes is felt. */}
      <Pressable onPress={tap} haptic={false} style={styles.fill} accessibilityRole="image" accessibilityLabel={label}>
        <Animated.View style={[styles.fill, { transform: [{ translateX: pan.x }, { translateY: pan.y }, { scale }] }]}>
          <Image source={{ uri }} style={styles.fill} resizeMode="contain" accessibilityIgnoresInvertColors />
          <PictureStickerLayer stickers={stickers} uri={uri} aspect={aspect} fit="contain" box={{ width, height }} />
        </Animated.View>
      </Pressable>
    </View>
  );
}

// Over a black backdrop, whatever the theme.
/** The face beside the name, as tall as the button before it leaves room for. */
const BY_FACE = 36;
const ON_DARK = '#FFFFFF';
const ON_DARK_SOFT = 'rgba(255,255,255,0.72)';
const UNDER = 'rgba(0,0,0,0.55)';

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: '#000000' },
  fill: { width: '100%', height: '100%' },
  top: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.ms,
    paddingHorizontal: spacing.md,
  },
  by: { flex: 1, alignItems: 'center', gap: spacing.sm },
  byName: { flexShrink: 1, color: ON_DARK, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 0 } },
  counter: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radii.pill, backgroundColor: UNDER },
  counterText: { color: ON_DARK, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  caption: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.lg, paddingTop: spacing.md, backgroundColor: UNDER },
  captionText: { color: ON_DARK, fontSize: typography.sizes.text, lineHeight: 23 },
  gone: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.xl },
  goneText: { color: ON_DARK_SOFT, fontSize: typography.sizes.text, textAlign: 'center' },
});
