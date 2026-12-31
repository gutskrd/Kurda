import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { type GardenLight, type GardenPictureName } from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { useGardenStill } from './calm';
import { Lit, UNSEEN } from './Lit';
import { GARDEN_PICTURE_FILES } from './pictureFiles';
import { useAnimated } from '../theme/useAnimated';

/** How a building springs when a stone is laid on it. */
const LAID_MS = 460;
/** One breath of its fire, or of the flour in the air, and how far it fades. */
const WORK_MS = 900;
const WORK_LOW = 0.72;
/** What moves while a place is at work; bread on its cloth and flour at its door lie still. */
const MOVES: ReadonlySet<GardenPictureName> = new Set(['build-fire', 'build-dust']);

interface Placed {
  position: 'absolute';
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The oven or the mill on the meadow as far as its stones reach, with its fire, its bread or its flour painted over it.
 * It springs once each time a stone is laid. Its fire gives its own light, so the hour's is never laid over that.
 */
export function GardenBuilding({
  picture,
  box,
  over,
  light,
  testID,
}: {
  picture: GardenPictureName;
  box: Placed;
  over: ReadonlyArray<{ picture: GardenPictureName; box: Placed }>;
  light: GardenLight | null;
  testID: string;
}): React.JSX.Element {
  const reduce = useReducedMotion();
  const size = useAnimated(1);
  const was = useRef(picture);
  useEffect(() => {
    if (was.current === picture) return;
    was.current = picture;
    if (reduce) return;
    size.setValue(0.86);
    Animated.timing(size, { toValue: 1, duration: LAID_MS, easing: Easing.out(Easing.back(2.4)), useNativeDriver: true }).start();
  }, [picture, reduce, size]);
  return (
    <>
      <Animated.View {...UNSEEN} style={[box, styles.foot, { transform: [{ scale: size }] }]}>
        <Lit source={GARDEN_PICTURE_FILES[picture]} style={styles.fill} light={light} testID={testID} />
      </Animated.View>
      {over.map((o) =>
        MOVES.has(o.picture) ? (
          <AtWork key={o.picture} picture={o.picture} box={o.box} />
        ) : (
          <View key={o.picture} {...UNSEEN} style={o.box}>
            <Lit source={GARDEN_PICTURE_FILES[o.picture]} style={styles.fill} light={light} testID={`garden-over-${o.picture}`} />
          </View>
        ),
      )}
    </>
  );
}

/** The fire in the oven, or the flour over the millstones, breathing while the place works; still under Reduce Motion and in a calm garden. */
function AtWork({ picture, box }: { picture: GardenPictureName; box: Placed }): React.JSX.Element {
  const still = useGardenStill();
  const alive = useMotionAlive() && !still;
  const breath = useAnimated(0);
  useEffect(() => {
    if (!alive) return;
    const ease = Easing.inOut(Easing.sin);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breath, { toValue: 1, duration: WORK_MS, easing: ease, useNativeDriver: true }),
        Animated.timing(breath, { toValue: 0, duration: WORK_MS, easing: ease, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      breath.setValue(0);
    };
  }, [alive, breath]);
  return (
    <Animated.Image
      {...UNSEEN}
      source={GARDEN_PICTURE_FILES[picture]}
      style={[box, { opacity: breath.interpolate({ inputRange: [0, 1], outputRange: [1, WORK_LOW] }) }]}
      testID={`garden-over-${picture}`}
    />
  );
}

const styles = StyleSheet.create({
  // Sized outright: a picture's own size would otherwise win over filling its box.
  fill: { position: 'absolute', left: 0, top: 0, width: '100%', height: '100%' },
  foot: { transformOrigin: '50% 90%' },
});
