import { useCallback, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useI18n } from '../../i18n/I18nContext';
import { spacing } from '../../theme/tokens';
import { emailMeant } from '../emailMeant';
import { FIELD_ERROR_COPY, FIELD_ERROR_VARS, cleanEmail, validateEmail } from '../validators';
import { AnswerPills } from './AnswerPills';
import { GuideField } from './GuideField';
import type { FlowStep, StepTools } from './StepFlow';

/**
 * The email address a step asks for, the same wherever one is typed. Whoever mistypes it never gets what is sent there,
 * so one that is a slip away from a well-known service is asked about once: Hevalo asks, a button holds the address
 * probably meant and goes on with it, and going on as before keeps what was typed.
 */
export function useEmailAnswer(initial = ''): {
  /** The address in the field, to show. */
  address: string;
  /** Fills the field from outside. */
  set: (next: string) => void;
  /** The address to send, as it stands right now: the button goes on before the screen has drawn it. */
  given: () => string;
  check: NonNullable<FlowStep['check']>;
  field: (tools: StepTools, over: { label: string; last?: boolean; autoFocus?: boolean; testID: string }) => ReactNode;
} {
  const { t } = useI18n();
  const [value, setValue] = useState(initial);
  const typed = useRef(initial);
  /** The address that was asked about. */
  const [asked, setAsked] = useState<string | null>(null);

  const set = useCallback((next: string): void => {
    typed.current = next;
    setValue(next);
  }, []);
  const given = (): string => cleanEmail(typed.current);

  const check = (): ReturnType<NonNullable<FlowStep['check']>> => {
    const now = given();
    const why = validateEmail(now);
    if (why) return t(FIELD_ERROR_COPY[why], FIELD_ERROR_VARS);
    const meant = emailMeant(now);
    if (!meant || asked === now) return null;
    setAsked(now);
    return { says: t('auth.email.meant', { email: meant }) };
  };

  const address = cleanEmail(value);
  const field = (tools: StepTools, { label, last, autoFocus, testID }: { label: string; last?: boolean; autoFocus?: boolean; testID: string }): ReactNode => {
    const meant = asked !== null && asked === address ? emailMeant(asked) : null;
    return (
      <View style={styles.field}>
        <GuideField
          tools={tools}
          value={value}
          onChangeText={set}
          label={label}
          keyboardType="email-address"
          complete="email"
          placeholder="you@example.com"
          last={last}
          autoFocus={autoFocus}
          testID={testID}
        />
        {meant ? (
          <AnswerPills
            answers={[meant]}
            icon="check"
            labelOf={(email) => t('auth.email.meant', { email })}
            onPick={() => {
              set(meant);
              tools.edited();
              tools.submit();
            }}
            disabled={tools.busy}
            colors={tools.colors}
            testID="email-meant"
          />
        ) : null}
      </View>
    );
  };

  return { address, set, given, check, field };
}

const styles = StyleSheet.create({ field: { gap: spacing.ms } });
