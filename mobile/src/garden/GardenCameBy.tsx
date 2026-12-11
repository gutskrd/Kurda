import { StyleSheet, View } from 'react-native';
import type { GardenVisitNote } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { REACTION_WORDS } from './names';

/**
 * The friends who came by the learner's garden since they last looked, as on the website (web/src/garden/GardenCameBy.tsx):
 * who came, what they said and whether they watered, each with a way to visit back. Marking them read, or visiting back,
 * puts the card away.
 */
export function GardenCameBy({ visits, onRead, onVisit }: { visits: readonly GardenVisitNote[]; onRead: () => void; onVisit: (userId: string) => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const what = (v: GardenVisitNote): string => {
    const word = v.reaction ? t(REACTION_WORDS[v.reaction]) : null;
    if (v.watered) return word ? t('garden.came.wateredSaid', { word }) : t('garden.came.watered');
    return word ? t('garden.came.said', { word }) : '';
  };
  return (
    <View style={[styles.card, { backgroundColor: colors.surface }]} testID="garden-came">
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <Text style={[styles.title, styles.grow, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('garden.came.title')}
        </Text>
        <Pressable style={styles.read} accessibilityRole="button" onPress={onRead} testID="garden-came-read">
          <Text style={[styles.readText, { color: colors.textSecondary }]}>{t('garden.came.read')}</Text>
        </Pressable>
      </View>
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
            onPress={() => {
              onRead();
              onVisit(v.id);
            }}
            testID={`garden-came-back-${v.id}`}
          />
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xs, borderRadius: radii.lg },
  head: { alignItems: 'center', gap: spacing.sm },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  read: { minHeight: 44, justifyContent: 'center' },
  readText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  row: { alignItems: 'center', gap: spacing.ms, paddingVertical: spacing.ms },
  mark: { width: 36, height: 36, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  line: { fontSize: typography.sizes.text },
});
