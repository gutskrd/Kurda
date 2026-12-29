import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { GameArt } from '../games/GameArt';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { display } from '../theme/fonts';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { fontScaleCap, layout, radii, spacing, typography } from '../theme/tokens';
import { useLargeText } from '../a11y/useFontScale';
import { PROVERBS_NAME, RIDDLES_NAME, collectionName } from './labels';

/**
 * The library's two companions at the top of the Stories shelves: the riddles (Metelok) and the proverbs (Gotinên
 * pêşiyan), each by its Kurdish name with the reader's word under it, in one calm row rather than a new tab.
 */
export function LoreEntry(): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const dir = useDirection();
  return (
    <View style={[styles.row, { flexDirection: dir.row }]}>
      <Shelf cover="riddles" kurmanci={RIDDLES_NAME} localized={t('lore.riddles.name')} onPress={() => navigation.navigate('Riddles')} testID="lore-riddles" />
      <Shelf cover="proverbs" kurmanci={PROVERBS_NAME} localized={t('lore.proverbs.name')} onPress={() => navigation.navigate('Proverbs')} testID="lore-proverbs" />
    </View>
  );
}

function Shelf({ cover, kurmanci, localized, onPress, testID }: { cover: 'riddles' | 'proverbs'; kurmanci: string; localized: string; onPress: () => void; testID: string }): React.JSX.Element {
  const { colors } = useTheme();
  const { locale } = useI18n();
  const dir = useDirection();
  const { name, beside, lang } = collectionName(kurmanci, localized, locale);
  // In large letters a name of two words takes two lines.
  const large = useLargeText();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={beside ? `${name}, ${beside}` : name}
      style={[styles.shelf, { backgroundColor: colors.surface }]}
      testID={testID}
    >
      <View style={[styles.head, { flexDirection: dir.row }]}>
        <GameArt game={cover} size={64} />
        <Icon name="chevron-right" size={14} grows color={colors.textSecondary} style={dir.flip ?? undefined} />
      </View>
      <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} accessibilityLanguage={lang} numberOfLines={large ? 2 : 1} adjustsFontSizeToFit={!large} minimumFontScale={0.85}>
        {name}
      </Text>
      {beside ? (
        <Text style={[styles.beside, dir.text, { color: colors.textSecondary }]} maxFontSizeMultiplier={fontScaleCap.heading} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75}>
          {beside}
        </Text>
      ) : null}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { gap: layout.rowGap },
  shelf: { flex: 1, borderRadius: radii.lg, padding: spacing.ms, gap: 2 },
  head: { alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm },
  name: { ...display(typography.sizes.text), lineHeight: Math.round(typography.sizes.text * 1.25) },
  beside: { fontSize: typography.sizes.text, lineHeight: 23 },
});
