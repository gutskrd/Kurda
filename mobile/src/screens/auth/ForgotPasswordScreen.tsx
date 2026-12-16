import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../../auth/AuthContext';
import { AnswerSummary } from '../../auth/guide/AnswerSummary';
import { GuideField } from '../../auth/guide/GuideField';
import { StepFlow, type FlowStep } from '../../auth/guide/StepFlow';
import { SkyFlow } from '../../welcome/SkySheet';
import { FIELD_ERROR_COPY, FIELD_ERROR_VARS, cleanEmail, validateEmail } from '../../auth/validators';
import { useI18n } from '../../i18n/I18nContext';
import { useTheme } from '../../theme/ThemeProvider';
import { useChallenge } from '../../auth/challenge/useChallenge';
import type { AuthStackParamList } from '../../navigation/authStack';
import { spacing } from '../../theme/tokens';
import { LinkText } from './AuthForm';

type Props = NativeStackScreenProps<AuthStackParamList, 'ForgotPassword'>;

export function ForgotPasswordScreen({ navigation, route }: Props) {
  return (
    <ForgotPasswordForm
      sky
      email={route.params?.email}
      onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      onBackToLogin={(email) => navigation.navigate('Login', { email })}
    />
  );
}

/**
 * Requests a reset link: signed out from the sign-in form, or signed in from Change password for a Google or Apple
 * account without a password. Asked as a StepFlow step with the sign-in's address prefilled.
 *
 * The confirmation step shows the address as typed so a typo can be caught, with the chevron going back to fix it.
 * It says "if an account exists" so it never reveals whether one does. A request that never reached the server
 * stays on the question and says why, and so does one the human check (auth/challenge) could not vouch for, as the
 * server then sends nothing.
 */
export function ForgotPasswordForm({
  email: initialEmail,
  onBack,
  onBackToLogin,
  sky = false,
}: {
  email?: string;
  /** Signed out, it stands on the welcome's evening sky like the rest of the way in; from Settings, in the app's own look. */
  sky?: boolean;
  onBack?: () => void;
  onBackToLogin?: (email: string) => void;
}) {
  const { requestPasswordReset } = useAuth();
  const { t } = useI18n();
  const { scheme } = useTheme();
  const challenge = useChallenge('reset', { dark: sky || scheme === 'dark' });
  const [email, setEmail] = useState(initialEmail ?? '');

  const steps: FlowStep[] = [
    {
      key: 'email',
      question: t('guide.email.question'),
      says: t('guide.reset.says'),
      action: t('auth.reset.sendLink'),
      check: () => {
        const why = validateEmail(email);
        return why ? t(FIELD_ERROR_COPY[why], FIELD_ERROR_VARS) : null;
      },
      commit: async () => {
        const captchaToken = await challenge.token();
        const failure = await requestPasswordReset(cleanEmail(email), captchaToken ?? undefined);
        challenge.spend();
        if (failure) return { ok: false, error: failure };
        return challenge.present && !captchaToken ? { ok: false, error: t('auth.challenge.failed') } : { ok: true };
      },
      render: (tools) => (
        <View>
          <GuideField
            tools={tools}
            value={email}
            onChangeText={setEmail}
            label={t('auth.email')}
            keyboardType="email-address"
            complete="email"
            placeholder="you@example.com"
            last
            testID="email"
          />
          {challenge.view}
        </View>
      ),
      footer: onBackToLogin ? <LinkText label={t('auth.reset.backToLogin')} onPress={() => onBackToLogin(cleanEmail(email))} /> : undefined,
    },
    {
      key: 'sent',
      question: t('guide.reset.sent.question'),
      subtitle: t('auth.reset.sent'),
      says: t('guide.reset.sent.says'),
      action: onBackToLogin ? t('auth.reset.backToLogin') : t('common.done'),
      render: () => (
        <View style={styles.sent}>
          <AnswerSummary rows={[{ label: t('auth.email'), value: cleanEmail(email) }]} testID="reset-sent-to" />
        </View>
      ),
    },
  ];

  const Flow = sky ? SkyFlow : StepFlow;
  return (
    <Flow
      steps={steps}
      progress={false}
      onFinish={() => (onBackToLogin ? onBackToLogin(cleanEmail(email)) : onBack?.())}
      onExit={onBack}
      testID="reset-flow"
    />
  );
}

const styles = StyleSheet.create({
  sent: { gap: spacing.md },
});
