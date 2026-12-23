import { useEffect, useMemo, useReducer, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View, type ImageSourcePropType } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import BODY_0 from '../../assets/welcome/bee-body-0.png';
import BODY_1 from '../../assets/welcome/bee-body-1.png';
import BODY_2 from '../../assets/welcome/bee-body-2.png';
import FORE from '../../assets/welcome/bee-fore.png';
import HIND from '../../assets/welcome/bee-hind.png';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { radii } from '../theme/tokens';
import type { Bee, Hive } from './hive';

/**
 * The painted bumblebees of the welcome, drawn over everything: a body that boils softly through three paintings, and
 * fore and hind wings beating about their hinge over the amber fan of their blur, each bee trailing a fading line of
 * dots. Where they fly is the hive's (hive.ts); this layer only draws it, a frame at a time, while its screen is in
 * front. Under Reduce Motion there are no bees: nothing travels.
 */
export function Bees({ hive }: { hive: Hive }): React.JSX.Element | null {
  const alive = useMotionAlive();
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  useEffect(() => hive.subscribe(redraw), [hive]);
  const sprites = useRef(new Map<number, Sprite>());

  useEffect(() => {
    if (!alive) return;
    let frame = 0;
    const tick = (): void => {
      const t = hive.now();
      hive.step(t);
      for (const bee of hive.bees) sprites.current.get(bee.id)?.(bee, t);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [alive, hive]);

  if (!alive) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {hive.bees.map((bee) => (
        <BeeSprite
          key={bee.id}
          bee={bee}
          hive={hive}
          bind={(draw) => {
            if (draw) sprites.current.set(bee.id, draw);
            else sprites.current.delete(bee.id);
          }}
        />
      ))}
    </View>
  );
}

/** Moves one drawn bee to where its bee is now. */
type Sprite = (bee: Bee, t: number) => void;

/** The bee's measures from its painting, for a bee `MASTER` long: the body's corner, the wings' hinge, and each wing. */
const MASTER = 280;
const BODY = { x: -0.65625, y: -0.3125, w: 348, h: 331 } as const;
const HINGE = { x: -0.085, y: -0.075 } as const;
const FORE_WING = { angle: -2.841557287742889, w: 242, h: 74, oy: 38.188 } as const;
const HIND_WING = { angle: Math.PI, w: 172, h: 47, oy: 30.8 } as const;
/** The wing's stroke, from its rest: up, and a little past it down. */
const UP = FORE_WING.angle + 0.62;
const DOWN = FORE_WING.angle - 0.12;
const HIND_OFF = HIND_WING.angle - Math.PI * 2 - FORE_WING.angle;
/** The far forewing, seen behind the body, a little further round. */
const FAR_OFF = 0.19;

/** Painting `i` of three shows for its third of the boil and is hidden for the rest; the first and last thirds meet the ends. */
function bodyTurn(i: number): { inputRange: number[]; outputRange: number[]; extrapolate: 'clamp' } {
  const from = i / 3;
  const to = (i + 1) / 3;
  const inputRange = [0];
  const outputRange = [i === 0 ? 1 : 0];
  if (i > 0) {
    inputRange.push(from - 0.0001, from);
    outputRange.push(0, 1);
  }
  if (i < 2) {
    inputRange.push(to - 0.0001, to);
    outputRange.push(1, 0);
  }
  inputRange.push(1);
  outputRange.push(i === 2 ? 1 : 0);
  return { inputRange, outputRange, extrapolate: 'clamp' };
}

/** About thirty-four beats a second, as a bumblebee's are, and its body boiling through its three paintings eight times a second. */
const BEATS = 34;
const BOIL_MS = 375;
/** Dots of trail drawn behind each bee at most. */
const TRAIL_DOTS = 14;
const BODIES = [BODY_0, BODY_1, BODY_2];

/**
 * One bee on the spot, `L` points long, facing right about a point with no size: its body boiling and its wings beating
 * on the native side, at their own pace whatever carries it.
 */
export function BeeBody({ L, phase }: { L: number; phase: number }): React.JSX.Element {
  const s = L / MASTER;
  // The beat and the boil run on the native side, at their own pace whatever the flight does.
  const beat = useRef(new Animated.Value((phase % 1 + 1) % 1)).current;
  const boil = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const wings = Animated.loop(Animated.timing(beat, { toValue: 1, duration: 1000, easing: Easing.linear, useNativeDriver: true }));
    const body = Animated.loop(Animated.timing(boil, { toValue: 1, duration: BOIL_MS, easing: Easing.linear, useNativeDriver: true }));
    wings.start();
    body.start();
    return () => {
      wings.stop();
      body.stop();
    };
  }, [beat, boil]);

  const angle = useMemo(() => {
    const input: number[] = [];
    const up: string[] = [];
    const far: string[] = [];
    const hind: string[] = [];
    for (let i = 0; i <= BEATS * 2; i++) {
      input.push(i / (BEATS * 2));
      const a = i % 2 === 0 ? UP : DOWN;
      up.push(`${a}rad`);
      far.push(`${a + FAR_OFF}rad`);
      hind.push(`${a + HIND_OFF}rad`);
    }
    return {
      fore: beat.interpolate({ inputRange: input, outputRange: up }),
      far: beat.interpolate({ inputRange: input, outputRange: far }),
      hind: beat.interpolate({ inputRange: input, outputRange: hind }),
    };
  }, [beat]);
  const showBody = (i: number): Animated.AnimatedInterpolation<number> => boil.interpolate(bodyTurn(i));

  const hinge = { left: HINGE.x * L, top: HINGE.y * L };
  const wing = (m: typeof FORE_WING | typeof HIND_WING, src: ImageSourcePropType, a: Animated.AnimatedInterpolation<string>, opacity: number, nudge = { x: 0, y: 0 }) => (
    <View style={[styles.pivot, { left: hinge.left + nudge.x * L, top: hinge.top + nudge.y * L }]}>
      <Animated.View style={[styles.pivot, { transform: [{ rotate: a }] }]}>
        <Image source={src} style={{ position: 'absolute', left: 0, top: -m.oy * s, width: m.w * s, height: m.h * s, opacity }} />
      </Animated.View>
    </View>
  );

  return (
    <>
      <View style={[styles.pivot, hinge]}>
        <WingBlur L={L} />
      </View>
      {wing(FORE_WING, FORE, angle.far, 0.62, { x: 0.03, y: -0.05 })}
      {BODIES.map((src, i) => (
        <Animated.Image
          key={i}
          source={src}
          style={{ position: 'absolute', left: BODY.x * L, top: BODY.y * L, width: BODY.w * s, height: BODY.h * s, opacity: showBody(i) }}
        />
      ))}
      {wing(HIND_WING, HIND, angle.hind, 0.92)}
      {wing(FORE_WING, FORE, angle.fore, 0.95)}
    </>
  );
}

function BeeSprite({ bee, hive, bind }: { bee: Bee; hive: Hive; bind: (draw: Sprite | null) => void }): React.JSX.Element {
  // Laid out at the length it was made; a bee that grows or shrinks later is scaled from it.
  const L = useRef(bee.L).current;
  const v = useRef({
    x: new Animated.Value(bee.x),
    y: new Animated.Value(bee.y),
    sx: new Animated.Value(bee.sx),
    rot: new Animated.Value(0),
    k: new Animated.Value(1),
    alpha: new Animated.Value(bee.alpha),
    dots: Array.from({ length: TRAIL_DOTS }, () => ({ x: new Animated.Value(-99), y: new Animated.Value(-99), o: new Animated.Value(0) })),
  }).current;

  useEffect(() => {
    bind((b, t) => {
      v.x.setValue(b.x);
      v.y.setValue(b.y);
      v.sx.setValue(Math.abs(b.sx) < 0.05 ? 0.05 * Math.sign(b.sx || 1) : b.sx);
      v.rot.setValue(b.rot);
      v.k.setValue(b.L / L);
      v.alpha.setValue(b.alpha);
      const dots = hive.dots(b, t, TRAIL_DOTS);
      v.dots.forEach((d, i) => {
        const at = dots[i];
        d.o.setValue(at ? 0.5 * at.fade * b.alpha : 0);
        if (at) {
          d.x.setValue(at.x);
          d.y.setValue(at.y);
        }
      });
    });
    return () => bind(null);
  }, [bind, hive, v, L]);

  const rot = v.rot.interpolate({ inputRange: [-1, 1], outputRange: ['-1rad', '1rad'] });

  return (
    <>
      {v.dots.map((d, i) => (
        <Animated.View key={i} style={[styles.dot, { opacity: d.o, transform: [{ translateX: d.x }, { translateY: d.y }] }]} />
      ))}
      <Animated.View
        style={[styles.pivot, { opacity: v.alpha, transform: [{ translateX: v.x }, { translateY: v.y }, { scaleX: v.sx }, { rotate: rot }, { scale: v.k }] }]}
      >
        <BeeBody L={L} phase={bee.phase} />
      </Animated.View>
    </>
  );
}

/** Fans laid over each other in the blur, each a little narrower than the last, so its sides fade out instead of ending in a line. */
const BLUR_FANS = 10;

/** The blur of beating wings: a soft amber-cream fan from the hinge that fades to nothing on every side. */
function WingBlur({ L }: { L: number }): React.JSX.Element {
  const r = L * 0.9;
  const a0 = DOWN - 0.28;
  const a1 = UP + 0.3;
  const fan = (inset: number): string => {
    const from = a0 + inset;
    const to = a1 - inset;
    return `M ${r} ${r} L ${r + Math.cos(from) * r} ${r + Math.sin(from) * r} A ${r} ${r} 0 0 1 ${r + Math.cos(to) * r} ${r + Math.sin(to) * r} Z`;
  };
  return (
    <Svg width={r * 2} height={r * 2} style={{ position: 'absolute', left: -r, top: -r, opacity: 0.8 }}>
      <Defs>
        <RadialGradient id="beeBlur" cx={r} cy={r} r={r} gradientUnits="userSpaceOnUse">
          <Stop offset="0.08" stopColor="#ecc48c" stopOpacity={0.36} />
          <Stop offset="0.65" stopColor="#fae2c4" stopOpacity={0.18} />
          <Stop offset="1" stopColor="#fae6cd" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {Array.from({ length: BLUR_FANS }, (_, i) => (
        <Path key={i} d={fan(((a1 - a0) / 2) * (i / BLUR_FANS))} fill="url(#beeBlur)" fillOpacity={1.6 / BLUR_FANS} />
      ))}
    </Svg>
  );
}

const styles = StyleSheet.create({
  // A point with no size: what it holds is placed and turned about it.
  pivot: { position: 'absolute', left: 0, top: 0, width: 0, height: 0 },
  dot: { position: 'absolute', left: -1.15, top: -1.15, width: 2.3, height: 2.3, borderRadius: radii.pill, backgroundColor: '#ffecd6' },
});
