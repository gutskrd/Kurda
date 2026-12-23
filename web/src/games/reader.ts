import { useMemo } from 'react';
import type { Reader } from '@kurda/shared';
import { useSessionUser } from '../auth/AuthProvider';
import { useLocale } from '../i18n/I18nProvider';

/**
 * The languages the games show a meaning in (shared `meaningShown`): the website's, then the one this person learns through.
 * The second is what someone reads whose website is in the Kurdish being played, where the first would say it twice.
 */
export function useReader(): Reader {
  const locale = useLocale();
  const lesson = useSessionUser()?.lessonLang;
  return useMemo(() => (lesson && lesson !== locale ? [locale, lesson] : [locale]), [locale, lesson]);
}
