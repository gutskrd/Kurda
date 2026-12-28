/**
 * "Waiting to send": one quiet line while lessons finished offline have not yet reached Hevalo, so nobody wonders where
 * their XP went. They are sent by themselves; tapped, the line opens Downloads, where the lessons are.
 */
import { StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useDirection } from '../reports/direction';
import { Icon } from '../theme/Icon';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { useOffline } from './OfflineContext';

export function WaitingNote({ opens = false }: { opens?: boolean }): React.JSX.Element | null {
  const offline = useOffline();
  const navigation = useNavigation<RootNavigation>();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const waiting = offline?.waiting ?? 0;
  if (waiting === 0) return null;
  const words = waiting === 1 ? t('offline.waiting.one') : t('offline.waiting', { count: formatNumber(waiting, locale) });
  return (
    <Pressable
      onPress={opens ? () => navigation.navigate('Downloads') : undefined}
      disabled={!opens}
      accessibilityRole={opens ? 'button' : 'text'}
      accessibilityLabel={words}
      testID="offline-waiting"
      style={({ pressed }) => [styles.line, { flexDirection: dir.row, opacity: pressed ? pressedDim : 1 }]}
    >
      <Icon name="clock" size={18} color={colors.textSecondary} grows />
      <Text style={[styles.words, dir.text, { color: colors.textSecondary }]}>{words}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { alignItems: 'center', gap: spacing.xs, paddingVertical: spacing.xs },
  words: { flexShrink: 1, fontSize: typography.sizes.text },
});
