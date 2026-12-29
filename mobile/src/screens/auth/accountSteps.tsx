import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MIN_SIGNUP_AGE, isBelowMinimumAge, signupRefusalOf } from '@kurda/shared';
import { useAuth, type AuthFailure } from '../../auth/AuthContext';
import { useChallenge } from '../../auth/challenge/useChallenge';
import { AgeRuler } from '../../auth/guide/AgeRuler';
import { AnswerSummary } from '../../auth/guide/AnswerSummary';
import { GuideField } from '../../auth/guide/GuideField';
import { MonthChips } from '../../auth/guide/MonthChips';
import { PasswordStrengthMeter } from '../../auth/guide/PasswordStrength';
import { FlowColors, type FlowStep } from '../../auth/guide/StepFlow';
import { birthYearFrom } from '../../auth/guide/age';
import { checkAgeWithStore } from '../../auth/storeAge';
import { FIELD_ERROR_COPY, FIELD_ERROR_VARS, cleanEmail, validateEmail, validatePassword } from '../../auth/validators';
import { useI18n } from '../../i18n/I18nContext';
import type { Locale, TranslationKey } from '../../i18n/translations';
import { AgreeLine } from '../../legal/links';
import { useDirection } from '../../reports/direction';
import { Text } from '../../theme/Text';
import { ClayButton } from '../../theme/glass';
import { radii, spacing, typography } from '../../theme/tokens';

export interface AccountAnswers {
  email: string;
  password: string;
  locale: Locale;
  birthYear: number;
  birthMonth: number;
  /** The human check's pass (auth/challenge), when the check ran. */
  captchaToken?: string;
}

/** A new account and a guest's ask the same; what Hevalo says, and the button, differ. */
const WORDS = {
  signup: {
    email: 'guide.register.email.says',
    password: 'guide.register.password.says',
    review: 'guide.register.terms.question',
    rules: 'guide.register.terms.says',
    create: 'auth.register.submit',
  },
  claim: {
    email: 'guide.claim.email.says',
    password: 'guide.claim.password.says',
    review: 'guide.claim.terms.question',
    rules: 'guide.claim.terms.says',
    create: 'guest.createAccount',
  },
} as const satisfies Record<string, Record<string, TranslationKey>>;

/**
 * The steps every account made with an email has after its name: age on the ruler, month, email, password with its
 * strength, and a review with the terms and Create. Used by sign-up (signUpSteps.tsx) and by a guest keeping their
 * account (ClaimAccountScreen.tsx). Age and month start unset, so nothing is answered for the learner.
 *
 * Under 13 the flow ends right after the month, before an email or a password is asked of a child, and AgeStopScreen
 * takes over; where a country asks for more years the server says so at the end. An address that may have an account
 * gets a neutral notice with ways to sign in (`notice`), and every other refusal goes back to the step it concerns. The
 * human check runs out of sight on the review, for an age of 13 or over.
 */
export function useAccountSteps({
  kind,
  name,
  nameStep,
  send,
  creating,
  beforeStop,
  onSignIn,
  onForgotPassword,
}: {
  kind: keyof typeof WORDS;
  /** The name chosen, and the step to go back to when the server refuses it. */
  name: string;
  nameStep: string;
  send: (answers: AccountAnswers) => Promise<AuthFailure | null>;
  /** Told just before the account is asked for, and whether it was made. */
  creating?: (made: boolean | null) => void;
  /** What ends before the explanation takes over from somebody too young: a guest's session. */
  beforeStop?: () => Promise<void>;
  onSignIn: (email: string) => void;
  onForgotPassword: (email: string) => void;
}): { steps: FlowStep[]; notice: React.ReactNode } {
  const { stopForAge } = useAuth();
  const dir = useDirection();
  const { t, locale } = useI18n();
  const words = WORDS[kind];
  const [age, setAge] = useState<number | null>(null);
  const [month, setMonth] = useState<number | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  // The human check, a third party's, runs only for an age that may have an account, so nothing is fetched for a child.
  const challenge = useChallenge(kind, { active: age !== null && age >= MIN_SIGNUP_AGE });
  // The address may already have an account; the notice says so without confirming it.
  const [mayHaveAccount, setMayHaveAccount] = useState(false);

  const steps: FlowStep[] = [
    {
      key: 'age',
      question: t('guide.register.age.question'),
      says: t('guide.register.age.says'),
      check: () => (age === null ? t('guide.register.age.required') : null),
      // Never older than the phone's app store account says.
      commit: () => checkAgeWithStore(age, (limit) => t('guide.register.age.store', { limit })),
      render: (tools) => (
        <AgeRuler
          value={age}
          onChange={(next) => {
            tools.edited();
            setAge(next);
          }}
        />
      ),
    },
    {
      key: 'month',
      question: t('guide.register.month.question'),
      says: t('guide.register.month.says'),
      check: () => (month === null ? t('guide.register.month.required') : null),
      commit: async () => {
        if (age === null || month === null || !isBelowMinimumAge({ year: birthYearFrom(age, month), month })) return { ok: true };
        await beforeStop?.();
        void stopForAge('refused');
        return { ok: false, error: null };
      },
      render: (tools) => (
        <MonthChips
          value={month}
          onChange={(next) => {
            tools.edited();
            setMonth(next);
          }}
          disabled={tools.busy}
        />
      ),
    },
    {
      key: 'email',
      question: t('guide.email.question'),
      says: t(words.email),
      check: () => {
        const why = validateEmail(email);
        return why ? t(FIELD_ERROR_COPY[why], FIELD_ERROR_VARS) : null;
      },
      render: (tools) => (
        <GuideField
          tools={tools}
          value={email}
          onChangeText={setEmail}
          label={t('auth.email')}
          keyboardType="email-address"
          complete="email"
          placeholder="you@example.com"
          testID="email"
        />
      ),
    },
    {
      key: 'password',
      question: t('guide.register.password.question'),
      says: t(words.password),
      check: () => {
        const why = validatePassword(password);
        return why ? t(FIELD_ERROR_COPY[why], FIELD_ERROR_VARS) : null;
      },
      render: (tools) => (
        <View>
          <GuideField tools={tools} value={password} onChangeText={setPassword} label={t('auth.password')} secure complete="new-password" last testID="password" />
          <PasswordStrengthMeter password={password} />
        </View>
      ),
    },
    {
      key: 'terms',
      question: t(words.review, { name }),
      says: t(words.rules),
      action: t(words.create),
      render: () => (
        <View>
          <AnswerSummary
            rows={[
              { label: t('auth.username'), value: name },
              { label: t('auth.email'), value: cleanEmail(email) },
            ]}
          />
          {challenge.view}
        </View>
      ),
      // Terms and privacy links, before the account exists.
      footer: <AgreeLine style={styles.terms} />,
      commit: async () => {
        // Age and month have their own steps; this only narrows the types.
        if (age === null) return { ok: false, error: t('guide.register.age.required'), at: 'age' };
        if (month === null) return { ok: false, error: t('guide.register.month.required'), at: 'month' };
        setMayHaveAccount(false);
        creating?.(null);
        const captchaToken = await challenge.token();
        const error = await send({
          email: cleanEmail(email),
          password,
          // The language belongs to the account from the start, so the confirmation email is in it.
          locale,
          birthYear: birthYearFrom(age, month),
          birthMonth: month,
          ...(captchaToken ? { captchaToken } : {}),
        });
        creating?.(!error);
        if (!error) return { ok: true };
        challenge.spend();
        // Refused without a pass from the check: the check is what to fix, not the answers.
        if (error.code === 'SIGNUP_REJECTED' && challenge.present && !captchaToken) return { ok: false, error: t('auth.challenge.failed') };
        // The app root shows the explanation for as long as the phone remembers it.
        if (error.code === 'UNDER_MINIMUM_AGE') {
          await beforeStop?.();
          void stopForAge('refused', signupRefusalOf(error.details));
          return { ok: false, error: null };
        }
        if (error.code === 'REGISTRATION_FAILED') {
          setMayHaveAccount(true);
          return { ok: false, error: null };
        }
        // A leaked password belongs on the password step.
        if (error.code === 'PASSWORD_BREACHED') return { ok: false, error: error.message, at: 'password' };
        if (error.code === 'USERNAME_TAKEN' || error.code === 'INVALID_USERNAME') {
          return { ok: false, error: error.message, at: nameStep, says: t('guide.register.name.taken') };
        }
        return { ok: false, error: error.message };
      },
    },
  ];

  const notice = mayHaveAccount ? (
    <FlowColors>
      {(colors) => (
        <View style={[styles.notice, { backgroundColor: colors.controlTrack }]} accessibilityLiveRegion="polite" testID="may-have-account">
          <Text style={[styles.noticeText, dir.text, { color: colors.textPrimary }]}>{t('error.code.registrationFailed')}</Text>
          {/* The two ways on, the first on the side the language starts from. */}
          <View style={[styles.noticeActions, { flexDirection: dir.row }]}>
            <ClayButton label={t('auth.login.submit')} tone="primary" onPress={() => onSignIn(cleanEmail(email))} style={styles.noticeAction} />
            <ClayButton label={t('auth.reset.title')} variant="outline" tone="primary" onPress={() => onForgotPassword(cleanEmail(email))} style={styles.noticeAction} />
          </View>
        </View>
      )}
    </FlowColors>
  ) : null;

  return { steps, notice };
}

const styles = StyleSheet.create({
  // A calm panel rather than an error line: nothing was done wrong, and it offers a way forward.
  notice: { borderRadius: radii.lg, padding: spacing.md, gap: spacing.md, marginBottom: spacing.md },
  noticeText: { fontSize: typography.sizes.text, lineHeight: 22 },
  noticeActions: { flexWrap: 'wrap', gap: spacing.sm },
  noticeAction: { flexGrow: 1 },
  terms: { marginTop: spacing.lg },
});
