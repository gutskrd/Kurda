import { memo, useEffect, useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Moving, { useAnimatedStyle, useSharedValue, withSequence } from 'react-native-reanimated';
import { SvgXml } from 'react-native-svg';
import { wordPictureSvg, type DayWordId } from '@kurda/shared';
import { decorative } from '../a11y/a11y';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { duration } from '../theme/motion';
import { glide, settle } from '../theme/settle';

/** A day word's thing (shared `wordPictureSvg`), which hops when it is touched. Decorative: whoever draws it says the word. */
export const DayThing = memo(function DayThing({ word, size, hops = 0, style }: { word: DayWordId; size: number; /** Each change makes it hop. */ hops?: number; style?: StyleProp<ViewStyle> }): React.JSX.Element {
  const reduce = useReducedMotion();
  const xml = useMemo(() => wordPictureSvg({ id: word }), [word]);
  const hop = useSharedValue(0);
  useEffect(() => {
    if (hops > 0 && !reduce) hop.set(withSequence(glide(1, duration.quick), settle(0, 0, 'arrive')));
  }, [hops, reduce, hop]);
  const up = size * 0.06;
  const hopping = useAnimatedStyle(() => ({ transform: [{ translateY: -up * hop.get() }, { scale: 1 + 0.05 * hop.get() }] }));
  return (
    <View style={[{ width: size, height: size }, style]} {...decorative()}>
      <Moving.View style={hopping}>
        <SvgXml xml={xml} width={size} height={size} />
      </Moving.View>
    </View>
  );
});
