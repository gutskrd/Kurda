import { memo, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { AccessibilityInfo, BackHandler, Platform, StyleSheet, View, findNodeHandle, useWindowDimensions, type ViewProps } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { ReduceMotion, interpolate, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useNoteAway } from '../net/saysOffline';
import { useDirection } from '../reports/direction';
import { Icon, type IconName } from './Icon';
import { OverSheets } from './OverSheets';
import { usePageWidth } from './pageWidth';
import { Pressable } from './Pressable';
import { ARABIC, Text } from './Text';
import { useTheme } from './ThemeProvider';
import { fitted, fontScaleCap, radii, spacing, typography } from './tokens';
import { duration } from './motion';
import { readableOn } from './tileTones';
import { glide, settle } from './settle';
import { useSteady } from './useSteady';
import { finger } from './wheelFinger';
import { PLATE, SHADE, WheelPlate } from './WheelPlate';
import { MIDDLE, NOWHERE, PAST, RING, litBy, litPetal, nearestTurn, petalAngle, petalPath, petalUnder, tapsPast, towardsPast, wheelMiddle, wheelRadius, type Spot } from './wheelShape';
import { ringWords, type SetWords } from './wheelWords';

/**
 * The round menu under a finger that holds something down: one round plate of glass with a ring of petals on it, each
 * chosen by sliding onto it and lifting, or by a tap once the finger is up. A single light goes with the finger from
 * petal to petal. A petal may hold a ring of its own, which takes the first one's place on the same plate while the
 * finger rests on it. The middle is the way back, and out.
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
  /** What it does in full: over the wheel while the finger is on it, and to a screen reader. */
  says: string;
  icon?: IconName;
  /** A picture of its own in the icon's place, at the size and in the ink it is given. */
  picture?: (size: number, ink: string) => ReactNode;
  /** Its light is red: it cannot be taken back in a tap, or it tells on somebody. Until then its words are as the others', since red cannot be read over every photo. */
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
  /**
   * Only for the first petal, which points up: what is done at once when the finger goes straight on past the rim,
   * where `picture` stands waiting for it, to be tapped too. Without one the petal's own name stands there.
   */
  past?: { picture?: (size: number) => ReactNode; onPress: (from: Spot) => void };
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
/** Whether a round menu is up or has only just gone, or the finger that held it has, so a tap that comes now is the end of a hold. */
export function wheelUp(): boolean {
  return shown !== null || finger.down.get() || Date.now() - Math.max(gone, finger.liftedAt.get()) < AFTER_MS;
}

/** Forgets the last wheel, for tests, where the next one starts sooner than a finger could. */
export function resetWheel(): void {
  shown = null;
  gone = -Infinity;
  finger.liftedAt.set(0);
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
const GOES_MS = 160;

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

/** How far the finger goes before it chooses anything, how long it rests on a petal before that opens, and how still that is. */
const ARM = 12;
const REST_MS = 300;
const REST_SLOP = 9;
/** A finger's tap is told to the wheel and, within this long, to the petal's own button too. */
const SAME_TAP_MS = 400;

/** Kept free at the screen's edges, so that a plate springing past its size stays whole, and over the wheel for the name of what the finger is on. */
const EDGE = spacing.ms;
const NAME = 52;

/** The plate grows out of the finger from this size. What lies on it follows, one after another, each from its own. */
const SEED = 0.4;
const STEP_MS = 14;
const SMALL = 0.7;
const FOLD_MS = 110;
/** The light comes up on a petal in this long. */
const FILL_MS = 90;
/** What the finger is on stands out by this much, and by more as it is chosen. */
const RAISED = 0.09;
const HIT = 0.14;
const HIT_MS = 260;
/** What waits past the rim comes this long after the plate, and hops once this far. */
const HOP_MS = 130;
const HOP = 7;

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
  const { colors, scheme } = useTheme();
  const calm = useReducedMotion();
  useNoteAway();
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
  /** Which way the light points and how much of it is there. */
  const turn = useSharedValue(0);
  const shines = useSharedValue(0);
  /** Whether the finger has been away from the middle, which it opens on: only then is the middle a way out. */
  const away = useSharedValue(false);
  const still = useSharedValue({ x: 0, y: 0 });
  /** Whether the finger has been on the plate since it came down, and how far it has gone from there towards what is past the rim. */
  const within = useSharedValue(false);
  const pull = useSharedValue(0);
  const place = useSharedValue({ seq: -1, count: 0, x: 0, y: 0, r: 1, rtl: false, past: false, waits: false });
  const { seq } = page;
  const count = ring.length;
  const past = ring[0]?.past;
  const beyond = past !== undefined;
  const waits = past?.picture !== undefined;
  useLayoutEffect(() => {
    const next = { seq, count, x: middle.x + origin.x, y: middle.y + origin.y, r: radius, rtl, past: beyond, waits };
    scheduleOnUI(() => {
      // A new ring under a finger that is still down has chosen nothing until it moves again.
      if (place.get().seq !== next.seq && next.seq > 0) {
        finger.fromX.set(finger.x.get());
        finger.fromY.set(finger.y.get());
        finger.armed.set(false);
        lit.set(NOWHERE);
        shines.set(0);
        away.set(true);
      }
      place.set(next);
    });
  }, [seq, count, middle.x, middle.y, origin.x, origin.y, radius, rtl, beyond, waits, place, lit, shines, away]);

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
      haptic('hold');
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
    hit.set(withTiming(1, { duration: HIT_MS }));
    const angle = petalAngle(i, count, rtl);
    const out = ((RING.foot + RING.outer) / 2) * radius;
    item.onPress?.({ x: middle.x + origin.x + out * Math.sin(angle), y: middle.y + origin.y - out * Math.cos(angle) });
    onClose();
  });
  const fingered = useRef(0);
  /** The finger went straight on past the rim. */
  const cross = useSteady((on: number) => {
    unrest();
    if (on !== seq || done.current || leaving || !past) return;
    fingered.current = Date.now();
    done.current = true;
    haptic('tap');
    past.onPress({ x: middle.x + origin.x, y: middle.y + origin.y - radius - PAST.out });
    onClose();
  });
  const lift = useSteady((on: number, i: number) => {
    fingered.current = Date.now();
    choose(on, i);
  });

  useAnimatedReaction(
    () => ({ x: finger.x.get(), y: finger.y.get(), down: finger.down.get() }),
    (now, before) => {
      const { seq: on, count: n, x, y, r, rtl: mirrored, past: more, waits: there } = place.get();
      if (n === 0) return;
      if (!now.down) {
        const was = lit.get();
        const onPlate = within.get();
        if (onPlate) within.set(false);
        // What is chosen stays lit while it is done.
        if (before?.down && there && finger.armed.get() && !onPlate && tapsPast(now.x - x, now.y - y, r)) scheduleOnRN(cross, on);
        else if (before?.down && finger.armed.get() && was !== NOWHERE) scheduleOnRN(lift, on, was);
        else if (before?.down) lit.set(NOWHERE);
        return;
      }
      if (!finger.armed.get()) {
        if (Math.hypot(now.x - finger.fromX.get(), now.y - finger.fromY.get()) < ARM) return;
        finger.armed.set(true);
      }
      const far = Math.hypot(now.x - x, now.y - y);
      if (far < r && !within.get()) within.set(true);
      const was = lit.get();
      const under = petalUnder(now.x - x, now.y - y, n, r, mirrored, was);
      const is = under === MIDDLE && !away.get() ? NOWHERE : under;
      const goes = more && is === 0 && within.get() ? towardsPast(far, r) : 0;
      if (goes !== pull.get()) pull.set(goes);
      if (goes === 1) {
        // It chooses nothing more until it has been lifted.
        place.set({ ...place.get(), count: 0 });
        finger.armed.set(false);
        lit.set(is);
        scheduleOnRN(cross, on);
        return;
      }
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
  const size = useSharedValue(calm ? 1 : SEED);
  useEffect(() => {
    // What was chosen is seen to give before the plate goes back into the finger.
    const late = leaving && done.current ? LEAVE_MS - GOES_MS : 0;
    up.set(withDelay(late, withTiming(leaving ? 0 : 1, { duration: leaving ? GOES_MS : duration.quick, reduceMotion: ReduceMotion.Never }), ReduceMotion.Never));
    if (!calm) size.set(leaving ? withDelay(late, glide(SEED, GOES_MS)) : settle(1, 0, 'release'));
  }, [leaving, calm, up, size]);
  const { shade } = PLATE[scheme];
  const dim = useAnimatedStyle(() => ({ opacity: up.get() * shade }));
  const comes = useAnimatedStyle(() => ({ opacity: up.get() }));
  const grows = useAnimatedStyle(() => ({ transform: [{ scale: size.get() }] }));
  // The buttons are pressed by a screen reader or a keyboard; a finger has already chosen, perhaps in the ring before this one.
  const press = useSteady((i: number) => {
    if (Date.now() - fingered.current > SAME_TAP_MS) choose(seq, i);
  });
  // The middle stays where it is as the rings change, so on a slow phone its button can hear a tap only after that tap has gone back a ring.
  const landed = useRef<number | null>(null);
  const pressMiddle = (): void => {
    const on = landed.current ?? seq;
    landed.current = null;
    if (on === seq) press(MIDDLE);
  };
  // What stands past the rim says what the first petal does better than its name would, in the same place.
  const name = past?.picture && (named === 0 || named === NOWHERE) ? undefined : named >= 0 ? ring[named]?.says : named === MIDDLE ? t(inside === null ? 'common.close' : 'common.back') : (opened?.says);
  // The name stands over the wheel, clear of the hand, as wide as the nearer edge lets it.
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
        <Animated.View pointerEvents="box-none" style={[styles.plate, { left: middle.x - radius, top: middle.y - radius, width: 2 * radius, height: 2 * radius }, grows]}>
          <WheelPlate radius={radius} scheme={scheme} leaving={leaving} />
          <Animated.View pointerEvents="box-none" style={[StyleSheet.absoluteFill, comes]}>
            <Light key={`light-${seq}`} items={ring} radius={radius} rtl={rtl} calm={calm} lit={lit} turn={turn} shines={shines} hit={hit} />
            {page.old ? <Ring key={page.old.seq} items={page.old.items} radius={radius} rtl={rtl} calm={calm} lit={null} turn={turn} shines={shines} hit={hit} leaving /> : null}
            <Ring key={seq} items={ring} radius={radius} rtl={rtl} calm={calm} lit={lit} turn={turn} shines={shines} hit={hit} leaving={false} firstRef={first} onPress={press} />
            <Hub radius={radius} rtl={rtl} inner={inside !== null} lit={lit} onPressIn={() => (landed.current = seq)} onPress={pressMiddle} />
            {past?.picture ? <Past picture={past.picture} radius={radius} calm={calm} lit={lit} pull={pull} /> : null}
          </Animated.View>
        </Animated.View>
        {name ? (
          <Animated.View pointerEvents="none" style={[styles.name, { left: middle.x - nameRoom / 2, top: middle.y - radius - NAME, width: nameRoom, height: NAME - spacing.ms }, comes]}>
            <View style={[styles.namePlate, { backgroundColor: colors.surfaceRaised }]}>
              <Text maxFontSizeMultiplier={fontScaleCap.fixedBox} numberOfLines={1} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[styles.nameText, { color: colors.textPrimary }]} testID="wheel-name">
                {name}
              </Text>
            </View>
          </Animated.View>
        ) : null}
      </View>
    </GestureDetector>
  );
}

/** The light under the finger: one petal's shape that turns to whichever is lit, in red where that cannot be taken back. */
function Light({ items, radius, rtl, calm, lit, turn, shines, hit }: Pick<PetalProps, 'radius' | 'rtl' | 'calm' | 'turn' | 'shines' | 'hit'> & { items: readonly WheelItem[]; lit: SharedValue<number> }): React.JSX.Element {
  const { colors } = useTheme();
  const count = items.length;
  const shape = useMemo(() => petalPath(litPetal(count, radius)), [count, radius]);
  const warns = useSharedValue(0);
  const danger = useMemo(() => items.map((item) => item.danger === true), [items]);
  useAnimatedReaction(
    () => lit.get(),
    (is, was) => {
      if (is === was) return;
      if (is < 0) {
        shines.set(glide(0, FILL_MS));
        return;
      }
      const to = nearestTurn(turn.get(), petalAngle(is, count, rtl));
      const red = danger[is] ? 1 : 0;
      // From nowhere it comes up where it is wanted; from a neighbour it goes over.
      const goes = !calm && was !== null && was >= 0;
      turn.set(goes ? settle(to, 0, 'chrome') : to);
      warns.set(goes ? glide(red, FILL_MS) : red);
      shines.set(glide(1, FILL_MS));
    },
  );
  const stands = useAnimatedStyle(() => ({
    opacity: shines.get(),
    transform: [{ rotate: `${turn.get()}rad` }, { scale: 0.94 + 0.06 * shines.get() + (calm ? 0 : interpolate(hit.get(), [0, 0.4, 1], [0, 0.035, 0])) }],
  }));
  const red = useAnimatedStyle(() => ({ opacity: warns.get() }));
  const size = 2 * radius;
  const petal = (fill: string): React.JSX.Element => (
    <Svg width={size} height={size} viewBox={`${-radius} ${-radius} ${size} ${size}`}>
      <Path d={shape} fill={fill} />
    </Svg>
  );
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, stands]} testID="wheel-light">
      {petal(colors.accent)}
      {danger.includes(true) ? <Animated.View style={[StyleSheet.absoluteFill, red]}>{petal(colors.danger)}</Animated.View> : null}
    </Animated.View>
  );
}

/** One ring of petals, coming up on the plate one after another and going together. */
const Ring = memo(function Ring({
  items,
  leaving,
  firstRef,
  onPress,
  ...shape
}: Omit<PetalProps, 'item' | 'words' | 'i' | 'count' | 'onPress'> & {
  items: readonly WheelItem[];
  firstRef?: React.Ref<View>;
  onPress?: (i: number) => void;
}): React.JSX.Element {
  const words = useRingWords(items, shape.radius, shape.rtl);
  return (
    <View pointerEvents={leaving ? 'none' : 'box-none'} aria-hidden={leaving} style={StyleSheet.absoluteFill}>
      {items.map((item, i) => (
        <PetalView key={item.key} {...shape} ref={i === 0 ? firstRef : undefined} item={item} words={words[i]!} i={i} count={items.length} leaving={leaving} onPress={onPress} />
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
  /** Which way the light points, and how much of it is there. */
  turn: SharedValue<number>;
  shines: SharedValue<number>;
  /** How far a chosen petal is through giving under the finger. */
  hit: SharedValue<number>;
  leaving: boolean;
  onPress?: (i: number) => void;
}

function PetalView({ ref, item, words, i, count, radius, rtl, calm, lit, turn, shines, hit, leaving, onPress }: PetalProps & { ref?: React.Ref<View> }): React.JSX.Element {
  const { colors } = useTheme();
  const seen = useSharedValue(0);
  const size = useSharedValue(calm ? 1 : SMALL);
  const light = useSharedValue(0);
  useEffect(() => {
    if (leaving) {
      seen.set(withTiming(0, { duration: FOLD_MS, reduceMotion: ReduceMotion.Never }));
      if (!calm) size.set(glide(SMALL, FOLD_MS));
      return;
    }
    const wait = calm ? 0 : i * STEP_MS;
    seen.set(withDelay(wait, withTiming(1, { duration: duration.quick, reduceMotion: ReduceMotion.Never }), ReduceMotion.Never));
    if (!calm) size.set(withDelay(wait, settle(1, 0, 'release')));
  }, [leaving, calm, i, seen, size]);
  useAnimatedReaction(
    () => lit !== null && lit.get() === i,
    (on, was) => {
      if (on !== (was ?? false)) light.set(glide(on ? 1 : 0, FILL_MS));
    },
  );
  const moves = useAnimatedStyle(() => {
    const k = light.get();
    const raised = calm ? 0 : k * (RAISED + interpolate(hit.get(), [0, 0.4, 1], [0, HIT, 0]));
    return { opacity: seen.get(), transform: [{ scale: size.get() * (1 + raised) }] };
  });
  // The words change their ink as the light itself comes over them.
  const angle = petalAngle(i, count, rtl);
  const goes = lit === null;
  const under = useDerivedValue(() => (goes ? 0 : shines.get() * litBy(turn.get(), angle, count)));
  const paper = useAnimatedStyle(() => ({ opacity: 1 - under.get() }));
  const print = useAnimatedStyle(() => ({ opacity: under.get() }));

  const { picture, waiting } = item;
  const role = item.checked === undefined ? 'button' : 'radio';
  return (
    <Animated.View pointerEvents="box-none" style={[styles.content, { left: radius + words.x - words.width / 2, top: radius + words.y - words.height / 2, width: words.width, height: words.height }, moves]}>
      <Pressable
        ref={ref}
        onPress={onPress ? () => onPress(i) : undefined}
        haptic={false}
        reach="none"
        accessibilityRole={role}
        accessibilityState={item.checked === undefined ? { disabled: waiting } : { checked: item.checked }}
        aria-checked={item.checked}
        accessibilityLabel={item.says}
        style={styles.whole}
        testID={`wheel-${item.key}`}
      >
        {waiting ? (
          <View style={[styles.waiting, { width: words.picture, height: words.picture, borderRadius: words.picture / 2, backgroundColor: colors.textPrimary }]} />
        ) : (
          <>
            {/* A picture is there in both inks, and stays whole while one goes into the other. */}
            <Animated.View pointerEvents="none" style={[styles.both, picture ? null : paper]}>
              <Said item={item} words={words} ink={colors.textPrimary} />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.over, print]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              <Said item={item} words={words} ink={item.danger ? readableOn(colors.textOnPrimary, colors.danger) : colors.textOnAccent} />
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
function Hub({ radius, rtl, inner, lit, onPressIn, onPress }: { radius: number; rtl: boolean; inner: boolean; lit: SharedValue<number>; onPressIn: () => void; onPress: () => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const disc = 2 * radius * RING.hub;
  const mark = Math.round(disc * 0.42);
  const icon: IconName = !inner ? 'close' : rtl ? 'chevron-right' : 'chevron-left';
  const light = useSharedValue(0);
  useAnimatedReaction(
    () => lit.get() === MIDDLE,
    (on, was) => {
      if (on !== (was ?? false)) light.set(glide(on ? 1 : 0, FILL_MS));
    },
  );
  const over = useAnimatedStyle(() => ({ opacity: light.get() }));
  const round = { width: disc, height: disc, borderRadius: disc / 2 };
  return (
    <Pressable
      onPressIn={onPressIn}
      onPress={onPress}
      haptic={false}
      reach="none"
      accessibilityRole="button"
      accessibilityLabel={t(inner ? 'common.back' : 'common.close')}
      style={[styles.hub, styles.disc, round, { left: radius - disc / 2, top: radius - disc / 2, backgroundColor: colors.controlTrack }]}
      testID="wheel-middle"
    >
      <Icon name={icon} size={mark} color={colors.textPrimary} weight="bold" />
      <Animated.View style={[styles.over, styles.disc, round, { backgroundColor: colors.primary }, over]}>
        <Icon name={icon} size={mark} color={colors.textOnPrimary} weight="bold" />
      </Animated.View>
    </Pressable>
  );
}

/** What waits past the rim over the first petal. It comes to meet the finger, and steps aside while that is on another petal. */
function Past({ picture, radius, calm, lit, pull }: { picture: (size: number) => ReactNode; radius: number; calm: boolean; lit: SharedValue<number>; pull: SharedValue<number> }): React.JSX.Element {
  const { colors } = useTheme();
  const comes = useSharedValue(calm ? 1 : 0);
  const hop = useSharedValue(0);
  useEffect(() => {
    if (calm) return;
    comes.set(withDelay(HOP_MS, settle(1, 0, 'release')));
    // Once, to show which way it lies.
    hop.set(withDelay(3 * HOP_MS, withSequence(glide(1, HOP_MS), settle(0, 0, 'release'))));
  }, [calm, comes, hop]);
  // The name of anything else takes its place.
  const seen = useDerivedValue(() => withTiming(lit.get() === NOWHERE || lit.get() === 0 ? 1 : 0, { duration: FILL_MS, reduceMotion: ReduceMotion.Never }));
  const moves = useAnimatedStyle(() => {
    const near = calm ? 0 : pull.get();
    return { opacity: Math.min(seen.get(), comes.get()), transform: [{ translateY: -HOP * Math.max(hop.get(), near) }, { scale: comes.get() * (0.8 + 0.2 * seen.get()) * (1 + 0.3 * near) }] };
  });
  return (
    <Animated.View pointerEvents="none" {...decorative()} style={[styles.past, styles.disc, { left: radius - PAST.size / 2, backgroundColor: colors.surfaceRaised }, moves]} testID="wheel-past">
      {picture(PAST.size - 2 * spacing.sm)}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  plate: { position: 'absolute' },
  content: { position: 'absolute' },
  whole: { flex: 1, alignItems: 'center' },
  both: { alignItems: 'center' },
  over: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  words: { fontWeight: typography.weights.semibold, textAlign: 'center' },
  waiting: { opacity: 0.12 },
  hub: { position: 'absolute' },
  disc: { alignItems: 'center', justifyContent: 'center' },
  past: { position: 'absolute', top: -PAST.out - PAST.size / 2, width: PAST.size, height: PAST.size, borderRadius: PAST.size / 2 },
  name: { position: 'absolute', alignItems: 'center', justifyContent: 'flex-end' },
  namePlate: { borderRadius: radii.pill, paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, maxWidth: '100%' },
  nameText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
