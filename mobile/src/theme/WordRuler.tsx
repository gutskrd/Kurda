import { useRef } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { Text } from './Text';
import { POINT } from './tokens';

/** Room enough for any few words on one line. */
const ROOM = 1000;

/**
 * Measures words at their full size, each on a line of its own and clipped away unseen, for a row that must know
 * whether they fit before it draws them. `onWidths` hears their widths, in the order given, once all are known.
 * No two words may be the same.
 */
export function WordRuler({
  words,
  style,
  maxFontSizeMultiplier,
  onWidths,
}: {
  words: readonly string[];
  /** As the words themselves are drawn. */
  style: StyleProp<TextStyle>;
  maxFontSizeMultiplier?: number;
  onWidths: (widths: readonly number[]) => void;
}): React.JSX.Element {
  const known = useRef(new Map<string, number>());
  return (
    <View style={styles.clip} pointerEvents="none" aria-hidden>
      <View style={styles.room}>
        {words.map((word) => (
          <Text
            key={word}
            style={style}
            maxFontSizeMultiplier={maxFontSizeMultiplier}
            onLayout={(e) => {
              known.current.set(word, e.nativeEvent.layout.width);
              const widths = words.map((each) => known.current.get(each));
              if (widths.every((width) => width !== undefined)) onWidths(widths);
            }}
          >
            {word}
          </Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: { ...POINT, opacity: 0, overflow: 'hidden' },
  room: { width: ROOM, alignItems: 'flex-start' },
});
