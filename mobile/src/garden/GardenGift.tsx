import { Image, StyleSheet, View } from 'react-native';
import { GIFT_FLOWERS, grownPictureOf, type GiftFlower } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { pictureOf } from './GardenScene';
import { kindAbout, kindNamed } from './names';

/**
 * The gift flower the first lesson brings, as on the website (web/src/garden/GardenGift.tsx): three flowers of the
 * Kurdish spring, one row each with its picture, name and a line about it. Tapping one plants it, free, and the card is
 * gone.
 */
export function GardenGift({ busy, onChoose }: { busy: GiftFlower | null; onChoose: (kind: GiftFlower) => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.primary }]} testID="garden-gift">
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <View style={[styles.mark, { backgroundColor: colors.accentSoft }]}>
          <Icon name="gift" size={20} color={colors.primary} />
        </View>
        <View style={styles.grow}>
          <Text style={[styles.title, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('garden.gift.title')}
          </Text>
          <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.gift.sub')}</Text>
        </View>
      </View>
      {GIFT_FLOWERS.map((kind) => {
        const named = kindNamed(t, kind);
        return (
          <Pressable
            key={kind}
            style={[styles.choice, { flexDirection: dir.row, backgroundColor: colors.controlTrack, borderColor: busy === kind ? colors.primary : colors.separator, opacity: busy && busy !== kind ? 0.55 : 1 }]}
            disabled={busy !== null}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy !== null, busy: busy === kind }}
            accessibilityLabel={t('garden.gift.choose', { name: named.meaning ? `${named.name} (${named.meaning})` : named.name })}
            onPress={() => onChoose(kind)}
            testID={`garden-gift-${kind}`}
          >
            <Image source={pictureOf(grownPictureOf(kind))} style={styles.picture} resizeMode="contain" accessibilityIgnoresInvertColors />
            <View style={styles.grow}>
              <Text style={[styles.name, dir.text, { color: colors.textPrimary }]}>
                {named.name}
                {named.meaning ? <Text style={[styles.meaning, { color: colors.textSecondary }]}>{` · ${named.meaning}`}</Text> : null}
              </Text>
              <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{kindAbout(t, kind)}</Text>
            </View>
            <Icon name="chevron-right" size={16} color={colors.textSecondary} style={dir.flip ?? undefined} />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.sm, padding: spacing.md, borderRadius: radii.lg, borderWidth: 1.5 },
  head: { alignItems: 'flex-start', gap: spacing.ms, marginBottom: spacing.xs },
  mark: { width: 36, height: 36, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  grow: { flex: 1, gap: 2 },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  line: { fontSize: typography.sizes.text },
  choice: { alignItems: 'center', gap: spacing.ms, minHeight: 72, paddingVertical: spacing.sm, paddingHorizontal: spacing.ms, borderRadius: radii.md, borderWidth: 1 },
  picture: { width: 56, height: 56 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  meaning: { fontWeight: typography.weights.regular },
});
