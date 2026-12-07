import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { useConfirmDelete } from '../auth/useConfirmDelete';
import { useI18n } from '../i18n/I18nContext';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { pressedDim } from '../theme/motion';
import { Pressable } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { openLegal } from './links';

/**
 * Asks a member to agree again after the Terms or the Privacy Policy changed in a way that matters (/me says
 * needsReconsent; the version is the date both pages show, @kurda/shared legal.ts), as the website does. Both pages open
 * on hevalo.app, deleting the account is the way to say no, and closing the sheet asks again at the next launch.
 */
export function ReconsentPrompt(): React.JSX.Element | null {
  const { status, user, client, refreshUser } = useAuth();
  const confirmDelete = useConfirmDelete();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const [later, setLater] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // A session that has just signed in holds the sign-in's answer, which does not say; /me does.
  const unknown = status === 'signedIn' && user !== null && user.needsReconsent === undefined ? user.id : null;
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!unknown || asked.current === unknown) return;
    asked.current = unknown;
    void refreshUser();
  }, [unknown, refreshUser]);

  const open = status === 'signedIn' && user?.needsReconsent === true && user.kind !== 'child' && !later && !agreed;

  const agree = async (): Promise<void> => {
    setBusy(true);
    setFailed(false);
    const res = await client.post('/me/consent', { acceptPolicy: true });
    setBusy(false);
    if (!res.ok) {
      setFailed(true);
      return;
    }
    setAgreed(true);
    void refreshUser();
  };

  return (
    <BottomSheet visible={open} onClose={() => setLater(true)} dismissible={!busy} testID="reconsent">
      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('reconsent.title')}
        </Text>
        <Text style={[styles.line, { color: colors.textSecondary }]}>{t('reconsent.body')}</Text>
        <View style={[styles.links, { flexDirection: dir.row }]}>
          <Text accessibilityRole="link" onPress={() => openLegal('terms')} style={[styles.link, { color: colors.primary }]}>
            {t('auth.legal.terms')}
          </Text>
          <Text accessibilityRole="link" onPress={() => openLegal('privacy')} style={[styles.link, { color: colors.primary }]}>
            {t('auth.legal.privacy')}
          </Text>
        </View>
        {failed ? (
          <Text style={[styles.line, { color: colors.danger }]} accessibilityRole="alert">
            {t('reconsent.failed')}
          </Text>
        ) : null}
        <ClayButton label={t('reconsent.agree')} tone="primary" size="large" onPress={() => void agree()} busy={busy} style={styles.agree} testID="reconsent-agree" />
        <Pressable onPress={confirmDelete} accessibilityRole="button" style={({ pressed }) => [styles.leave, pressed && styles.pressed]} testID="reconsent-leave">
          <Text style={[styles.leaveText, dir.free, { color: colors.textSecondary }]}>{t('reconsent.leave')}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm, paddingBottom: spacing.sm },
  title: { ...display(typography.sizes.text), textAlign: 'center' },
  line: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', paddingHorizontal: spacing.sm },
  links: { justifyContent: 'center', gap: spacing.lg },
  // An inline link has no hit slop of its own, so its line is made taller instead.
  link: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: MIN_TOUCH_TARGET, textDecorationLine: 'underline' },
  agree: { marginTop: spacing.md },
  leave: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  leaveText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  pressed: { opacity: pressedDim },
});
