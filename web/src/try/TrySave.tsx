import { RouteFallback } from '../components/RouteFallback';
import { Register } from '../pages/Register';
import { GuestScope } from './GuestScope';

/**
 * Saving what a guest learned on /try (/try/save): the sign-up form under the guest's session, so the account made is
 * the guest's own, claimed with its progress. Without a guest here there is nothing to save, and it is plain sign-up.
 */
export function TrySave(): React.JSX.Element {
  return (
    <GuestScope start={false} waiting={<RouteFallback />}>
      <Register />
    </GuestScope>
  );
}
