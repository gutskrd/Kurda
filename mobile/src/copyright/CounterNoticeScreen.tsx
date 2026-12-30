import { useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { TextInputProps } from 'react-native';
import {
  COPYRIGHT_ADDRESS_MAX,
  COPYRIGHT_EMAIL_MAX,
  COPYRIGHT_EXPLANATION_MAX,
  COPYRIGHT_NAME_MAX,
  COPYRIGHT_PHONE_MAX,
  cleanCopyrightText,
  counterNoticeProblems,
  type CopyrightProblem,
  type CounterNoticeReceipt,
} from '@kurda/shared';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { describeError } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { FormError } from '../family/parts';
import { haptic } from '../feedback/haptics';
import { formatNumber } from '../i18n/format';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useUnsaved } from '../navigation/useUnsaved';
import { useDirection } from '../reports/direction';
import { formatDay } from '../reports/sendErrors';
import { SettingsPage } from '../settings/list';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { PressableScale } from '../theme/MotionParts';
import { Text, TextInput } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { sendCounterNotice } from './api';

type Written = 'name' | 'address' | 'phone' | 'email' | 'statement' | 'signature';
type Ticked = 'goodFaith' | 'consent';

const PROBLEM: Record<Exclude<CopyrightProblem['code'], 'INVALID_LINK'>, TranslationKey> = {
  REQUIRED: 'counter.problem.required',
  TOO_LONG: 'counter.problem.tooLong',
  INVALID_EMAIL: 'counter.problem.email',
  NOT_CONFIRMED: 'counter.problem.confirm',
};

const REFUSED: Record<string, TranslationKey> = {
  ALREADY_COUNTERED: 'counter.error.already',
  COUNTER_WINDOW_CLOSED: 'counter.error.closed',
  INVALID_COUNTER_NOTICE: 'counter.error.invalid',
  COUNTER_NOTICE_ADULT_REQUIRED: 'counter.guardianWhy',
};

/**
 * A counter-notice (DMCA §512(g)) from somebody whose post was taken down, opened from Account standing. The law fixes
 * what it must say, so every field but the phone is needed. What is missing is said once Send is tapped, and the first
 * empty field takes the keyboard.
 */
export function CounterNoticeScreen({ id, onExit }: { id: string; onExit: () => void }): React.JSX.Element {
  const { client, user } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const dir = useDirection();
  const [written, setWritten] = useState<Record<Written, string>>({ name: '', address: '', phone: '', email: user?.email ?? '', statement: '', signature: '' });
  const [ticked, setTicked] = useState<Record<Ticked, boolean>>({ goodFaith: false, consent: false });
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<CounterNoticeReceipt | null>(null);
  const fields = useRef<Partial<Record<string, TextInput | null>>>({});
  const begun = written.name !== '' || written.address !== '' || written.statement !== '' || written.signature !== '';
  const { sheet, saved } = useUnsaved(begun && receipt === null, 'counter-leave');

  const problems = useMemo(() => counterNoticeProblems({ ...written, ...ticked }), [written, ticked]);
  const problem = (field: Written | Ticked): string | null => {
    const found = tried ? problems.find((p) => p.field === field) : undefined;
    return found && found.code !== 'INVALID_LINK' ? t(PROBLEM[found.code], { max: formatNumber(found.max ?? 0, locale) }) : null;
  };

  const send = async (): Promise<void> => {
    if (busy) return;
    setTried(true);
    if (problems.length > 0) {
      haptic('error');
      // They come in the form's order, so the first is the highest on the page.
      fields.current[problems[0]!.field]?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    const res = await sendCounterNotice(client, id, { ...written, phone: cleanCopyrightText(written.phone) || null, goodFaith: true, consent: true });
    setBusy(false);
    if (res.ok) {
      haptic('correct');
      setReceipt(res.data);
      return;
    }
    haptic('error');
    const refused = REFUSED[res.error.code ?? ''];
    setError(refused ? t(refused) : describeError(res.error, t));
  };

  const field = (name: Written, label: TranslationKey, max: number, props: TextInputProps & { hint?: TranslationKey } = {}): React.JSX.Element => {
    const { hint, ...input } = props;
    const wrong = problem(name);
    return (
      <View style={styles.field}>
        <Text style={[styles.label, dir.text, { color: colors.textPrimary }]}>{t(label)}</Text>
        {hint ? <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t(hint)}</Text> : null}
        <TextInput
          ref={(node: TextInput | null) => {
            fields.current[name] = node;
          }}
          value={written[name]}
          onChangeText={(text) => setWritten((was) => ({ ...was, [name]: text }))}
          maxLength={max}
          autoCorrect={false}
          accessibilityLabel={t(label)}
          accessibilityHint={hint ? t(hint) : undefined}
          testID={`counter-${name}`}
          {...input}
          style={[styles.input, input.multiline && styles.tall, dir.own, { color: colors.textPrimary, backgroundColor: colors.glassFill }]}
        />
        {wrong ? <FormError text={wrong} testID={`counter-${name}-problem`} /> : null}
      </View>
    );
  };

  const confirm = (name: Ticked, label: TranslationKey): React.JSX.Element => {
    const on = ticked[name];
    const wrong = problem(name);
    return (
      <View style={styles.field}>
        <PressableScale
          onPress={() => {
            haptic('select');
            setTicked((was) => ({ ...was, [name]: !was[name] }));
          }}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: on }}
          accessibilityLabel={t(label)}
          style={[styles.confirm, { flexDirection: dir.row }]}
          testID={`counter-${name}`}
        >
          <View style={[styles.box, { backgroundColor: on ? colors.primary : colors.controlTrack }]}>
            {on ? <Icon name="check" size={18} color={colors.textOnPrimary} /> : null}
          </View>
          <Text style={[styles.confirmText, dir.text, { color: colors.textPrimary }]}>{t(label)}</Text>
        </PressableScale>
        {wrong ? <FormError text={wrong} testID={`counter-${name}-problem`} /> : null}
      </View>
    );
  };

  return (
    <SettingsPage title={t('counter.title')} onExit={onExit} overlay={sheet}>
      {receipt ? (
        <View style={styles.page} testID="counter-sent" accessibilityLiveRegion="polite">
          <Text style={[styles.label, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
            {t('counter.sentTitle')}
          </Text>
          <Text style={[styles.lead, dir.text, { color: colors.textSecondary }]}>
            {t('counter.sentBody', { date: formatDay(receipt.restoreNotBefore, locale) })}
          </Text>
          <ClayButton
            label={t('common.done')}
            tone="primary"
            size="large"
            onPress={() => {
              saved();
              onExit();
            }}
            testID="counter-done"
          />
        </View>
      ) : (
        <View style={styles.page}>
          <Text style={[styles.lead, dir.text, { color: colors.textSecondary }]}>{t('counter.how')}</Text>
          <Text style={[styles.lead, dir.text, { color: colors.textPrimary }]}>{t('counter.shared')}</Text>
          {field('name', 'counter.field.name', COPYRIGHT_NAME_MAX, { autoCapitalize: 'words', autoComplete: 'name' })}
          {field('address', 'counter.field.address', COPYRIGHT_ADDRESS_MAX, { multiline: true, autoComplete: 'postal-address' })}
          {field('phone', 'counter.field.phone', COPYRIGHT_PHONE_MAX, { keyboardType: 'phone-pad', autoComplete: 'tel' })}
          {field('email', 'counter.field.email', COPYRIGHT_EMAIL_MAX, { keyboardType: 'email-address', autoCapitalize: 'none', autoComplete: 'email' })}
          {field('statement', 'counter.statement', COPYRIGHT_EXPLANATION_MAX, { multiline: true, hint: 'counter.statementHint' })}
          {confirm('goodFaith', 'counter.goodFaith')}
          {confirm('consent', 'counter.consent')}
          {field('signature', 'counter.field.signature', COPYRIGHT_NAME_MAX, { autoCapitalize: 'words', hint: 'counter.field.signatureHint' })}
          {error ? <FormError text={error} testID="counter-error" /> : null}
          <ClayButton label={t('counter.send')} tone="primary" size="large" busy={busy} onPress={() => void send()} testID="counter-send" />
        </View>
      )}
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  page: { paddingHorizontal: layout.gutter, paddingTop: spacing.md, gap: spacing.lg },
  lead: { fontSize: typography.sizes.text, lineHeight: 23 },
  field: { gap: spacing.sm },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
  hint: { fontSize: typography.sizes.text, lineHeight: 21 },
  input: { minHeight: MIN_TOUCH_TARGET + 8, borderRadius: radii.md, paddingHorizontal: spacing.md, fontSize: typography.sizes.text },
  tall: { minHeight: 96, paddingVertical: spacing.ms, textAlignVertical: 'top' },
  confirm: { alignItems: 'flex-start', gap: spacing.ms, minHeight: MIN_TOUCH_TARGET },
  confirmText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23 },
  box: { width: 28, height: 28, borderRadius: radii.sm, alignItems: 'center', justifyContent: 'center' },
});
