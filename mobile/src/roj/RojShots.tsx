import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Animated, Image, PanResponder, StyleSheet, View, type ImageStyle, type StyleProp } from 'react-native';
import { ROJ_H, ROJ_W, type RojCorner } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { DragSamples, releaseSpring, springTo, timing } from '../theme/animate';
import { Pressable } from '../theme/Pressable';
import { SMALL, cornerAt, cornerBeside, smallAt, type Beside } from './stage';

/**
 * A photo, or a Rûbirû's two: one fills the frame and the other stands small in a corner. A tap on the small one makes
 * it grow over the whole picture while the other lands in its corner, so it is seen where each one went. While a Rûbirû
 * is being made the small one can be dragged to any corner, off whatever it covers.
 */

/** Grown by this, the small picture's frame covers the whole Roj, with its white edge just outside it. */
export const COVER = ROJ_H / (SMALL.height - 2 * SMALL.edge);
/** The one that was large lands in the corner this long after the other started to grow. */
const LAND_AFTER_MS = 110;
/** A finger that moved less than this meant to tap. */
const TAP_REACH = 6;
/** How far ahead of the finger, in seconds of its speed, a flick looks for its corner. */
const FLICK_AHEAD = 0.12;

const MOVE_LABEL: Readonly<Record<Beside, TranslationKey>> = {
  up: 'letters.paper.move.up',
  down: 'letters.paper.move.down',
  left: 'letters.paper.move.left',
  right: 'letters.paper.move.right',
};
const WAYS = Object.keys(MOVE_LABEL) as Beside[];

interface Shots {
  picture: string | null;
  face?: string | null;
  /** Where the small one stands. */
  corner?: RojCorner;
  /** points to one unit of the Roj frame */
  scale: number;
  onLoad?: () => void;
  onError?: () => void;
}

export function RojShots({
  picture,
  face,
  corner,
  scale,
  swapped = false,
  onSwap,
  onCorner,
  swapLabel,
  onLoad,
  onError,
}: Shots & {
  /** The face is the large one. */
  swapped?: boolean;
  /** Makes the small picture a button that trades places with the large one. */
  onSwap?: () => void;
  /** Lets the small picture be dragged to another corner. */
  onCorner?: (corner: RojCorner) => void;
  swapLabel?: string;
}): React.JSX.Element | null {
  if (!picture) return null;
  if (!face) return <Shot uri={picture} style={StyleSheet.absoluteFill} onLoad={onLoad} onError={onError} />;
  if (onSwap) return <Trading picture={picture} face={face} corner={corner} scale={scale} swapped={swapped} onSwap={onSwap} onCorner={onCorner} swapLabel={swapLabel} onLoad={onLoad} onError={onError} />;
  const { x, y } = smallAt(corner);
  return (
    <>
      <Shot uri={picture} style={StyleSheet.absoluteFill} onLoad={onLoad} onError={onError} />
      <View style={[styles.frame, smallFrame(scale), { left: x * scale, top: y * scale }]}>
        <Shot uri={face} style={StyleSheet.absoluteFill} />
      </View>
    </>
  );
}

/** The small picture's frame at `grown` times its size. */
export const smallFrame = (scale: number, grown = 1): { width: number; height: number; borderRadius: number; borderWidth: number } => ({
  width: SMALL.width * scale * grown,
  height: SMALL.height * scale * grown,
  borderRadius: SMALL.radius * scale * grown,
  borderWidth: Math.max(1, SMALL.edge * scale) * grown,
});

function Trading({ picture, face, corner, scale, swapped, onSwap, onCorner, swapLabel, onLoad, onError }: Shots & { picture: string; face: string; swapped: boolean; onSwap: () => void; onCorner?: (corner: RojCorner) => void; swapLabel?: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  const uris = [picture, face] as const;
  const large = swapped ? 1 : 0;
  // Each picture is there twice: grown over the frame, and small in the corner, sharp at that size. `grown` says how
  // far the first has grown out of the corner, `landed` how far the second has landed in it.
  const [grown] = useState(() => uris.map((_, i) => new Animated.Value(i === large ? 1 : 0)));
  const [landed] = useState(() => uris.map((_, i) => new Animated.Value(i === large ? 0 : 1)));
  const { at, handlers, moves } = useCorner({ corner, scale, reduce, onCorner });

  const trade = useEffectEvent((to: number) => {
    const was = 1 - to;
    if (reduce) {
      grown[to]!.setValue(1);
      landed[to]!.setValue(0);
      grown[was]!.setValue(0);
      landed[was]!.setValue(1);
      return undefined;
    }
    const run = Animated.parallel([
      Animated.spring(grown[to]!, { toValue: 1, stiffness: 260, damping: 32, mass: 1, overshootClamping: true, restDisplacementThreshold: 0.001, restSpeedThreshold: 0.01, useNativeDriver: true }),
      timing(landed[to]!, 0, 60),
      springTo(landed[was]!, 1, 'bouncy', LAND_AFTER_MS),
    ]);
    // Covered by the other one, it goes back to the corner unseen.
    run.start(({ finished }) => (finished ? grown[was]!.setValue(0) : undefined));
    return () => {
      run.stop();
      grown[to]!.setValue(1);
      landed[to]!.setValue(0);
      grown[was]!.setValue(0);
      landed[was]!.setValue(1);
    };
  });
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    return trade(large);
  }, [large]);

  const [width, height] = [ROJ_W * scale, ROJ_H * scale];
  const box = smallFrame(scale);
  const cover = smallFrame(scale, COVER);
  const over = { ...cover, left: (width - cover.width) / 2, top: (height - cover.height) / 2 };
  /** From the frame's middle to the small picture's own, for as long as it has not grown. */
  const away = (i: number, axis: 'x' | 'y'): Animated.AnimatedMultiplication<number> =>
    Animated.multiply(Animated.subtract(1, grown[i]!), Animated.add(at[axis], axis === 'x' ? (box.width - width) / 2 : (box.height - height) / 2));

  return (
    <>
      {[large === 0 ? 1 : 0, large].map((i) => (
        <Animated.View
          key={`large-${i}`}
          pointerEvents="none"
          style={[
            styles.frame,
            over,
            {
              opacity: grown[i]!.interpolate({ inputRange: [0, 0.001], outputRange: [0, 1], extrapolate: 'clamp' }),
              transform: [{ translateX: away(i, 'x') }, { translateY: away(i, 'y') }, { scale: grown[i]!.interpolate({ inputRange: [0, 1], outputRange: [1 / COVER, 1] }) }],
            },
          ]}
        >
          <Shot uri={uris[i]!} style={StyleSheet.absoluteFill} onLoad={i === large ? onLoad : undefined} onError={i === large ? onError : undefined} />
        </Animated.View>
      ))}
      <Animated.View style={[styles.small, { width: box.width, height: box.height, transform: [{ translateX: at.x }, { translateY: at.y }] }]} {...handlers}>
        {uris.map((uri, i) => (
          <Animated.View
            key={`small-${i}`}
            pointerEvents="none"
            style={[
              styles.small,
              styles.frame,
              box,
              {
                opacity: landed[i]!.interpolate({ inputRange: [0, 0.35], outputRange: [0, 1], extrapolate: 'clamp' }),
                transform: [{ scale: landed[i]!.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }],
              },
            ]}
          >
            <Shot uri={uri} style={StyleSheet.absoluteFill} />
          </Animated.View>
        ))}
        <Pressable
          onPress={onSwap}
          accessibilityRole="button"
          accessibilityLabel={swapLabel}
          accessibilityActions={moves.actions}
          onAccessibilityAction={(e) => moves.act(e.nativeEvent.actionName)}
          testID="roj-swap"
          style={({ pressed }) => [StyleSheet.absoluteFill, { borderRadius: box.borderRadius }, pressed && styles.held]}
        />
      </Animated.View>
    </>
  );
}

/** Where the small picture stands: in its corner, under the finger that drags it, or springing to the corner it was let go near. */
function useCorner({ corner, scale, reduce, onCorner }: { corner?: RojCorner; scale: number; reduce: boolean; onCorner?: (corner: RojCorner) => void }) {
  const { t } = useI18n();
  const now: RojCorner = corner ?? 'top-left';
  const home = smallAt(now);
  const [at] = useState(() => new Animated.ValueXY({ x: home.x * scale, y: home.y * scale }));
  const samples = useRef({ x: new DragSamples(), y: new DragSamples() }).current;

  const spring = (to: RojCorner, velocity: { x: number; y: number }): void => {
    const { x, y } = smallAt(to);
    if (reduce) {
      at.setValue({ x: x * scale, y: y * scale });
      return;
    }
    Animated.parallel([releaseSpring(at.x, x * scale, velocity.x), releaseSpring(at.y, y * scale, velocity.y)]).start();
  };
  // A corner given from outside, or another size of screen.
  const first = useRef(true);
  const flicked = useRef({ x: 0, y: 0 });
  const settle = useEffectEvent(spring);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    settle(now, flicked.current);
    flicked.current = { x: 0, y: 0 };
  }, [now, scale]);

  const letGo = (moved: { x: number; y: number }): void => {
    const velocity = { x: samples.x.velocity(), y: samples.y.velocity() };
    const to = cornerAt({
      x: home.x + SMALL.width / 2 + (moved.x + velocity.x * FLICK_AHEAD) / scale,
      y: home.y + SMALL.height / 2 + (moved.y + velocity.y * FLICK_AHEAD) / scale,
    });
    if (to === now) {
      spring(now, velocity);
      return;
    }
    haptic('select');
    flicked.current = velocity;
    onCorner?.(to);
  };
  const drag = (moved: { x: number; y: number }): void => {
    samples.x.add(moved.x);
    samples.y.add(moved.y);
    at.setValue({ x: home.x * scale + moved.x, y: home.y * scale + moved.y });
  };
  const latest = useRef({ drag, letGo });
  useEffect(() => {
    latest.current = { drag, letGo };
  });

  const movable = onCorner !== undefined;
  const handlers = useMemo(() => {
    if (!movable) return {};
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.hypot(g.dx, g.dy) > TAP_REACH,
      onMoveShouldSetPanResponderCapture: (_, g) => Math.hypot(g.dx, g.dy) > TAP_REACH,
      onPanResponderGrant: () => at.stopAnimation(),
      onPanResponderMove: (_, g) => latest.current.drag({ x: g.dx, y: g.dy }),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => latest.current.letGo({ x: g.dx, y: g.dy }),
      onPanResponderTerminate: (_, g) => latest.current.letGo({ x: g.dx, y: g.dy }),
    }).panHandlers;
  }, [movable, at]);

  // A screen reader moves it a corner at a time.
  const ways = movable ? WAYS.filter((way) => cornerBeside(now, way) !== now) : [];
  const moves = {
    actions: ways.map((way) => ({ name: way, label: t(MOVE_LABEL[way]) })),
    act: (name: string): void => {
      const way = ways.find((w) => w === name);
      if (way) onCorner?.(cornerBeside(now, way));
    },
  };
  return { at, handlers, moves };
}

function Shot({ uri, style, onLoad, onError }: { uri: string; style: StyleProp<ImageStyle>; onLoad?: () => void; onError?: () => void }): React.JSX.Element {
  return <Image source={{ uri }} style={style} resizeMode="cover" fadeDuration={0} onLoad={onLoad} onError={onError} {...decorative()} />;
}

const styles = StyleSheet.create({
  frame: { position: 'absolute', overflow: 'hidden', borderColor: '#FFFFFF', backgroundColor: '#17242B' },
  small: { position: 'absolute', left: 0, top: 0 },
  held: { backgroundColor: 'rgba(23,36,43,0.24)' },
});
