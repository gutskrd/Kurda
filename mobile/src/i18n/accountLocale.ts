/**
 * The phone's language and the account's kept as one, so emails, notifications and the language of the explanations
 * follow the app: a phone where nobody chose a language takes the account's, and a language chosen on the phone is sent
 * to the account.
 */
import { useEffect, useRef } from 'react';
import { isAppLocale } from '@kurda/shared';
import type { ApiClient } from '../api/client';
import { useI18n } from './I18nContext';
import type { Locale } from './translations';

export function useAccountLocale(
  client: ApiClient,
  accountLocale: string | null | undefined,
  active: boolean,
  onSaved: (locale: Locale) => void,
): void {
  const { locale, setLocale, ready, chosen } = useI18n();
  // The language last sent, so a refusal (offline, say) is not sent again until the choice changes or the app restarts.
  const sent = useRef<Locale | null>(null);
  useEffect(() => {
    if (!active) {
      sent.current = null;
      return;
    }
    // Until the saved choice is read, the language is only the opening default; an older server says no language at all.
    if (!ready || accountLocale === undefined || accountLocale === locale) return;
    if (!chosen) {
      if (isAppLocale(accountLocale)) setLocale(accountLocale);
      return;
    }
    if (sent.current === locale) return;
    sent.current = locale;
    void client.patch<{ user?: { locale?: string } }>('/me', { locale }).then((res) => {
      if (res.ok && res.data.user?.locale === locale) onSaved(locale);
    });
  }, [client, accountLocale, active, ready, chosen, locale, setLocale, onSaved]);
}
