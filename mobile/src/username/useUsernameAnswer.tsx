import { useRef, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { AnswerPills } from '../auth/guide/AnswerPills';
import type { FlowStep, StepTools } from '../auth/guide/StepFlow';
import { useI18n } from '../i18n/I18nContext';
import { UsernameStepField } from './UsernameStepField';
import { namesInstead } from './taken';
import { checkUsername } from './validate';

/** The name as the server stores it (lowercase, trimmed) once it passes the rule. */
const chosenFrom = (typed: string): string => {
  const checked = checkUsername(typed);
  return checked.ok ? checked.value : typed.trim();
};

/**
 * The username a step asks for, in sign-up and in claiming a guest account. A taken one is said on its own question,
 * with a few free names like it to go on with in one tap. `mine` is a name the person already goes by, theirs to keep.
 */
export function useUsernameAnswer(initial = '', mine: string | null = null): {
  /** The name chosen, for the review and the server. */
  chosen: string;
  check: NonNullable<FlowStep['check']>;
  commit: NonNullable<FlowStep['commit']>;
  field: (tools: StepTools) => ReactNode;
} {
  const { client } = useAuth();
  const { t } = useI18n();
  const [value, setValue] = useState(initial);
  // What is in the field right now: an offered name goes on before the screen has drawn it.
  const typed = useRef(initial);
  const [taken, setTaken] = useState<{ name: string; instead: string[] } | null>(null);
  const chosen = chosenFrom(value);

  const set = (next: string): void => {
    typed.current = next;
    setValue(next);
  };

  const check = (): string | null => {
    const checked = checkUsername(typed.current);
    return checked.ok ? null : t(checked.message, checked.vars);
  };

  const commit: NonNullable<FlowStep['commit']> = async () => {
    const name = chosenFrom(typed.current);
    if (name === mine) return { ok: true };
    const instead = await namesInstead(client, name);
    if (instead === null) return { ok: true };
    const says = t('guide.register.name.taken');
    if (instead.length === 0) return { ok: false, error: t('error.code.usernameTaken'), says };
    // Hevalo says it once, and the names answer it: a mark of something wrong would say it again.
    setTaken({ name, instead });
    return { ok: false, error: null, says };
  };

  const field = (tools: StepTools): ReactNode => (
    <UsernameStepField
      tools={tools}
      value={value}
      onChange={set}
      label={t('auth.username')}
      placeholder={t('auth.register.usernameHelp')}
      offer={
        taken?.name === chosen ? (
          <AnswerPills
            answers={taken.instead}
            onPick={(name) => {
              set(name);
              tools.edited();
              tools.submit();
            }}
            disabled={tools.busy}
            colors={tools.colors}
            testID="name-instead"
          />
        ) : undefined
      }
      testID="username"
    />
  );

  return { chosen, check, commit, field };
}
