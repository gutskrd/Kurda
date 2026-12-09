import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Text } from '../theme/Text';
import { Pressable } from '../theme/Pressable';
import { BottomSheet } from '../theme/BottomSheet';
import { SHEET_RANK, useSheetTurn } from '../theme/sheetTurns';
import { useNavigation } from '@react-navigation/native';
import type { StandingSanction } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import type { RootNavigation } from '../navigation/rootStack';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeProvider';
import { ClayButton } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { display } from '../theme/fonts';
import { radii, spacing, typography } from '../theme/tokens';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { accountStanding, acknowledgeWarnings } from './api';
import { useDirection } from './direction';
import { CATEGORY_LABEL } from './labels';
import { heldDim } from '../theme/MotionParts';
import { onBackFromBackground } from '../net/backFromBackground';

/**
 * A warning, shown once, the next time the app is opened. A warning limits nothing, so nothing else would tell the
 * person of it. It says which rule and what the reviewer wrote, and that nothing is limited; "I understand" marks it
 * seen (`POST /me/standing/ack`), with Account standing one tap away. Mounted once while signed in; asks again whenever
 * the app comes back from the background.
 */
export function WarningDialog(): React.JSX.Element | null {
  const { client } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const navigation = useNavigation<RootNavigation>();
  const [warnings, setWarnings] = useState<StandingSanction[]>([]);

  // On sign-in and each time the app comes back from the background: a phone is resumed far more often than started,
  // so "the next time the app is opened" includes that (net/backFromBackground.ts).
  useEffect(() => {
    let alive = true;
    const check = (): void => {
      void accountStanding(client).then((res) => {
        // One already on screen stays as it is until it is answered.
        if (alive && res.ok) setWarnings((shown) => (shown.length > 0 ? shown : res.data.unacknowledgedWarnings));
      });
    };
    check();
    const stopListening = onBackFromBackground(AppState, check);
    return () => {
      alive = false;
      stopListening();
    };
  }, [client]);

  const turn = useSheetTurn(SHEET_RANK.warning, warnings.length > 0);

  // Kept while the sheet slides away once answered.
  const [shown, setShown] = useState<StandingSanction[]>([]);
  if (warnings.length > 0 && warnings !== shown) setShown(warnings);
  const first = shown[0];
  if (!first) return null;

  // All of them at once: one dialog per warning, back to back, is a scolding.
  const done = (then?: () => void): void => {
    const ids = warnings.map((w) => w.id);
    setWarnings([]);
    void acknowledgeWarnings(client, ids);
    then?.();
  };

  return (
    // Put away by its ✕, a swipe or the back button, it is as read as "I understand".
    <BottomSheet visible={turn} onClose={() => done()} testID="warning-sheet">
      <View style={styles.card} accessibilityRole="alert">
        <View style={[styles.mark, { backgroundColor: colors.controlTrack }]}>
          <Icon name="shield" size={26} color={colors.textPrimary} />
        </View>
        <Text style={[styles.title, styles.center, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('warning.title')}
        </Text>
        <Text style={[styles.body, dir.text, { color: colors.textPrimary }]}>{t('warning.body', { rule: t(CATEGORY_LABEL[first.policy]) })}</Text>
        {shown.map((w) =>
          w.statement ? (
            <Text key={w.id} style={[styles.statement, dir.free, { color: colors.textSecondary }]}>
              {w.statement}
            </Text>
          ) : null,
        )}
        <ClayButton label={t('warning.ok')} tone="primary" size="large" onPress={() => done()} style={styles.stretch} />
        <Pressable
          onPress={() => done(() => navigation.navigate('AccountStanding'))}
          accessibilityRole="link"
          style={({ pressed }) => [styles.link, pressed && heldDim]}
        >
          <Text style={[styles.linkText, { color: colors.primary }]}>{t('restriction.seeStanding')}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md, paddingBottom: spacing.sm },
  mark: { alignSelf: 'center', width: 56, height: 56, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  title: { ...display(typography.sizes.text) },
  center: { textAlign: 'center' },
  body: { fontSize: typography.sizes.text, lineHeight: 23 },
  statement: { fontSize: typography.sizes.text, lineHeight: 21 },
  stretch: { alignSelf: 'stretch', marginTop: spacing.xs },
  link: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center' },
  linkText: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold },
});
