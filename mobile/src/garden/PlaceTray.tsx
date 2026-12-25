import { Image, StyleSheet, View } from 'react-native';
import type { GardenPictureName } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { pictureOf } from './GardenScene';

/**
 * The tray under the garden while something looks for its square: its picture, what to do in one short line, its price
 * where it is still to be paid, and a way out that costs nothing. Where a square is suggested, one button sets it down
 * there; a tap on any other square does the same.
 */
export function PlaceTray({
  picture,
  words,
  wrong = false,
  price = null,
  busy = false,
  onPlace,
  onCancel,
  leave = 'common.cancel',
  foot,
}: {
  picture: GardenPictureName;
  /** what to do, or what just went wrong */
  words: string;
  wrong?: boolean;
  /** what it costs as it is set down, or null for what is already the learner's */
  price?: { in: 'gem' | 'coin'; amount: string } | null;
  busy?: boolean;
  /** sets it down on the square it is shown on; left out while it still stands where it was */
  onPlace?: () => void;
  onCancel: () => void;
  /** what the way out is called: taking it back, or being done once something was set down */
  leave?: 'common.cancel' | 'common.done';
  /** how much room to leave under it, where it stands over the tab bar */
  foot?: number;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.tray, { backgroundColor: colors.surface }, foot === undefined ? null : { paddingBottom: foot }]} testID="garden-placing">
      <View style={[styles.row, { flexDirection: dir.row }]}>
        <Image source={pictureOf(picture)} style={styles.picture} resizeMode="contain" accessibilityIgnoresInvertColors />
        <View style={styles.words}>
          <Text
            style={[styles.line, dir.text, { color: wrong ? colors.danger : colors.textPrimary }]}
            accessibilityLiveRegion="polite"
            accessibilityRole={wrong ? 'alert' : undefined}
            testID={wrong ? 'garden-failed' : 'garden-placing-says'}
          >
            {words}
          </Text>
          {price ? (
            <View style={[styles.price, { flexDirection: dir.row }]} testID="garden-placing-price">
              <Icon name={price.in} size={18} />
              <Text style={[styles.line, styles.amount, { color: colors.textPrimary }]} maxFontSizeMultiplier={fontScaleCap.fixedBox}>
                {price.amount}
              </Text>
            </View>
          ) : null}
        </View>
        <Pressable
          onPress={onCancel}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={t(leave)}
          style={({ pressed }) => [styles.close, { backgroundColor: colors.controlTrack, opacity: pressed ? pressedDim : 1 }]}
          testID="garden-move-cancel"
        >
          <Icon name="close" size={20} weight="bold" color={colors.textPrimary} />
        </Pressable>
      </View>
      {onPlace ? <ClayButton label={t('garden.place')} icon="check" tone="primary" size="large" busy={busy} onPress={onPlace} testID="garden-set-down" /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tray: { gap: spacing.ms, paddingTop: spacing.ms, paddingBottom: spacing.md, paddingHorizontal: layout.gutter, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl },
  row: { alignItems: 'center', gap: spacing.ms, minHeight: 56 },
  picture: { width: 56, height: 56 },
  words: { flex: 1, gap: 2 },
  line: { fontSize: typography.sizes.text },
  price: { alignItems: 'center', gap: spacing.xs },
  amount: { fontWeight: typography.weights.semibold, fontVariant: ['tabular-nums'] },
  close: { width: 44, height: 44, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
});
