import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { ease } from './animate';
import { duration } from './motion';
import { useAnimated } from './useAnimated';

/**
 * Something that comes and goes in the middle of a page. Room opens for it as it fades in and closes as it fades out,
 * so what is round it moves over instead of jumping. What it held last goes on being drawn while it closes. Under
 * Reduce Motion it is there or it is not.
 */
export function Reveal({
  open,
  gap = 0,
  swap,
  children,
}: {
  open: boolean;
  /** The space its parent keeps between children, which would open at once. */
  gap?: number;
  /** What stands beside it: when that changes as this closes, it has taken this one's place, and this one goes at once. */
  swap?: string;
  children: React.ReactNode;
}): React.JSX.Element | null {
  const reduce = useReducedMotion();
  const share = useAnimated(open ? 1 : 0);
  const [stage, setStage] = useState<'shut' | 'moving' | 'open'>(open ? 'open' : 'shut');
  const [tall, setTall] = useState(0);
  const last = useRef(children);
  if (open) last.current = children;
  const beside = useRef(swap);
  const swapped = beside.current !== swap;
  const still = open ? 'open' : 'shut';
  // Unmeasured, there is no height to close from.
  const atOnce = reduce || (!open && (swapped || tall === 0));
  if (stage !== still && atOnce) setStage(still);
  else if (stage !== still && stage !== 'moving') setStage('moving');

  useEffect(() => {
    beside.current = swap;
  }, [swap]);
  useEffect(() => {
    if (stage !== 'moving') {
      share.setValue(stage === 'open' ? 1 : 0);
      return;
    }
    if (tall === 0) return;
    // A height is no transform, so the native driver cannot carry it.
    const run = Animated.timing(share, { toValue: open ? 1 : 0, duration: duration.base, easing: ease.out, useNativeDriver: false });
    run.start(({ finished }) => {
      if (finished) setStage(open ? 'open' : 'shut');
    });
    return () => run.stop();
  }, [stage, open, tall, share]);

  if (stage === 'shut') return null;
  const moving = stage === 'moving';
  return (
    <Animated.View
      style={
        moving
          ? {
              overflow: 'hidden',
              opacity: share,
              height: share.interpolate({ inputRange: [0, 1], outputRange: [0, tall] }),
              marginTop: share.interpolate({ inputRange: [0, 1], outputRange: [-gap, 0] }),
            }
          : null
      }
      {...(open ? null : decorative())}
    >
      <View style={moving ? styles.apart : null} onLayout={(e) => setTall(e.nativeEvent.layout.height)}>
        {last.current}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  /** At its own height, whatever room there is yet. */
  apart: { position: 'absolute', left: 0, right: 0, top: 0 },
});
