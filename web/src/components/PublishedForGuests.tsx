import { useEffect } from 'react';
import { useAuth } from '../auth/AuthProvider';
import type { MessageKey } from '../i18n/en';
import { RequireAccount } from './RequireAccount';
import { Loading } from './states';

/**
 * A members' page whose content also stands published as plain files, such as the dictionary: a visitor who opens its
 * address goes to the open copy, which every link for visitors already points at, instead of being asked to join.
 */
export function PublishedForGuests({ href, what, children }: { href: string; what: MessageKey; children: React.ReactNode }): React.JSX.Element {
  const { status } = useAuth();
  const away = status === 'signedOut';
  useEffect(() => {
    if (away) window.location.replace(href);
  }, [away, href]);
  if (away) return <Loading />;
  return <RequireAccount what={what}>{children}</RequireAccount>;
}
