import { Animated, StyleSheet, View, useWindowDimensions, type TextStyle } from 'react-native';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import { AnimatedText, Text } from './Text';

/**
 * A number rolling on: each changing digit slides up and away as the new one slides in, the rest stay put. Driven by
 * `progress` (0 → 1); under Reduce Motion the two cross-fade. `maxScale` is how far the reader's text size may
 * enlarge it, which grows each digit's roll room.
 */
export function RollingNumber({
  from,
  to,
  progress,
  travel,
  text,
  colour,
  maxScale = 1,
}: {
  from: number;
  to: number;
  progress: Animated.AnimatedInterpolation<number>;
  travel: boolean;
  text: TextStyle;
  colour: string;
  maxScale?: number;
}): React.JSX.Element {
  const { locale } = useI18n();
  const { fontScale } = useWindowDimensions();
  const style: TextStyle = { ...text, color: colour, fontVariant: ['tabular-nums'] };
  const line = (style.lineHeight ?? style.fontSize ?? 0) * Math.min(maxScale, fontScale);
  const before = formatNumber(Math.max(0, from), locale);
  const after = formatNumber(to, locale);
  const width = Math.max(before.length, after.length);
  const old = before.padStart(width, ' ');
  const now = after.padStart(width, ' ');
  return (
    <View style={styles.rolling} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from(now).map((digit, i) =>
        old[i] === digit ? (
          <Text key={i} style={style} maxFontSizeMultiplier={maxScale}>
            {digit}
          </Text>
        ) : (
          <View key={i} style={{ height: line, overflow: 'hidden' }}>
            <AnimatedText
              style={[style, { opacity: progress, transform: [{ translateY: travel ? progress.interpolate({ inputRange: [0, 1], outputRange: [line, 0] }) : 0 }] }]}
              maxFontSizeMultiplier={maxScale}
            >
              {digit}
            </AnimatedText>
            <AnimatedText
              style={[
                style,
                styles.leaving,
                {
                  opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
                  transform: [{ translateY: travel ? progress.interpolate({ inputRange: [0, 1], outputRange: [0, -line] }) : 0 }],
                },
              ]}
              maxFontSizeMultiplier={maxScale}
            >
              {old[i]!.trim()}
            </AnimatedText>
          </View>
        ),
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  rolling: { flexDirection: 'row', justifyContent: 'center' },
  leaving: { position: 'absolute', top: 0, left: 0, right: 0, textAlign: 'center' },
});
