import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { useAuth } from '../auth/AuthContext';
import { useConfirmDelete } from '../auth/useConfirmDelete';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { useDirection } from '../reports/direction';
import { BottomSheet } from '../theme/BottomSheet';
import { SHEET_RANK, useSheetTurn } from '../theme/sheetTurns';
import { display } from '../theme/fonts';
import { ClayButton } from '../theme/glass';
import { pressedDim } from '../theme/motion';
import { Pressable, ReachGroup } from '../theme/Pressable';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { spacing, typography } from '../theme/tokens';
import { useOpenLegal } from './links';

/** The two pages a member agrees to, as the sign-up line names them. */
const LINKS: ReadonlyArray<{ to: 'terms' | 'privacy'; label: TranslationKey }> = [
  { to: 'terms', label: 'auth.legal.terms' },
  { to: 'privacy', label: 'auth.legal.privacy' },
];

/**
 * Asks a member to agree again after the Terms or the Privacy Policy changed in a way that matters (/me says
 * needsReconsent; the version is the date both pages show, @kurda/shared legal.ts), as the website does. Both pages open
 * from hevalo.app over the app, deleting the account is the way to say no, and closing the sheet asks again at the next launch.
 */
export function ReconsentPrompt(): React.JSX.Element | null {
  const { status, user, fromPhone, client, refreshUser } = useAuth();
  const deleting = useConfirmDelete();
  const { colors } = useTheme();
  const openLegal = useOpenLegal();
  const { t } = useI18n();
  const dir = useDirection();
  const [later, setLater] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // A session that has just signed in holds the sign-in's answer, which does not say; /me does. The account this phone
  // kept does not either, but its /me is on the way already.
  const unknown = status === 'signedIn' && !fromPhone && user !== null && user.needsReconsent === undefined ? user.id : null;
  const asked = useRef<string | null>(null);
  useEffect(() => {
    if (!unknown || asked.current === unknown) return;
    asked.current = unknown;
    void refreshUser();
  }, [unknown, refreshUser]);

  const open = status === 'signedIn' && user?.needsReconsent === true && user.kind !== 'child' && !later && !agreed;
  const turn = useSheetTurn(SHEET_RANK.reconsent, open);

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
    <BottomSheet visible={turn} onClose={() => setLater(true)} dismissible={!busy} testID="reconsent">
      <View style={styles.body}>
        <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('reconsent.title')}
        </Text>
        <Text style={[styles.line, { color: colors.textSecondary }]}>{t('reconsent.body')}</Text>
        <View style={[styles.links, { flexDirection: dir.row }]}>
          {/* The two links stand apart by the row's gap; each reaches halfway toward the other. */}
          <ReachGroup gap={spacing.lg}>
            {LINKS.map((link) => (
              <Pressable key={link.to} onPress={() => openLegal(link.to)} accessibilityRole="link" style={({ pressed }) => [pressed && styles.pressed]}>
                <Text style={[styles.link, { color: colors.primary }]}>{t(link.label)}</Text>
              </Pressable>
            ))}
          </ReachGroup>
        </View>
        {failed ? (
          <Text style={[styles.line, { color: colors.danger }]} accessibilityRole="alert">
            {t('reconsent.failed')}
          </Text>
        ) : null}
        <ClayButton label={t('reconsent.agree')} tone="primary" size="large" onPress={() => void agree()} busy={busy} style={styles.agree} testID="reconsent-agree" />
        <Pressable onPress={deleting.ask} accessibilityRole="button" style={({ pressed }) => [styles.leave, pressed && styles.pressed]} testID="reconsent-leave">
          <Text style={[styles.leaveText, dir.free, { color: colors.textSecondary }]}>{t('reconsent.leave')}</Text>
        </Pressable>
      </View>
      {/* Inside this sheet, since a sheet beside it could not open over it. */}
      {deleting.sheet}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.sm, paddingBottom: spacing.sm },
  title: { ...display(typography.sizes.text), textAlign: 'center' },
  line: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', paddingHorizontal: spacing.sm },
  links: { justifyContent: 'center', gap: spacing.lg },
  link: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, lineHeight: 23, textDecorationLine: 'underline' },
  agree: { marginTop: spacing.md },
  leave: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  leaveText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium },
  pressed: { opacity: pressedDim },
});
