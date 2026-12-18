import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import type { TranslationKey } from '../i18n/translations';
import { ScreenHeader } from '../navigation/ScreenHeader';
import { ClayButton, GradientBackground } from '../theme/glass';
import { Icon } from '../theme/Icon';
import { Text } from '../theme/Text';
import { useTheme } from '../theme/ThemeProvider';
import { layout, radii, spacing, typography } from '../theme/tokens';
import { askParent, changesFor, checkAgain, consentFor, consentRevision, noticeAdult, subscribeConsent, type ConsentState } from './storeConsent';

/**
 * What a learner sees in place of a significant change their parent has not approved yet (storeConsent.ts): one calm
 * page shaped like the parental wall, with the one step that moves it on. A feature no change lists opens at once,
 * with nothing read or drawn.
 */

export interface StoreConsent {
  state: ConsentState;
  /** Puts the question to the parent (iPhone). */
  ask: () => Promise<void>;
  /** Reads the store again, for an answer given since. */
  check: () => void;
  busy: boolean;
  failed: boolean;
}

/** Where `feature` stands for this learner, and the steps that move it on. */
export function useStoreConsent(feature: string, os: string = Platform.OS): StoreConsent {
  const { t } = useI18n();
  const changes = useMemo(() => changesFor(feature), [feature]);
  const revision = useSyncExternalStore(subscribeConsent, consentRevision);
  const [state, setState] = useState<ConsentState>(changes.length ? 'checking' : 'open');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!changes.length) return;
    let live = true;
    void consentFor(changes, os).then(({ state: next, notices }) => {
      if (!live) return;
      setState(next);
      for (const change of notices) void noticeAdult(change, t(change.description));
    });
    return () => {
      live = false;
    };
  }, [changes, os, revision, t]);

  const ask = useCallback(async () => {
    setBusy(true);
    setFailed(false);
    const sent = await askParent((change) => t(change.description), os);
    setBusy(false);
    setFailed(!sent);
    haptic(sent ? 'correct' : 'error');
  }, [os, t]);

  const check = useCallback(() => {
    setFailed(false);
    checkAgain();
  }, []);

  return { state, ask, check, busy, failed };
}

/** A whole place a significant change opens: drawn only once the store and the parent allow it. */
export function StoreConsentWall({
  feature,
  onBack,
  children,
  os = Platform.OS,
}: {
  feature: string;
  onBack?: () => void;
  children: ReactNode;
  os?: string;
}): React.JSX.Element {
  const consent = useStoreConsent(feature, os);
  if (consent.state === 'open') return <>{children}</>;
  return (
    <GradientBackground>
      <ScreenHeader onBack={onBack} />
      <StoreConsentBody consent={consent} os={os} />
    </GradientBackground>
  );
}

const COPY: Record<'ask' | 'waiting' | 'declined', { title: TranslationKey; body: TranslationKey }> = {
  ask: { title: 'storeConsent.ask.title', body: 'storeConsent.ask.body' },
  waiting: { title: 'storeConsent.waiting.title', body: 'storeConsent.waiting.body' },
  declined: { title: 'storeConsent.declined.title', body: 'storeConsent.declined.body' },
};

/**
 * The wall's page. On iPhone the learner sends the question themselves, so asking (and asking again) is the step;
 * Android's store asks the parent by itself, so there the step is to look again.
 */
export function StoreConsentBody({ consent, os = Platform.OS }: { consent: StoreConsent; os?: string }): React.JSX.Element {
  const { t } = useI18n();
  const { colors } = useTheme();
  if (consent.state === 'checking' || consent.state === 'open') {
    return (
      <View style={styles.wall} testID="store-consent-checking">
        <ActivityIndicator color={colors.textSecondary} />
      </View>
    );
  }
  const copy = COPY[consent.state];
  const asks = os === 'ios' && consent.state !== 'waiting';
  const label = !asks ? t('storeConsent.check') : consent.state === 'ask' ? t('storeConsent.ask.button') : t('storeConsent.askAgain');
  return (
    <View style={styles.wall} testID={`store-consent-${consent.state}`}>
      <View style={[styles.mark, { backgroundColor: colors.controlTrack }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Icon name="parental" size={36} color={colors.textPrimary} />
      </View>
      <Text style={[styles.title, { color: colors.textPrimary }]} accessibilityRole="header">
        {t(copy.title)}
      </Text>
      <Text style={[styles.body, { color: colors.textSecondary }]}>{t(copy.body)}</Text>
      <ClayButton
        label={label}
        icon="parental"
        tone={consent.state === 'ask' ? 'primary' : 'neutral'}
        variant={consent.state === 'ask' ? 'solid' : 'outline'}
        busy={consent.busy}
        onPress={asks ? () => void consent.ask() : consent.check}
        testID="store-consent-step"
      />
      {consent.failed ? (
        <Text style={[styles.body, { color: colors.textSecondary }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {t('storeConsent.failed')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wall: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: layout.gutter, paddingBottom: spacing.xxl },
  mark: { width: 88, height: 88, borderRadius: radii.pill, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: typography.sizes.text, fontWeight: typography.weights.semibold, textAlign: 'center' },
  body: { fontSize: typography.sizes.text, lineHeight: 22, textAlign: 'center', maxWidth: 360 },
});
