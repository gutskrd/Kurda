/**
 * The phone's language and the account's kept as one, so emails, notifications and the language of the explanations
 * follow the app: a phone where nobody chose a language takes the account's, and a language chosen on the phone is sent
 * to the account. When the phone passes to another profile without signing out (handed to a child, or given back),
 * the incoming account brings its own language, so one person's choice never rewrites another's.
 */
import { useEffect, useRef } from 'react';
import { isAppLocale } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { useI18n } from './I18nContext';
import type { Locale } from './translations';

export function useAccountLocale(
  client: ApiClient,
  accountId: string | null | undefined,
  accountLocale: string | null | undefined,
  active: boolean,
  onSaved: (locale: Locale) => void,
): void {
  const { locale, setLocale, ready, chosen } = useI18n();
  // The language last sent, so a refusal (offline, say) is not sent again until the choice changes or the app restarts.
  const sent = useRef<Locale | null>(null);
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
    void client.patch<{ user?: { locale?: string } }>('/me', { locale }).then((res) => {
      if (res.ok && res.data.user?.locale === locale) onSaved(locale);
    });
  }, [client, accountId, accountLocale, active, ready, chosen, locale, setLocale, onSaved]);
}
