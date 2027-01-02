import { useEffect, useState } from 'react';
import * as Linking from 'expo-linking';
import { holdLink, launchLinkKeeper, type LinkHolding } from './heldLink';

/**
 * Keeps each link opened before the signed-in screens exist, from the app's first moment on, since nobody else hears one
 * that comes while the session is still read; the link that started the app only for the first screens (`heldLink`).
 */
export function useHeldLinks(status: 'restoring' | 'signedOut' | 'signedIn', holding: LinkHolding, prefixes: readonly string[]): void {
  const [keepLaunchLink] = useState(launchLinkKeeper);
  useEffect(() => {
    if (status !== 'restoring' && keepLaunchLink(holding)) void Linking.getInitialURL().then((url) => holdLink(url, prefixes));
    if (holding === 'none') return;
    const sub = Linking.addEventListener('url', ({ url }) => holdLink(url, prefixes));
    return () => sub.remove();
  }, [status, holding, keepLaunchLink, prefixes]);
}
