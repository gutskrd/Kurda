import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { GuideField } from '../auth/guide/GuideField';
import type { StepTools } from '../auth/guide/StepFlow';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { USERNAME_RULE_VARS, usernameIssueWhileTyping } from './validate';
import { usernameAsTyped } from './typing';

/**
 * The username step of sign-up and of claiming a guest account: the field, lowercased as typed (./typing.tsx),
 * the five Kurdish letters as keys, and one line underneath. The line says what a username may contain until
 * there is something to say about the typed name, and then only what more typing cannot fix; the step's full
 * check runs on Continue (StepFlow), whose refusal then takes the line, as `offer` does.
 */
export function UsernameStepField({
  tools,
  value,
  onChange,
  label,
  placeholder,
  offer,
  testID,
}: {
  tools: StepTools;
  value: string;
  onChange: (next: string) => void;
  label: string;
  placeholder?: string;
  /** Other names to tap, for one that is taken. */
  offer?: ReactNode;
  testID?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const live = tools.error ? null : usernameIssueWhileTyping(value);
  return (
    <View>
      <GuideField
        tools={tools}
        value={value}
        onChangeText={(text) => onChange(usernameAsTyped(text))}
        label={label}
        complete="username"
        placeholder={placeholder}
        testID={testID}
      />
      {offer ? (
        <View style={styles.offer}>{offer}</View>
      ) : tools.error ? null : (
        <Text
          style={[styles.line, dir.text, { color: live && !live.ok ? colors.danger : colors.textSecondary }]}
          accessibilityLiveRegion="polite"
          testID="username-line"
        >
          {live && !live.ok ? t(live.message, live.vars) : t('username.hint', USERNAME_RULE_VARS)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  offer: { marginTop: spacing.ms },
  line: { fontSize: typography.sizes.text, lineHeight: 21, marginTop: spacing.sm },
});
