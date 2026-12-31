import { useAuth } from '../../auth/AuthContext';
import type { FlowStep } from '../../auth/guide/StepFlow';
import { useI18n } from '../../i18n/I18nContext';
import { useUsernameAnswer } from '../../username/useUsernameAnswer';
import { useAccountSteps } from './accountSteps';
import { LinkText } from './AuthForm';

/**
 * Signing up in six steps of the first-run flow: a name, then what every account with an email is asked
 * (accountSteps.tsx). Each step is checked as answered, and server refusals go back to the step they concern.
 *
 * The name is lowercased as typed, with Kurdish letter keys and invalid characters named under it
 * and free ones offered for a taken one (username/useUsernameAnswer.tsx); it is sent normalised (shared/src/username.ts). On success the verify-email gate
 * takes over; `creating` is told just before the account is asked for, and whether it was made.
 */
export function useSignUpSteps({
  onSignIn,
  onForgotPassword,
  creating,
}: {
  onSignIn: (email?: string) => void;
  onForgotPassword: (email: string) => void;
  creating?: (made: boolean | null) => void;
}): { steps: FlowStep[]; notice: React.ReactNode } {
  const { register } = useAuth();
  const { t } = useI18n();
  const username = useUsernameAnswer();
  const account = useAccountSteps({
    kind: 'signup',
    name: username.chosen,
    nameStep: 'username',
    send: (answers) => register({ ...answers, username: username.chosen }),
    creating,
    onSignIn,
    onForgotPassword,
  });

  const steps: FlowStep[] = [
    {
      key: 'username',
      question: t('guide.register.name.question'),
      says: t('guide.register.name.says'),
      check: username.check,
      commit: username.commit,
      render: username.field,
      footer: <LinkText label={`${t('auth.register.haveAccount')} ${t('auth.register.signIn')}`} onPress={() => onSignIn()} />,
    },
    ...account.steps,
  ];

  return { steps, notice: account.notice };
}
