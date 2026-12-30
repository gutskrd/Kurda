import { isAppLocale, offeredLocales } from '@kurda/shared';
import { GlobeIcon } from '../components/icons';
import { useI18n } from './I18nProvider';

/** The site's language, in the foot of every page: a plain select rather than flags, since a flag is a country. */
export function LanguageChoice(): React.JSX.Element {
  const { locale, setLocale, t } = useI18n();
  return (
    <span className="footer-language">
      <GlobeIcon />
      <select aria-label={t('language.label')} value={locale} onChange={(e) => isAppLocale(e.target.value) && setLocale(e.target.value)}>
        {offeredLocales(locale).map((l) => (
          // `lang` on the option, so a screen reader pronounces each name in its own language.
          <option key={l.code} value={l.code} lang={l.code}>
            {l.nativeName}
          </option>
        ))}
      </select>
    </span>
  );
}
