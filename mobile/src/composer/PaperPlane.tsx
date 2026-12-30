import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { ClipPath, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { haptic } from '../feedback/haptics';
import { playSound } from '../feedback/sounds';
import { timing } from '../theme/animate';
import { usePageSize } from '../theme/pageWidth';

/**
 * A written post leaving as a paper plane. The sheet lifts off the desk and folds: its top corners to the middle, its
 * edges to the middle again, then in half; it opens its wings and waits, and once the post is in it dips and flies
 * off over the top of the screen. Each crease is felt, and the launch is felt as a success. If the post does not go,
 * the plane unfolds back onto the desk. Drawn over the composer as decoration; the composer skips it under Reduce
 * Motion.
 */

/** Folding while the post goes, flying once it is in, or unfolding back onto the desk when it did not go. */
export type PlaneStage = 'fold' | 'fly' | 'back';

export interface PaperPlaneProps {
  /** Where the sheet is on screen, in window points: the plane is folded from its top, a page's worth of it. */
  from: { x: number; y: number; width: number; height: number };
  colors: { sheet: string; ink: string; edge: string };
  stage: PlaneStage;
  /** Once the plane is out of sight ('fly'), or lies back on the desk ('back'). */
  onDone: (stage: PlaneStage) => void;
}

/** The page in drawing units: a sheet as tall as A4 is for its width. */
const W = 100;
const H = 140;
/** Where the second creases meet the sides: half the width over tan 22.5°, so the edges fold onto the middle. */
const DART = 50 / Math.tan(Math.PI / 8);

/** How long each step takes, in milliseconds. */
const LIFT_MS = 280;
const FOLD_MS = 230;
const WINGS_MS = 260;
const FLY_MS = 760;
const BACK_MS = 420;

type Pt = readonly [number, number];
type Poly = readonly Pt[];

const path = (poly: Poly): string => `M${poly.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L')}Z`;

/**
 * A flap turning over a crease, `s` of the way: points move across the crease along its normal, so at a half turn the
 * flap is edge-on and at a whole one it lies mirrored on the other side. As an SVG matrix.
 */
function folded(c: Pt, n: Pt, s: number): string {
  const len = Math.hypot(n[0], n[1]);
  const nx = n[0] / len;
  const ny = n[1] / len;
  const k = 2 * s;
  const a = 1 - k * nx * nx;
  const b = -k * nx * ny;
  const d = 1 - k * ny * ny;
  const along = nx * c[0] + ny * c[1];
  return `matrix(${a} ${b} ${b} ${d} ${k * along * nx} ${k * along * ny})`;
}

/** The two flaps of a fold, mirrored either side of the middle: their shape, crease point and outward normal. */
interface Fold {
  flaps: readonly { shape: Poly; at: Pt; out: Pt }[];
  /** What stays put while the flaps turn. */
  stays: Poly;
}

const FOLDS: readonly Fold[] = [
  {
    // The top corners down to the middle.
    flaps: [
      { shape: [[50, 0], [0, 50], [0, 0]], at: [50, 0], out: [-1, -1] },
      { shape: [[50, 0], [W, 0], [W, 50]], at: [50, 0], out: [1, -1] },
    ],
    stays: [[50, 0], [W, 50], [W, H], [0, H], [0, 50]],
  },
  {
    // The new slanted edges in to the middle, making the point.
    flaps: [
      { shape: [[50, 0], [0, 50], [0, DART]], at: [50, 0], out: [-Math.cos(Math.PI / 8), -Math.sin(Math.PI / 8)] },
      { shape: [[50, 0], [W, DART], [W, 50]], at: [50, 0], out: [Math.cos(Math.PI / 8), -Math.sin(Math.PI / 8)] },
    ],
    stays: [[50, 0], [W, DART], [W, H], [0, H], [0, DART]],
  },
  {
    // In half down the middle, the left over onto the right.
    flaps: [{ shape: [[50, 0], [0, DART], [0, H], [50, H]], at: [50, 0], out: [-1, 0] }],
    stays: [[50, 0], [W, DART], [W, H], [50, H]],
  },
];

/** A colour `t` of the way to black, for the paper's underside and its shaded wing. */
function shade(hex: string, t: number): string {
  const v = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const ch = (shift: number) => Math.round(((v >> shift) & 255) * (1 - t));
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, '0')}`;
}

/** The paper's cut edge, in drawing units: about a point wide once the plane is made. */
const EDGE = 0.9;

/** The writing on the page, as lines of ink: what folds up is the post, not a blank sheet. */
const INK = [64, 52, 70, 38, 66, 58, 46, 62, 30];

function Page({ colors }: { colors: PaperPlaneProps['colors'] }): React.JSX.Element {
  return (
    <>
      <Rect x={0} y={0} width={W} height={H} fill={colors.sheet} stroke={colors.edge} strokeWidth={EDGE} />
      {INK.map((len, i) => (
        <Rect key={i} x={15} y={26 + i * 10} width={len} height={2.6} rx={1.3} fill={colors.ink} fillOpacity={0.55} />
      ))}
    </>
  );
}

/**
 * The paper as it stands `f` folds in (0 to 3): each finished fold leaves the paper's underside showing where its
 * flaps came down, and the fold under way turns its flaps over their creases, front up until edge-on, then underside.
 */
function Folding({ f, colors, back }: { f: number; colors: PaperPlaneProps['colors']; back: string }): React.JSX.Element {
  const done = Math.min(3, Math.floor(f));
  const s = f - done;
  // What the paper looks like with `k` folds made: the page held to what stayed put, the flaps' undersides over it.
  const made = (k: number): React.JSX.Element => {
    if (k === 0) return <Page colors={colors} />;
    const fold = FOLDS[k - 1]!;
    return (
      <>
        <G clipPath={`url(#hv-plane-stay-${k - 1})`}>{made(k - 1)}</G>
        {fold.flaps.map((flap, i) => (
          <G key={i} transform={folded(flap.at, flap.out, 1)}>
            <Path d={path(flap.shape)} fill={back} stroke={colors.edge} strokeWidth={EDGE} strokeLinejoin="round" />
          </G>
        ))}
      </>
    );
  };
  return (
    <>
      <Defs>
        {FOLDS.map((fold, k) => (
          <ClipPath key={`s${k}`} id={`hv-plane-stay-${k}`}>
            <Path d={path(fold.stays)} />
          </ClipPath>
        ))}
        {FOLDS.map((fold, k) =>
          fold.flaps.map((flap, i) => (
            <ClipPath key={`f${k}${i}`} id={`hv-plane-flap-${k}-${i}`}>
              <Path d={path(flap.shape)} />
            </ClipPath>
          )),
        )}
      </Defs>
      {done >= 3 ? (
        made(3)
      ) : (
        <>
          <G clipPath={`url(#hv-plane-stay-${done})`}>{made(done)}</G>
          {FOLDS[done]!.flaps.map((flap, i) => (
            <G key={i} transform={folded(flap.at, flap.out, s)}>
              {s < 0.5 ? (
                <G clipPath={`url(#hv-plane-flap-${done}-${i})`}>{made(done)}</G>
              ) : (
                <Path d={path(flap.shape)} fill={back} stroke={colors.edge} strokeWidth={EDGE} strokeLinejoin="round" />
              )}
            </G>
          ))}
        </>
      )}
    </>
  );
}

/** The plane from above, wings `open` of the way out from the folded middle (0 to 1). */
function Plane({ open, colors }: { open: number; colors: PaperPlaneProps['colors'] }): React.JSX.Element {
  const spread = 0.14 + 0.86 * open;
  return (
    <G transform={`translate(50 0) scale(${spread} 1) translate(-50 0)`}>
      <Path d="M50 0L4 126L45 111Z" fill={colors.sheet} stroke={colors.edge} strokeWidth={EDGE} strokeLinejoin="round" />
      <Path d="M50 0L96 126L55 111Z" fill={shade(colors.sheet, 0.09)} stroke={colors.edge} strokeWidth={EDGE} strokeLinejoin="round" />
      <Path d="M50 0L45 111L50 138L55 111Z" fill={shade(colors.sheet, 0.2)} stroke={colors.edge} strokeWidth={EDGE} strokeLinejoin="round" />
    </G>
  );
}

/** Steps a number from `a` to `b` over `ms` on each frame, eased; stops early when `live` says so. */
function tween(a: number, b: number, ms: number, easing: (t: number) => number, frame: (v: number) => void, live: () => boolean): Promise<void> {
  return new Promise((resolve) => {
    const start = Date.now();
    const step = () => {
      if (!live()) return resolve();
      const t = Math.min(1, (Date.now() - start) / ms);
      frame(a + (b - a) * easing(t));
      if (t < 1) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
}

export function PaperPlane({ from, colors, stage, onDone }: PaperPlaneProps): React.JSX.Element {
  const screen = usePageSize();
  // Where this layer sits in the window, so the sheet's window place can be found in it.
  const [origin, setOrigin] = useState<{ x: number; y: number } | null>(null);
  const holder = useRef<View>(null);
  const [f, setF] = useState(0);
  const at = useRef(0);
  const alive = useRef(true);
  const lift = useRef(new Animated.Value(0)).current;
  const shrink = useRef(new Animated.Value(1)).current;
  const turn = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const flyX = useRef(new Animated.Value(0)).current;
  const flyY = useRef(new Animated.Value(0)).current;
  const away = useRef(new Animated.Value(1)).current;
  const done = useRef(onDone);
  done.current = onDone;
  // The folding under way, so a post that is in early still waits for the plane to be made; whether it has begun; and
  // how many times it was called off, so unfolding stops it.
  const folding = useRef<Promise<void>>(Promise.resolve());
  const started = useRef(false);
  const runs = useRef(0);

  const back = useMemo(() => shade(colors.sheet, 0.12), [colors.sheet]);
  const cardW = Math.min(screen.width * 0.46, 220);
  const cardH = (cardW * H) / W;
  // The page starts as the top of the sheet, a page's height of it, and settles in the middle of the screen.
  const startH = Math.min(from.height, (from.width * H) / W);
  const startScale = from.width / cardW;
  const restX = screen.width / 2 - cardW / 2;
  const restY = screen.height * 0.42 - cardH / 2;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const set = (v: number) => {
    const before = at.current;
    at.current = v;
    // Each crease is felt as it is pressed flat: the two folds to a point lightly, the fold in half a little firmer.
    for (const [mark, feel] of [[1, 'select'], [2, 'select'], [3, 'tap']] as const) {
      if (before < mark && v >= mark) haptic(feel);
    }
    setF(v);
  };

  const playStage = useEffectEvent(() => {
    if (stage === 'back') {
      // Unfolding stops the folding wherever it has got to.
      runs.current += 1;
      void (async () => {
        bob.stopAnimation();
        timing(bob, 0, 120).start();
        timing(turn, 0, BACK_MS * 0.4).start();
        timing(shrink, 1, BACK_MS, { easing: Easing.inOut(Easing.cubic) }).start();
        await tween(at.current, 0, BACK_MS, Easing.inOut(Easing.quad), (v) => {
          at.current = v;
          setF(v);
        }, () => alive.current);
        if (!alive.current) return;
        timing(lift, 0, LIFT_MS * 0.8, { easing: Easing.inOut(Easing.quad) }).start(() => done.current('back'));
      })();
      return;
    }
    // The plane is made once, even when the post is in before the plane was laid out.
    if (!started.current) {
      started.current = true;
      const run = runs.current;
      const live = () => alive.current && runs.current === run;
      Animated.parallel([timing(lift, 1, LIFT_MS), timing(shrink, 0.62, LIFT_MS + FOLD_MS * 3 + WINGS_MS, { easing: Easing.inOut(Easing.cubic) })]).start();
      folding.current = (async () => {
        await tween(0, 0, LIFT_MS, (t) => t, () => undefined, live);
        for (let k = 0; k < 3; k++) await tween(k, k + 1, FOLD_MS, Easing.inOut(Easing.quad), set, live);
        if (!live()) return;
        timing(turn, 1, WINGS_MS, { easing: Easing.out(Easing.back(1.6)) }).start();
        await tween(3, 4, WINGS_MS, Easing.out(Easing.cubic), set, live);
        if (!live()) return;
        // Waiting on the post: the plane rides a little up and down, as if on air.
        Animated.loop(Animated.sequence([timing(bob, -5, 520, { easing: Easing.inOut(Easing.sin) }), timing(bob, 0, 520, { easing: Easing.inOut(Easing.sin) })])).start();
      })();
    }
    if (stage === 'fly') {
      void (async () => {
        await folding.current;
        bob.stopAnimation();
        if (!alive.current || runs.current !== 0) return;
        haptic('correct');
        playSound('post-away');
        Animated.parallel([
          timing(flyX, screen.width * 0.75, FLY_MS, { easing: Easing.in(Easing.cubic) }),
          Animated.sequence([
            timing(flyY, 14, FLY_MS * 0.22, { easing: Easing.out(Easing.quad) }),
            timing(flyY, -screen.height * 0.75, FLY_MS * 0.78, { easing: Easing.in(Easing.quad) }),
          ]),
          timing(away, 0.45, FLY_MS, { easing: Easing.in(Easing.quad) }),
        ]).start(() => done.current('fly'));
      })();
    }
  });
  // A stage runs once, when it is set, from where the layer has been laid out.
  useEffect(() => {
    if (origin) playStage();
  }, [stage, origin]);

  const ox = origin?.x ?? 0;
  const oy = origin?.y ?? 0;
  const startDx = from.x - ox + from.width / 2 - (restX + cardW / 2);
  const startDy = from.y - oy + startH / 2 - (restY + cardH / 2);
  const scale = Animated.multiply(lift.interpolate({ inputRange: [0, 1], outputRange: [startScale, 1] }), Animated.multiply(shrink, away));

  return (
    <View
      ref={holder}
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      aria-hidden
      onLayout={() => holder.current?.measureInWindow((x, y) => setOrigin({ x, y }))}
      testID="paper-plane"
    >
      {origin ? (
        <Animated.View
          style={[
            styles.card,
            {
              left: restX,
              top: restY + cardH * 0.9,
              width: cardW,
              height: cardW * 0.3,
              opacity: Animated.multiply(
                lift.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
                away.interpolate({ inputRange: [0.75, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
              ),
              transform: [
                { translateX: Animated.add(lift.interpolate({ inputRange: [0, 1], outputRange: [startDx, 0] }), flyX) },
                { translateY: Animated.add(lift.interpolate({ inputRange: [0, 1], outputRange: [startDy, 0] }), Animated.multiply(flyY, 0.3)) },
                // The higher the plane rides, the smaller and fainter the shadow it throws.
                { scaleX: Animated.multiply(shrink, bob.interpolate({ inputRange: [-5, 0], outputRange: [0.88, 1] })) },
                { scaleY: shrink },
              ],
            },
          ]}
        >
          <Svg width={cardW} height={cardW * 0.3}>
            <Defs>
              <RadialGradient id="hv-plane-shadow" cx="50%" cy="50%" r="50%">
                <Stop offset="0" stopColor="#000" stopOpacity={0.16} />
                <Stop offset="0.6" stopColor="#000" stopOpacity={0.06} />
                <Stop offset="1" stopColor="#000" stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Ellipse cx={cardW / 2} cy={cardW * 0.15} rx={cardW / 2} ry={cardW * 0.15} fill="url(#hv-plane-shadow)" />
          </Svg>
        </Animated.View>
      ) : null}
      {origin ? (
        <Animated.View
          style={[
            styles.card,
            {
              left: restX,
              top: restY,
              width: cardW,
              height: cardH,
              opacity: lift.interpolate({ inputRange: [0, 0.25], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [
                { translateX: Animated.add(lift.interpolate({ inputRange: [0, 1], outputRange: [startDx, 0] }), flyX) },
                { translateY: Animated.add(lift.interpolate({ inputRange: [0, 1], outputRange: [startDy, 0] }), Animated.add(bob, flyY)) },
                { rotate: turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '38deg'] }) },
                { scale },
              ],
            },
          ]}
        >
          <Svg width={cardW} height={cardH} viewBox={`0 0 ${W} ${H}`}>
            {f < 3 ? (
              <Folding f={f} colors={colors} back={back} />
            ) : (
              <>
                {/* The folded half fades as the wings come out of it. */}
                <G opacity={Math.max(0, 1 - (f - 3) * 2.5)}>
                  <Folding f={3} colors={colors} back={back} />
                </G>
                <G opacity={Math.min(1, (f - 3) * 2.5)}>
                  <Plane open={f - 3} colors={colors} />
                </G>
              </>
            )}
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { position: 'absolute' },
});
