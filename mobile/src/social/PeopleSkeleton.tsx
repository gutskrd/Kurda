import { StyleSheet, View } from 'react-native';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Skeleton, SkeletonText } from '../theme/Skeleton';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { useRowFace } from './PersonRow';

/** People while they load, row for row as their cards will stand, with the buttons each will have, by their widths. */
export function PeopleSkeleton({ buttons = [], tall = 48 }: { buttons?: readonly number[]; tall?: number }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const face = useRowFace();
  return (
    <View style={styles.group} accessibilityLabel={t('common.loading')}>
      {[0, 1, 2, 3, 4].map((i) => (
        <View key={i} style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.glassFill }]}>
          <Skeleton width={face} height={face} radius={radii.pill} />
          <View style={styles.names}>
            <SkeletonText size={typography.sizes.text} width={i % 2 ? '56%' : '70%'} />
            <SkeletonText size={typography.sizes.text} width="44%" />
          </View>
          {buttons.map((width, b) => (
            <Skeleton key={b} width={width} height={tall} radius={radii.pill} />
          ))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  row: { alignItems: 'center', gap: spacing.ms, borderRadius: radii.lg, padding: spacing.ms },
  names: { flex: 1, gap: spacing.xs },
});
