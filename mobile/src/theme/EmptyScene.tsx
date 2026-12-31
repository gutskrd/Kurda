import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { EMPTY_FRAME, emptyScene, type EmptyPart, type EmptySceneName } from '@kurda/shared';
import { useMotionAlive } from '../a11y/useMotionAlive';
import { MovingPart, useLoopClocks } from '../gifts/loopParts';
import { EMPTY_FILES } from './emptyFiles';
import { ease } from './animate';
import { duration } from './motion';
import { useAnimated } from './useAnimated';

/**
 * A small painted scene for a page with nothing on it yet (shared art/empty-scenes.ts): an animal of the garden up to
 * something silly. It comes with the app, so it plays with no connection too. It plays while its screen is in front;
 * under Reduce Motion it stands on its first frame, which tells the joke by itself. Decorative: the words beside it say
 * what the page is for.
 */
export function EmptyScene({ name, width, style, testID }: { name: EmptySceneName; width: number; style?: StyleProp<ViewStyle>; testID?: string }): React.JSX.Element {
  const parts = useMemo(() => emptyScene(name), [name]);
  const [ready, setReady] = useState(false);
  const loaded = useRef(0);
  const shown = useAnimated(0);
  const clocks = useLoopClocks(parts, useMotionAlive() && ready);
  const unit = width / EMPTY_FRAME.w;

  // The parts come in together, once every one of them is there: a scene never builds itself up in front of someone.
  useEffect(() => {
    if (ready) Animated.timing(shown, { toValue: 1, duration: duration.base, easing: ease.out, useNativeDriver: true, isInteraction: false }).start();
  }, [ready, shown]);
  const onDone = (): void => {
    loaded.current += 1;
    if (loaded.current >= parts.length) setReady(true);
  };

  return (
    <Animated.View
      style={[{ width, height: EMPTY_FRAME.h * unit, opacity: shown }, style]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID={testID ?? `empty-scene-${name}`}
    >
      {parts.map((part) => (
        <ScenePart key={part.name} part={part} unit={unit}>
          <MovingPart layer={part} unit={unit} clock={clocks.get(part.ms)!}>
            <Image source={EMPTY_FILES[name][part.name]!} style={{ width: part.box[2] * unit, height: part.box[3] * unit }} fadeDuration={0} onLoad={onDone} onError={onDone} />
          </MovingPart>
        </ScenePart>
      ))}
    </Animated.View>
  );
}

/** A part that shows only inside its own window, such as the bookworm sinking into its book; any other is drawn as it is. */
function ScenePart({ part, unit, children }: { part: EmptyPart; unit: number; children: React.JSX.Element }): React.JSX.Element {
  if (!part.window) return children;
  const [x, y, w, h] = part.window;
  return (
    <View style={[styles.window, { left: x * unit, top: y * unit, width: w * unit, height: h * unit }]}>
      <View style={[styles.inside, { left: -x * unit, top: -y * unit }]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  window: { position: 'absolute', overflow: 'hidden' },
  inside: { position: 'absolute' },
});
