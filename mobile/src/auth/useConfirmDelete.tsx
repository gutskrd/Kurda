import { useCallback, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { forgetDraft } from '../composer/drafts';
import { useKeptFamily } from '../family/overview';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { Alert } from '../theme/Alert';
import { useErrorShake } from '../theme/animate';
import { BottomSheet } from '../theme/BottomSheet';
import { ClayButton } from '../theme/glass';
import { HoldButton } from '../theme/HoldButton';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { useAuth } from './AuthContext';
import { useOfflineLine } from '../net/saysOffline';

/**
 * Deleting the account, for every place that offers it: Settings, the policy prompt, and the two screens a new account
 * can be held at (the emailed code, the birth month). A sheet says what deleting does and asks for a hold, since
 * nothing else in the app ends as much at once. A refusal is said in the sheet, which stays; deleting signs the phone
 * out, so what happened is said over the welcome screen. Render `sheet` once where `ask` is offered.
 */
export function useConfirmDelete(): { ask: () => void; sheet: React.JSX.Element } {
  const [open, setOpen] = useState(false);
  const ask = useCallback(() => setOpen(true), []);
  return { ask, sheet: <DeleteAccountSheet visible={open} onClose={() => setOpen(false)} /> };
}

function DeleteAccountSheet({ visible, onClose }: { visible: boolean; onClose: () => void }): React.JSX.Element {
  const { deleteAccount, isGuest, user } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const shake = useErrorShake();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useOfflineLine(error);
  // A sign-up that never confirmed its address is closed at once too: there is nothing on it to come back for.
  const unconfirmed = !isGuest && user?.emailVerified === false;
  // A parent's child profiles are deleted with the account, so they are named before anything is asked.
  const children = useKeptFamily()?.children.length ?? 0;
  // A guest has no grace period: nobody could sign in to it again, so the server closes it at once.
  const warning = isGuest ? t('settings.delete.guestWarning') : unconfirmed ? t('settings.delete.unconfirmedWarning') : t('settings.delete.warning');

  const close = (): void => {
    setError(null);
    onClose();
  };

  const remove = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const result = await deleteAccount();
    setBusy(false);
    if (!result.ok) {
      setError(result.message);
      shake.run();
      return;
    }
    if (user) void forgetDraft(user.id);
    onClose();
    if (result.graceDays > 0) Alert.alert(t('settings.delete.scheduledTitle'), t('settings.delete.scheduledBody', { days: result.graceDays }));
    else Alert.alert(isGuest ? t('settings.delete.guestDone') : t('settings.delete.doneNow'));
  };

  return (
    <BottomSheet visible={visible} onClose={close} dismissible={!busy} title={t('settings.delete.confirmTitle')} testID="delete-account-sheet">
      <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{warning}</Text>
      {children > 0 ? <Text style={[styles.line, dir.text, { color: colors.textSecondary }]}>{t('family.delete.withAccount', { count: children })}</Text> : null}
      {error ? (
        <Animated.View
          style={[styles.error, { flexDirection: dir.row, transform: [{ translateX: shake.translateX }] }]}
          accessibilityLiveRegion="polite"
          testID="delete-account-error"
        >
          <Icon name="alert" size={16} color={colors.danger} grows />
          <Text style={[styles.errorText, dir.text, { color: colors.danger }]}>{error}</Text>
        </Animated.View>
      ) : null}
      <View style={styles.actions}>
        <HoldButton tone="danger" label={t('press.holdToDelete')} busy={busy} onConfirm={() => void remove()} testID="delete-account-hold" />
        <ClayButton label={t('common.cancel')} variant="outline" disabled={busy} onPress={close} />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  line: { fontSize: typography.sizes.text, lineHeight: 23 },
  error: { alignItems: 'flex-start', gap: spacing.sm },
  errorText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 21 },
  actions: { gap: spacing.sm, marginTop: spacing.sm },
});
