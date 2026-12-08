import { useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { Text } from '../../theme/Text';
import { useTheme } from '../../theme/ThemeProvider';
import { radii, spacing, typography } from '../../theme/tokens';
import { ClayButton } from '../../theme/glass';
import { Rise } from '../../theme/MotionParts';
import { useListEntrance } from '../../theme/animate';
import { useI18n } from '../../i18n/I18nContext';
import type { TranslationKey } from '../../i18n/translations';
import { useDirection } from '../../reports/direction';
import { haptic } from '../../feedback/haptics';
import type { AgeStopKind } from '../../auth/birthMonth';
import { ChildCodeScreen } from '../../family/ChildCodeScreen';
import { LEGAL_URLS } from '../../legal/links';
import { AUTH_HEAD_ROWS, AuthScreenShell } from './AuthForm';

/** The three things a parent does, in order; the menu names come from the app's own words, so they match on the parent's phone. */
const STEPS: readonly TranslationKey[] = ['age.parent.step.signIn', 'age.parent.step.add', 'age.parent.step.code'];

/**
 * What someone under 13 sees instead of an account: Hevalo at his window, why there is no account, and how a parent
 * makes them a child profile, with a message to send that parent and the way in with the code they get back. There is
 * deliberately no way back to the age question, which would only invite a different year; the screen lasts while the
 * app is open. Nothing is asked of the child, and the message is sent by the child's own choice of app and person.
 */
export function AgeStopScreen({ kind }: { kind: AgeStopKind }): React.JSX.Element {
  const [pairing, setPairing] = useState(false);
  // A parent's code is the way for a child: its screen comes back here, never to the sign-up it stopped.
  if (pairing) return <ChildCodeScreen onBack={() => setPairing(false)} />;
  return <AskParent kind={kind} onCode={() => setPairing(true)} />;
}

function AskParent({ kind, onCode }: { kind: AgeStopKind; onCode: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const entering = useListEntrance(true);
  const menu = { settings: t('settings.title'), family: t('family.title'), add: t('family.addChild') };

  const share = (): void => {
    haptic('tap');
    void Share.share({ message: t('age.parent.shareMessage', { ...menu, link: LEGAL_URLS.childProfiles }) }).catch(() => undefined);
  };

  return (
    <AuthScreenShell title={t('age.parent.title')} subtitle={kind === 'closed' ? t('age.stop.closed') : t('age.parent.lead')} hero="hevalo">
      <Rise delay={entering(AUTH_HEAD_ROWS)}>
        <Text style={[styles.how, dir.text, { color: colors.textPrimary }]} accessibilityRole="header">
          {t('age.parent.how')}
        </Text>
        <View style={styles.steps} accessibilityRole="list">
          {STEPS.map((step, i) => (
            <View key={step} style={[styles.step, { flexDirection: dir.row }]} accessibilityRole="text">
              <View style={[styles.number, { backgroundColor: colors.glassFill }]}>
                <Text style={[styles.numberText, { color: colors.primary }]}>{i + 1}</Text>
              </View>
              <Text style={[styles.stepText, dir.text, { color: colors.textSecondary }]}>{t(step, menu)}</Text>
            </View>
          ))}
        </View>
      </Rise>
      <Rise delay={entering(AUTH_HEAD_ROWS + 1)} style={styles.actions}>
        <ClayButton label={t('age.parent.share')} tone="primary" size="large" icon="share" onPress={share} testID="ask-parent-share" />
        <ClayButton label={t('child.code.title')} variant="outline" size="large" icon="link" onPress={onCode} testID="ask-parent-code" />
      </Rise>
      {kind === 'refused' ? (
        <Rise delay={entering(AUTH_HEAD_ROWS + 2)}>
          <Text style={[styles.kept, { color: colors.textSecondary }]} accessibilityLiveRegion="polite">
            {t('age.parent.nothingKept')}
          </Text>
        </Rise>
      ) : null}
    </AuthScreenShell>
  );
}

const styles = StyleSheet.create({
  how: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, marginTop: spacing.lg },
  steps: { gap: spacing.md, marginTop: spacing.md },
  step: { alignItems: 'flex-start', gap: spacing.md },
  number: { width: 28, height: 28, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: typography.sizes.text, fontWeight: typography.weights.bold },
  stepText: { flex: 1, fontSize: typography.sizes.text, lineHeight: 23, paddingTop: 2 },
  actions: { gap: spacing.sm, marginTop: spacing.xl },
  kept: { fontSize: typography.sizes.text, lineHeight: 23, marginTop: spacing.md, textAlign: 'center' },
});
