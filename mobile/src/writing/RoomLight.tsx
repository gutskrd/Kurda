import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Moving, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * The room with the lights out, over a sheet being written on: dark everywhere but a wide fan of warm light thrown up
 * from the lamp on the carriage's head, brightest at the lamp and dimming the further it reaches, so the line being
 * typed and the few above it read as ink on lit paper and the rest of the page falls away into the dark. It rides
 * with the head along the rod, and with the rod down the sheet. Decoration only.
 */

export interface RoomLightProps {
  /** Where the head and the rod are on the sheet, in points, as the carriage moves them. */
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** Where the lamp is beside that point. */
  lampX?: number;
  lampY?: number;
  /** The sheet's width and length, in points. */
  width: number;
  height: number;
  /** How far straight up the light carries before the dark takes over. */
  reach: number;
}

/** The dark of the room, and the lamp's warm light. */
export const ROOM_DARK = '#1d1618';
export const LAMP_WARM = '#ffe3ab';
/** How much wider than tall the fan is: wide enough to light a line either side of the head, as the reference does. */
const SPREAD = 2.3;
/** The room at its darkest, away from the lamp: the page still faintly there. */
const DEEPEST = 0.86;

export const RoomLight = memo(function RoomLight({ x, y, lampX = 0, lampY = 0, width, height, reach }: RoomLightProps): React.JSX.Element | null {
  const ride = useAnimatedStyle(() => ({ transform: [{ translateX: x.get() }, { translateY: y.get() }] }));
  if (width <= 0 || height <= 0) return null;
  // Wide enough that the head can go to either end of the rod and the room still reaches past both edges.
  const span = width + 8;
  const core = Math.max(10, reach * 0.09);
  // The light is painted on as much of the room as it reaches; the rest is one even dark above and below.
  const [over, under] = [Math.ceil(reach) + 2, Math.ceil(core) + 2];
  const tall = over + under;
  const cx = span + lampX;
  const cy = over;
  // The light is a circle resting on the lamp and stretched sideways, its focus at the lamp: every ring of it touches
  // the lamp, so it is brightest there, reaches furthest straight up and falls off smoothly towards the level of the
  // lamp on either side, with no edge drawn anywhere.
  const r = reach / 2;
  const stretch = `translate(${cx} ${cy}) scale(${SPREAD} 1) translate(${-cx} ${-cy})`;
  const fan = { cx, cy: cy - r, r, fx: cx, fy: cy - r * 0.04, gradientUnits: 'userSpaceOnUse' as const, gradientTransform: stretch };
  const dark = { position: 'absolute', left: 0, right: 0, height, backgroundColor: ROOM_DARK, opacity: DEEPEST } as const;
  return (
    <Moving.View pointerEvents="none" style={[styles.room, { left: -span, top: lampY - over, width: span * 2, height: tall }, ride]} testID="writing-room">
      <View style={[dark, { bottom: tall }]} />
      <Svg width={span * 2} height={tall}>
        <Defs>
          <RadialGradient id="hv-room-warm" {...fan}>
            <Stop offset="0" stopColor={LAMP_WARM} stopOpacity={0.62} />
            <Stop offset="0.25" stopColor={LAMP_WARM} stopOpacity={0.3} />
            <Stop offset="0.6" stopColor={LAMP_WARM} stopOpacity={0.08} />
            <Stop offset="1" stopColor={LAMP_WARM} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="hv-room-dark" {...fan}>
            <Stop offset="0" stopColor={ROOM_DARK} stopOpacity={0} />
            <Stop offset="0.3" stopColor={ROOM_DARK} stopOpacity={0.1} />
            <Stop offset="0.55" stopColor={ROOM_DARK} stopOpacity={0.38} />
            <Stop offset="0.8" stopColor={ROOM_DARK} stopOpacity={0.7} />
            <Stop offset="1" stopColor={ROOM_DARK} stopOpacity={DEEPEST} />
          </RadialGradient>
          <RadialGradient
            id="hv-room-core"
            cx={cx}
            cy={cy}
            r={core}
            gradientUnits="userSpaceOnUse"
            gradientTransform={`translate(${cx} ${cy}) scale(2.4 1) translate(${-cx} ${-cy})`}
          >
            <Stop offset="0" stopColor="#fff7e2" stopOpacity={0.85} />
            <Stop offset="0.45" stopColor={LAMP_WARM} stopOpacity={0.3} />
            <Stop offset="1" stopColor={LAMP_WARM} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={span * 2} height={tall} fill="url(#hv-room-warm)" />
        <Rect x={0} y={0} width={span * 2} height={tall} fill="url(#hv-room-dark)" />
        <Rect x={cx - core * 2.4} y={cy - core} width={core * 4.8} height={core * 2} fill="url(#hv-room-core)" />
      </Svg>
      <View style={[dark, { top: tall }]} />
    </Moving.View>
  );
});

const styles = StyleSheet.create({
  room: { position: 'absolute' },
});
