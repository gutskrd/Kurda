import { useCallback, useEffect, useState } from 'react';
import { offeredLocales } from '@kurda/shared';
import { useI18n } from '../i18n/I18nContext';
import type { Locale } from '../i18n/translations';
import type { FlowStep } from '../auth/guide/StepFlow';
import { SkyRows } from '../welcome/SkyParts';
import { WelcomeStep } from '../welcome/WelcomeStep';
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
export const INTRO_KEYS = ['welcome', 'language'] as const;

/**
 * The intro as the first steps of the first-run flow, drawn on the welcome's evening sky (welcome/SkySheet): the
 * welcome, which opens on a swipe and leads on with Get started or to signing in; and the language (tapping one changes
 * the app's language at once, so every word after it, Hevalo's included, is in it). Skip on the language goes on to
 * building the road, which asks when in the day the learner will come.
 */
export function useIntroSteps({ skipTo, onHaveAccount }: { skipTo: string; onHaveAccount: () => void }): FlowStep[] {
  const { t, locale, setLocale } = useI18n();
  return [
    {
      key: 'welcome',
      question: t('welcome.hero.title'),
      says: t('guide.intro.welcome.says'),
      alone: true,
      render: (tools) => <WelcomeStep tools={tools} onHaveAccount={onHaveAccount} />,
    },
    {
      key: 'language',
      question: t('welcome.ask.language'),
      says: t('guide.intro.language.says'),
      skipTo,
      // Continue on the language already shown keeps it as a choice, so signing in later does not swap it for the account's.
      commit: async () => {
        setLocale(locale);
        return { ok: true };
      },
      render: () => (
        <SkyRows<Locale>
          legend={t('onboarding.language.title')}
          value={locale}
          options={offeredLocales(locale).map((l) => ({ value: l.code, label: l.nativeName }))}
          onChange={setLocale}
          height={46}
          testID="language"
        />
      ),
    },
  ];
}
