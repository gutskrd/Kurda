import { createContext, useCallback, useContext, useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  StyleSheet,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView, type LegacyPanGesture as PanGesture } from 'react-native-gesture-handler';
import Animated, { Extrapolation, cancelAnimation, interpolate, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { initialWindowMetrics, useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { Pressable, ReachReset } from './Pressable';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { SHEET_MAX_WIDTH } from '../reports/sheet';
import { ScrollView } from './Scroll';
import { DRAG_SLOP, duration } from './motion';
import { glide, land, letGo, settle, untilCaught } from './settle';
import { SheetHeader, type BottomSheetProps } from './SheetHeader';
import { InSheet, useSheetFoot, useSlot } from './SheetSlot';
import { SHEET_MAX, detentHeights, dragOffset, leaveMs, restingOffsets, settleSheet, type SheetLimits } from './sheetMotion';
import { useTheme } from './ThemeProvider';
import { layout, radii, spacing } from './tokens';
import { useSteady } from './useSteady';
import { heldDim } from './MotionParts';
import { KEYBOARD_ROOM } from './keyboard';

export type { SheetDetent } from './sheetMotion';

/**
 * What a scroll view inside a sheet and the sheet share: the content's scroll offset, so the sheet knows when a drag is
 * its own, and whether the sheet is being dragged, so the content holds still.
 */
interface SheetScroll {
  /** Registers a scroll view; returns its unregister. */
  attach: () => () => void;
  onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => void;
  scrollEnabled: boolean;
  /** The sheet's own drag. The content's scroll goes on beside it, and the sheet says whose a finger is. */
  drag: PanGesture;
}

const SheetScrollContext = createContext<SheetScroll | null>(null);

/**
 * The grabber's box is 17 points tall with its top at the sheet's edge, which clips anything above, so it reaches
 * down only, 8 into the header, where the ‹ and ✕ are drawn later and win where they meet.
 */
const GRABBER_SLOP = { top: 0, bottom: 8, left: 0, right: 0 };
/**
 * How far above the sheet's top edge a tap on the dimmed page is ignored: a finger aiming for the grabber or header
 * and landing high is not asking to close the sheet and lose its content.
 */
const SCRIM_GUARD = 12;

/** A sheet's limits as a drag needs them: also how far down it is gone, and whether all of it fits, so nothing in it scrolls. */
interface Limits extends SheetLimits {
  gone: number;
  fits: boolean;
}

/** How long the sheet takes to rise into place: the interface spring's time. */
const RISE_MS = 300;

/**
 * A ScrollView for content that may outgrow its sheet. The sheet reads its scroll offset: a downward drag with the
 * content at its top moves the sheet, any other drag scrolls the content, as in a system sheet. It does not bounce
 * at the top, since the sheet gives there. Outside a sheet it is a plain ScrollView.
 */
export function SheetScrollView({ onScroll, scrollEnabled = true, contentContainerStyle, ref, ...props }: ScrollViewProps & { ref?: Ref<ScrollView> }): React.JSX.Element {
  const sheet = useContext(SheetScrollContext);
  const foot = useSheetFoot();
  const attach = sheet?.attach;
  useEffect(() => attach?.(), [attach]);
  const [atTop, setAtTop] = useState(true);
  const drag = sheet?.drag;
  const beside = useMemo(() => (drag ? Gesture.Native().simultaneousWithExternalGesture(drag) : null), [drag]);
  const view = (
    <ScrollView
      ref={ref}
      scrollEventThrottle={16}
      {...props}
      contentContainerStyle={[contentContainerStyle, foot > 0 && { paddingBottom: foot }]}
      bounces={sheet ? props.bounces !== false && !atTop : props.bounces}
      scrollEnabled={scrollEnabled && (sheet?.scrollEnabled ?? true)}
      onScroll={(e) => {
        sheet?.onScroll(e);
        const top = e.nativeEvent.contentOffset.y <= 0;
        if (top !== atTop) setAtTop(top);
        onScroll?.(e);
      }}
    />
  );
  return beside ? <GestureDetector gesture={beside}>{view}</GestureDetector> : view;
}

/**
 * The one sheet shape in the app, rising from the bottom edge; an iPhone shows the system's own instead
 * (BottomSheet.ios.tsx). The whole sheet is a handle: it follows the finger
 * one to one from anywhere, with a rubber band past its top, unless the drag starts in content scrolled away from
 * its top (`SheetScrollView`), which scrolls instead. On release it goes if the projected flick passes half of what
 * shows, else settles at its nearest height carrying the finger's speed. A tap on the dimmed page, the ✕ (shown
 * with or without a title) or the system back gesture also closes it.
 *
 * It opens on the interface spring within 300 ms and leaves in the standard exit time, sooner after a fast flick
 * (`leaveMs`), reporting closed as soon as it has left so the page behind takes taps at once. Closed by its caller
 * (`visible` false), it leaves the same way.
 *
 * By default it fits its content up to nine tenths of the screen. With `detents` it rests at those heights
 * (`medium`, `large`, or screen fractions), opening at the shortest; flicks move between them, the grabber cycles
 * them, and each change gets a light haptic, with content laid out in what shows. It stays clear of the home
 * indicator, moves above the keyboard while typing, and is never wider than a tablet sheet. Under Reduce Motion it
 * fades instead of springing, and a release lands at once.
 */
export function BottomSheet(props: BottomSheetProps): React.JSX.Element | null {
  const slot = useSlot();
  const wanted = props.visible && slot.wanted;
  // A page holds its sheets closed, most of them never opened: a sheet gets its springs and its drag as it first opens.
  const [met, setMet] = useState(wanted);
  if (wanted && !met) setMet(true);
  const unwanted = !slot.wanted && !met;
  useEffect(() => {
    if (unwanted) slot.gone();
  }, [slot, unwanted]);
  return met ? <Sheet {...props} /> : null;
}

function Sheet({
  visible: asked,
  onClose,
  title,
  titleLanguage,
  icon,
  titleEnd,
  onBack,
  plain = false,
  dismissible = true,
  detents,
  toEdge = false,
  children,
  contentStyle,
  testID,
}: BottomSheetProps): React.JSX.Element {
  const slot = useSlot();
  const visible = asked && slot.wanted;
  const { colors } = useTheme();
  const { t } = useI18n();
  const pageInsets = useSafeAreaInsets();
  // The phone's own, since a sheet covers it whole: a tab's page counts the tab bar in, which the sheet lies over.
  const insets = initialWindowMetrics?.insets ?? pageInsets;
  const reduce = useReducedMotion();
  const { height: screen } = useWindowDimensions();
  const cap = Math.round(screen * SHEET_MAX);
  const foot = insets.bottom + spacing.md;
  // Cheap to work out each render, and no hook below depends on the arrays themselves.
  const heights = detentHeights(detents, screen);
  const stops = restingOffsets(heights);
  const lowest = stops[stops.length - 1]!;
  const tallest = heights[heights.length - 1];

  const y = useSharedValue(0);
  const [measured, setMeasured] = useState(0);
  const height = tallest ?? measured;
  const gone = (height || screen) + insets.bottom;
  // How much of the sheet is below the screen's edge at rest, so content is laid out in what shows.
  const [hidden, setHidden] = useState(lowest);
  const [dragging, setDragging] = useState(false);
  const closing = useRef(false);

  /** What a drag goes by on the phone's own thread: the sheet's limits, where it rests, and whether it is on its way out. */
  const limits = useSharedValue<Limits>({ stops, height: height || screen, dismissible, gone, fits: true });
  const rest = useSharedValue(lowest);
  const leaving = useSharedValue(false);
  useLayoutEffect(() => {
    limits.set({ stops, height: height || screen, dismissible, gone, fits: tallest !== undefined || measured < cap - 1 });
  });

  /*
   * Springs up from below to its shortest height each time it opens, clamped so it never rides past its resting place.
   * Under Reduce Motion it is there at once.
   */
  // While it rises, a tap on the dimmed page is the tail of the press that opened it (a quick second tap, or the click a
  // browser sends after a touch), not a wish to close it again.
  const risingSince = useRef(0);
  useEffect(() => {
    if (!visible) return;
    closing.current = false;
    leaving.set(false);
    rest.set(lowest);
    setHidden(lowest);
    if (reduce) {
      y.set(lowest);
      return;
    }
    risingSince.current = Date.now();
    y.set(screen);
    y.set(land(lowest, 0, 'chrome'));
  }, [visible, reduce, screen, lowest, y, rest, leaving]);

  const closed = useSteady(onClose);
  /** Out below the screen from `from`, sooner after a fast flick, and closed once it has left. */
  const leave = useCallback(
    (from: number, velocity: number) => {
      'worklet';
      const { gone: to } = limits.get();
      leaving.set(true);
      // A timed move rather than a spring, so it is over as it leaves the screen, not most of a second later (`leaveMs`).
      y.set(
        glide(to, leaveMs(to - from, velocity, duration.base, duration.quick), (finished) => {
          'worklet';
          if (finished) scheduleOnRN(closed);
        }),
      );
    },
    [y, limits, leaving, closed],
  );

  /** Closes, unless it is closing already or may not yet. */
  const dismiss = (): void => {
    if (closing.current || !dismissible) return;
    closing.current = true;
    if (reduce) onClose();
    else leave(hidden, 0);
  };

  // Closed by its caller (an action picked, a sheet done with), it slides out as the ✕ would before the Modal goes,
  // rather than fading in place; closed from inside, it has slid out already.
  const [up, setUp] = useState(visible);
  // Only a change of `visible` starts the slide; a rotation or a new inset while it slides does not restart it.
  const slideOut = useEffectEvent(() => {
    if (!up) return;
    if (closing.current || reduce) return setUp(false);
    closing.current = true;
    leaving.set(true);
    y.set(
      glide(gone, leaveMs(gone - hidden, 0, duration.base, duration.quick), (finished) => {
        'worklet';
        if (finished) scheduleOnRN(setUp, false);
      }),
    );
  });
  useEffect(() => {
    if (visible) setUp(true);
    else slideOut();
  }, [visible]);
  useEffect(() => {
    if (!slot.wanted && !up) slot.gone();
  }, [slot, up]);

  /** At another height: felt, and growing, the content gets the room at once; shrinking, once it is down. */
  const changes = useSteady((offset: number) => {
    haptic('tap');
    setHidden((now) => Math.min(now, offset));
  });
  /** Rests at `offset` after a release at `velocity`. */
  const restAt = useCallback(
    (offset: number, velocity: number) => {
      'worklet';
      if (offset !== rest.get()) scheduleOnRN(changes, offset);
      rest.set(offset);
      y.set(
        settle(offset, velocity, 'release', (finished) => {
          'worklet';
          if (finished) scheduleOnRN(setHidden, offset);
        }),
      );
    },
    [y, rest, changes],
  );

  // The content's scroll, as a SheetScrollView reports it, and how tall the grabber and header are, always the sheet's to drag.
  const scrolled = useSharedValue(0);
  const scrollers = useSharedValue(0);
  const handle = useSharedValue(0);
  const attach = useCallback(() => {
    scrollers.set((n) => n + 1);
    scrolled.set(0);
    return () => scrollers.set((n) => n - 1);
  }, [scrollers, scrolled]);
  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => scrolled.set(e.nativeEvent.contentOffset.y), [scrolled]);

  /** Where a finger landed: on the handle, on content at its top, or on content that is scrolled away or may scroll unseen. */
  const caught = useSharedValue<'handle' | 'top' | 'content'>('handle');
  const mine = useSharedValue(false);
  const from = useSharedValue(0);
  const movedAt = useSharedValue(0);
  const drag = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-DRAG_SLOP, DRAG_SLOP])
        .failOffsetX([-DRAG_SLOP, DRAG_SLOP])
        .onBegin((e) => {
          const scrolls = scrollers.get() > 0;
          // Without a scroll view reporting its offset, the sheet may only take the drag while nothing can scroll, which is while it fits.
          if (e.y <= handle.get() || (!scrolls && limits.get().fits)) caught.set('handle');
          else caught.set(scrolls && scrolled.get() <= 0 ? 'top' : 'content');
        })
        .onStart((e) => {
          // Content at its top takes a drag up, unless the sheet has further to go up itself.
          const up = e.translationY < 0 && rest.get() <= Math.min(...limits.get().stops);
          const takes = !leaving.get() && (caught.get() === 'handle' || (caught.get() === 'top' && !up));
          mine.set(takes);
          if (!takes) return;
          // From where the finger caught it, even in mid-flight.
          cancelAnimation(y);
          from.set(y.get() - untilCaught(e.translationY, DRAG_SLOP));
          scheduleOnRN(setDragging, true);
        })
        .onUpdate((e) => {
          if (!mine.get()) return;
          y.set(dragOffset(from.get(), e.translationY, limits.get()));
          movedAt.set(Date.now());
        })
        .onEnd((e) => {
          if (!mine.get()) return;
          mine.set(false);
          scheduleOnRN(setDragging, false);
          const velocity = letGo(e.velocityY, movedAt.get());
          const to = settleSheet(y.get(), velocity, limits.get());
          if (to === 'close') leave(y.get(), velocity);
          else restAt(to, velocity);
        }),
    [y, rest, leaving, limits, scrolled, scrollers, handle, caught, mine, from, movedAt, leave, restAt],
  );
  const bridge = useMemo<SheetScroll>(() => ({ attach, onScroll, scrollEnabled: !dragging, drag }), [attach, onScroll, dragging, drag]);

  // The backdrop dims less as the sheet is pulled down towards closing.
  const shown = (height || screen) - lowest;
  const dim = useAnimatedStyle(() => ({ opacity: interpolate(y.get(), [lowest, lowest + Math.max(1, shown)], [1, 0], Extrapolation.CLAMP) }));
  const stands = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const growing = hidden > 0;
  const cycle = () => {
    const at = stops.indexOf(hidden);
    restAt(at > 0 ? stops[at - 1]! : lowest, 0);
  };

  // The sheet's layout position, in the same frame the scrim starts from (both fill from the top left).
  const laidOut = useRef<{ x: number; y: number; width: number } | null>(null);
  /*
   * A tap on the dimmed page closes the sheet, unless it lands in the `SCRIM_GUARD` band just above the sheet's
   * resting top edge (its laid-out top, lowered by any part kept below the screen), across the sheet's width. A tap
   * beside a narrower tablet sheet still closes it, as does one with no known position (screen reader, keyboard).
   */
  const onScrim = (e: GestureResponderEvent): void => {
    if (Date.now() - risingSince.current < RISE_MS) return;
    const { pageX, pageY } = e.nativeEvent;
    const box = laidOut.current;
    const placed = box !== null && typeof pageX === 'number' && typeof pageY === 'number';
    if (placed && pageX >= box.x && pageX <= box.x + box.width && pageY >= box.y + hidden - SCRIM_GUARD) return;
    dismiss();
  };

  return (
    <Modal visible={up} transparent animationType="fade" onRequestClose={dismiss} statusBarTranslucent>
      {/* A window of its own, so what a finger drags in it needs a gesture root of its own. */}
      <GestureHandlerRootView style={styles.root}>
        {/* The sheet is not beside its opener's controls, so their reach group caps nothing here. */}
        <ReachReset>
          <KeyboardAvoidingView style={styles.fill} behavior={KEYBOARD_ROOM}>
            <Animated.View style={[styles.scrim, { backgroundColor: colors.scrim }, dim]}>
              {/* Beside the header's ✕ it would be a second "Close" to a screen reader, so only a sheet without one says it. */}
              <Pressable
                style={styles.fill}
                onPress={onScrim}
                testID="sheet-scrim"
                {...(plain ? { accessibilityRole: 'button', accessibilityLabel: t('social.close') } : decorative())}
              />
            </Animated.View>
            <GestureDetector gesture={drag}>
              <Animated.View
                testID={testID}
                // On its way out it takes no more presses.
                pointerEvents={visible ? 'auto' : 'none'}
                accessibilityViewIsModal
                onAccessibilityEscape={dismiss}
                onLayout={(e) => {
                  const { x, y, width, height } = e.nativeEvent.layout;
                  laidOut.current = { x, y, width };
                  setMeasured(height);
                }}
                style={[
                  styles.sheet,
                  {
                    // The floating chrome's neutral grey, as the website's sheets.
                    backgroundColor: colors.panel,
                    ...(tallest !== undefined ? { height: tallest } : { maxHeight: cap }),
                    paddingBottom: hidden + (toEdge ? 0 : foot),
                  },
                  stands,
                ]}
              >
                <View pointerEvents="none" style={[styles.rim, { borderTopColor: colors.glassRim }]} />
                {/* The handle: the sheet can always be dragged from the grabber and header. */}
                <View onLayout={(e) => handle.set(e.nativeEvent.layout.height)}>
                  {stops.length > 1 ? (
                    // With detents, the grabber is a control: a tap moves to the next one.
                    <Pressable
                      onPress={cycle}
                      style={({ pressed }) => [styles.grabberBox, pressed && heldDim]}
                      hitSlop={GRABBER_SLOP}
                      accessibilityRole="button"
                      accessibilityLabel={t(growing ? 'sheet.expand' : 'sheet.collapse')}
                      testID={testID ? `${testID}-grabber` : undefined}
                    >
                      <View style={[styles.grabber, { backgroundColor: colors.separator }]} />
                    </Pressable>
                  ) : (
                    <View style={styles.grabberBox}>
                      <View style={[styles.grabber, { backgroundColor: colors.separator }]} />
                    </View>
                  )}
                  {plain ? null : (
                    <SheetHeader
                      title={title}
                      titleLanguage={titleLanguage}
                      icon={icon}
                      titleEnd={titleEnd}
                      onBack={onBack}
                      dismissible={dismissible}
                      onDismiss={dismiss}
                    />
                  )}
                </View>
                <SheetScrollContext.Provider value={bridge}>
                  <View style={[styles.content, contentStyle]}>
                    <InSheet foot={toEdge ? foot : 0}>{children}</InSheet>
                  </View>
                </SheetScrollContext.Provider>
              </Animated.View>
            </GestureDetector>
          </KeyboardAvoidingView>
        </ReachReset>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  fill: { flex: 1, justifyContent: 'flex-end' },
  scrim: StyleSheet.absoluteFill,
  sheet: {
    // Centred on a tablet too, rather than a band across the screen.
    width: '100%',
    maxWidth: SHEET_MAX_WIDTH,
    alignSelf: 'center',
    // And shorter than its content when the keyboard leaves less room; its ScrollView absorbs the difference.
    flexShrink: 1,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    overflow: 'hidden',
  },
  // The line of light along the top. A layer of its own: Android draws the colour of a rounded surface that has a border
  // almost a dot smaller on every side, and the page showed through along the screen's edge.
  rim: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2 * radii.xl,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  // A fingertip of room round the grabber, so it can be caught.
  grabberBox: { alignItems: 'center', paddingTop: spacing.sm, paddingBottom: spacing.xs },
  grabber: { width: 36, height: 5, borderRadius: radii.pill },
  // Shrinks under the 90% cap, so a ScrollView inside scrolls instead of being cut off.
  content: { flexShrink: 1, paddingHorizontal: layout.gutter, gap: spacing.sm },
});
