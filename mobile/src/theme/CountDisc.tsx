import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useFontScale } from '../a11y/useFontScale';
import { useI18n } from '../i18n/I18nContext';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { fontScaleCap, radii, typography } from './tokens';

interface CountDiscProps {
  count: number;
  /** The most it says; past that "99+". */
  most?: number;
  /** The disc and the number on it; the accent and its ink unless given. */
  disc?: string;
  ink?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * How many wait, on a small disc: at the end of a row, in a chip, on the corner of a button. The disc grows with its
 * number, so that in a reader's large letters the digits do not reach its rim. What it stands on says the number in words.
 */
export function CountDisc({ count, most = 99, disc, ink, style, testID }: CountDiscProps): React.JSX.Element {
  const { colors } = useTheme();
  const { digits } = useI18n();
  const size = Math.round(DISC * Math.max(1, useFontScale({ max: fontScaleCap.fixedBox })));
  return (
    <View style={[styles.disc, { minWidth: size, height: size, backgroundColor: disc ?? colors.primary }, style]} testID={testID}>
      <Text style={[styles.count, { color: ink ?? colors.textOnPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
        {digits(count > most ? `${most}+` : count)}
      </Text>
    </View>
  );
}

const DISC = 20;

const styles = StyleSheet.create({
  disc: { paddingHorizontal: 5, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  count: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, fontVariant: ['tabular-nums'] },
});
