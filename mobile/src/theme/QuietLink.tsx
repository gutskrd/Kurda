import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { pressedDim } from './motion';
import { Pressable } from './Pressable';
import { Text } from './Text';
import { useTheme } from './ThemeProvider';
import { typography } from './tokens';

/** The quiet way past something, over a page's main button: words alone, so the button stays the thing to press. */
export function QuietLink({ label, onPress, disabled = false, testID }: { label: string; onPress: () => void; disabled?: boolean; testID?: string }): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityState={{ disabled }}
        testID={testID}
        style={({ pressed }) => [styles.link, pressed && styles.pressed]}
      >
        <Text style={[styles.text, { color: colors.textSecondary }]}>{label}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center' },
  link: { minWidth: MIN_TOUCH_TARGET, minHeight: MIN_TOUCH_TARGET, justifyContent: 'center' },
  pressed: { opacity: pressedDim },
  text: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, letterSpacing: 0.3, textAlign: 'center' },
});
