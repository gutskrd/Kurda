import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { springTo, timing } from './animate';
import { burstPlan, celebrationPlan, type CelebrationPlan, type Fleck } from './celebration';
import { radii } from './tokens';

/**
 * A celebration's parts (celebration.ts says how it goes): the art's arrival, the ring, the burst and the words, on
 * four native-driver values, so the moment plays while the JS thread loads what is next, and skipping is four
 * `setValue(1)`s.
 */
interface Celebrating {
  plan: CelebrationPlan;
  /** 0 → 1: the art (a spring under full motion, so it may pass 1 briefly). */
  art: Animated.Value;
  /** 0 → 1: the ring widening once. */
  ring: Animated.Value;
  /** 0 → 1: the whole burst; each fleck takes its own slice. */
  burst: Animated.Value;
  /** 0 → 1: the words. */
  details: Animated.Value;
  /** Still playing; false once ended or skipped. */
  playing: boolean;
  /** Jumps to the end. */
  skip: () => void;
}

/**
 * Plays a celebration once on mount, or `delayMs` after for a moment that opens on something else. As the art lands
 * it plays `haptic('celebrate')` and a chime (sounds.ts): `complete` for a finished lesson, `reward` otherwise; their
 * pacing keeps it to one however many moments arrive together.
 */
export function useCelebration({ feel = true, sound = 'reward', delayMs = 0 }: { feel?: boolean; sound?: 'complete' | 'reward'; delayMs?: number } = {}): Celebrating {
  const reduce = useReducedMotion();
  const plan = useMemo(() => celebrationPlan(reduce), [reduce]);
  const art = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const details = useRef(new Animated.Value(0)).current;
  const [playing, setPlaying] = useState(true);
  const running = useRef<Animated.CompositeAnimation | null>(null);
  const felt = useRef(false);
  const tick = useRef<ReturnType<typeof setTimeout> | null>(null);

  const feelIt = useCallback(() => {
    if (felt.current || !feel) return;
    felt.current = true;
    haptic('celebrate');
    playSound(sound);
  }, [feel, sound]);

  useEffect(() => {
    const parts: Animated.CompositeAnimation[] = [];
    if (plan.travel) {
      parts.push(springTo(art, 1, 'bouncy', delayMs));
      parts.push(timing(ring, 1, plan.ringMs, { delay: delayMs + plan.ringDelayMs, easing: Easing.out(Easing.quad) }));
      parts.push(Animated.timing(burst, { toValue: 1, duration: plan.burstMs, delay: delayMs + plan.burstDelayMs, easing: Easing.linear, useNativeDriver: true }));
    } else {
      parts.push(timing(art, 1, plan.artMs, { delay: delayMs }));
      ring.setValue(1);
      burst.setValue(1);
    }
    parts.push(timing(details, 1, plan.detailsMs, { delay: delayMs + plan.detailsDelayMs }));
    const run = Animated.parallel(parts);
    running.current = run;
    run.start(({ finished }) => {
      if (finished) setPlaying(false);
    });
    tick.current = setTimeout(feelIt, delayMs + plan.hapticAtMs);
    return () => {
      run.stop();
      if (tick.current) clearTimeout(tick.current);
    };
    // The Reduce Motion answer can arrive late; then it replays, as a fade.
  }, [plan, art, ring, burst, details, feelIt, delayMs]);

  const skip = useCallback(() => {
    running.current?.stop();
    if (tick.current) clearTimeout(tick.current);
    // Skipped before it landed: the moment still happened, so it is still felt.
    feelIt();
    art.setValue(1);
    ring.setValue(1);
    burst.setValue(1);
    details.setValue(1);
    setPlaying(false);
  }, [art, ring, burst, details, feelIt]);

  return { plan, art, ring, burst, details, playing, skip };
}

/** A flat round behind the art, as on the games' covers: paler than a coloured page, or the moment's own tint on a plain one. */
export function PaleDisc({ size, colour }: { size: number; colour?: string }): React.JSX.Element {
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.disc, { width: size, height: size }, colour ? { backgroundColor: colour } : null]} />
    </View>
  );
}

/** A soft round glow in the moment's colour, behind the art, still. */
export function SoftGlow({ colour, size, id = 'celebrate-glow' }: { colour: string; size: number; id?: string }): React.JSX.Element {
  return (
    <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={colour} stopOpacity={0.5} />
            <Stop offset="0.45" stopColor={colour} stopOpacity={0.16} />
            <Stop offset="1" stopColor={colour} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </View>
  );
}

/** The ring of light that widens once from behind the art and is gone. */
export function GlowRing({ progress, colour, size, testID }: { progress: Animated.Value; colour: string; size: number; testID?: string }): React.JSX.Element {
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1.45] });
  const opacity = progress.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0, 0.65, 0] });
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.center]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      <Animated.View
        style={{
          width: size,
          height: size,
          borderRadius: radii.pill,
          borderWidth: 3,
          borderColor: colour,
          opacity,
          transform: [{ scale }],
        }}
      />
    </View>
  );
}

/** The flecks, thrown out from the art's centre and falling away; one value drives them all, each reading its own slice. */
export function ConfettiBurst({
  progress,
  count,
  seed,
  colours,
  reach,
  testID,
}: {
  progress: Animated.Value;
  count: number;
  seed: number;
  colours: string[];
  reach: number;
  testID?: string;
}): React.JSX.Element | null {
  const flecks = useMemo(() => burstPlan(count, seed, colours.length, reach), [count, seed, colours.length, reach]);
  if (flecks.length === 0 || colours.length === 0) return null;
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.center]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      {flecks.map((f, i) => (
        <BurstFleck key={i} fleck={f} progress={progress} colour={colours[f.colour] ?? colours[0]!} />
      ))}
    </View>
  );
}

function BurstFleck({ fleck, progress, colour }: { fleck: Fleck; progress: Animated.Value; colour: string }): React.JSX.Element {
  const { start, end } = fleck;
  // Thrown out fast over the first third of its time, then falling for the rest.
  const out = start + (end - start) * 0.32;
  const translateX = progress.interpolate({ inputRange: [start, out, end], outputRange: [0, fleck.dx, fleck.dx * 1.12], extrapolate: 'clamp' });
  const translateY = progress.interpolate({ inputRange: [start, out, end], outputRange: [0, fleck.dy, fleck.dy + fleck.fall], extrapolate: 'clamp' });
  const rotate = progress.interpolate({ inputRange: [start, end], outputRange: ['0deg', `${fleck.spin}deg`], extrapolate: 'clamp' });
  const opacity = progress.interpolate({
    inputRange: [start, start + 0.02, start + (end - start) * 0.7, end],
    outputRange: [0, 1, 0.9, 0],
    extrapolate: 'clamp',
  });
  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: fleck.w,
        height: fleck.h,
        borderRadius: radii.xs / 3,
        backgroundColor: colour,
        opacity,
        transform: [{ translateX }, { translateY }, { rotate }],
      }}
    />
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  disc: { borderRadius: radii.pill, backgroundColor: 'rgba(255,255,255,0.12)' },
});
