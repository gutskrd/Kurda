import { Image, StyleSheet, View } from 'react-native';
import type { GardenPictureName } from '@kurda/shared';
import { haptic } from '../feedback/haptics';
import { useDirection } from '../reports/direction';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { pressedDim } from '../theme/motion';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { GARDEN_PICTURE_FILES } from './pictureFiles';

/**
 * The parts of a garden sheet as large painted pictures, each with its word: the stalls of the seed shop and the pages of
 * the album. They stay in sight on the sheet's own fill, so what they lead to passes under them.
 */
export function PictureTabs<T extends string>({
  name,
  tabs,
  value,
  onChange,
  testID,
}: {
  /** What a screen reader calls the row. */
  name: string;
  tabs: ReadonlyArray<{ key: T; label: string; picture: GardenPictureName }>;
  /** The chosen one, or none while it is not known yet. */
  value: T | null;
  onChange: (key: T) => void;
  /** The row's id; each tab's is this and its key. */
  testID: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={{ backgroundColor: colors.panel }}>
      <View style={[styles.tabs, { flexDirection: dir.row }]} accessibilityRole="tablist" accessibilityLabel={name} testID={testID}>
        {tabs.map(({ key, label, picture }) => {
          const on = key === value;
          return (
            <Pressable
              key={key}
              onPress={() => {
                if (!on) haptic('select');
                onChange(key);
              }}
              // The tabs meet edge to edge, so each answers over its own width and no further.
              reach="none"
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              aria-selected={on}
              accessibilityLabel={label}
              style={({ pressed }) => [styles.tab, { backgroundColor: on ? colors.chosenFill : 'transparent', opacity: pressed && !on ? pressedDim : 1 }]}
              testID={`${testID}-${key}`}
            >
              <Image source={GARDEN_PICTURE_FILES[picture]} style={styles.picture} resizeMode="contain" accessibilityIgnoresInvertColors />
              <Text style={[styles.name, { color: on ? colors.chosenInk : colors.textSecondary }]} numberOfLines={2} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const PICTURE = 56;

const styles = StyleSheet.create({
  tabs: { paddingHorizontal: layout.gutter, paddingBottom: spacing.sm },
  tab: { flex: 1, alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.sm, paddingHorizontal: spacing.xs, borderRadius: radii.lg },
  picture: { width: PICTURE, height: PICTURE },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
