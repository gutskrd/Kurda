import { Loading } from '../../theme/Loading';

/**
 * The web build of the app is only for previews and cannot show the game's page in a web view (FlightScreen.tsx is the
 * phone's), so the game never comes there.
 */
export function FlightScreen(_props: { onExit: () => void }): React.JSX.Element {
  return <Loading size="large" />;
}
