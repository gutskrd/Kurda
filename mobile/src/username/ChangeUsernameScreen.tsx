import { useCallback, useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native';
import { ScrollView } from '../theme/Scroll';
import { Text, TextInput } from '../theme/Text';
import { useAuth } from '../auth/AuthContext';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { ClayButton, ErrorRetry, GlassCard, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { useTheme } from '../theme/ThemeProvider';
import { useScreenBottomInset, useScreenTopInset } from '../navigation/tabBarLayout';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { checkUsername, usernameIssueWhileTyping, USERNAME_MAX } from './validate';
import { UsernameKeys, useUsernameTyping } from './typing';
import { useI18n } from '../i18n/I18nContext';
import type { ApiError } from '../api/types';
import { describeError, describeErrorOr, type Translate } from '../api/errors';
import { formatDay, restrictionOf } from '../reports/sendErrors';
import { SendErrorNotice } from '../reports/SendError';
import { Field } from '../screens/auth/AuthForm';
import { Loading } from '../theme/Loading';
import { KEYBOARD_ROOM } from '../theme/keyboard';
import { useDirection } from '../reports/direction';

/** GET /me/username's answer (the server's `UsernameStatus`). */
interface UsernameStatus {
  username: string;
  /** False for an account that signs in through another service and has no password to give. */
  needsPassword: boolean;
  canChange: boolean;
  /** When the wait since the last change ends; null when there is none. */
  availableAt: string | null;
  cooldownDays: number;
  holdDays: number;
  /** Earlier names nobody else can take yet. */
  held: Array<{ username: string; heldUntil: string }>;
}

type Availability = { available: true; username: string } | { available: false; reason: string };

/** What the server said about the name in the field: nothing yet, free, or why not. */
type Verdict = { name: string; free: true } | { name: string; free: false; text: string } | null;

/** Long enough that a name is asked about when the typing stops, not at every letter. */
const CHECK_AFTER_MS = 450;

/**
 * Change username via POST /me/username with the password. Shows the current name, the wait and names still
 * reserved for their owner, validates as the user types and checks availability once typing stops. The server
 * decides availability, reserved names and the cooldown; its refusals are shown in the reader's language under
 * the field they concern, with anything unexpected as a plain "couldn't update".
 *
 * The name is lowercased as typed, with the Kurdish letters as keys under the field (./typing.tsx). While typing,
 * only problems more typing cannot fix are shown; "too short" and a trailing dot wait until the field is left or
 * Save is pressed. The field has no length limit of its own, so an overlong name is reported rather than
 * truncated.
 */
export function ChangeUsernameScreen({ onExit }: { onExit: () => void }): React.JSX.Element {
  const { client, refreshUser } = useAuth();
  const { colors } = useTheme();
  const { t, locale } = useI18n();
  const topInset = useScreenTopInset();
  const bottom = useScreenBottomInset(spacing.lg);
  // In Soranî and Arabic the labels and lines start on the right, and the field's @ with them.
  const dir = useDirection();

  const [status, setStatus] = useState<UsernameStatus | null>(null);
  // The account's name did not load and nothing can be compared without it, so say so and offer a retry.
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [input, setInput] = useState('');
  // The field was left, or Save pressed, since the last edit: report every rule the name breaks.
  const [settled, setSettled] = useState(false);
  // Save was pressed on an empty field, which is answered with the rule rather than with nothing.
  const [emptyTried, setEmptyTried] = useState(false);
  const [password, setPassword] = useState('');
  const [verdict, setVerdict] = useState<Verdict>(null);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const typing = useUsernameTyping(input, (next) => {
    setInput(next);
    setSettled(false);
    setEmptyTried(false);
    setServerError(null);
  });
  const [passwordError, setPasswordError] = useState<string | null>(null);
  // A limit on the account (a new name is shown to others) — said with a way to Account standing.
  const [limit, setLimit] = useState<ApiError | null>(null);
  const [done, setDone] = useState(false);
  /** The latest availability question; an answer to an earlier one is about a name no longer in the field. */
  const asked = useRef(0);

  const load = useCallback(() => {
    setLoadError(null);
    void client.get<UsernameStatus>('/me/username').then((r) => {
      if (r.ok) setStatus(r.data);
      else setLoadError(r.error);
    });
  }, [client]);

  useEffect(load, [load]);

  const current = status?.username ?? null;
  const check = checkUsername(input);
  const touched = input.trim().length > 0;
  // A change of capitals alone is a change too, and the server takes it.
  const changed = check.ok && current != null && check.value !== current;
  const candidate = check.ok && changed ? check.value : null;

  // Check availability once typing stops, and only for a name the server would consider.
  useEffect(() => {
    const ticket = ++asked.current;
    if (candidate === null) return;
    const timer = setTimeout(() => {
      void client.get<Availability>(`/me/username/available?username=${encodeURIComponent(candidate)}`).then((res) => {
        // A question that could not be answered is no verdict: the change itself is still checked.
        if (ticket !== asked.current || !res.ok) return;
        if (res.data.available) setVerdict({ name: candidate, free: true });
        else if (res.data.reason === 'taken') setVerdict({ name: candidate, free: false, text: t('error.code.usernameTaken') });
        else if (res.data.reason === 'same') setVerdict({ name: candidate, free: false, text: t('username.alreadyYours') });
        else setVerdict({ name: candidate, free: false, text: describeError({ kind: 'client', code: 'INVALID_USERNAME', message: '', details: { reason: res.data.reason } }, t) });
      });
    }, CHECK_AFTER_MS);
    return () => clearTimeout(timer);
  }, [candidate, client, t]);

  const said = verdict !== null && verdict.name === candidate ? verdict : null;
  const canSubmit = candidate !== null && !saving && !done && said?.free !== false && (status?.needsPassword !== true || password.length > 0);

  const submit = useCallback(async () => {
    // A name the rule refuses is said in full under the field, rather than Save doing nothing.
    if (!check.ok) {
      setSettled(true);
      setEmptyTried(!touched);
    }
    if (candidate === null || !canSubmit || !status) return;
    setSaving(true);
    setServerError(null);
    setPasswordError(null);
    setLimit(null);
    const res = await client.post<{ user: { username: string }; changed: boolean; status: UsernameStatus }>('/me/username', {
      username: candidate,
      ...(status.needsPassword ? { currentPassword: password } : {}),
    });
    setSaving(false);
    if (res.ok) {
      // Nothing typed here stays in memory once it has done its job.
      setPassword('');
      setDone(true);
      // The name shown around the app is the session's copy of the account.
      void refreshUser();
      setTimeout(onExit, 700);
      return;
    }
    if (restrictionOf(res.error)) {
      setLimit(res.error);
      return;
    }
    if (res.error.code === 'WRONG_PASSWORD' || res.error.code === 'PASSWORD_REQUIRED') {
      setPasswordError(t('error.code.wrongPassword'));
      return;
    }
    setServerError(refusalText(res.error, t, locale));
  }, [check.ok, touched, candidate, canSubmit, status, client, password, refreshUser, onExit, t, locale]);

  // Inline hint under the field: a client rule, a server error, or an all-clear.
  const ruled = settled ? check : usernameIssueWhileTyping(input);
  const hint: { text: string; tone: 'error' | 'ok' } | null = serverError
    ? { text: serverError, tone: 'error' }
    : !touched && !emptyTried
      ? null
      : ruled && !ruled.ok
        ? { text: t(ruled.message, ruled.vars), tone: 'error' }
        : !check.ok
          ? null
          : !changed
            ? { text: t('username.alreadyYours'), tone: 'error' }
            : said?.free === false
              ? { text: said.text, tone: 'error' }
              : said?.free === true
                ? { text: t('username.change.available'), tone: 'ok' }
                : { text: t('username.looksGood'), tone: 'ok' };

  return (
    <GradientBackground>
      <KeyboardAvoidingView style={styles.flex} behavior={KEYBOARD_ROOM} keyboardVerticalOffset={Platform.OS === 'ios' ? topInset : 0}>
        <ScreenHeader title={t('auth.username')} onBack={onExit} />
        {status === null ? (
          loadError ? (
            <ErrorRetry message={describeError(loadError, t)} onRetry={load} />
          ) : (
            <Loading style={styles.spinner} />
          )
        ) : (
          <ScrollView contentContainerStyle={[styles.screen, { paddingBottom: bottom }]} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <GlassCard>
              <View style={styles.card}>
                <Text style={[styles.label, dir.text, { color: colors.textSecondary }]}>{t('username.current')}</Text>
                <Text style={[styles.current, dir.free, { color: colors.textPrimary }]}>{status.username}</Text>

                {!status.canChange && status.availableAt ? (
                  <Text style={[styles.wait, dir.text, { color: colors.textPrimary }]} accessibilityRole="text">
                    {t('username.cooldown', { date: formatDay(status.availableAt, locale) })}
                  </Text>
                ) : (
                  <>
                    <Text style={[styles.label, dir.text, { color: colors.textSecondary, marginTop: spacing.md }]}>{t('username.new')}</Text>
                    <View
                      style={[
                        styles.inputWrap,
                        { flexDirection: dir.row, backgroundColor: colors.controlTrack, borderColor: hint?.tone === 'error' ? colors.danger : colors.glassBorder },
                      ]}
                    >
                      <Text style={[styles.at, { color: colors.textSecondary }]}>@</Text>
                      <TextInput
                        style={[styles.input, dir.free, { color: colors.textPrimary }]}
                        value={input}
                        onChangeText={typing.onChangeText}
                        selection={typing.selection}
                        onSelectionChange={typing.onSelectionChange}
                        onBlur={() => setSettled(true)}
                        autoCapitalize="none"
                        autoCorrect={false}
                        spellCheck={false}
                        autoComplete="username"
                        textContentType="username"
                        // No placeholder example: the line under the field already says what a name may contain.
                        accessibilityLabel={t('username.new')}
                        editable={!saving && !done}
                      />
                      {said?.free === true && !serverError ? <Icon name="check" size={18} color={colors.success} /> : null}
                    </View>
                    <UsernameKeys onKey={typing.typeKey} disabled={saving || done} />

                    {hint ? (
                      <Text style={[styles.hint, dir.text, { color: hint.tone === 'error' ? colors.danger : colors.success }]} accessibilityLiveRegion="polite">
                        {hint.text}
                      </Text>
                    ) : (
                      <Text style={[styles.hint, dir.text, { color: colors.textSecondary }]}>{t('username.rules', { max: USERNAME_MAX })}</Text>
                    )}

                    {status.needsPassword ? (
                      <View style={styles.password}>
                        <Field
                          label={t('username.change.password')}
                          value={password}
                          onChangeText={(next) => {
                            setPassword(next);
                            setPasswordError(null);
                          }}
                          error={passwordError}
                          secure
                          complete="current-password"
                          returnKeyType="done"
                          onSubmitEditing={() => void submit()}
                          testID="username-password"
                        />
                      </View>
                    ) : null}
                  </>
                )}
              </View>
            </GlassCard>

            <Text style={[styles.note, dir.text, { color: colors.textSecondary }]}>{t('username.change.hold', { hold: status.holdDays })}</Text>
            {status.held.map((h) => (
              <Text key={h.username} style={[styles.note, dir.text, { color: colors.textSecondary }]}>
                {t('username.change.held', { name: h.username, date: formatDay(h.heldUntil, locale) })}
              </Text>
            ))}

            <SendErrorNotice error={limit} onDismiss={() => setLimit(null)} />

            {status.canChange ? (
              <ClayButton
                label={done ? t('username.saved') : t('username.save')}
                icon={done ? 'check' : undefined}
                // Saving: the button turns and takes no second press, and a screen reader is told what it is doing.
                accessibilityLabel={saving ? t('username.saving') : undefined}
                busy={saving}
                tone="primary"
                onPress={() => void submit()}
                style={[styles.save, !canSubmit && !done && styles.saveDisabled]}
              />
            ) : null}
            {saving ? <Loading style={styles.spinner} /> : null}
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </GradientBackground>
  );
}

/**
 * Why the server refused the name, in the reader's words. The cooldown is a 429 carrying its end date, so it is
 * shown with that date rather than as a rate limit.
 */
function refusalText(error: ApiError, t: Translate, locale: string): string {
  if (error.code === 'USERNAME_CHANGE_COOLDOWN') {
    const availableAt = (error.details as { availableAt?: unknown } | undefined)?.availableAt;
    return typeof availableAt === 'string' && !Number.isNaN(Date.parse(availableAt))
      ? t('username.cooldown', { date: formatDay(availableAt, locale) })
      : t('username.updateFailed');
  }
  return describeErrorOr(error, t, 'username.updateFailed');
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  // One column on a tablet, on the same gutter as every other screen on a phone.
  screen: { width: '100%', maxWidth: layout.column, alignSelf: 'center', paddingHorizontal: layout.gutter },

  card: { gap: spacing.xs },
  label: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold, textTransform: 'uppercase', letterSpacing: 0.6 },
  current: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  wait: { fontSize: typography.sizes.text, lineHeight: 24, marginTop: spacing.md },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderWidth: 1, borderRadius: radii.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, marginTop: spacing.xs },
  at: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  input: { minHeight: MIN_TOUCH_TARGET, flex: 1, minWidth: 0, fontSize: typography.sizes.text },
  hint: { fontSize: typography.sizes.text, marginTop: spacing.sm },
  password: { marginTop: spacing.md },
  note: { fontSize: typography.sizes.text, lineHeight: 22, marginTop: spacing.md },
  save: { marginTop: spacing.lg },
  saveDisabled: { opacity: 0.4 },
  spinner: { marginTop: spacing.md },
});
