import { StyleSheet, View } from 'react-native';
import type { GardenVisitNote } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { REACTION_WORDS } from './names';

/**
 * The friends who came by the learner's garden since they last looked, as on the website (web/src/garden/GardenCameBy.tsx):
 * who came, what they said and whether they watered, each with a way to visit back.
 */
export function GardenCameBy({ visits, onVisit }: { visits: readonly GardenVisitNote[]; onVisit: (userId: string) => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const what = (v: GardenVisitNote): string => {
    const word = v.reaction ? t(REACTION_WORDS[v.reaction]) : null;
    if (v.watered) return word ? t('garden.came.wateredSaid', { word }) : t('garden.came.watered');
    return word ? t('garden.came.said', { word }) : '';
  };
  return (
    <View testID="garden-came">
      {visits.map((v, i) => (
        <View
          key={`${v.id}:${v.at}`}
          style={[styles.row, { flexDirection: dir.row, borderTopColor: colors.separator, borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth }]}
          testID="garden-came-row"
        >
          <View style={[styles.mark, { backgroundColor: v.watered ? colors.accentSoft : colors.controlTrack }]}>
            <Icon name={v.watered ? 'water' : 'heart'} size={18} color={colors.primary} />
          </View>
          <View style={styles.grow}>
            <Text style={[styles.name, dir.text, { color: colors.textPrimary }]}>{v.name}</Text>
            {what(v) ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{what(v)}</Text> : null}
          </View>
          <ClayButton
            label={t('garden.came.back')}
            variant="outline"
            size="compact"
            onPress={() => onVisit(v.id)}
            testID={`garden-came-back-${v.id}`}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.ms },
  mark: { width: 36, height: 36, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
});
