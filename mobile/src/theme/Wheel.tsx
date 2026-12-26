import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Platform, StyleSheet, View, findNodeHandle, useWindowDimensions, type ViewProps } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { ReduceMotion, interpolate, useAnimatedProps, useAnimatedReaction, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from './Icon';
import { OverSheets } from './OverSheets';
import { usePageWidth } from './pageWidth';
import { DARK, LIGHT } from './palette';
import { Pressable } from './Pressable';
import { ARABIC, Text } from './Text';
import { fitted, fontScaleCap, radii, spacing, typography } from './tokens';
import { duration } from './motion';
import { glide, settle } from './settle';
import { useSteady } from './useSteady';
import { finger } from './wheelFinger';
import { MIDDLE, NOWHERE, RING, halfOf, petalAngle, petalBox, petalPath, petalUnder, wheelMiddle, wheelRadius, type Spot } from './wheelShape';
import { ringWords, type SetWords } from './wheelWords';

/**
 * The round menu under a finger that holds something down: petals spring out of a small round middle, and each is chosen
 * by sliding onto it and lifting, or by a tap once the finger is up. A petal may hold a ring of its own, which takes the
 * first one's place while the finger rests on it. The middle is the way back, and out.
 *
 * `Wheel` is written where it belongs and draws nothing there: the one `WheelHost` at the root shows it over everything,
 * so the screen that holds the finger goes on following it (theme/wheelFinger.ts). The menu is one way to things that
 * all have a plainer one, so a hand that cannot hold still loses nothing.
 */

/** One petal. */
export interface WheelItem {
  key: string;
  /** Its words in the petal, one to three; none where its picture says it all. */
  label?: string;
  /** What it does in full: under the wheel while the finger is on it, and to a screen reader. */
  says: string;
  icon?: IconName;
  /** A picture of its own in the icon's place, at the size and in the ink it is given. */
  picture?: (size: number, ink: string) => ReactNode;
  /** In red: it cannot be taken back in a tap, or it tells on somebody. */
  danger?: boolean;
  /** One of several of which one is chosen, and whether it is. */
  checked?: boolean;
  /** Its content is on the way; it cannot be chosen yet. */
  waiting?: boolean;
  /** The ring it opens in this one's place. */
  ring?: readonly WheelItem[];
  /** The finger has come to it: time to fetch what its ring holds. */
  onNear?: () => void;
  /** Chosen; told where on the screen its petal was. The wheel is on its way out by then. */
  onPress?: (from: Spot) => void;
}

export interface WheelProps {
  /** Where the finger is, in the window's points. */
  at: Spot;
  items: readonly WheelItem[];
  /** What the menu is for, to a screen reader. */
  label: string;
  onClose: () => void;
}

/** The wheel now asked for, by the place in the app that asked. */
let shown: { id: string; props: WheelProps } | null = null;
let gone = -Infinity;
const watchers = new Set<() => void>();
function show(next: typeof shown): void {
  if (shown && !next) gone = Date.now();
  shown = next;
  for (const tell of [...watchers]) tell();
}
const watch = (tell: () => void): (() => void) => {
  watchers.add(tell);
  return () => void watchers.delete(tell);
};
const asked = (): typeof shown => shown;

/** Just after the wheel, the finger that chose from it may still be told of as a tap on what it had held. */
const AFTER_MS = 400;
/** Whether a round menu is up or has only just gone, so a tap that comes now is the end of a hold. */
export function wheelUp(): boolean {
  return shown !== null || Date.now() - gone < AFTER_MS;
}

/** Forgets the last wheel, for tests, where the next one starts sooner than a finger could. */
export function resetWheel(): void {
  shown = null;
  gone = -Infinity;
}

export function Wheel(props: WheelProps): null {
  const id = useId();
  useLayoutEffect(() => show({ id, props }));
  useLayoutEffect(
    () => () => {
      if (shown?.id === id) show(null);
    },
    [id],
  );
  return null;
}

/** What the wheel is drawn over, unheard by a screen reader while it is up. */
export function BehindWheel({ covered, ...rest }: ViewProps & { covered: boolean }): React.JSX.Element {
  const hidden = useSyncExternalStore(watch, () => shown !== null, () => false) || covered;
  return <View {...rest} aria-hidden={hidden} />;
}

/** How long the wheel takes to go: the chosen petal is seen to give first. */
const LEAVE_MS = 280;

export function WheelHost(): React.JSX.Element | null {
  const now = useSyncExternalStore(watch, asked, asked);
  const [last, setLast] = useState(now);
  if (now && now !== last) setLast(now);
  const leaving = !now && last !== null;
  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLast(null), LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);
  const drawn = now ?? last;
  if (!drawn) return null;
  return (
    <OverSheets modal>
      <Round key={drawn.id} {...drawn.props} leaving={leaving} />
    </OverSheets>
  );
}

/** Dark ink petals with cream light, the same over a light page, a dark one and a photo. */
const INK = '#2B3438';
const CREAM = '#E8E1DC';
const ON_INK = '#EEF1F2';
const ON_CREAM = '#1B2428';
/** The page behind is put well back, whatever is on it. */
const SHADE = '#0A1216';
const DIM = 0.64;

/** How far the finger goes before it chooses anything, how long it rests on a petal before that opens, and how still that is. */
const ARM = 12;
const REST_MS = 300;
const REST_SLOP = 9;
/** A finger's tap is told to the wheel and, within this long, to the petal's own button too. */
const SAME_TAP_MS = 400;

/** Kept free at the screen's edges, so that petals springing past their size stay whole, and under the wheel for the name of what the finger is on. */
const EDGE = spacing.lg;
const NAME = 52;

/** A ring's petals follow one another out, each from this size, and fold in together. */
const STEP_MS = 34;
const SMALL = 0.4;
const FOLD_MS = 150;
/** The light at a petal's foot fills it in this long. */
const FILL_MS = 110;
/** A chosen petal is squashed and springs back while its neighbours make way. */
const HIT_MS = 320;

interface Page {
  id: string;
  seq: number;
  items: readonly WheelItem[];
  /** The ring folding in as this one springs out. */
  old: { seq: number; items: readonly WheelItem[] } | null;
}

function Round({ at, items, label, onClose, leaving }: WheelProps & { leaving: boolean }): React.JSX.Element {
  const { t } = useI18n();
  const { rtl } = useDirection();
  const calm = useReducedMotion();
  const insets = useSafeAreaInsets();
  const width = usePageWidth();
  const { height } = useWindowDimensions();
  const layer = useRef<View>(null);
  const first = useRef<View>(null);
  /** Where this layer starts in the window: beside the app's column on a tablet. */
  const [origin, setOrigin] = useState<Spot>({ x: 0, y: 0 });
  const radius = wheelRadius({ width, height: height - insets.top - insets.bottom }, NAME);
  const middle = wheelMiddle({ x: at.x - origin.x, y: at.y - origin.y }, radius, { width, height, top: insets.top, bottom: insets.bottom }, EDGE, NAME);

  /** The petal whose own ring is open. */
  const [inside, setInside] = useState<string | null>(null);
  const opened = inside === null ? undefined : items.find((item) => item.key === inside);
  const ring = opened?.ring ?? items;
  const id = opened?.ring ? `${opened.key}${opened.ring.some((item) => item.waiting) ? '?' : ''}` : '';
  const [page, setPage] = useState<Page>({ id, seq: 0, items: ring, old: null });
  if (page.id !== id) setPage({ id, seq: page.seq + 1, items: ring, old: { seq: page.seq, items: page.items } });
  else if (page.items !== ring) setPage({ ...page, items: ring });

  const lit = useSharedValue(NOWHERE);
  /** Whether the finger has been away from the middle, which it opens on: only then is the middle a way out. */
  const away = useSharedValue(false);
  const still = useSharedValue({ x: 0, y: 0 });
  const place = useSharedValue({ seq: -1, count: 0, x: 0, y: 0, r: 1, rtl: false });
  const { seq } = page;
  const count = ring.length;
  useLayoutEffect(() => {
    const next = { seq, count, x: middle.x + origin.x, y: middle.y + origin.y, r: radius, rtl };
    scheduleOnUI(() => {
      // A new ring under a finger that is still down has chosen nothing until it moves again.
      if (place.get().seq !== next.seq && next.seq > 0) {
        finger.fromX.set(finger.x.get());
        finger.fromY.set(finger.y.get());
        finger.armed.set(false);
        lit.set(NOWHERE);
        away.set(true);
      }
      place.set(next);
    });
  }, [seq, count, middle.x, middle.y, origin.x, origin.y, radius, rtl, place, lit, away]);

  const [named, setNamed] = useState(NOWHERE);
  const [namedOn, setNamedOn] = useState(seq);
  if (namedOn !== seq) {
    setNamedOn(seq);
    setNamed(NOWHERE);
  }
  const resting = useRef<ReturnType<typeof setTimeout> | null>(null);
  const done = useRef(false);
  const unrest = useCallback(() => {
    if (resting.current) clearTimeout(resting.current);
    resting.current = null;
  }, []);
  useEffect(() => unrest, [unrest]);

  const open = (item: WheelItem): void => {
    unrest();
    item.onNear?.();
    setInside(item.key);
  };
  const back = (): void => {
    unrest();
    if (inside === null) onClose();
    else setInside(null);
  };
  /** The finger has come to rest on a petal with a ring, or on the way back. */
  const rest = useSteady((on: number, i: number) => {
    unrest();
    const item = ring[i];
    if (on !== seq || leaving || !(item?.ring || (i === MIDDLE && inside !== null))) return;
    resting.current = setTimeout(() => {
      haptic('tap');
      if (item) open(item);
      else back();
    }, REST_MS);
  });
  const enter = useSteady((on: number, i: number) => {
    if (on !== seq || leaving) return;
    setNamed(i);
    if (i !== NOWHERE) haptic('select');
    ring[i]?.onNear?.();
    rest(on, i);
  });
  const chosen = useSharedValue(NOWHERE);
  const hit = useSharedValue(0);
  const choose = useSteady((on: number, i: number) => {
    unrest();
    if (on !== seq || done.current || leaving) return;
    if (i === MIDDLE) {
      haptic('tap');
      return back();
    }
    const item = ring[i];
    if (!item || item.waiting) {
      lit.set(NOWHERE);
      return;
    }
    haptic('tap');
    if (item.ring) return open(item);
    done.current = true;
    chosen.set(i);
    hit.set(withTiming(1, { duration: HIT_MS }));
    const angle = petalAngle(i, count, rtl);
    const out = ((RING.nub + 1) / 2) * radius;
    item.onPress?.({ x: middle.x + origin.x + out * Math.sin(angle), y: middle.y + origin.y - out * Math.cos(angle) });
    onClose();
  });
  const fingered = useRef(0);
  const lift = useSteady((on: number, i: number) => {
    fingered.current = Date.now();
    choose(on, i);
  });

  useAnimatedReaction(
    () => ({ x: finger.x.get(), y: finger.y.get(), down: finger.down.get() }),
    (now, before) => {
      const { seq: on, count: n, x, y, r, rtl: mirrored } = place.get();
      if (n === 0) return;
      if (!now.down) {
        const was = lit.get();
        // What is chosen stays lit while it is done.
        if (before?.down && finger.armed.get() && was !== NOWHERE) scheduleOnRN(lift, on, was);
        else if (before?.down) lit.set(NOWHERE);
        return;
      }
      if (!finger.armed.get()) {
        if (Math.hypot(now.x - finger.fromX.get(), now.y - finger.fromY.get()) < ARM) return;
        finger.armed.set(true);
      }
      const was = lit.get();
      const under = petalUnder(now.x - x, now.y - y, n, r, mirrored, was);
      const is = under === MIDDLE && !away.get() ? NOWHERE : under;
      if (is !== was) {
        lit.set(is);
        if (is >= 0) away.set(true);
        still.set({ x: now.x, y: now.y });
        scheduleOnRN(enter, on, is);
      } else if (is !== NOWHERE && Math.hypot(now.x - still.get().x, now.y - still.get().y) > REST_SLOP) {
        still.set({ x: now.x, y: now.y });
        scheduleOnRN(rest, on, is);
      }
    },
  );

  // Once the holding finger is up, any other chooses the same way, and one beside the wheel puts it away.
  const leave = useSteady(() => {
    if (leaving) return;
    unrest();
    onClose();
  });
  const touch = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(0)
        .maxPointers(1)
        .onBegin((e) => {
          finger.x.set(e.absoluteX);
          finger.y.set(e.absoluteY);
          finger.fromX.set(e.absoluteX);
          finger.fromY.set(e.absoluteY);
          finger.armed.set(true);
          away.set(true);
          finger.down.set(true);
        })
        .onUpdate((e) => {
          finger.x.set(e.absoluteX);
          finger.y.set(e.absoluteY);
        })
        .onFinalize((e) => {
          const { x, y, r } = place.get();
          const beside = r * RING.reach;
          if (Math.hypot(finger.fromX.get() - x, finger.fromY.get() - y) > beside && Math.hypot(e.absoluteX - x, e.absoluteY - y) > beside) scheduleOnRN(leave);
          finger.down.set(false);
        }),
    [leave, away, place],
  );

  const backward = useSteady(back);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const heard = BackHandler.addEventListener('hardwareBackPress', () => {
      backward();
      return true;
    });
    return () => heard.remove();
  }, [backward]);
  // Each ring is read from its first petal.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const timer = setTimeout(() => {
      const handle = first.current ? findNodeHandle(first.current) : null;
      if (handle) AccessibilityInfo.setAccessibilityFocus(handle);
    }, duration.base);
    return () => clearTimeout(timer);
  }, [seq]);
  // The ring that folded in is taken away once it has.
  const { old } = page;
  useEffect(() => {
    if (!old) return;
    const timer = setTimeout(() => setPage((now) => (now.old === old ? { ...now, old: null } : now)), FOLD_MS + 50);
    return () => clearTimeout(timer);
  }, [old]);

  const up = useSharedValue(0);
  useEffect(() => {
    up.set(withTiming(leaving ? 0 : 1, { duration: leaving ? LEAVE_MS - 80 : duration.base, reduceMotion: ReduceMotion.Never }));
  }, [leaving, up]);
  const dim = useAnimatedStyle(() => ({ opacity: up.get() * DIM }));
  const comes = useAnimatedStyle(() => ({ opacity: up.get() }));
  // The buttons are pressed by a screen reader or a keyboard; a finger has already chosen, perhaps in the ring before this one.
  const press = useSteady((i: number) => {
    if (Date.now() - fingered.current > SAME_TAP_MS) choose(seq, i);
  });
  const name = named >= 0 ? ring[named]?.says : named === MIDDLE ? t(inside === null ? 'common.close' : 'common.back') : (opened?.says);
  // The name stands in the middle under the wheel, as wide as the nearer edge lets it.
  const nameRoom = 2 * Math.min(middle.x, width - middle.x) - 2 * spacing.md;

  return (
    <GestureDetector gesture={touch}>
      <View
        ref={layer}
        style={StyleSheet.absoluteFill}
        onLayout={() => layer.current?.measureInWindow((x, y) => setOrigin((was) => (x === was.x && y === was.y ? was : { x: x || 0, y: y || 0 })))}
        accessibilityViewIsModal
        aria-modal
        role="menu"
        accessibilityLabel={opened ? opened.says : label}
        onAccessibilityEscape={back}
        pointerEvents={leaving ? 'none' : 'auto'}
        testID="wheel"
      >
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: SHADE }, dim]} />
        {page.old ? <Ring key={page.old.seq} items={page.old.items} middle={middle} radius={radius} rtl={rtl} calm={calm} lit={null} chosen={chosen} hit={hit} leaving /> : null}
        <Ring key={seq} items={ring} middle={middle} radius={radius} rtl={rtl} calm={calm} lit={lit} chosen={chosen} hit={hit} leaving={leaving} later={seq > 0} firstRef={first} onPress={press} />
        <Hub middle={middle} radius={radius} rtl={rtl} inner={inside !== null} lit={lit} up={up} onPress={() => press(MIDDLE)} />
        {name ? (
          <Animated.View pointerEvents="none" style={[styles.name, { left: middle.x - nameRoom / 2, top: middle.y + radius + spacing.sm, width: nameRoom }, comes]}>
            <View style={styles.namePlate}>
              <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.nameText} testID="wheel-name">
                {name}
              </Text>
            </View>
          </Animated.View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

/** One ring of petals, springing out as it comes and folding in as it goes. */
const Ring = memo(function Ring({
  items,
  middle,
  leaving,
  later = false,
  firstRef,
  onPress,
  ...shape
}: Omit<PetalProps, 'item' | 'words' | 'i' | 'count' | 'wait' | 'onPress'> & {
  items: readonly WheelItem[];
  middle: Spot;
  /** It takes another ring's place, which folds in first. */
  later?: boolean;
  firstRef?: React.Ref<View>;
  onPress?: (i: number) => void;
}): React.JSX.Element {
  const { radius } = shape;
  const words = useRingWords(items, radius, shape.rtl);
  return (
    <View pointerEvents={leaving ? 'none' : 'box-none'} aria-hidden={leaving} style={[styles.ring, { left: middle.x - radius, top: middle.y - radius, width: 2 * radius, height: 2 * radius }]}>
      {items.map((item, i) => (
        <PetalView key={item.key} {...shape} ref={i === 0 ? firstRef : undefined} item={item} words={words[i]!} i={i} count={items.length} wait={(later ? FOLD_MS / 2 : 0) + i * STEP_MS} leaving={leaving} onPress={onPress} />
      ))}
    </View>
  );
});

interface PetalProps {
  item: WheelItem;
  words: SetWords;
  i: number;
  count: number;
  radius: number;
  rtl: boolean;
  calm: boolean;
  /** The petal under the finger; null on a ring that is going. */
  lit: SharedValue<number> | null;
  chosen: SharedValue<number>;
  /** How far a chosen petal is through being squashed. */
  hit: SharedValue<number>;
  /** How long after its ring it springs out. */
  wait: number;
  leaving: boolean;
  onPress?: (i: number) => void;
}

const LivePath = Animated.createAnimatedComponent(Path);

function PetalView({ ref, item, words, i, count, radius, rtl, calm, lit, chosen, hit, wait, leaving, onPress }: PetalProps & { ref?: React.Ref<View> }): React.JSX.Element {
  const angle = petalAngle(i, count, rtl);
  const half = halfOf(count);
  const from = radius * RING.inner;
  const gap = radius * RING.gap;
  const box = useMemo(() => petalBox(angle, half, from, radius), [angle, half, from, radius]);
  const whole = useMemo(() => petalPath({ angle, half, from, to: radius, gap, inner: radius * RING.corner.inner, outer: radius * RING.corner.outer }), [angle, half, from, radius, gap]);

  const size = useSharedValue(calm ? 1 : SMALL);
  const seen = useSharedValue(0);
  const light = useSharedValue(0);
  const dip = useSharedValue(1);
  useEffect(() => {
    if (leaving) {
      const chose = chosen.get() === i;
      const go = { duration: chose ? LEAVE_MS - 140 : FOLD_MS, reduceMotion: ReduceMotion.Never };
      seen.set(chose ? withDelay(120, withTiming(0, go), ReduceMotion.Never) : withTiming(0, go));
      if (!calm && !chose) size.set(glide(SMALL, FOLD_MS));
      return;
    }
    seen.set(withDelay(calm ? 0 : wait, withTiming(1, { duration: calm ? duration.quick : 90, reduceMotion: ReduceMotion.Never }), ReduceMotion.Never));
    if (!calm) size.set(withDelay(wait, settle(1, 0, 'petal')));
  }, [leaving, calm, wait, i, chosen, seen, size]);

  useAnimatedReaction(
    () => (lit !== null && lit.get() === i) || (lit !== null && chosen.get() === i),
    (on, was) => {
      if (on === (was ?? false)) return;
      light.set(glide(on ? 1 : 0, FILL_MS));
      if (on) dip.set(withSequence(glide(0.965, 60), settle(1, 0, 'bouncy')));
    },
  );

  const moves = useAnimatedStyle(() => {
    const [k, turn] = [hit.get(), chosen.get()];
    const mine = turn === i;
    const beside = turn >= 0 && count > 2 && lit !== null ? (i === (turn + 1) % count ? 1 : i === (turn - 1 + count) % count ? -1 : 0) : 0;
    const nudge = beside * (rtl ? -1 : 1) * interpolate(k, [0, 0.35, 1], [0, 0.065, 0]);
    const across = mine ? interpolate(k, [0, 0.25, 0.6, 1], [1, 1.12, 0.95, 1]) : 1;
    const along = mine ? interpolate(k, [0, 0.25, 0.6, 1], [1, 0.92, 1.03, 1]) : 1;
    const s = size.get() * dip.get();
    return { opacity: seen.get(), transform: [{ rotate: `${angle + nudge}rad` }, { scaleX: s * across }, { scaleY: s * along }, { rotate: `${-angle}rad` }] };
  });
  const fill = useAnimatedProps(() => {
    const k = light.get();
    const nub = radius * RING.nub;
    const corner = radius * (RING.corner.nub + (RING.corner.outer - RING.corner.nub) * k);
    return { d: petalPath({ angle, half, from, to: nub + (radius - nub) * k, gap, inner: radius * RING.corner.inner, outer: corner }) };
  });
  const paper = useAnimatedStyle(() => ({ opacity: 1 - light.get() }));
  const print = useAnimatedStyle(() => ({ opacity: light.get() }));

  const { picture, waiting } = item;
  const role = item.checked === undefined ? 'button' : 'radio';
  return (
    <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, moves]}>
      <Svg pointerEvents="none" style={[styles.shape, { left: radius + box.x, top: radius + box.y }]} width={box.width} height={box.height} viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}>
        <Path d={whole} fill={INK} stroke={ON_INK} strokeOpacity={0.09} />
        <LivePath animatedProps={fill} fill={CREAM} />
      </Svg>
      <Pressable
        ref={ref}
        onPress={onPress ? () => onPress(i) : undefined}
        haptic={false}
        reach="none"
        accessibilityRole={role}
        accessibilityState={item.checked === undefined ? { disabled: waiting } : { checked: item.checked }}
        aria-checked={item.checked}
        accessibilityLabel={item.says}
        style={[styles.content, { left: radius + words.x - words.width / 2, top: radius + words.y - words.height / 2, width: words.width, height: words.height }]}
        testID={`wheel-${item.key}`}
      >
        {waiting ? (
          <View style={[styles.waiting, { width: words.picture, height: words.picture, borderRadius: words.picture / 2 }]} />
        ) : (
          <>
            {/* A picture is there in both inks, and stays whole while one goes into the other. */}
            <Animated.View pointerEvents="none" style={[styles.both, picture ? null : paper]}>
              <Said item={item} words={words} ink={item.danger ? DARK.danger : ON_INK} />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.over, print]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Said item={item} words={words} ink={item.danger ? LIGHT.danger : ON_CREAM} />
            </Animated.View>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

/** A petal's icon and words, in one ink. */
function Said({ item, words, ink }: { item: WheelItem; words: SetWords; ink: string }): React.JSX.Element {
  return (
    <>
      {item.picture ? item.picture(words.picture, ink) : item.icon ? <Icon name={item.icon} size={words.picture} color={ink} /> : null}
      {words.lines.length > 0 ? (
        <Text
          numberOfLines={words.lines.length}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={fontScaleCap.fixedBox}
          style={[styles.words, { color: ink, fontSize: fitted(typography.sizes.text, words.fit), lineHeight: words.line, marginTop: words.space, width: words.width }]}
        >
          {words.lines.join('\n')}
        </Text>
      ) : null}
    </>
  );
}

/** How a ring's words come out on this phone: theme/Text sets Arabic script larger, and the reader's own size counts up to the box's cap. */
function useRingWords(items: readonly WheelItem[], radius: number, rtl: boolean): SetWords[] {
  const { fontScale } = useWindowDimensions();
  return useMemo(() => {
    const cap = fontScaleCap.fixedBox;
    const petals = items.map(({ label = '', picture, ring }) => {
      const grown = /[\u0600-\u06FF]/.test(label) ? ARABIC.size * Math.min(Math.max(1, cap / ARABIC.size), fontScale) : Math.min(cap, fontScale);
      return { label, face: picture !== undefined, opens: ring !== undefined, grown };
    });
    return ringWords(petals, radius, rtl, typography.sizes.text);
  }, [items, radius, rtl, fontScale]);
}

/** The round middle: out of the menu, or back from a second ring. */
function Hub({ middle, radius, rtl, inner, lit, up, onPress }: { middle: Spot; radius: number; rtl: boolean; inner: boolean; lit: SharedValue<number>; up: SharedValue<number>; onPress: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const reach = radius * RING.inner;
  const disc = 2 * radius * RING.hub;
  const mark = Math.round(disc * 0.5);
  const icon: IconName = !inner ? 'close' : rtl ? 'chevron-right' : 'chevron-left';
  const light = useSharedValue(0);
  useAnimatedReaction(
    () => lit.get() === MIDDLE,
    (on, was) => {
      if (on !== (was ?? false)) light.set(glide(on ? 1 : 0, FILL_MS));
    },
  );
  const comes = useAnimatedStyle(() => ({ opacity: up.get(), transform: [{ scale: 0.6 + 0.4 * up.get() }] }));
  const over = useAnimatedStyle(() => ({ opacity: light.get() }));
  const round = { width: disc, height: disc, borderRadius: disc / 2 };
  return (
    <Animated.View pointerEvents="box-none" style={[styles.hub, { left: middle.x - reach, top: middle.y - reach, width: 2 * reach, height: 2 * reach }, comes]}>
      <Pressable onPress={onPress} haptic={false} reach="none" accessibilityRole="button" accessibilityLabel={t(inner ? 'common.back' : 'common.close')} style={styles.hubReach} testID="wheel-middle">
        <View style={[styles.disc, round, { backgroundColor: INK }]}>
          <Icon name={icon} size={mark} color={ON_INK} weight="bold" />
          <Animated.View style={[styles.over, styles.disc, round, { backgroundColor: CREAM }, over]}>
            <Icon name={icon} size={mark} color={ON_CREAM} weight="bold" />
          </Animated.View>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  ring: { position: 'absolute' },
  shape: { position: 'absolute' },
  content: { position: 'absolute', alignItems: 'center' },
  both: { alignItems: 'center' },
  over: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  words: { fontWeight: typography.weights.semibold, textAlign: 'center' },
  waiting: { backgroundColor: ON_INK, opacity: 0.16 },
  hub: { position: 'absolute' },
  hubReach: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  disc: { alignItems: 'center', justifyContent: 'center' },
  name: { position: 'absolute', alignItems: 'center' },
  // Of the petals' own ink, so it reads over whatever the page has there.
  namePlate: { backgroundColor: INK, borderRadius: radii.pill, paddingHorizontal: spacing.ms, paddingVertical: spacing.xs, maxWidth: '100%' },
  nameText: { color: ON_INK, fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
