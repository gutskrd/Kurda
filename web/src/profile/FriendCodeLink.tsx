import { Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { NotFound } from '../pages/NotFound';
import { RouteFallback } from '../components/RouteFallback';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Where a scanned friend code lands (`/add/<id>`, shared friend-code.ts): that person's profile, with its Add-friend
 * button, or your own when the code is yours. The code carries the address in capitals, so the id is read in any case.
 */
export function FriendCodeLink(): React.JSX.Element {
  const { id = '' } = useParams();
  const { status, user } = useAuth();
  if (!UUID.test(id)) return <NotFound />;
  // Who is reading is known first, so your own code opens your own profile rather than its public face.
  if (status === 'restoring') return <RouteFallback />;
  const person = id.toLowerCase();
  return <Navigate to={user?.id === person ? '/app/profile' : `/app/users/${person}`} replace />;
}
