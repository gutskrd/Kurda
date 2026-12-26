import { useEffect, useMemo, type ReactNode } from 'react';
import { Animated, Easing, type ViewStyle } from 'react-native';
import { giftLoopMoves, type GiftLoopKey, type GiftLoopLayer } from '@kurda/shared';
import { Picture } from '../theme/Picture';
import { pointOrigin } from '../theme/turnPoint';

/**
 * The pieces every living picture on the phone is played with (shared art/gift-loop.ts): a clock for each length of
 * round, run on the native driver only while the picture plays, and each part as its own picture moved along its keys.
 * `unit` is points per frame unit, so the same keys hold for a gift's 120-unit square and a background's grid.
 */

/** A clock (0 to 1) for each length of round among `layers`, running only while `playing`; stopped, it rests at 0. */
export function useLoopClocks(layers: readonly GiftLoopLayer[], playing: boolean): Map<number, Animated.Value> {
  const clocks = useMemo(() => new Map(layers.map((layer) => [layer.ms, new Animated.Value(0)])), [layers]);
  useEffect(() => {
    if (!playing) return;
    const runs = [...clocks].map(([ms, value]) =>
      Animated.loop(Animated.timing(value, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true, isInteraction: false })),
    );
    runs.forEach((r) => r.start());
    return () => {
      runs.forEach((r) => r.stop());
      // Stopped on the round's first frame, which is the still.
      clocks.forEach((value) => value.setValue(0));
    };
  }, [playing, clocks]);
  return clocks;
}

type Motion = Animated.WithAnimatedObject<ViewStyle>;

/** One layer in its own box over the frame, moved, turned and scaled about its origin along its keys. */
export function LoopPart({ src, onLoad, onError, ...part }: { layer: GiftLoopLayer; src: string; unit: number; clock: Animated.Value; onLoad: () => void; onError: () => void }): React.JSX.Element {
  const [, , w, h] = part.layer.box;
  return (
    <MovingPart {...part}>
      <Picture uri={src} style={{ width: w * part.unit, height: h * part.unit }} onLoad={onLoad} onError={onError} />
    </MovingPart>
  );
}

/** The place and the movement of one layer, around whatever draws it. */
export function MovingPart({ layer, unit, clock, children }: { layer: GiftLoopLayer; unit: number; clock: Animated.Value; children: ReactNode }): React.JSX.Element {
  const motion = useMemo(() => styleOf(layer, clock, unit), [layer, clock, unit]);
  const [x, y, w, h] = layer.box;
  const [ox, oy] = layer.origin;
  const place: ViewStyle = { position: 'absolute', left: x * unit, top: y * unit, width: w * unit, height: h * unit, transformOrigin: pointOrigin((ox - x) * unit, (oy - y) * unit) };
  return (
    <Animated.View style={[place, motion]} pointerEvents="none">
      {children}
    </Animated.View>
  );
}

/** A layer's keys as a style on its clock running 0 to 1: only what changes along them is interpolated. */
function styleOf(layer: GiftLoopLayer, clock: Animated.Value, unit: number): Motion {
  const keys = layer.keys;
  const inputRange = keys.map((k) => k.at);
  const along = (pick: (k: GiftLoopKey) => number): Animated.AnimatedInterpolation<number> | number => {
    const out = keys.map(pick);
    return out.every((v) => v === out[0]) ? (out[0] ?? 0) : clock.interpolate({ inputRange, outputRange: out, extrapolate: 'clamp' });
  };
  const opacity = along((k) => k.o);
  if (!giftLoopMoves(layer)) return { opacity } as Motion;
  const rots = keys.map((k) => k.rot);
  const rotate = rots.every((v) => v === rots[0]) ? `${rots[0] ?? 0}deg` : clock.interpolate({ inputRange, outputRange: rots.map((r) => `${r}deg`), extrapolate: 'clamp' });
  const p = layer.plane;
  const turn = p ? [{ rotate: `${p.tilt}deg` }, { scaleY: p.squash }, { rotate }, { scaleY: 1 / p.squash }, { rotate: `${-p.tilt}deg` }] : [{ rotate }];
  return {
    opacity,
    transform: [{ translateX: along((k) => k.x * unit) }, { translateY: along((k) => k.y * unit) }, ...turn, { scaleX: along((k) => k.sx) }, { scaleY: along((k) => k.sy) }],
  } as Motion;
}
