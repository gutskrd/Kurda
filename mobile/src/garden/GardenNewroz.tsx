import { Image, StyleSheet, View } from 'react-native';
import { newrozFirePicture, soldOn, type GardenFestival, type MyGarden, type NewrozStage } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { pictureOf } from './GardenScene';
import { Keeper } from './Keeper';

/** What Hevalo says of the fire at each stage. */
const STAGE_WORDS: Record<NewrozStage, TranslationKey> = {
  0: 'garden.newroz.gathering',
  1: 'garden.newroz.burning',
  2: 'garden.newroz.glowing',
};

/**
 * Newroz beside the garden, as on the website (web/src/garden/GardenNewroz.tsx): the fire as it stands, what the
 * festival is, the fire bowl a lesson brings, the pieces at Hamo's stall and how many gardens have come to the fire
 * this year. It tells and never hurries: no time left is shown, since the fire comes back every spring.
 */
export function GardenNewroz({
  garden,
  festival,
  number,
  onStall,
}: {
  garden: MyGarden;
  festival: GardenFestival;
  number: (n: number) => string;
  onStall: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const holds = garden.things.some((x) => x.kind === 'fireBowl');
  const row = [styles.row, { flexDirection: dir.row, backgroundColor: colors.surface }];
  return (
    <View style={styles.sheet} testID="garden-newroz">
      <Image source={pictureOf(newrozFirePicture(festival.stage))} style={styles.fire} resizeMode="contain" accessibilityIgnoresInvertColors />
      <Text style={[styles.meaning, { color: colors.textSecondary }]}>{t('garden.newroz.meaning')}</Text>
      <Keeper who="hevalo">
        <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t(STAGE_WORDS[festival.stage])}</Text>
      </Keeper>
      <Text style={[styles.line, dir.text, { color: colors.textPrimary }]}>{t('garden.newroz.about')}</Text>
      <View style={row}>
        <Image source={pictureOf('fireBowl')} style={styles.picture} resizeMode="contain" accessibilityIgnoresInvertColors />
        <Text style={[styles.words, dir.text, { color: colors.textPrimary }]}>{holds ? t('garden.newroz.bowlHeld') : t('garden.newroz.bowl')}</Text>
      </View>
      {soldOn('anvil', garden.today) ? (
        <View style={row}>
          <Image source={pictureOf('anvil')} style={styles.picture} resizeMode="contain" accessibilityIgnoresInvertColors />
          <Text style={[styles.words, dir.text, { color: colors.textPrimary }]}>{t('garden.newroz.pieces')}</Text>
          <ClayButton label={t('garden.newroz.stall')} size="compact" variant="outline" onPress={onStall} testID="garden-newroz-stall" />
        </View>
      ) : null}
      {festival.gardens > 0 ? (
        <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('garden.newroz.gardens', { count: number(festival.gardens) })}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: spacing.md },
  fire: { alignSelf: 'center', width: 136, height: 136 },
  meaning: { fontSize: typography.sizes.text, textAlign: 'center', marginTop: -spacing.sm },
  line: { fontSize: typography.sizes.text },
  row: { alignItems: 'center', gap: spacing.ms, padding: spacing.ms, borderRadius: radii.lg },
  picture: { width: 56, height: 56 },
  words: { flex: 1, fontSize: typography.sizes.text },
});
