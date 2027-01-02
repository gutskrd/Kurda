import { useEffect, useMemo } from 'react';
import { Animated, Easing, type ViewStyle } from 'react-native';
import type { EndlessProps } from './Endless';
import { goesAnywhere, inPlane, stepsOf, type Pose, type Round } from './round';
import { shareOrigin } from './turnPoint';
import { useAnimated } from './useAnimated';

const MIDDLE = [0.5, 0.5] as const;

/** An endless movement the app's own loop goes through (`Endless`): on Android, in a browser, and in an iPhone build without the phone's own. */
export function EndlessSteps({ round, on, phase = 0, about = MIDDLE, style, children, ...rest }: EndlessProps): React.JSX.Element {
  const clock = useAnimated(0);
  const moving = on && goesAnywhere(round);
  useEffect(() => {
    if (!moving) return;
    clock.setValue(0);
    const rounds = Animated.loop(Animated.timing(clock, { toValue: 1, duration: round.ms, easing: Easing.linear, useNativeDriver: true, isInteraction: false }));
    rounds.start();
    return () => rounds.stop();
  }, [moving, round.ms, clock]);
  const moves = useRoundOn(clock, round, { phase, about });
  return (
    <Animated.View {...rest} style={[style, moving ? moves : null]}>
      {children}
    </Animated.View>
  );
}

/** A round as a style on a clock that runs from 0 to 1, for one that is gone through once as well as for an endless one. */
export function useRoundOn(
  clock: Animated.Value,
  round: Round,
  { phase = 0, about = MIDDLE }: Pick<EndlessProps, 'phase' | 'about'> = {},
): Animated.WithAnimatedObject<ViewStyle> {
  const [x, y] = about;
  return useMemo(() => {
    const { times: inputRange, poses } = stepsOf(round, phase);
    const along = (name: keyof Pose) => clock.interpolate({ inputRange, outputRange: poses.map((pose) => pose[name]!) });
    const degrees = (name: 'turn' | 'lean') => clock.interpolate({ inputRange, outputRange: poses.map((pose) => `${pose[name]!}deg`) });
    const has = (name: keyof Pose): boolean => poses[0]![name] !== undefined;
    return {
      transformOrigin: shareOrigin(x, y),
      transform: [
        ...(has('x') ? [{ translateX: along('x') }] : []),
        ...(has('y') ? [{ translateY: along('y') }] : []),
        ...(has('turn') ? inPlane({ rotate: degrees('turn') }, round.plane) : []),
        ...(has('lean') ? [{ skewX: degrees('lean') }] : []),
        ...(has('scaleX') ? [{ scaleX: along('scaleX') }] : []),
        ...(has('scaleY') ? [{ scaleY: along('scaleY') }] : []),
      ],
      ...(has('opacity') ? { opacity: along('opacity') } : null),
    };
  }, [round, phase, x, y, clock]);
}
