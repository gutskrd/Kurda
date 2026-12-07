import { memo } from 'react';
import { Animated, StyleSheet } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

/**
 * The room with the lights out, over a sheet being written on: dark everywhere but a wide fan of warm light thrown up
 * from the lamp on the carriage's head, so the line being typed and the few above it read as dark ink on lit paper
 * and the rest of the page falls away into the dark. It rides with the head along the rod. Decoration only.
 */

export interface RoomLightProps {
  /** Where the head is along the sheet, in points, as the carriage moves it. */
  x: Animated.Value | Animated.AnimatedInterpolation<number>;
  /** The lamp's height on the sheet, and the sheet's width and length, in points. */
  lampY: number;
  width: number;
  height: number;
  /** How far the light carries before the dark takes over. */
  reach: number;
}

/** The dark of the room, and the lamp's warm light. */
export const ROOM_DARK = '#07080d';
export const LAMP_WARM = '#ffd27e';
/** The fan's edge, in degrees above the level of the lamp: many faint steps, so it fades rather than cuts. */
const EDGES = Array.from({ length: 18 }, (_, i) => 1.5 * (i + 1));

export const RoomLight = memo(function RoomLight({ x, lampY, width, height, reach }: RoomLightProps): React.JSX.Element | null {
  if (width <= 0 || height <= 0) return null;
  // Wide enough that the head can go to either end of the rod and the room still reaches past both edges.
  const span = width + 8;
  const cx = span;
  const below = (deg: number): string => {
    const rise = span * Math.tan((deg * Math.PI) / 180);
    return `M${cx - span} ${lampY - rise}L${cx} ${lampY}L${cx + span} ${lampY - rise}V${height + span}H${cx - span}Z`;
  };
  // The warm light fills everything above the lamp; the dark steps over it give the fan its soft edge.
  const fan = `M${cx - span} ${lampY}V${-span}H${cx + span}V${lampY}Z`;
  return (
    <Animated.View pointerEvents="none" style={[styles.room, { left: -span, width: span * 2, height, transform: [{ translateX: x }] }]} testID="writing-room">
      <Svg width={span * 2} height={height}>
        <Defs>
          <RadialGradient id="hv-room-dark" cx={cx} cy={lampY} r={reach} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={ROOM_DARK} stopOpacity={0} />
            <Stop offset="0.4" stopColor={ROOM_DARK} stopOpacity={0.1} />
            <Stop offset="0.75" stopColor={ROOM_DARK} stopOpacity={0.55} />
            <Stop offset="1" stopColor={ROOM_DARK} stopOpacity={0.86} />
          </RadialGradient>
          <RadialGradient id="hv-room-warm" cx={cx} cy={lampY} r={reach * 0.9} gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={LAMP_WARM} stopOpacity={0.3} />
            <Stop offset="0.6" stopColor={LAMP_WARM} stopOpacity={0.1} />
            <Stop offset="1" stopColor={LAMP_WARM} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Path d={fan} fill="url(#hv-room-warm)" />
        {EDGES.map((deg) => (
          <Path key={deg} d={below(deg)} fill={ROOM_DARK} fillOpacity={0.08} />
        ))}
        <Rect x={0} y={0} width={span * 2} height={height} fill="url(#hv-room-dark)" />
      </Svg>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  room: { position: 'absolute', top: 0 },
});
