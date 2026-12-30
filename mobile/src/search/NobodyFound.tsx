import { StyleSheet } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { EmptyState } from '../theme/EmptyState';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';

/** Why somebody real can be missing from a search for people, and how the two reach each other all the same. */
function useWhyMissing(): string {
  const { user } = useAuth();
  const { t } = useI18n();
  return `${t('search.young')} ${t(user?.knownAdult === true ? 'search.youngScan' : 'search.youngLink')}`;
}

/** The same said under the people who were found, for the one who is not among them. */
export function MissingNote(): React.JSX.Element {
  const { colors } = useTheme();
  return <Text style={[styles.note, { color: colors.textSecondary }]}>{useWhyMissing()}</Text>;
}

/**
 * Nobody by that name. Search never shows anyone under 18, so it says so, or a cousin of 13 looks like a fault of the app.
 * An adult has a friend code to hold up, which the younger one reads with their camera; somebody under 18 has none.
 */
export function NobodyFound({ title }: { title: string }): React.JSX.Element {
  const { user } = useAuth();
  const { t } = useI18n();
  const navigation = useNavigation<RootNavigation>();
  const why = useWhyMissing();
  return (
    <EmptyState
      scene="duck"
      title={title}
      body={why}
      action={user?.knownAdult === true ? { label: t('friendCode.title'), onPress: () => navigation.navigate('FriendCode') } : undefined}
      testID="nobody-found"
    />
  );
}

const styles = StyleSheet.create({
  note: { paddingHorizontal: spacing.sm, fontSize: typography.sizes.text, textAlign: 'center' },
});
