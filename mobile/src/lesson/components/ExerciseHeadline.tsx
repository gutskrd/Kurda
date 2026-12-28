import { StyleSheet } from 'react-native';
import { Text } from '../../theme/Text';
import { display } from '../../theme/fonts';
import { fontScaleCap, typography } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeProvider';
import { useDirection } from '../../reports/direction';

/** What an exercise asks ("Match the pairs"), in the display face under the lesson's name; screen readers hear it first as the heading. */
export function ExerciseHeadline({ children }: { children: string }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    // Large already, so it grows less than the words it asks about, and a long word keeps to its line.
    <Text accessibilityRole="header" maxFontSizeMultiplier={fontScaleCap.heading} style={[styles.headline, dir.text, { color: colors.textPrimary }]}>
      {children}
    </Text>
  );
}

/** A step under the scale's large title, so the question reads as one heading with the lesson's name. */
const HEADLINE = typography.sizes.title;

const styles = StyleSheet.create({
  headline: { ...display(HEADLINE) },
});
