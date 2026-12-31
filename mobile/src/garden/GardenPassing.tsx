import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import type { GardenPictureName } from '@kurda/shared';
import { ARC_STEPS, arcOf, type Point } from './arc';
import { UNSEEN } from './Lit';
import { GARDEN_PICTURE_FILES } from './pictureFiles';
import { useAnimated } from '../theme/useAnimated';

/** How high something handed over arcs over the straight way. */
const LIFT = 56;

/** Something on its way over the garden: a thing handed to Hevalo, or the stone laid for it. */
export interface Passing {
  key: number;
  picture: GardenPictureName;
  from: Point;
  to: Point;
  /** how large it is drawn, in points, and how long it takes */
  size: number;
  ms: number;
}

/** The one thing being handed over the garden, in one arc from where it was to where it goes. */
export function GardenPassing({ passing, onLanded }: { passing: Passing; onLanded: () => void }): React.JSX.Element {
  const { picture, from, to, size, ms } = passing;
  const way = useAnimated(0);
  const landed = useRef(onLanded);
  useEffect(() => {
    landed.current = onLanded;
  });
  useEffect(() => {
    const fly = Animated.timing(way, { toValue: 1, duration: ms, easing: Easing.inOut(Easing.quad), useNativeDriver: true });
    fly.start(({ finished }) => finished && landed.current());
    return () => fly.stop();
  }, [way, ms]);
  const arc = arcOf(from, to, LIFT);
  return (
    <View {...UNSEEN} style={[StyleSheet.absoluteFill, styles.layer]}>
      <Animated.Image
        source={GARDEN_PICTURE_FILES[picture]}
        resizeMode="contain"
        style={{
          position: 'absolute',
          left: -size / 2,
          top: -size / 2,
          width: size,
          height: size,
          transform: [
            { translateX: way.interpolate({ inputRange: ARC_STEPS, outputRange: arc.x }) },
            { translateY: way.interpolate({ inputRange: ARC_STEPS, outputRange: arc.y }) },
            { scale: way.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.7, 1.2, 0.85] }) },
          ],
        }}
        testID={`garden-passing-${picture}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({ layer: { zIndex: 2 } });
