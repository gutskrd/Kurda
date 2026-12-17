import { useEffect } from 'react';
import { Loading } from '../../theme/Loading';

/** The website's own Kevok, which needs no host around it. */
const WEBSITE_FLIGHT = 'https://hevalo.app/app/games/flight';

/**
 * The web build of the app, which is only for previews, cannot show the page in a web view (FlightScreen.tsx is the
 * phone's), so it goes to the website's Kevok.
 */
export function FlightScreen(_props: { onExit: () => void }): React.JSX.Element {
  useEffect(() => {
    window.location.assign(WEBSITE_FLIGHT);
  }, []);
  return <Loading size="large" />;
}
