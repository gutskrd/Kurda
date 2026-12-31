import { useEffect } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { CameraView } from 'expo-camera';
import { LensView, type LensSide } from '../../modules/hevalo-lens';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { timing } from '../theme/animate';
import { useAnimated } from '../theme/useAnimated';
import { PICTURE_SIZE } from './CameraParts';
import type { Lens } from './useLens';

/** How long a side takes to come out of the dark once it shows. */
const DAWN_MS = 220;

/** What one side of the camera sees, filling its place; dark until it shows, so a camera that starts never flashes. */
export function LensPicture({ lens, side }: { lens: Lens; side: LensSide }): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const on = lens.sides.includes(side);
  const shows = on && lens.ready;
  const dawn = useAnimated(shows ? 1 : 0);
  useEffect(() => {
    if (!shows || reduce) {
      dawn.setValue(shows ? 1 : 0);
      return undefined;
    }
    const run = timing(dawn, 1, DAWN_MS);
    run.start();
    return () => run.stop();
  }, [shows, reduce, dawn]);
  if (!on) return null;
  const { spare } = lens;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {spare ? (
        <CameraView
          // Each side is a camera of its own, so it is known when that side is ready.
          key={side}
          ref={spare.view}
          style={StyleSheet.absoluteFill}
          facing={side}
          mirror
          flash={spare.light && side === 'back' ? 'auto' : 'off'}
          pictureSize={PICTURE_SIZE}
          onCameraReady={() => spare.onReady(side)}
          onMountError={spare.onBroken}
        />
      ) : LensView ? (
        <LensView side={side} style={StyleSheet.absoluteFill} />
      ) : null}
      <Animated.View style={[StyleSheet.absoluteFill, styles.night, { opacity: dawn.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]} />
    </View>
  );
}

const styles = StyleSheet.create({ night: { backgroundColor: '#17242B' } });
