import { useEffect, useMemo } from 'react';
import { Animated, Easing } from 'react-native';
import type { EndlessProps } from './Endless';
import { posesOf, STEPS, type Pose } from './round';
import { shareOrigin } from './turnPoint';
import { useAnimated } from './useAnimated';

const MOMENTS = Array.from({ length: STEPS + 1 }, (_, step) => step / STEPS);

/** An endless movement the app's own loop goes through (`Endless`): on Android, in a browser, and in an iPhone build without the phone's own. */
export function EndlessSteps({ round, on, phase = 0, about = [0.5, 0.5], style, children, ...rest }: EndlessProps): React.JSX.Element {
  const moment = useAnimated(0);
  useEffect(() => {
    if (!on) return;
    const way = (part: number) => Animated.timing(moment, { toValue: 1, duration: round.ms * part, easing: Easing.linear, useNativeDriver: true, isInteraction: false });
    const rounds = Animated.loop(way(1));
    // A loop comes back to where it began, so the first round of one that starts on its way is run on its own.
    const first = phase === 0 ? null : way(1 - phase);
    moment.setValue(phase);
    if (!first) rounds.start();
    first?.start(({ finished }) => {
      if (!finished) return;
      moment.setValue(0);
      rounds.start();
    });
    return () => {
      first?.stop();
      rounds.stop();
    };
  }, [on, round.ms, phase, moment]);
  const [x, y] = about;
  const moves = useMemo(() => {
    const poses = posesOf(round);
    const along = (of: (pose: Pose) => number) => moment.interpolate({ inputRange: MOMENTS, outputRange: poses.map(of) });
    const degrees = (of: (pose: Pose) => number) => moment.interpolate({ inputRange: MOMENTS, outputRange: poses.map((pose) => `${of(pose)}deg`) });
    const has = (name: keyof Pose): boolean => poses[0]![name] !== undefined;
    return {
      transformOrigin: shareOrigin(x, y),
      transform: [
        ...(has('x') ? [{ translateX: along((p) => p.x!) }] : []),
        ...(has('y') ? [{ translateY: along((p) => p.y!) }] : []),
        ...(has('turn') ? [{ rotate: degrees((p) => p.turn!) }] : []),
        ...(has('lean') ? [{ skewX: degrees((p) => p.lean!) }] : []),
        ...(has('scaleX') ? [{ scaleX: along((p) => p.scaleX!) }] : []),
        ...(has('scaleY') ? [{ scaleY: along((p) => p.scaleY!) }] : []),
      ],
      ...(has('opacity') ? { opacity: along((p) => p.opacity!) } : null),
    };
  }, [round, x, y, moment]);
  return (
    <Animated.View {...rest} style={[style, on ? moves : null]}>
      {children}
    </Animated.View>
  );
}
