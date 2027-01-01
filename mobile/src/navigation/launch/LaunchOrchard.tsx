import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { LOGO_GREEN, LOGO_GROUND, LOGO_ROOM } from '@kurda/shared';
import DEER from '../../../assets/launch-deer.webp';
import SPLASH from '../../../assets/splash-icon.png';
import { timing } from '../../theme/animate';
import { useDayLogo } from '../../theme/dayLogo';
import { LOGO_FACES } from '../../theme/logoFaces';
import { duration } from '../../theme/motion';
import { useAnimated } from '../../theme/useAnimated';
import { OrchardScene } from './OrchardScene';
import { ORCHARD, orchardOf, orchardTracks, type Orchard } from './orchard';
import { LAUNCH, SPLASH_CORNER, SPLASH_DEER, SPLASH_IMAGE_WIDTH, SPLASH_TILE } from './splash';
import type { Track } from './track';

/** Down at the apple, in his drawing's terms, as he peeks and as he bites. */
const AT_APPLE = { x: -0.2, y: 1 } as const;

/** Where everything stands on a page this big. */
export const orchardPage = (width: number, height: number): Orchard => orchardOf(width, height, SPLASH_IMAGE_WIDTH * SPLASH_TILE);

/**
 * The opening with the apple (orchard.ts): the lesson road's scene, big. Hevalo peeks out from behind an apple bough at
 * the page's edge and takes one bite of the apple, and the name comes in. One clock on the native side moves all of it,
 * so it stays smooth while the app starts behind it. Until it `plays`, the splash's own picture stands there and nothing
 * else is made, as most openings give way before that; on one of the logo's own days the picture then takes on that day's
 * face for a moment, before he draws back out of it. `leave` runs from 0 to 1 once the app is ready: the name fades and he
 * draws back out the way he came, the bough after him.
 * `waiting` runs from 0 to 1 as what the launch waits on takes the place of the line under the name. `still` is the scene
 * as it ends, fading in, for Reduce Motion. A screen reader hears the name and the line only.
 */
export function LaunchOrchard({
  page,
  still,
  plays,
  leave,
  waiting,
  onDrawn,
}: {
  page: Orchard;
  still: boolean;
  plays: boolean;
  leave: Animated.Value;
  waiting: Animated.Value;
  onDrawn?: () => void;
}): React.JSX.Element {
  const clock = useAnimated(0);
  /** The still scene over the splash's picture. */
  const shown = useAnimated(0);
  const [icon, setIcon] = useState(true);
  const [look, setLook] = useState<{ x: number; y: number } | null>(null);
  const [eating, setEating] = useState(false);
  // Settled once the scene plays, so a face heard of late never comes in halfway.
  const mood = useDayLogo();
  const [face, setFace] = useState(mood);
  const read = useRef({ splash: false, tile: still }).current;
  /** A picture has been read, or never will be; both of them, and the splash may go. */
  const drew = (which: 'splash' | 'tile') => () => {
    read[which] = true;
    if (read.splash && read.tile) onDrawn?.();
  };
  const dressed = useAnimated(0);
  useEffect(() => {
    if (!plays) setFace(mood);
  }, [mood, plays]);

  useEffect(() => {
    if (!plays) return;
    if (still) {
      clock.stopAnimation();
      clock.setValue(ORCHARD.end);
      const fade = timing(shown, 1, duration.slow);
      fade.start(({ finished }) => finished && setIcon(false));
      return () => fade.stop();
    }
    const scene = Animated.timing(clock, { toValue: ORCHARD.end, duration: ORCHARD.end, easing: Easing.linear, useNativeDriver: true });
    const wait = face ? LAUNCH.faceMs : 0;
    const run = face ? Animated.sequence([timing(dressed, 1, LAUNCH.faceInMs), Animated.delay(wait - LAUNCH.faceInMs), scene]) : scene;
    run.start();
    const beats: [number, () => void][] = [
      [ORCHARD.look, () => (setLook(AT_APPLE), setEating(true))],
      [ORCHARD.lean, () => setIcon(false)],
      [ORCHARD.bite + 60, () => setLook(null)],
    ];
    const timers = beats.map(([at, go]) => setTimeout(go, wait + at));
    return () => {
      run.stop();
      timers.forEach(clearTimeout);
    };
  }, [clock, dressed, face, plays, shown, still]);

  const away = useMemo(() => ({ opacity: leave.interpolate({ inputRange: [0, 0.5], outputRange: [1, 0], extrapolate: 'clamp' }) }), [leave]);
  const tracks = useMemo(() => (plays ? orchardTracks(page) : null), [page, plays]);
  const moves = useMemo(() => {
    if (!tracks) return null;
    const plain = (t: Track) => clock.interpolate({ ...t, extrapolate: 'clamp' });
    return {
      splash: {
        opacity: still
          ? shown.interpolate({ inputRange: [0, 1], outputRange: [1, 0] })
          : Animated.multiply(plain(tracks.splash), dressed.interpolate({ inputRange: [0, 0.6], outputRange: [1, 0], extrapolate: 'clamp' })),
      },
      // A new face comes in with a small swell.
      tile: { transform: [{ scale: plain(tracks.tile.scale) }, { scale: dressed.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 1.08, 1] }) }] },
      deer: { transform: [{ translateX: plain(tracks.tile.deer.x) }, { translateY: plain(tracks.tile.deer.y) }] },
    };
  }, [clock, dressed, shown, still, tracks]);

  /** More of him than the tile shows, so he has a neck to draw back. */
  const deer = face
    ? { left: -LOGO_ROOM * page.tile, top: -LOGO_ROOM * page.tile, width: (1 + 2 * LOGO_ROOM) * page.tile, height: (1 + 2 * LOGO_ROOM) * page.tile }
    : { left: 0, top: 0, width: SPLASH_DEER * page.tile, height: SPLASH_DEER * page.tile };
  const tile = { left: (page.width - page.tile) / 2, top: (page.height - page.tile) / 2, width: page.tile, height: page.tile };
  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {icon ? (
          <Animated.View style={[StyleSheet.absoluteFill, away]}>
            {/* The tile is cut to its own round shape, so he goes back inside it. */}
            {still ? null : (
              <Animated.View
                style={[styles.tile, tile, { borderRadius: SPLASH_CORNER * page.tile, backgroundColor: face ? LOGO_GROUND[face] : LOGO_GREEN }, moves?.tile]}
                testID="launch-icon"
              >
                <Animated.Image source={face ? LOGO_FACES[face] : DEER} resizeMode="stretch" style={[styles.at, deer, moves?.deer]} onLoadEnd={drew('tile')} />
              </Animated.View>
            )}
            {/* The splash's own picture first, so nothing jumps as the app takes over. */}
            <Animated.Image
              source={SPLASH}
              resizeMode="contain"
              style={[styles.at, { width: SPLASH_IMAGE_WIDTH, height: SPLASH_IMAGE_WIDTH, left: (page.width - SPLASH_IMAGE_WIDTH) / 2, top: (page.height - SPLASH_IMAGE_WIDTH) / 2 }, moves?.splash]}
              onLoadEnd={drew('splash')}
              testID="launch-picture"
            />
          </Animated.View>
        ) : null}
      </View>
      {tracks ? <OrchardScene page={page} tracks={tracks} still={still} clock={clock} shown={shown} leave={leave} waiting={waiting} look={look} eating={eating} /> : null}
    </>
  );
}

const styles = StyleSheet.create({
  at: { position: 'absolute' },
  tile: { position: 'absolute', overflow: 'hidden' },
});
