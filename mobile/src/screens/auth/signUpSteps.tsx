import { useState } from 'react';
import { useAuth } from '../../auth/AuthContext';
import type { FlowStep } from '../../auth/guide/StepFlow';
import { useI18n } from '../../i18n/I18nContext';
import { checkUsername } from '../../username/validate';
import { refuseTakenName } from '../../username/taken';
import { UsernameStepField } from '../../username/UsernameStepField';
import { useAccountSteps } from './accountSteps';
import { LinkText } from './AuthForm';

/**
 * Signing up in six steps of the first-run flow: a name, then what every account with an email is asked
 * (accountSteps.tsx). Each step is checked as answered, and server refusals go back to the step they concern.
 *
 * The name is lowercased as typed, with Kurdish letter keys and invalid characters named under it
 * (username/UsernameStepField.tsx); it is sent normalised (shared/src/username.ts). On success the verify-email gate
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
  const { client, register } = useAuth();
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  // The normalised name, for the review and the server; the step only continues once it passes.
  const named = checkUsername(username);
  const chosenName = named.ok ? named.value : username.trim();
  const account = useAccountSteps({
    kind: 'signup',
    name: chosenName,
    nameStep: 'username',
    send: (answers) => register({ ...answers, username: chosenName }),
    creating,
    onSignIn,
    onForgotPassword,
  });

  const steps: FlowStep[] = [
    {
      key: 'username',
      question: t('guide.register.name.question'),
      says: t('guide.register.name.says'),
      check: () => {
        const checked = checkUsername(username);
        return checked.ok ? null : t(checked.message, checked.vars);
      },
      commit: () => refuseTakenName(client, chosenName, t),
      render: (tools) => (
        <UsernameStepField
          tools={tools}
          value={username}
          onChange={setUsername}
          label={t('auth.username')}
          placeholder={t('auth.register.usernameHelp')}
          testID="username"
        />
      ),
      footer: <LinkText label={`${t('auth.register.haveAccount')} ${t('auth.register.signIn')}`} onPress={() => onSignIn()} />,
    },
    ...account.steps,
  ];

  return { steps, notice: account.notice };
}
