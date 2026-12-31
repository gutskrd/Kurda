import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { radii, spacing, typography } from '../../theme/tokens';
import { ClayButton } from '../../theme/glass';
import { useAuth } from '../../auth/AuthContext';
import { FlowColors, type FlowStep } from '../../auth/guide/StepFlow';
import { SkyFlow } from '../../welcome/SkySheet';
import { GuideField } from '../../auth/guide/GuideField';
import { useEmailAnswer } from '../../auth/guide/useEmailAnswer';
import { FIELD_ERROR_COPY, FIELD_ERROR_VARS } from '../../auth/validators';
import type { AuthStackParamList } from '../../navigation/authStack';
import { LinkText } from './AuthForm';
import { offersProvider, OtherWaysIn } from './SocialSignIn';
import { useI18n } from '../../i18n/I18nContext';
import { AgreeLine } from '../../legal/links';
import { useChallenge } from '../../auth/challenge/useChallenge';
import { CHALLENGE_RUNS } from '../../auth/challenge/ChallengeView';

/** `presented`: the first screen of the sign-in a guest opens over the app, whose way out is ✕. */
type Props = NativeStackScreenProps<AuthStackParamList, 'Login'> & { presented?: boolean };

/** Sign-in held back after several failed attempts: nothing was mistyped, so they get the notice with a reset link. */
const HELD_BACK = new Set(['CAPTCHA_REQUIRED', 'LOCKED']);

/**
 * Signing in, in two steps (auth/guide): email, then password with a reset link; or by Apple or Google, whose buttons
 * stand under the first, as on the page before. A wrong password shows the
 * server's message under the field; a held-back sign-in shows the notice with Reset password. When the server asks
 * for the human check (auth/challenge), the notice says so and the check starts, out of sight unless it wants a tap;
 * the next Sign in carries its pass. An address passed in is prefilled.
 */
export function LoginScreen({ navigation, route, presented = false }: Props) {
  const { login } = useAuth();
  const { t } = useI18n();
  const email = useEmailAnswer(route.params?.email);
  const setEmail = email.set;
  const [password, setPassword] = useState('');
  const [heldBack, setHeldBack] = useState<string | null>(null);
  // The server asked for the check, so it runs from now on.
  const [checking, setChecking] = useState(false);
  const challenge = useChallenge('login', { active: checking });
  // Returned to with another address (sign-up's "you have an account", the reset's "back to sign in"), the field takes it.
  const sentEmail = route.params?.email;
  useEffect(() => {
    if (sentEmail) setEmail(sentEmail);
  }, [sentEmail, setEmail]);

  const steps: FlowStep[] = [
    {
      key: 'email',
      question: t('guide.email.question'),
      says: t('guide.login.email.says'),
      check: email.check,
      // No keyboard by itself over Apple's and Google's buttons: whoever came with one of them types nothing.
      render: (tools) => email.field(tools, { label: t('auth.email'), testID: 'email', autoFocus: !offersProvider() }),
      // One sentence with the action in it, as on the website; and a child's own phone signs in with a parent's code.
      footer: (
        <>
          {/* Once an address is being typed they would stand between it and its own button, and be pressed for it. */}
          {email.address ? null : <OtherWaysIn />}
          <LinkText label={`${t('auth.login.noAccount')} ${t('auth.login.createAccount')}`} onPress={() => navigation.navigate('Register')} />
          <LinkText label={t('child.code.entry')} onPress={() => navigation.navigate('ChildCode')} />
          {offersProvider() && !email.address ? <AgreeLine style={styles.agree} /> : null}
        </>
      ),
    },
    {
      key: 'password',
      question: t('guide.password.question'),
      says: t('guide.login.password.says'),
      action: t('auth.login.submit'),
      check: () => (password ? null : t(FIELD_ERROR_COPY.required, FIELD_ERROR_VARS)),
      render: (tools) => (
        <GuideField tools={tools} value={password} onChangeText={setPassword} label={t('auth.password')} secure complete="current-password" last testID="password" />
      ),
      footer: <LinkText label={t('auth.login.forgot')} onPress={() => navigation.navigate('ForgotPassword', { email: email.given() })} />,
      commit: async () => {
        setHeldBack(null);
        const captchaToken = await challenge.token();
        const error = await login(email.given(), password, captchaToken ?? undefined);
        if (!error) return { ok: true };
        challenge.spend();
        if (error.code && HELD_BACK.has(error.code)) {
          const asked = error.code === 'CAPTCHA_REQUIRED' && CHALLENGE_RUNS;
          setHeldBack(asked ? t(checking ? 'auth.challenge.failed' : 'auth.challenge.login') : error.message);
          if (asked) setChecking(true);
          return { ok: false, error: null };
        }
        return { ok: false, error: error.message, says: t('guide.login.wrong.says') };
      },
    },
  ];

  const panel = heldBack ? (
    <FlowColors>
      {(colors) => (
        <View style={[styles.notice, { backgroundColor: colors.controlTrack }]} accessibilityLiveRegion="polite" testID="login-held-back">
          <Text style={[styles.noticeText, { color: colors.textPrimary }]}>{heldBack}</Text>
          <ClayButton label={t('auth.reset.title')} variant="outline" tone="primary" onPress={() => navigation.navigate('ForgotPassword', { email: email.given() })} />
        </View>
      )}
    </FlowColors>
  ) : null;
  // The check stays in place while the notice comes and goes with each try, so a pass being made is not lost.
  const notice =
    panel || challenge.view ? (
      <>
        {panel}
        {challenge.view}
      </>
    ) : null;

  // On success the app root shows the signed-in screens.
  return <SkyFlow steps={steps} onFinish={() => undefined} onExit={navigation.canGoBack() ? () => navigation.goBack() : undefined} presented={presented} notice={notice} testID="login-flow" />;
}

const styles = StyleSheet.create({
  agree: { marginTop: spacing.sm },
  // The sign-up notice's calm panel (signUpSteps.tsx).
  notice: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.md, marginBottom: spacing.md },
  noticeText: { fontSize: typography.sizes.text, lineHeight: 22 },
});
