import { useEffect, useRef } from 'react';
import { Animated, Image, View } from 'react-native';
import { LOGO_GREEN, LOGO_GROUND, LOGO_ROOM, type LogoMood } from '@kurda/shared';
import ICON from '../../assets/logo-mark.png';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { springTo, timing } from './animate';
import { useDayLogo } from './dayLogo';
import { LOGO_FACES } from './logoFaces';
import { duration } from './motion';
import { useAnimated } from './useAnimated';

/**
 * Hevalo as on the app's icon, looking in from the side on its green, his neck running out of the frame: a rounded
 * square as the phone draws its icons, or `round` where a face would be. On the logo's own days (dayLogo.ts) he wears that
 * day's face. With `hop` he hops each time it changes, except under Reduce Motion.
 */

/** The phone's own icons are rounded by this share of their side. */
const CORNER = 0.225;
const HOP = 0.08;
/** In a circle he stands a little smaller, so its edge takes nothing of his antlers. */
const IN_CIRCLE = 0.94;

export function HevaloIcon({
  size,
  round = false,
  hop = 0,
  mood: asked,
  testID,
}: {
  size: number;
  round?: boolean;
  hop?: number;
  /** One face whatever the day, null being the usual one. */
  mood?: LogoMood | null;
  testID?: string;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const today = useDayLogo();
  const mood = asked === undefined ? today : asked;
  const up = useAnimated(0);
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
  const side = (round ? size * IN_CIRCLE : size) * (mood ? 1 + 2 * LOGO_ROOM : 1);
  return (
    <Animated.View style={{ transform: [{ translateY }] }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID={testID}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size * (round ? 0.5 : CORNER),
          backgroundColor: mood ? LOGO_GROUND[mood] : LOGO_GREEN,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Image source={mood ? LOGO_FACES[mood] : ICON} style={{ width: side, height: side }} />
      </View>
    </Animated.View>
  );
}
