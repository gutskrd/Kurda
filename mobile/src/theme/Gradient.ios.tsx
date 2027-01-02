import { View, type LinearGradientValue } from 'react-native';
import type { GradientProps, GradientWay } from './Gradient';

export type { GradientProps, GradientWay } from './Gradient';

/** As angles from straight up; a phone's page is about this much taller than it is wide. */
const ANGLES = { down: '180deg', right: '90deg', left: '270deg', across: '155deg' } as const;

/**
 * Colours running into each other on an iPhone (`Gradient`), worked out by the graphics chip as they are shown. The
 * library's own paints them into a picture as large as the view and keeps that twice: 24 MB for the ground of one page.
 */
export function Gradient({ colors, locations, way, style, children, ...rest }: GradientProps): React.JSX.Element {
  return (
    <View {...rest} style={[style, { experimental_backgroundImage: [inked(colors, locations, way)] }]}>
      {children}
    </View>
  );
}

export function inked(colors: GradientProps['colors'], locations?: GradientProps['locations'], way: GradientWay = 'down'): LinearGradientValue {
  const colorStops = colors.map((color, i) => (locations?.[i] === undefined ? { color } : { color, positions: [`${locations[i] * 100}%`] }));
  return { type: 'linear-gradient', direction: ANGLES[way], colorStops };
}
