import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { spacing } from '../../theme/tokens';
import { useAuth } from '../../auth/AuthContext';
import { isGoogleConfigured } from '../../auth/google';
import type { FlowStep } from '../../auth/guide/StepFlow';
import { SkyFlow } from '../../welcome/SkySheet';
import { useUsernameAnswer } from '../../username/useUsernameAnswer';
import { useAccountSteps } from './accountSteps';
import { LinkText } from './AuthForm';
import { AppleButton, GoogleButton, offersProvider, ProviderNote, useSocialSignIn } from './SocialSignIn';
import { useI18n } from '../../i18n/I18nContext';

/**
 * A guest claiming their account: sign-up's questions (accountSteps.tsx) over the app, posting `claimAccount`, so the
 * same account and its progress gain an email, password and birth month. The name step starts with the guest's
 * generated name and sends it only if changed.
 *
 * On success the app root swaps in the verify-email gate, which removes this screen; if an account ever comes back
 * already verified, the effect below closes the flow. Where Apple or Google is offered, the flow opens on that
 * choice (SocialSignIn), which also claims the guest account (api/src/auth/oauth.ts).
 *
 * Under 13 the account cannot be claimed and the guest cannot keep using it either, so the session ends and the
 * explanation takes over.
 */
export function ClaimAccountScreen({
  onExit,
  onSignIn,
  onForgotPassword,
  presented = false,
}: {
  onExit: () => void;
  /** Opened over the app (✕ on the first step) rather than pushed within a flow. */
  presented?: boolean;
  /** "I already have an account": the sign-in flow, which replaces the guest session. */
  onSignIn: (email?: string) => void;
  onForgotPassword: (email: string) => void;
}): React.JSX.Element {
  const { user, claimAccount, logout } = useAuth();
  const { t } = useI18n();
  const username = useUsernameAnswer(user?.username, user?.username);
  // Apple's button where available, and both sign-in sheets, as on the sign-in screen.
  const { appleAvailable, onApple, onGoogle } = useSocialSignIn();
  const offers = offersProvider();
  const haveAccount = <LinkText label={t('welcome.haveAccount')} onPress={() => onSignIn()} />;

  // Claimed and already verified, or signed in to another account meanwhile.
  const claimed = user !== null && user.guest !== true;
  // The route passes a new `onExit` on every render, and it must close only once.
  const closed = useRef(false);
  useEffect(() => {
    if (!claimed || closed.current) return;
    closed.current = true;
    onExit();
  }, [claimed, onExit]);

  const account = useAccountSteps({
    kind: 'claim',
    name: username.chosen,
    nameStep: 'name',
    // Keeping the generated name is not a change to send.
    send: (answers) => claimAccount({ ...answers, ...(username.chosen !== user?.username ? { username: username.chosen } : {}) }),
    // Under 13 the guest cannot go on using the account either.
    beforeStop: logout,
    onSignIn,
    onForgotPassword,
  });

  const method: FlowStep = {
    key: 'method',
    question: t('guide.claim.method.question'),
    says: t('guide.claim.method.says'),
    // The flow's own button continues with email; the provider buttons sign in directly.
    action: t('welcome.email'),
    render: () => (
      <View style={styles.methods}>
        {appleAvailable ? <AppleButton onPress={() => void onApple()} /> : null}
        {isGoogleConfigured ? <GoogleButton onPress={() => void onGoogle()} /> : null}
        {appleAvailable || isGoogleConfigured ? <ProviderNote /> : null}
      </View>
    ),
    footer: haveAccount,
  };

  const steps: FlowStep[] = [
    ...(offers ? [method] : []),
    {
      key: 'name',
      question: t('guide.claim.name.question'),
      says: t('guide.claim.name.says', { name: user?.username ?? '' }),
      check: username.check,
      commit: username.commit,
      render: username.field,
      // The way to an existing account sits on the first step, whichever that is.
      footer: offers ? undefined : haveAccount,
    },
    ...account.steps,
  ];

  return <SkyFlow steps={steps} onFinish={() => undefined} onExit={onExit} presented={presented} notice={account.notice} testID="claim-flow" />;
}

const styles = StyleSheet.create({
  methods: { gap: spacing.md },
});
