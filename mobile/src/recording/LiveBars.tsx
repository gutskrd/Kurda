import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { voiceLoudness } from '@kurda/shared';
import { decorative } from '../a11y/a11y';

const TALL = 28;
const THICK = 3;
const STEP = 6;

/** The last moments of a take as bars, the newest at the right end, whatever the language. */
export function LiveBars({ levels, ink }: { levels: readonly number[]; ink: string }): React.JSX.Element {
  const [width, setWidth] = useState(0);
  const last = levels.slice(-Math.floor(width / STEP));
  const d = last
    .map((db, i) => {
      const tall = Math.max(0.1, voiceLoudness(db) * (TALL - THICK));
      return `M${(width - (last.length - i - 0.5) * STEP).toFixed(1)} ${((TALL - tall) / 2).toFixed(1)}v${tall.toFixed(1)}`;
    })
    .join('');
  return (
    <View style={styles.live} onLayout={(e) => setWidth(Math.round(e.nativeEvent.layout.width))} {...decorative()}>
      {width > 0 ? (
        <Svg width={width} height={TALL}>
          <Path d={d || 'M0 0'} stroke={ink} strokeWidth={THICK} strokeLinecap="round" fill="none" />
        </Svg>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  live: { flex: 1, height: TALL },
});
