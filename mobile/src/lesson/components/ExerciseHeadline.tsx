import { StyleSheet } from 'react-native';
import { Text } from '../../theme/Text';
import { display } from '../../theme/fonts';
import { fontScaleCap, typography } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeProvider';
import { useDirection } from '../../reports/direction';
import { MeltsUnderBar } from './UnderBar';

/** What an exercise asks ("Match the pairs"), in the display face under the lesson's name; screen readers hear it first as the heading. */
export function ExerciseHeadline({ children }: { children: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <MeltsUnderBar from={MELT.from} to={MELT.to}>
      {/* Large already, so it grows less than the words it asks about, and a long word keeps to its line. */}
      <Text accessibilityRole="header" maxFontSizeMultiplier={fontScaleCap.heading} style={[styles.headline, dir.text, { color: colors.textPrimary }]}>
        {children}
      </Text>
    </MeltsUnderBar>
  );
}

/** A step under the scale's large title, so the question reads as one heading with the lesson's name. */
const HEADLINE = typography.sizes.title;

/** The page's slide, in points, over which it melts: gone by the time its top reaches the bar. */
const MELT = { from: 24, to: 46 };

const styles = StyleSheet.create({
  headline: { ...display(HEADLINE) },
});
