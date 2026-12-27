import { useEffect, useRef } from 'react';
import { Animated, Image, View } from 'react-native';
import { LOGO_GREEN } from '@kurda/shared';
import ICON from '../../assets/logo-mark.png';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { springTo, timing } from './animate';
import { duration } from './motion';

/**
 * Hevalo as on the app's icon, looking in from the side on its green, his neck running out of the frame: a rounded
 * square as the phone draws its icons, or `round` where a face would be. With `hop` he hops each time it changes, except
 * under Reduce Motion.
 */

/** The phone's own icons are rounded by this share of their side. */
const CORNER = 0.225;
const HOP = 0.08;
/** In a circle he stands a little smaller, so its edge takes nothing of his antlers. */
const IN_CIRCLE = 0.94;

export function HevaloIcon({ size, round = false, hop = 0, testID }: { size: number; round?: boolean; hop?: number; testID?: string }): React.JSX.Element {
  const reduce = useReducedMotion();
  const up = useRef(new Animated.Value(0)).current;
  const last = useRef(hop);
  useEffect(() => {
    if (hop === last.current) return;
    last.current = hop;
    if (reduce) return;
    const run = Animated.sequence([timing(up, 1, duration.quick), springTo(up, 0, 'bouncy')]);
    run.start();
    return () => run.stop();
  }, [hop, reduce, up]);
  const translateY = up.interpolate({ inputRange: [0, 1], outputRange: [0, -size * HOP] });
  const side = round ? size * IN_CIRCLE : size;
  return (
    <Animated.View style={{ transform: [{ translateY }] }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size * (round ? 0.5 : CORNER),
          backgroundColor: LOGO_GREEN,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Image source={ICON} style={{ width: side, height: side }} />
      </View>
    </Animated.View>
  );
}
