import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { useNavigation } from '@react-navigation/native';
import type { RootNavigation } from '../navigation/rootStack';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { VaultDoor } from './VaultDoor';
import { useVaultEntry } from './words';

/**
 * The one calm way into the vault, where received gifts live: the door, open for a member or on its gold padlock for an
 * adult who could join, the vault's name and what it is for. Shown only on your own gifts; nothing at all for anyone who
 * may not sell, so nobody under 18 or of unknown age is ever told of selling. `onOpen` runs first (a sheet closing).
 */
export function VaultEntry({ onOpen }: { onOpen?: () => void }): React.JSX.Element | null {
  const { t, locale } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const entry = useVaultEntry();
  if (!entry) return null;
  const name = t('vault.name');
  const line = t(entry === 'open' ? 'vault.entry.open' : 'vault.entry.locked');
  return (
    <PressableScale
      onPress={() => {
        onOpen?.();
        navigation.navigate('Vault');
      }}
      accessibilityRole="link"
      accessibilityLabel={`${name}, ${t('vault.meaning')}. ${line}`}
      style={[styles.row, { flexDirection: dir.row, backgroundColor: colors.surface, borderColor: colors.separator }]}
      testID="vault-entry"
    >
      <VaultDoor state={entry === 'open' ? 'open' : 'locked'} size={48} />
      <View style={styles.text}>
        <Text style={[styles.name, dir.text, { color: colors.textPrimary }]} accessibilityLanguage={locale === 'ar' || locale === 'ckb' ? undefined : 'ku'}>
          {name}
          <Text style={[styles.meaning, { color: colors.textSecondary }]}>{`  ${t('vault.meaning')}`}</Text>
        </Text>
        <Text style={[styles.line, dir.text, { color: entry === 'locked' ? colors.goldText : colors.textSecondary }]}>{line}</Text>
      </View>
      <Icon name={dir.rtl ? 'chevron-left' : 'chevron-right'} size={18} color={colors.textSecondary} grows />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    gap: spacing.sm + spacing.xs,
    minHeight: 64,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm + spacing.xs,
    borderRadius: radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  text: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  meaning: { fontSize: typography.sizes.text, fontWeight: typography.weights.regular },
  line: { fontSize: typography.sizes.text },
});
