import type { ReactNode } from 'react';
import { useNavigation } from '@react-navigation/native';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from '../theme/Text';
import type { ParentalSwitch, SocialRuleState } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { RootNavigation } from '../navigation/rootStack';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { useDirection } from '../reports/direction';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { useClosedHere, useParentalOff } from './supervision';

/** Why a part is closed where the account is used, in one sentence that names the age it opens at, or says no age does. */
function hereSentence(rule: SocialRuleState, t: ReturnType<typeof useI18n>['t']): string {
  if (rule.opensAt === null) return t('here.learningOnly');
  return t(rule.parentOpens ? 'here.closedParent' : 'here.closed', { age: rule.opensAt });
}

/**
 * What a teen sees in place of something closed to them (writing a message, a letter or a post, adding a friend, an
 * online game): one calm line with its glyph, never an error. A country's rule comes first, since a parent's switch
 * cannot open what the law keeps closed; otherwise it is a parent's switch. Placed where the held-account notice goes,
 * and shaped like it, so the two read as the same kind of thing.
 */
export function ParentalNote({ part, style, testID = 'parental-note' }: { part: ParentalSwitch; style?: StyleProp<ViewStyle>; testID?: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  const dir = useDirection();
  const rule = useClosedHere(part);
  return (
    <View style={[styles.note, { backgroundColor: colors.controlTrack, flexDirection: dir.row }, style]} testID={testID} accessibilityRole="text">
      <Icon name={rule ? 'globe' : 'parental'} size={20} color={colors.textSecondary} grows />
      <Text style={[styles.text, dir.text, { color: colors.textPrimary }]}>{rule ? hereSentence(rule, t) : t('parental.off')}</Text>
    </View>
  );
}

/**
 * A whole place closed to the account (chat or letters, which the server then refuses to read as well as write), by a
 * parent's switch or the country's rule: one calm page in its place, never an error to retry, and the way on. The screen behind it is not drawn,
 * so nothing it would load is asked for. A pushed page keeps its way back.
 */
export function ParentalWall({ part, onBack, children }: { part: ParentalSwitch; onBack?: () => void; children: ReactNode }): React.JSX.Element {
  const off = useParentalOff(part);
  if (!off) return <>{children}</>;
  return (
    <GradientBackground>
      <ScreenHeader onBack={onBack} />
      <ParentalWallBody part={part} />
    </GradientBackground>
  );
}

/**
 * The wall itself, under a header of the caller's own: on Messages, the tab's name and its other view stay above it.
 * Closed by the country, it names the age the place opens at and offers a parent link only where a parent's consent
 * opens it; closed by a parent, it leads to what was set.
 */
export function ParentalWallBody({ part }: { part: ParentalSwitch }): React.JSX.Element {
  const navigation = useNavigation<RootNavigation>();
  const { t } = useI18n();
  const { colors } = useTheme();
  const rule = useClosedHere(part);
  const toParental = (): void => navigation.navigate('SettingsPage', { page: 'parental' });
  return (
    <View style={styles.wall} testID={rule ? `here-wall-${part}` : `parental-wall-${part}`}>
      <View style={[styles.mark, { backgroundColor: colors.controlTrack }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon name={rule ? 'globe' : 'parental'} size={36} color={colors.textPrimary} />
      </View>
      <Text style={[styles.wallText, { color: colors.textPrimary }]} accessibilityRole="header">
        {rule ? hereSentence(rule, t) : t('parental.off')}
      </Text>
      {rule ? (
        rule.parentOpens && <ClayButton label={t('here.connectParent')} icon="parental" variant="outline" onPress={toParental} />
      ) : (
        <ClayButton label={t('parental.title')} icon="parental" variant="outline" onPress={toParental} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  note: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.ms, paddingHorizontal: spacing.md, borderRadius: radii.md },
  text: { flex: 1, fontSize: typography.sizes.text, lineHeight: 21 },
  wall: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: layout.gutter, paddingBottom: spacing.xxl },
  mark: { width: 88, height: 88, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  wallText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
});
