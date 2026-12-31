/**
 * The phone's language and the account's kept as one, so emails, notifications and the language of the explanations
 * follow the app: a phone where nobody chose a language takes the account's, and a language chosen on the phone is sent
 * to the account. When the phone passes to another profile without signing out (handed to a child, or given back),
 * the incoming account brings its own language, so one person's choice never rewrites another's.
 */
import { useEffect, useRef, useState } from 'react';
import { isAppLocale, type LessonLang } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { useBackOnline } from '../net/backOnline';
import { useI18n } from './I18nContext';
import type { Locale } from './translations';

/** What the account says once it has taken the language: the explanations follow it unless the learner chose theirs. */
export interface SavedAccountLocale {
  locale: Locale;
  lessonLang?: LessonLang | null;
}

export function useAccountLocale(
  client: ApiClient,
  accountId: string | null | undefined,
  accountLocale: string | null | undefined,
  active: boolean,
  onSaved: (saved: SavedAccountLocale) => void,
): void {
  const { locale, setLocale, ready, chosen } = useI18n();
  // The language last sent, so a refusal is not sent again until the choice changes or the app restarts.
  const sent = useRef<Locale | null>(null);
  // One that never arrived goes again once it can.
  const [again, setAgain] = useState(0);
  const lost = useRef(false);
  useBackOnline(() => {
    if (!lost.current) return;
    lost.current = false;
    sent.current = null;
    setAgain((n) => n + 1);
  }, active);
  // The account this phone's language was last kept with; a sign-out forgets it, so a language picked while signed out
  // still goes to the account signed in next.
  const kept = useRef<string | null>(null);
  useEffect(() => {
    if (!active) {
      sent.current = null;
      kept.current = null;
      return;
    }
    // Until the saved choice is read, the language is only the opening default; an older server says no language at all.
    if (!ready || accountLocale === undefined || !accountId) return;
    const switched = kept.current !== null && kept.current !== accountId;
    kept.current = accountId;
    if (switched) {
      sent.current = null;
      if (isAppLocale(accountLocale) && accountLocale !== locale) setLocale(accountLocale);
      return;
    }
    if (accountLocale === locale) return;
    if (!chosen) {
      if (isAppLocale(accountLocale)) setLocale(accountLocale);
      return;
    }
    if (sent.current === locale) return;
    sent.current = locale;
    void client.patch<{ user?: { locale?: string; lessonLang?: LessonLang | null } }>('/me', { locale }).then((res) => {
      lost.current = !res.ok && res.error.kind === 'network';
      const saved = res.ok ? res.data.user : undefined;
      if (saved?.locale === locale) onSaved(saved.lessonLang === undefined ? { locale } : { locale, lessonLang: saved.lessonLang });
    });
  }, [client, accountId, accountLocale, active, ready, chosen, locale, setLocale, onSaved, again]);
}
