import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { RouteFallback } from '../components/RouteFallback';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { SiteBar } from '../components/SiteBar';
import { Footer } from '../components/Footer';
import { PageTop } from './usePageTop';
import { useT } from '../i18n/I18nProvider';
import { openedInApp } from '../lib/inApp';

/**
 * The frame of the site's pages: its bar, the page and the foot. A page the phone app opened over itself has no bar: the
 * app's own sheet already names the page and closes it.
 */
export function MarketingLayout(): React.JSX.Element {
  const t = useT();

  return (
    <>
      {/* a new page starts at its top, a section link lands on its section, and Back keeps the browser's place */}
      <PageTop />
      <a href="#main" className="skip-link">
        {t('nav.skipToContent')}
      </a>
      {!openedInApp() && <SiteBar />}
      <main id="main" className="site-main">
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
      <Footer />
    </>
  );
}
