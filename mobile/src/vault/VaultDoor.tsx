import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, View, type ViewStyle } from 'react-native';
import { SvgXml } from 'react-native-svg';
import {
  VAULT_DOOR_PARTS,
  VAULT_OPEN_REDUCED_MS,
  vaultDoorDrawing,
  vaultDoorSvg,
  vaultOpenPlay,
  type GiftLoopKey,
  type VaultDoorPart,
} from '@kurda/shared';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { haptic } from '../feedback/haptics';
import { pointOrigin } from '../theme/turnPoint';

type Motion = Animated.WithAnimatedObject<ViewStyle>;

/** A layer's track as a style on the play's clock, running 0 to 1; what never changes along it stays a number. */
function styleOf(keys: readonly GiftLoopKey[], clock: Animated.Value): Motion {
  const inputRange = keys.map((k) => k.at);
  const along = (pick: (k: GiftLoopKey) => number): Animated.AnimatedInterpolation<number> | number => {
    const out = keys.map(pick);
    return out.every((v) => v === out[0]) ? (out[0] ?? 0) : clock.interpolate({ inputRange, outputRange: out, extrapolate: 'clamp' });
  };
  const rots = keys.map((k) => k.rot);
  const rotate = rots.every((v) => v === rots[0]) ? `${rots[0] ?? 0}deg` : clock.interpolate({ inputRange, outputRange: rots.map((r) => `${r}deg`), extrapolate: 'clamp' });
  return { opacity: along((k) => k.o), transform: [{ rotate }, { scaleX: along((k) => k.sx) }, { scaleY: along((k) => k.sy) }] } as Motion;
}

/**
 * Xezîne's door (shared art/vault-door.ts), decorative beside the words that name it. `locked` hangs it on the member's
 * padlock; `open` stands it open on the room, and with `play` the latch lifts and the leaves swing in first, once, as the
 * vault is entered, felt as the latch lifts and as it stands open. Under Reduce Motion the open door only fades in.
 */
export function VaultDoor({ state, size, play = false, testID }: { state: 'locked' | 'open'; size: number; play?: boolean; testID?: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  const moving = play && state === 'open' && !reduce;
  const unit = size / 120;
  const still = useMemo(() => (moving ? null : vaultDoorSvg({ state, size, title: '' })), [moving, state, size]);
  const drawing = useMemo(() => (moving ? vaultDoorDrawing({ idPrefix: 'vault-door-' }) : null), [moving]);
  const clock = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(play && state === 'open' ? 0 : 1)).current;

  useEffect(() => {
    if (moving) {
      const opening = vaultOpenPlay();
      const run = Animated.timing(clock, { toValue: 1, duration: opening.ms, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
      run.start();
      const timers = opening.haptics.map((beat) => setTimeout(() => haptic(beat.event), beat.ms));
      return () => {
        run.stop();
        timers.forEach(clearTimeout);
      };
    }
    const shown = Animated.timing(fade, { toValue: 1, duration: VAULT_OPEN_REDUCED_MS, useNativeDriver: true });
    shown.start();
    return () => shown.stop();
  }, [moving, clock, fade]);

  const layer = (id: VaultDoorPart): React.JSX.Element | null => {
    if (!drawing) return null;
    const { box, markup } = drawing.layers[id];
    const [px, py] = drawing.pivots[id];
    const place: ViewStyle = {
      position: 'absolute',
      left: box.x * unit,
      top: box.y * unit,
      width: box.w * unit,
      height: box.h * unit,
      transformOrigin: pointOrigin((px - box.x) * unit, (py - box.y) * unit),
    };
    const xml = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box.x} ${box.y} ${box.w} ${box.h}">${markup}</svg>`;
    return (
      <Animated.View key={id} style={[place, styleOf(vaultOpenPlay().tracks[id], clock)]} pointerEvents="none">
        <SvgXml xml={xml} width={box.w * unit} height={box.h * unit} />
      </Animated.View>
    );
  };

  return (
    <View
      style={{ width: size, height: size }}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID}
    >
      {still ? (
        <Animated.View style={{ opacity: fade }}>
          <SvgXml xml={still} width={size} height={size} />
        </Animated.View>
      ) : (
        VAULT_DOOR_PARTS.map(layer)
      )}
    </View>
  );
}
