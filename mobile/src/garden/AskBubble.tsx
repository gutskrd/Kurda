/**
 * The bubble over Hevalo at his apple tree, or over an animal that asks for itself, with a picture of what would be liked:
 * nothing in it needs reading. What was handed over is ticked. It grows out of whoever asks and goes back once it has it all.
 */
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { HEVALO_HEAD, gardenCamera, visitorHead, wantPictureOf, type GardenAsk, type GardenLevel, type GardenVisitorKey } from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { radii } from '../theme/tokens';
import { GARDEN_PICTURE_FILES } from './pictureFiles';
import type { Point } from './arc';

/** One thing he asks for, its picture a little smaller, and the air round them all; at a feast three stand closer. */
const WANT = 44;
const WANT_OF_MANY = 34;
const ART = 0.86;
const PAD = 5;
const sizeOf = (wants: number): number => (wants > 2 ? WANT_OF_MANY : WANT);
/** The corner that points at him: a square stood on its tip, sunk so far that its side corners meet the round edge. */
const TAIL = 14;
const TAIL_HALF = TAIL / Math.SQRT2;
const TAIL_SUNK = 2;
const TAIL_OUT = TAIL_HALF - TAIL_SUNK;
/** How far the bubble keeps from the picture's sides, and its tip from his head. */
const EDGE = 8;
const OFF = 1;
const TICK = 18;
/** In with a little overshoot, and out again sooner. */
const IN_MS = 280;
const OUT_MS = 160;

/** How far its tip stands in from its left end: under the middle of a round one, and where a long one's straight edge begins, so it spreads over the tree and leaves the oven beside him to be seen. */
const tipIn = (wide: number, tall: number): number => Math.min(wide / 2, tall / 2 + TAIL_HALF);

/** What an animal standing on the hill is known by here. */
type Standing = { kind: GardenVisitorKey; u: number; v: number };
/** The head the bubble of an ask stands over, in scene units: the animal's that asks, else Hevalo's. */
export function askerHead(ask: Pick<GardenAsk, 'who'>, animals: readonly Standing[]): readonly [number, number] {
  const animal = ask.who && animals.find((a) => a.kind === ask.who);
  return animal ? visitorHead(animal) : HEVALO_HEAD;
}

/** Where the bubble stands in a scene `width` points wide: its body, and where its tip meets the head it is `over`. */
export function askBox(level: GardenLevel, width: number, wants: number, over = HEVALO_HEAD): { left: number; top: number; width: number; height: number; tip: Point } {
  const view = gardenCamera(level);
  const k = width / view.width;
  const tip = { x: (over[0] - view.left) * k, y: (over[1] - view.top) * k - OFF };
  const wide = wants * sizeOf(wants) + 2 * PAD;
  const tall = sizeOf(wants) + 2 * PAD;
  return { left: Math.max(EDGE, Math.min(width - EDGE - wide, tip.x - tipIn(wide, tall))), top: tip.y - TAIL_OUT - tall, width: wide, height: tall, tip };
}

/** The middle of the `at`th thing in the bubble, which is where it is handed to. */
export function wantPoint(level: GardenLevel, width: number, wants: number, at: number, over = HEVALO_HEAD): Point {
  const box = askBox(level, width, wants, over);
  return { x: box.left + PAD + sizeOf(wants) * (at + 0.5), y: box.top + box.height / 2 };
}

export function AskBubble({
  ask,
  animals = [],
  level,
  width,
  label,
  onPress,
}: {
  /** what is asked for now, or null for nothing, when the bubble goes */
  ask: GardenAsk | null;
  /** the animals on the hill, one of which may be asking */
  animals?: readonly Standing[];
  level: GardenLevel;
  /** the scene's width in points */
  width: number;
  label: string;
  onPress: () => void;
}): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const [shown, setShown] = useState(ask);
  const pop = useRef(new Animated.Value(0)).current;
  // The same ask with one thing more handed over only gains its tick.
  if (ask !== null && ask !== shown && ask.n === shown?.n) setShown(ask);
  const n = ask?.n ?? null;
  const showing = shown?.n ?? null;
  const next = useRef(ask);
  useEffect(() => {
    next.current = ask;
  });
  useEffect(() => {
    if (reduce) {
      pop.setValue(1);
      setShown(next.current);
      return;
    }
    if (n === showing) {
      const grow = Animated.timing(pop, { toValue: 1, duration: IN_MS, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true });
      if (n !== null) grow.start();
      return () => grow.stop();
    }
    const go = Animated.timing(pop, { toValue: 0, duration: showing === null ? 0 : OUT_MS, easing: Easing.in(Easing.quad), useNativeDriver: true });
    go.start(({ finished }) => finished && setShown(next.current));
    return () => go.stop();
  }, [n, showing, reduce, pop]);
  if (!shown) return null;
  const box = askBox(level, width, shown.wants.length, askerHead(shown, animals));
  const size = sizeOf(shown.wants.length);
  const least = tipIn(box.width, box.height);
  const tip = Math.max(least, Math.min(box.width - least, box.tip.x - box.left));
  return (
    <Animated.View
      style={[
        styles.bubble,
        {
          left: box.left,
          top: box.top,
          width: box.width,
          height: box.height,
          transformOrigin: [tip, box.height + TAIL_OUT, 0],
          opacity: pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1], extrapolate: 'clamp' }),
          transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }],
        },
      ]}
      pointerEvents={n === showing ? 'auto' : 'none'}
    >
      <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={styles.press} testID="garden-bubble">
        {/* The tip again over the body, whose shadow would otherwise part the two. */}
        <View style={[styles.tail, styles.raised, { left: tip - TAIL / 2 }]} />
        <View style={[styles.body, styles.raised]} />
        <View style={[styles.tail, { left: tip - TAIL / 2 }]} />
        <View style={styles.wants}>
          {shown.wants.map((want, i) => {
            const given = shown.given.includes(want);
            return (
              <View key={`${want}-${i}`} style={[styles.want, { width: size, height: size }]} testID={`garden-bubble-${want}`}>
                <Image source={GARDEN_PICTURE_FILES[wantPictureOf(want)]} resizeMode="contain" style={[{ width: size * ART, height: size * ART }, given ? styles.given : null]} />
                {given ? (
                  <View style={styles.tick} testID={`garden-bubble-given-${want}`}>
                    <Icon name="check" size={12} color="#ffffff" />
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const PAPER = '#fffdf5';
const styles = StyleSheet.create({
  bubble: { position: 'absolute' },
  raised: { shadowColor: '#12281e', shadowOpacity: 0.28, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
  press: { flex: 1 },
  body: { ...StyleSheet.absoluteFill, borderRadius: radii.pill, backgroundColor: PAPER },
  wants: { flex: 1, flexDirection: 'row', alignItems: 'center', padding: PAD },
  tail: { position: 'absolute', bottom: TAIL_SUNK - TAIL / 2, width: TAIL, height: TAIL, borderBottomRightRadius: radii.xs / 2, backgroundColor: PAPER, transform: [{ rotate: '45deg' }] },
  want: { alignItems: 'center', justifyContent: 'center' },
  given: { opacity: 0.45 },
  tick: { position: 'absolute', right: 1, bottom: 1, width: TICK, height: TICK, borderRadius: TICK / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: '#00863b' },
});
