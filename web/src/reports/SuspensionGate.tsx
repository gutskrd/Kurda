import { lazy, Suspense, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { Loading } from '../components/states';

// The screen is read only by a suspended account, so it loads only when one needs it.
const SuspensionScreen = lazy(() => import('./SuspensionScreen').then((m) => ({ default: m.SuspensionScreen })));

/** Pages a suspended person can still read, including the rules. */
const OPEN_PATHS: ReadonlySet<string> = new Set(['/terms', '/privacy', '/faq', '/about']);

/**
 * Replaces the app while the account is suspended. Sign-in, or a refresh mid-session, answers ACCOUNT_SUSPENDED with
 * the reasons, end date and appeal token, which this shows until closed.
 */
export function SuspensionGate({ children }: { children: ReactNode }): React.JSX.Element {
  const { suspension, dismissSuspension } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  if (!suspension || OPEN_PATHS.has(location.pathname)) return <>{children}</>;
  return (
    <Suspense fallback={<Loading />}>
      <SuspensionScreen
        details={suspension}
        onClose={() => {
          dismissSuspension();
          navigate('/', { replace: true });
        }}
      />
    </Suspense>
  );
}
