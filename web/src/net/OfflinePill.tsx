import { useEffect, useState } from 'react';
import { useT } from '../i18n/I18nProvider';
import { FootStack } from '../lib/footStack';

/** Whether the browser says it has a connection, kept up to date as it changes. */
export function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false));
  useEffect(() => {
    const on = (): void => setOnline(true);
    const off = (): void => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);
  return online;
}

/**
 * A quiet pill while the browser has no connection, as on the phone: under the top bar on a wide screen, and lowest in
 * the column of notices at a phone's foot (lib/footStack.tsx). Being offline is not a failure, so it wears a raised
 * neutral surface rather than an error's red; each page handles its own retries.
 */
export function OfflinePill(): React.JSX.Element {
  const t = useT();
  const online = useOnline();
  return (
    <FootStack>
      <div className="offline-pill-wrap" role="status" aria-live="polite">
        {online ? null : <span className="offline-pill">{t('net.offline.banner')}</span>}
      </div>
    </FootStack>
  );
}
