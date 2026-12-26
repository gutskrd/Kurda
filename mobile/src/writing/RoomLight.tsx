import { memo, useEffect } from 'react';
import { Image, PixelRatio, StyleSheet, View } from 'react-native';
import Moving, { useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import room from '../../assets/writing/room.webp';
import { hexToRgb } from '../a11y/contrast';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { duration } from '../theme/motion';
import { glide } from '../theme/settle';

/**
 * The room with the lights out, over a sheet being written on: dark everywhere but a fan of warm light thrown up from
 * the lamp on the carriage's head, so the line being typed and the few above it read as ink on lit paper and the rest
 * falls away into the dark. It rides with the head along the rod, and with the rod down the sheet. The warmth
 * (`RoomGlow`) lies on the paper, under the ink; the dark (`RoomDark`) lies over everything. Decoration only.
 */

/** Where the head and the rod are on the sheet, in points, as the carriage moves them. */
export interface HeadPlace {
  x: SharedValue<number>;
  y: SharedValue<number>;
}

export interface Lamp {
  /** Where the lamp is beside the head's place on the rod, in points; it stands above the rod. */
  x: number;
  y: number;
  /** What the light's reach is measured by, in points: the sheet's width, up to a hand's. */
  reach: number;
}

export interface RoomLightProps {
  at: HeadPlace;
  lamp: Lamp;
  /** The sheet's width, in points. */
  width: number;
  /** The paper is a dark one, which takes little of the light, or its pale ink could not be read in it. */
  night: boolean;
}

/** The dark of the room, and the lamp's warm light. */
export const ROOM_DARK = '#1d1618';
export const LAMP_WARM = '#ffe3ab';
/** How far the painted dark (scripts/generate-room-light.mjs) spans, in reaches: wide, tall, and down to the lamp. */
const ROOM = { wide: 3.2, tall: 1.35, lamp: 1.2 } as const;
/** How dark it is past the picture: over it, where the fan has nearly faded, and under it, the page still faintly there. */
const FAR_UP = 207 / 255;
const DEEPEST = 219 / 255;

/** How warm the paper is by how far from the lamp, in reaches: traced from the reference, as the dark is. */
const WARM = [
  [0, 0.6],
  [0.06, 0.5],
  [0.3, 0.46],
  [0.5, 0.3],
  [0.85, 0.16],
  [ROOM.lamp, 0.1],
] as const;
/** The share of the light a dark paper takes. */
const NIGHT = 0.4;

/** A sheet's colour as the lamp warms it some way off, for paper that is painted over the writing (SheetTop.tsx). */
export function warmed(sheet: string, night: boolean): string {
  const [paper, light] = [hexToRgb(sheet), hexToRgb(LAMP_WARM)];
  const share = night ? 0.35 * NIGHT : 0.35;
  return `rgb(${(['r', 'g', 'b'] as const).map((c) => Math.round(paper[c] + (light[c] - paper[c]) * share)).join(',')})`;
}

/** Rides with the head, on whole pixels, so that the picture and the plain dark over and under it meet without a line. */
function useWithHead({ x, y }: HeadPlace): ReturnType<typeof useAnimatedStyle> {
  const dots = PixelRatio.get();
  return useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: Math.round(y.get() * dots) / dots }] }));
}

/** The lamp's warmth on the paper. */
export const RoomGlow = memo(function RoomGlow({ at, lamp, width, night }: RoomLightProps): React.JSX.Element | null {
  const ride = useWithHead(at);
  if (width <= 0) return null;
  const r = Math.ceil(lamp.reach * ROOM.lamp);
  // Down to the rod's middle, which hides where it ends.
  const top = Math.round(lamp.y) - r;
  const wide = Math.max(r, Math.ceil(width + 8)) * 2;
  return (
    <Moving.View pointerEvents="none" style={[styles.room, { left: Math.round(lamp.x) - wide / 2, top, width: wide, height: -top, opacity: night ? NIGHT : 1 }, ride]} testID="writing-glow">
      <Svg width={wide} height={-top}>
        <Defs>
          <RadialGradient id="hv-room-warm" cx={wide / 2} cy={r} r={r} fx={wide / 2} fy={r} gradientUnits="userSpaceOnUse">
            {WARM.map(([far, warm]) => (
              <Stop key={far} offset={far / ROOM.lamp} stopColor={LAMP_WARM} stopOpacity={warm} />
            ))}
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={wide} height={-top} fill="url(#hv-room-warm)" />
      </Svg>
    </Moving.View>
  );
});

/**
 * The dark round the lamp's fan; `height` is the sheet's length, in points. It is there with the lights on too (`lit`),
 * unseen, so that its picture is ready the moment they go out.
 */
export const RoomDark = memo(function RoomDark({ at, lamp, height, lit }: Pick<RoomLightProps, 'at' | 'lamp'> & { height: number; lit: boolean }): React.JSX.Element | null {
  const ride = useWithHead(at);
  const reduce = useReducedMotion();
  const fallen = useSharedValue(lit ? 1 : 0);
  useEffect(() => fallen.set(reduce ? Number(lit) : glide(Number(lit), duration.quick)), [fallen, lit, reduce]);
  const falls = useAnimatedStyle(() => ({ opacity: fallen.get() }));
  if (height <= 0) return null;
  const [wide, tall] = [Math.round(lamp.reach * ROOM.wide), Math.round(lamp.reach * ROOM.tall)];
  const plain = { position: 'absolute', left: 0, right: 0, height: Math.ceil(height), backgroundColor: ROOM_DARK } as const;
  return (
    <Moving.View
      pointerEvents="none"
      style={[styles.room, { left: Math.round(lamp.x - wide / 2), top: Math.round(lamp.y - lamp.reach * ROOM.lamp), width: wide, height: tall }, ride, falls]}
      testID="writing-room"
    >
      <View style={[plain, { bottom: tall, opacity: FAR_UP }]} />
      <Image source={room} resizeMode="stretch" fadeDuration={0} style={{ width: wide, height: tall }} />
      <View style={[plain, { top: tall, opacity: DEEPEST }]} />
    </Moving.View>
  );
});

const styles = StyleSheet.create({
  room: { position: 'absolute' },
});
