import { useMemo } from 'react';
import type { Reader } from '@kurda/shared';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';

/**
 * The languages the games show a meaning in (shared `meaningShown`): the app's, then the one this person learns through.
 * The second is what someone reads whose app is in the Kurdish being played, where the first would say it twice.
 */
export function useReader(): Reader {
  const { locale } = useI18n();
  const lesson = useAuth().user?.lessonLang;
  return useMemo(() => (lesson && lesson !== locale ? [locale, lesson] : [locale]), [locale, lesson]);
}
