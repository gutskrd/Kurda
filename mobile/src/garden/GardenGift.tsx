import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { GIFT_FLOWERS, grownPictureOf, type GiftFlower } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { useAnnouncer } from '../stories/ui';
import { Icon } from '../theme/Icon';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { pictureOf } from './GardenScene';
import { kindAbout, kindNamed } from './names';

/**
 * The gift flower the first lesson brings, as on the website (web/src/garden/GardenGift.tsx): three flowers of the
 * Kurdish spring, one row each with its picture, name and a line about it. Tapping one plants it, free.
 */
export function GardenGift({ busy, failed, onChoose }: { busy: GiftFlower | null; failed: string | null; onChoose: (kind: GiftFlower) => void }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  // What went wrong stands in the tapped flower's own row, in place of the line about it: in large letters nothing else may be in view.
  const [chosen, setChosen] = useState<GiftFlower | null>(null);
  const { announce, region } = useAnnouncer();
  useEffect(() => {
    if (failed) announce(failed);
  }, [announce, failed]);
  return (
    <View style={styles.choices} testID="garden-gift">
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.gift.sub')}</Text>
      {region}
      {GIFT_FLOWERS.map((kind) => {
        const named = kindNamed(t, kind);
        const why = chosen === kind ? failed : null;
        return (
          <Pressable
            key={kind}
            style={[styles.choice, { flexDirection: dir.row, backgroundColor: colors.controlTrack, borderColor: busy === kind ? colors.primary : colors.separator, opacity: busy && busy !== kind ? 0.55 : 1 }]}
            disabled={busy !== null}
            accessibilityRole="button"
            accessibilityState={{ disabled: busy !== null, busy: busy === kind }}
            accessibilityLabel={t('garden.gift.choose', { name: named.meaning ? `${named.name} (${named.meaning})` : named.name })}
            accessibilityHint={why ?? undefined}
            onPress={() => {
              setChosen(kind);
              onChoose(kind);
            }}
            testID={`garden-gift-${kind}`}
          >
            <Image source={pictureOf(grownPictureOf(kind))} style={styles.picture} resizeMode="contain" accessibilityIgnoresInvertColors />
            <View style={styles.grow}>
              <Text style={[styles.name, dir.text, { color: colors.textPrimary }]}>
                {named.name}
                {named.meaning ? <Text style={[styles.meaning, { color: colors.textSecondary }]}>{` · ${named.meaning}`}</Text> : null}
              </Text>
              {why ? (
                <Text style={[styles.line, dir.text, { color: colors.danger }]} testID="garden-gift-failed">
                  {why}
                </Text>
              ) : (
                <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{kindAbout(t, kind)}</Text>
              )}
            </View>
            <Icon name="chevron-right" size={16} color={colors.textSecondary} style={dir.flip ?? undefined} grows />
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  choices: { gap: spacing.sm },
  grow: { flex: 1, gap: 2 },
  line: { fontSize: typography.sizes.text },
  choice: { alignItems: 'center', gap: spacing.ms, minHeight: 72, paddingVertical: spacing.sm, paddingHorizontal: spacing.ms, borderRadius: radii.md, borderWidth: 1 },
  picture: { width: 56, height: 56 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  meaning: { fontWeight: typography.weights.regular },
});
