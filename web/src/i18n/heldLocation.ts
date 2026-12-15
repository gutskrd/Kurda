import { useEffect, useState } from 'react';
import { useLocation, type Location } from 'react-router-dom';
import { useI18n } from './I18nProvider';

/**
 * The address the routes draw. A first visit to the front page draws from its slice of the language (catalogues.ts);
 * leaving it before the rest has arrived keeps the front page drawn while the rest is fetched, so no page ever shows a
 * message's key. Undefined means the router's own address.
 */
export function useHeldLocation(): Location | undefined {
  const location = useLocation();
  const { wholeText } = useI18n();
  const [front, setFront] = useState(location);
  if (location.pathname === '/' && front !== location) setFront(location);
  const waiting = wholeText !== null && location.pathname !== '/';

  useEffect(() => {
    if (waiting && wholeText) void wholeText();
  }, [waiting, wholeText]);

  return waiting ? front : undefined;
}
