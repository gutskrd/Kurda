import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Text, AnimatedText } from '../theme/Text';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { LOCALES, LOCALE_LABEL, type Locale, type TranslationKey } from '../i18n/translations';
import { useReducedMotion } from '../a11y/useReducedMotion';
import { Drift } from '../auth/guide/Drift';
import { useScreenFocus } from '../auth/guide/focus';
import { SpeechBubble } from '../auth/guide/HevaloGuide';
import { useSpokenLine } from '../auth/guide/speech';
import type { FlowStep } from '../auth/guide/StepFlow';
import { HevaloPeek } from '../characters/HevaloPeek';
import { useDirection } from '../reports/direction';
import { timing } from '../theme/animate';
import { BreathingIcon, Icon } from '../theme/Icon';
import { ENTRANCE, duration } from '../theme/motion';
import { PressableScale } from '../theme/MotionParts';
import { useTheme } from '../theme/ThemeProvider';
import { radii, spacing, typography } from '../theme/tokens';
import { display } from '../theme/fonts';
import { createOnboardingStorage, type PersistedOnboarding } from './storage';

const storage = createOnboardingStorage();

/**
 * The first-launch record: read once, so the root knows whether the first-run flow opens on the language or on the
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
export const INTRO_KEYS = ['language', 'welcome', 'notifications'] as const;

/** What the app is, one line at a time, as keys so the intro uses the language chosen the step before. */
const VALUE_PROPS: readonly TranslationKey[] = [
  'onboarding.prop.learn',
  'onboarding.prop.play',
  'onboarding.prop.read',
  'onboarding.prop.streak',
];

/** How tall Hevalo stands on the welcome step, head to the tops of his legs. */
const HERO_HEIGHT = 200;

/** The height of one line under his name. */
const PROP_LINE = 24;

/** How long each line under his name stays before the next takes its place: long enough to read it twice. */
const LINE_HOLD_MS = 3400;

/**
 * The intro as the first steps of the first-run flow: the language (tapping one changes the app's language at once,
 * so every word after it, Hevalo's included, is in it), Hevalo's welcome, and what reminders are for. Skip on each
 * goes on to building the road.
 */
export function useIntroSteps({ skipTo }: { skipTo: string }): FlowStep[] {
  const { t, locale, setLocale } = useI18n();
  const choose = (next: Locale): void => {
    if (next !== locale) haptic('select');
    setLocale(next);
  };
  return [
    {
      key: 'language',
      question: t('onboarding.language.title'),
      subtitle: t('onboarding.language.help'),
      says: t('guide.intro.language.says'),
      skipTo,
      render: () => <LanguageList selected={locale} onSelect={choose} />,
    },
    {
      key: 'welcome',
      question: 'Hevalo',
      says: t('guide.intro.welcome.says'),
      bare: true,
      skipTo,
      render: (tools) => <Welcome arriving={tools.arriving} />,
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

/** The greeting is the whole answer to a tap on Hevalo here: there is nothing to say again. */
const greeted = (): void => undefined;

/**
 * Hevalo with his name and what the app is in one line that changes every few seconds. He breathes, blinks, glances,
 * greets a tap and says hello with lip-sync while floating; under Reduce Motion he stands still.
 */
function Welcome({ arriving }: { arriving: 'forward' | 'back' | null }): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useI18n();
  const dir = useDirection();
  const reduce = useReducedMotion();
  const focused = useScreenFocus();
  const hello = t('guide.intro.welcome.says');
  const speech = useSpokenLine(hello, !reduce && focused);
  return (
    <View style={styles.welcome}>
      <SpeechBubble text={hello} tail="bottom" style={styles.heroBubble} />
      <Drift direction={arriving} mirrored={dir.rtl}>
        {/* Through a tear in the page, rather than cut off at the legs and floating. */}
        <HevaloPeek size={HERO_HEIGHT} speech={speech} text={hello} onPress={greeted} style={styles.hero} />
      </Drift>
      <Text style={[styles.brand, { color: colors.primary }]} accessibilityRole="header">
        Hevalo
      </Text>
      <Text style={[styles.tagline, { color: colors.textSecondary }]}>Jiyan bi kurdî xweştire</Text>
      <TurningLine lines={VALUE_PROPS.map((p) => t(p))} running={focused} />
    </View>
  );
}

/**
 * One line at a time from `lines`, each giving way to the next after `LINE_HOLD_MS`: the old one lifts away as the new
 * one rises in, or under Reduce Motion they only cross-fade. A screen reader hears all of them once, as one label,
 * rather than a change every few seconds. The line rests while its screen is not in front.
 */
function TurningLine({ lines, running }: { lines: readonly string[]; running: boolean }): React.JSX.Element {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  // 0 below and unseen, 1 in place, 2 lifted away and unseen.
  const phase = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!running || lines.length < 2) return;
    let swap: Animated.CompositeAnimation | null = null;
    const wait = setTimeout(() => {
      swap = timing(phase, 2, duration.base);
      swap.start(({ finished }) => {
        if (!finished) return;
        setIndex((i) => (i + 1) % lines.length);
        phase.setValue(0);
        swap = timing(phase, 1, duration.slow);
        swap.start();
      });
    }, LINE_HOLD_MS);
    return () => {
      clearTimeout(wait);
      swap?.stop();
      phase.setValue(1);
    };
  }, [index, running, lines.length, phase]);
  const rise = reduce ? 0 : ENTRANCE.distance;
  const opacity = phase.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 1, 0] });
  const translateY = phase.interpolate({ inputRange: [0, 1, 2], outputRange: [rise, 0, -rise] });
  return (
    <View style={styles.turning} accessible accessibilityLabel={lines.join('. ')}>
      <AnimatedText
        style={[styles.prop, { color: colors.textSecondary, opacity, transform: [{ translateY }] }]}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        testID="welcome-line"
      >
        {lines[index % lines.length]}
      </AnimatedText>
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
  langList: { gap: spacing.sm, marginTop: spacing.lg },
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
  welcome: { alignItems: 'center' },
  heroBubble: { marginBottom: spacing.md, maxWidth: 300 },
  hero: { marginBottom: spacing.sm },
  brand: { ...display(typography.sizes.title) },
  tagline: { fontSize: typography.sizes.text, marginTop: spacing.xs, fontStyle: 'italic', marginBottom: spacing.lg },
  // Room for a line that wraps to two in the longer languages, so nothing below moves as the lines change.
  turning: { minHeight: 2 * PROP_LINE, justifyContent: 'center', alignSelf: 'stretch', paddingHorizontal: spacing.lg },
  prop: { fontSize: typography.sizes.text, lineHeight: PROP_LINE, textAlign: 'center' },
  bell: { alignItems: 'center', marginBottom: spacing.lg },
  later: { fontSize: typography.sizes.text, textAlign: 'center', marginTop: spacing.lg, fontStyle: 'italic' },
});
