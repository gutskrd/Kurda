import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Extrapolation, cancelAnimation, interpolate, useAnimatedStyle, useSharedValue, withDecay, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { rubberBand, shouldDismiss } from '@kurda/shared';
import { Picture, fetchAhead } from '../theme/Picture';
import { FlatList } from '../theme/Scroll';
import { Text } from '../theme/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ReachReset } from '../theme/Pressable';
import { Icon } from '../theme/Icon';
import { MediaGlassButton } from '../theme/MediaGlass';
import { reachRoom } from '../a11y/a11y';
import { DRAG_SLOP, duration } from '../theme/motion';
import { leaveMs } from '../theme/sheetMotion';
import { glide, land, letGo, settle, untilCaught } from '../theme/settle';
import { radii, spacing, typography } from '../theme/tokens';
import { useSteady } from '../theme/useSteady';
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
 * Each new picture shown gives a light tick. Close, the phone's back or pulling the picture down returns to the post on
 * the picture last shown. A picture taken down, which only its author is sent, is a gap here as in the post.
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

  // How far the picture is pulled down on its way out: the black and what is written over it fade as it goes.
  const pull = useSharedValue(0);
  const close = useSteady(() => onClose(shownAt.current));
  const black = useAnimatedStyle(() => ({ opacity: interpolate(pull.get(), [0, height * 0.6], [1, 0.1], Extrapolation.CLAMP) }));
  const written = useAnimatedStyle(() => ({ opacity: interpolate(pull.get(), [0, height * 0.12], [1, 0], Extrapolation.CLAMP) }));

  // the pictures either side are fetched ahead
  useEffect(() => {
    fetchAhead([images[index - 1], images[index + 1]].map((near) => (near?.state === 'removed' ? null : near?.url)));
  }, [images, index]);

  return (
    <Modal visible transparent animationType={reduced ? 'none' : 'fade'} onRequestClose={() => onClose(index)} statusBarTranslucent supportedOrientations={['portrait', 'landscape']}>
      <ReachReset>
        {/* Light at the top over the black, whatever the app's own scheme. */}
        <StatusBar style="light" />
        <View style={styles.page} accessibilityViewIsModal onAccessibilityEscape={close}>
          <Animated.View style={[StyleSheet.absoluteFill, styles.black, black]} />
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
                    label={item.alt?.trim() || t('composer.picture.label', { n: i + 1, total })}
                    zoomed={zoomed}
                    onZoom={setZoomed}
                    pull={pull}
                    onAway={close}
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

          <Animated.View style={[styles.top, { paddingTop: insets.top + spacing.sm, flexDirection: dir.row }, written]} pointerEvents="box-none">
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
          </Animated.View>

          {image.alt?.trim() ? (
            <Animated.View style={[styles.caption, { paddingBottom: insets.bottom + spacing.md }, written]} pointerEvents="none">
              <Text style={[styles.captionText, dir.text]} numberOfLines={4}>
                {image.alt.trim()}
              </Text>
            </Animated.View>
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
/** Pinched back to about its own size, it is its own size. */
const NEARLY_WHOLE = 1.05;

/** A finger that has moved this far on an enlarged picture is moving it, not tapping it. */
const MOVE_SLOP = 6;

/** How far a picture `scale` times its size may be moved each way before its edge shows. */
function room(scale: number, side: number): number {
  'worklet';
  return (Math.max(1, scale) - 1) * (side / 2);
}
function within(at: number, limit: number): number {
  'worklet';
  return Math.max(-limit, Math.min(limit, at));
}
/** Past its edge it gives like rubber, less and less. */
function give(at: number, limit: number, side: number): number {
  'worklet';
  const edge = within(at, limit);
  return edge + rubberBand(at - edge, side);
}
/** Let go of: it glides on and stops at its edge, or comes back to the edge it was pulled past. */
function glideWithin(at: number, speed: number, limit: number): number {
  'worklet';
  const edge = within(at, limit);
  return edge === at ? withDecay({ velocity: speed, clamp: [-limit, limit] }) : land(edge, speed);
}

/**
 * One picture, its stickers on it. Two fingers enlarge it where they are and carry it with them, past its limits only
 * by the give a rubber band has; one finger then moves it about, and it glides on when let go of. A double tap zooms in
 * where it lands, or back out. Unzoomed, a finger sideways is left to the pages behind it, and one going down takes the
 * picture away.
 */
function Zoomable({
  uri,
  stickers,
  aspect,
  width,
  height,
  label,
  zoomed,
  onZoom,
  pull,
  onAway,
}: {
  uri: string;
  stickers?: SlideImage['stickers'];
  aspect: number | null;
  width: number;
  height: number;
  label: string;
  /** Whether the picture shown is enlarged, which decides what one finger does. */
  zoomed: boolean;
  onZoom: (zoomed: boolean) => void;
  pull: SharedValue<number>;
  onAway: () => void;
}): React.JSX.Element {
  const scale = useSharedValue(1);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  /** Where it stood when the finger or fingers took it. */
  const held = useSharedValue({ scale: 1, x: 0, y: 0, atX: 0, atY: 0 });
  const movedAt = useSharedValue(0);
  /** Whether it is this picture that is being pulled away, so the ones beside it stay. */
  const pulling = useSharedValue(false);
  const tick = useSteady(() => haptic('select'));

  const gesture = useMemo(() => {
    const rest = (to: number, toX: number, toY: number): void => {
      'worklet';
      const whole = to < NEARLY_WHOLE;
      const s = whole ? 1 : Math.min(MAX_SCALE, to);
      scale.set(settle(s, 0, 'arrive'));
      x.set(settle(within(whole ? 0 : toX, room(s, width)), 0, 'arrive'));
      y.set(settle(within(whole ? 0 : toY, room(s, height)), 0, 'arrive'));
      scheduleOnRN(onZoom, !whole);
    };

    const pinch = Gesture.Pinch()
      .onStart((e) => {
        cancelAnimation(x);
        cancelAnimation(y);
        held.set({ scale: scale.get(), x: x.get(), y: y.get(), atX: e.focalX - width / 2, atY: e.focalY - height / 2 });
        scheduleOnRN(onZoom, true);
      })
      .onUpdate((e) => {
        const from = held.get();
        const asked = from.scale * e.scale;
        const limit = Math.max(1, Math.min(MAX_SCALE, asked));
        const s = limit + rubberBand(asked - limit, 1);
        scale.set(s);
        // The point between the fingers stays between them.
        x.set(e.focalX - width / 2 - (from.atX - from.x) * (s / from.scale));
        y.set(e.focalY - height / 2 - (from.atY - from.y) * (s / from.scale));
      })
      .onEnd(() => rest(scale.get(), x.get(), y.get()));

    const move = Gesture.Pan()
      .enabled(zoomed)
      .maxPointers(1)
      .minDistance(MOVE_SLOP)
      .onStart((e) => {
        cancelAnimation(x);
        cancelAnimation(y);
        held.set({ scale: scale.get(), x: x.get(), y: y.get(), atX: untilCaught(e.translationX, MOVE_SLOP), atY: untilCaught(e.translationY, MOVE_SLOP) });
      })
      .onUpdate((e) => {
        const from = held.get();
        x.set(give(from.x + e.translationX - from.atX, room(scale.get(), width), width));
        y.set(give(from.y + e.translationY - from.atY, room(scale.get(), height), height));
        movedAt.set(Date.now());
      })
      .onEnd((e) => {
        const sideways = room(scale.get(), width);
        const upright = room(scale.get(), height);
        x.set(glideWithin(x.get(), letGo(e.velocityX, movedAt.get()), sideways));
        y.set(glideWithin(y.get(), letGo(e.velocityY, movedAt.get()), upright));
      });

    const away = Gesture.Pan()
      .enabled(!zoomed)
      .maxPointers(1)
      .activeOffsetY(DRAG_SLOP)
      .failOffsetY(-DRAG_SLOP)
      .failOffsetX([-DRAG_SLOP, DRAG_SLOP])
      .onStart((e) => {
        // From where the finger caught it, on its way back too.
        cancelAnimation(x);
        cancelAnimation(pull);
        pulling.set(true);
        held.set({ scale: 1, x: 0, y: 0, atX: untilCaught(e.translationX, DRAG_SLOP) - x.get(), atY: untilCaught(e.translationY, DRAG_SLOP) - pull.get() });
      })
      .onUpdate((e) => {
        x.set(e.translationX - held.get().atX);
        pull.set(Math.max(0, e.translationY - held.get().atY));
        movedAt.set(Date.now());
      })
      .onEnd((e, done) => {
        const speed = letGo(e.velocityY, movedAt.get());
        if (done && shouldDismiss(pull.get(), speed, height)) {
          pull.set(glide(height, leaveMs(height - pull.get(), speed, duration.base, duration.quick), (finished) => finished && scheduleOnRN(onAway)));
          return;
        }
        x.set(settle(0, letGo(e.velocityX, movedAt.get())));
        pull.set(land(0, speed, 'release', (finished) => finished && pulling.set(false)));
      });

    const twice = Gesture.Tap()
      .numberOfTaps(2)
      .onEnd((e, done) => {
        if (!done) return;
        const by = 1 - TAP_SCALE;
        if (scale.get() > 1) rest(1, 0, 0);
        else rest(TAP_SCALE, (e.x - width / 2) * by, (e.y - height / 2) * by);
        scheduleOnRN(tick);
      });

    return Gesture.Race(Gesture.Simultaneous(pinch, move), away, twice);
  }, [zoomed, width, height, scale, x, y, held, movedAt, pull, pulling, onZoom, onAway, tick]);

  const placed = useAnimatedStyle(() => {
    const down = pulling.get() ? pull.get() : 0;
    const smaller = interpolate(down, [0, height], [1, 0.7], Extrapolation.CLAMP);
    return { transform: [{ translateX: x.get() }, { translateY: y.get() + down }, { scale: scale.get() * smaller }] };
  });

  return (
    <GestureDetector gesture={gesture}>
      <View style={styles.fill} accessible accessibilityRole="image" accessibilityLabel={label}>
        <Animated.View style={[styles.fill, placed]}>
          <Picture uri={uri} fade style={styles.fill} fit="contain" />
          <PictureStickerLayer stickers={stickers} uri={uri} aspect={aspect} fit="contain" box={{ width, height }} />
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

// Over a black backdrop, whatever the theme.
/** The face beside the name, as tall as the button before it leaves room for. */
const BY_FACE = 36;
const ON_DARK = '#FFFFFF';
const ON_DARK_SOFT = 'rgba(255,255,255,0.72)';
const UNDER = 'rgba(0,0,0,0.55)';

const styles = StyleSheet.create({
  page: { flex: 1 },
  black: { backgroundColor: '#000000' },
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
