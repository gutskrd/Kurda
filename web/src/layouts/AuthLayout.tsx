import { Suspense } from 'react';
import { Outlet } from 'react-router-dom';
import { Brand } from '../components/Brand';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { RouteFallback } from '../components/RouteFallback';

/** The plain shell of the pages an email's link opens (a new password, a parent's answer): the brand and one card. */
export function AuthLayout(): React.JSX.Element {
  return (
    <>
      <header className="nav">
        <div className="container nav-inner">
          <Brand />
        </div>
      </header>
      <main id="main">
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback />}>
            <Outlet />
          </Suspense>
        </ErrorBoundary>
      </main>
    </>
  );
}
