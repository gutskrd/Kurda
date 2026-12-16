import { useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { PROVIDER } from '@kurda/shared';
import { Brand } from '../components/Brand';
import { MailIcon } from '../components/icons';
import { useT } from '../i18n/I18nProvider';
import { useRegionClosed } from './closed';

/** What a visitor from a closed country can still read: how Hevalo treats data, its terms, and the copyright form. */
const OPEN_PATHS: ReadonlySet<string> = new Set(['/privacy', '/terms', '/copyright']);

/** The deer from the icon, as on the offline screen. */
const OWN_PICTURE = '/mascot-deer.png';

/**
 * Replaces the app for a visit from a country Hevalo is not offered in (region/closed.ts), on every page but the legal
 * ones, so no account, guest lesson or sign-up starts there.
 */
export function RegionGate({ children }: { children: ReactNode }): React.JSX.Element {
  const closed = useRegionClosed();
  const { pathname } = useLocation();
  if (!closed || OPEN_PATHS.has(pathname.replace(/\/$/, ''))) return <>{children}</>;
  return <RegionScreen />;
}

/** The notice: Hevalo is not offered here yet, the legal pages, and where someone with an account writes for their data. */
export function RegionScreen(): React.JSX.Element {
  const t = useT();
  const titleRef = useRef<HTMLHeadingElement>(null);
  const email = PROVIDER.userContact.email;

  // Focus the heading once, as the screen appears, so it is read first.
  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  return (
    <main id="main" className="maintenance region-closed">
      <Brand to={null} />
      <div className="maintenance-picture is-own">
        <img src={OWN_PICTURE} alt="" />
      </div>
      <div className="maintenance-words">
        <h1 ref={titleRef} tabIndex={-1} className="maintenance-title">
          {t('region.title')}
        </h1>
        <p className="maintenance-message">{t('region.message')}</p>
      </div>
      <nav className="region-links" aria-label={t('region.legal')}>
        <Link className="doc-link reach-line" to="/privacy">
          {t('footer.privacy')}
        </Link>
        <Link className="doc-link reach-line" to="/terms">
          {t('footer.terms')}
        </Link>
      </nav>
      <p className="region-account">
        {t('region.account')}{' '}
        <a className="doc-link reach-line region-mail" href={`mailto:${email}`} dir="ltr">
          <MailIcon size={16} />
          {email}
        </a>
      </p>
    </main>
  );
}
