import { useEffect } from 'react';
import { AppState } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { onBackFromBackground } from '../net/backFromBackground';
import { useCheckout } from './CheckoutProvider';

/**
 * Wakes the checkout when the app comes back from the background or the phone comes back online: a purchase the
 * store still holds lands then, a checkout that could not reach Hevalo or the store tries again, and the membership
 * is read again after a visit to the store's subscription page. Apart from the provider, so the screens that only read
 * the checkout need no network module.
 */
export function CheckoutWake(): null {
  const { wake } = useCheckout();
  useEffect(() => {
    const stopApp = onBackFromBackground(AppState, wake);
    // only a change from offline to online counts, not the first report at startup
    let offline = false;
    const stopNet = NetInfo.addEventListener((net) => {
      if (net.isConnected === false) offline = true;
      else if (offline && net.isConnected === true) {
        offline = false;
        wake();
      }
    });
    return () => {
      stopApp();
      stopNet();
    };
  }, [wake]);
  return null;
}
