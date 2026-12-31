import { memo, useEffect, useMemo, useState, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { usePageSize } from '../theme/pageWidth';
import { useAnimated } from '../theme/useAnimated';
import { useNewest } from '../theme/useNewest';
import { FIELD_PICTURES } from './art';
import { Bubble } from './Bubble';

/** How long one bubble takes from the middle to past the edge, in seconds, and how many are out at once. */
export const LIFE_S = 9;
const SLOTS = 15;
/** Each bubble's size when it reaches the edge, by turn, before it grows as it nears. */
const SIZES = [46, 30, 38, 52, 28, 40, 34, 56, 30, 42] as const;
/** Every bubble is drawn this large and scaled down from it, so it stays sharp as it grows. */
const DRAWN = 140;
/** Where along its life each bubble's place is worked out; the native side runs straight between them. */
const SAMPLES = 24;
/** How far one always gets, where the words come down close to the middle. */
const LEAST_FLIGHT = 24;
/** A flight shorter than this never really flew. */
const MIN_FLIGHT_MS = 100;

/** A bubble's flight, the `n`th to leave the middle: its line out, its size, how far it goes, and whether it pops short. */
export function flightOf(n: number, room: { width: number; height: number; cx: number; cy: number; top: number }) {
  const angle = n * 2.39996 + 0.9 + Math.sin(n * 7.1) * 0.2;
  const size = SIZES[n % SIZES.length]!;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  // How far out it must fly, along its own line, to be wholly off the screen; one heading up pops under the words.
  const edge = Math.min(c > 0 ? (room.width - room.cx) / c : c < 0 ? -room.cx / c : 1e9, s > 0 ? (room.height - room.cy) / s : s < 0 ? -room.cy / s : 1e9);
  const below = s < 0 ? Math.max(LEAST_FLIGHT, (room.cy - room.top - size * 1.25) / -s) : 1e9;
  const out = edge + size * 1.3 + 12;
  return { c, s, size, far: Math.min(out, below), pops: below < out };
}

/** Where the bubble is `u` of the way through its life: out along its line, growing as it nears, fading in and, if it pops, out. */
export function placeAt(f: ReturnType<typeof flightOf>, u: number, cx: number, cy: number) {
  const d = 18 + (f.far - 18) * u ** 1.25;
  const pop = f.pops ? Math.max(0, (u - 0.9) / 0.1) : 0;
  return {
    x: cx + f.c * d,
    y: cy + f.s * d,
    scale: ((f.size * (0.28 + 2.2 * u ** 1.5)) / DRAWN) * (1 + pop * 0.35),
    opacity: Math.min(1, u / 0.1) * (1 - pop),
  };
}

/**
 * The welcome's bubbles: pictures of the things the app is about, coming out from behind the word in the middle and
 * flying past, growing as they near, as if the screen were flying through them. Fifteen at a time, each starting again
 * from the middle with the next picture as it leaves. Under Reduce Motion they stand still where they are.
 */
export function BubbleField({ cx, cy, top }: { cx: number; cy: number; top: number }): React.JSX.Element {
  const { width, height } = usePageSize();
  const alive = useMotionAlive();
  const room = useMemo(() => ({ width, height, cx, cy, top }), [width, height, cx, cy, top]);
  const [turns, setTurns] = useState<number[]>(() => Array.from({ length: SLOTS }, () => 0));
  // The oldest bubble, nearest and largest, is drawn last, over the rest.
  const order = Array.from({ length: SLOTS }, (_, k) => k).sort((a, b) => k0(b, turns[b]!) - k0(a, turns[a]!));
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {order.map((k) => (
        <Slot
          key={k}
          k={k}
          turn={turns[k]!}
          room={room}
          alive={alive}
          onDone={() => setTurns((t) => t.map((v, i) => (i === k ? v + 1 : v)))}
        />
      ))}
    </View>
  );
}

/** Which bubble a slot is showing: the slot's turn through the pictures. */
const k0 = (k: number, turn: number): number => k + turn * SLOTS;

/** One place in the field, sending out a bubble, then the next after it as each leaves. */
const Slot = memo(function Slot({
  k,
  turn,
  room,
  alive,
  onDone,
}: {
  k: number;
  turn: number;
  room: { width: number; height: number; cx: number; cy: number; top: number };
  alive: boolean;
  onDone: () => void;
}): React.JSX.Element {
  const n = k0(k, turn);
  // The first turn starts part-way, so the field is full from the first frame.
  const start = turn === 0 ? (SLOTS - 1 - k) / SLOTS : 0;
  const u = useAnimated(start);
  const done = useRef(onDone);
  useNewest(done, onDone);
  useEffect(() => {
    u.setValue(start);
    if (!alive) return;
    const run = Animated.timing(u, { toValue: 1, duration: (1 - start) * LIFE_S * 1000, easing: Easing.linear, useNativeDriver: true });
    const began = Date.now();
    run.start(({ finished }) => {
      // A flight that ends as it starts (a phone with animations switched off) sends no next one: the field would
      // otherwise turn over without end and hold up the whole app.
      if (finished && Date.now() - began >= MIN_FLIGHT_MS) done.current();
    });
    return () => run.stop();
  }, [n, alive, start, u]);
  const motion = useMemo(() => {
    const f = flightOf(n, room);
    const input: number[] = [];
    const x: number[] = [];
    const y: number[] = [];
    const scale: number[] = [];
    const opacity: number[] = [];
    for (let i = 0; i <= SAMPLES; i++) {
      const at = i / SAMPLES;
      const p = placeAt(f, at, room.cx, room.cy);
      input.push(at);
      x.push(p.x - DRAWN / 2);
      y.push(p.y - DRAWN / 2);
      scale.push(p.scale);
      opacity.push(p.opacity);
    }
    const along = (out: number[]) => u.interpolate({ inputRange: input, outputRange: out });
    return { x: along(x), y: along(y), scale: along(scale), opacity: along(opacity) };
  }, [n, room, u]);
  return (
    <Animated.View style={[styles.slot, { opacity: motion.opacity, transform: [{ translateX: motion.x }, { translateY: motion.y }, { scale: motion.scale }] }]}>
      <Bubble picture={FIELD_PICTURES[n % FIELD_PICTURES.length]!} size={DRAWN} />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  slot: { position: 'absolute', left: 0, top: 0, width: DRAWN, height: DRAWN },
});
