import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../theme/Text';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { LOCALES, LOCALE_LABEL, type Locale } from '../i18n/translations';
import type { FlowStep } from '../auth/guide/StepFlow';
import { useDirection } from '../reports/direction';
import { ClayButton } from '../theme/glass';
import { BreathingIcon, Icon } from '../theme/Icon';
import { PressableScale, heldDim } from '../theme/MotionParts';
import { Pressable } from '../theme/Pressable';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { display } from '../theme/fonts';
import { MIN_TOUCH_TARGET } from '../a11y/a11y';
import { AppPreview } from './AppPreview';
import { createOnboardingStorage, type PersistedOnboarding } from './storage';

const storage = createOnboardingStorage();

/**
 * The first-launch record: read once, so the root knows whether the first-run flow opens on the welcome or on the
 * sign-in choice, and `complete()` once the learner is past the intro. Follows the AuthProvider restore pattern.
 */
export function useOnboarding(): {
  ready: boolean;
  needsOnboarding: boolean;
  complete: (persisted: PersistedOnboarding) => void;
} {
  const [ready, setReady] = useState(false);
  const [needsOnboarding, setNeeds] = useState(false);

  useEffect(() => {
    let active = true;
    void storage.get().then((persisted) => {
      if (!active) return;
      setNeeds(!persisted || !persisted.completed);
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const complete = useCallback((persisted: PersistedOnboarding) => {
    setNeeds(false);
    void storage.set(persisted);
  }, []);

  return { ready, needsOnboarding, complete };
}

/** The intro's steps, in order; past the last of them the intro counts as seen. */
export const INTRO_KEYS = ['welcome', 'language', 'notifications'] as const;

/**
 * The intro as the first steps of the first-run flow: the welcome, which shows the app playing in a phone and leads on
 * with one button (Get started) or to signing in, the language (tapping one changes the app's language at once, so
 * every word after it, Hevalo's included, is in it), and what reminders are for. Skip on the last two goes on to
 * building the road.
 */
export function useIntroSteps({ skipTo, onHaveAccount }: { skipTo: string; onHaveAccount: () => void }): FlowStep[] {
  const { t, locale, setLocale } = useI18n();
  const choose = (next: Locale): void => {
    if (next !== locale) haptic('select');
    setLocale(next);
  };
  return [
    {
      key: 'welcome',
      question: t('welcome.hero.title'),
      says: t('guide.intro.welcome.says'),
      alone: true,
      render: (tools) => <Welcome onStart={tools.submit} onHaveAccount={onHaveAccount} />,
    },
    {
      key: 'language',
      question: t('onboarding.language.title'),
      subtitle: t('onboarding.language.help'),
      says: t('guide.intro.language.says'),
      skipTo,
      render: () => <LanguageList selected={locale} onSelect={choose} />,
    },
    {
      key: 'notifications',
      question: t('onboarding.notify.title'),
      says: t('guide.intro.notify.says'),
      skipTo,
      // One breath as the step arrives, then still apart from the float: there are words to read under it.
      art: <Bell />,
      // Hevalo has just said what a reminder is, so the step does not repeat it.
      render: () => <Later />,
    },
  ];
}

/** Every language in its own name and its own direction, nothing technical beside it; the chosen one ticked. */
function LanguageList({ selected, onSelect }: { selected: string; onSelect: (l: Locale) => void }): React.JSX.Element {
  const { colors } = useTheme();
  const dir = useDirection();
  return (
    <View accessibilityRole="radiogroup" style={styles.langList}>
      {LOCALES.map((locale) => {
        const active = selected === locale;
        return (
          // Gives a little under the finger, and ticks when the choice changes.
          <PressableScale
            key={locale}
            onPress={() => onSelect(locale)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active }}
            accessibilityLabel={LOCALE_LABEL[locale]}
            style={[styles.langRow, { flexDirection: dir.row, backgroundColor: colors.controlTrack, borderColor: active ? colors.primary : colors.glassBorder }]}
          >
            <Text style={[styles.langLabel, dir.free, { color: active ? colors.primary : colors.textPrimary }, active && styles.langLabelActive]}>
              {LOCALE_LABEL[locale]}
            </Text>
            {active ? <Icon name="check" size={22} color={colors.primary} /> : null}
          </PressableScale>
        );
      })}
    </View>
  );
}

/**
 * The first screen: the app itself playing in a phone (AppPreview), one plain line on what it is for, Get started, and
 * a quieter way in for someone who already has an account. The phone takes whatever height the words leave it.
 */
function Welcome({ onStart, onHaveAccount }: { onStart: () => void; onHaveAccount: () => void }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const window = useWindowDimensions();
  // Until the room is measured, about half the window, so the phone is there from the first frame.
  const [room, setRoom] = useState(() => ({ width: window.width - 2 * spacing.lg, height: window.height * 0.5 }));
  return (
    <View style={styles.welcome} testID="welcome">
      <View style={styles.stage} onLayout={(e) => setRoom({ width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height })}>
        <AppPreview room={room} />
      </View>
      <Text style={[styles.heroTitle, { color: colors.textPrimary }]} accessibilityRole="header">
        {t('welcome.hero.title')}
      </Text>
      <Text style={[styles.heroLead, { color: colors.textSecondary }]}>{t('welcome.hero.lead')}</Text>
      <ClayButton label={t('welcome.start')} tone="primary" size="large" onPress={onStart} style={styles.start} testID="welcome-start" />
      <Pressable onPress={onHaveAccount} accessibilityRole="button" style={({ pressed }) => [styles.signIn, pressed && heldDim]} testID="welcome-sign-in">
        <Text style={[styles.signInText, { color: colors.textSecondary }]}>{t('welcome.haveAccount')}</Text>
      </Pressable>
    </View>
  );
}

/** The bell over the reminders step, breathing once as it arrives. */
function Bell(): React.JSX.Element {
  return (
    <View style={styles.bell}>
      <BreathingIcon name="bell" size={56} tone="primary" breaths={1} />
    </View>
  );
}

/**
 * Informational only: no system prompt here. That comes after a lesson, from a screen whose one button leads to it, or
 * from Settings → Notification settings (push/).
 */
function Later(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  return <Text style={[styles.later, { color: colors.textSecondary }]}>{t('onboarding.notify.later')}</Text>;
}

const styles = StyleSheet.create({
  langList: { gap: spacing.sm },
  langRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  langLabel: { flexShrink: 1, fontSize: typography.sizes.text },
  langLabelActive: { fontWeight: typography.weights.bold },
  // The welcome fills the page: the phone takes the room the words below it leave.
  welcome: { flex: 1, alignItems: 'stretch' },
  stage: { flex: 1, minHeight: 200, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  heroTitle: { ...display(typography.sizes.title), textAlign: 'center' },
  heroLead: { fontSize: typography.sizes.text, lineHeight: 23, textAlign: 'center', marginTop: spacing.sm, paddingHorizontal: spacing.sm },
  start: { marginTop: spacing.lg },
  signIn: { minHeight: MIN_TOUCH_TARGET, alignItems: 'center', justifyContent: 'center', marginTop: spacing.xs },
  signInText: { fontSize: typography.sizes.text, fontWeight: typography.weights.medium, textAlign: 'center' },
  bell: { alignItems: 'center', marginBottom: spacing.lg },
  later: { fontSize: typography.sizes.text, textAlign: 'center', fontStyle: 'italic' },
});
