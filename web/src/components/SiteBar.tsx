import { NavLink } from 'react-router-dom';
import { Brand } from './Brand';
import { AppSoonButton } from '../landing/AppSoon';
import { phoneOfVisitor } from '../landing/phoneOfVisitor';
import { publishedDictionary } from '../layouts/publishedDictionary';
import { useLocale, useT } from '../i18n/I18nProvider';

/**
 * The bar over the site's pages: the brand, the few pages about Hevalo, and the way to the app. A phone's bar has only
 * the brand and the app; the pages are in the foot of every page (components/Footer.tsx).
 */
export function SiteBar(): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  return (
    <header className="nav">
      <div className="container nav-inner">
        <Brand />
        <nav aria-label={t('nav.primary')} className="nav-primary">
          <ul className="nav-links">
            <li>
              <NavLink to="/how-hevalo-teaches" className="nav-link">
                {t('footer.teach')}
              </NavLink>
            </li>
            <li>
              <a href={publishedDictionary(locale)} className="nav-link">
                {t('nav.dictionary')}
              </a>
            </li>
            <li>
              <NavLink to="/about" className="nav-link">
                {t('nav.about')}
              </NavLink>
            </li>
            <li>
              <NavLink to="/faq" className="nav-link">
                {t('footer.faq')}
              </NavLink>
            </li>
          </ul>
        </nav>
        <span className="nav-spacer" />
        <AppSoonButton platform={phoneOfVisitor()} look="bar">
          {t('nav.getApp')}
        </AppSoonButton>
      </div>
    </header>
  );
}
