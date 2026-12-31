/**
 * The account as this phone last read it, so that the app opens on it when Hevalo cannot be reached or is slow to answer
 * (auth/AuthContext.tsx), and what is kept on the phone can be used meanwhile. The email address is never kept. The
 * account is read again as soon as Hevalo answers, and gone from the phone at sign-out.
 */
import type { SessionUser } from './AuthContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

const ACCOUNT_KEY = 'hevalo:offline:account';

/** The account without its address, and without what Hevalo may have to ask it, which only a fresh answer can say. */
function trimmed({ needsReconsent: _terms, birthDateRequired: _birth, ...user }: SessionUser): SessionUser {
  return { ...user, email: '' };
}

export async function keepAccount(user: SessionUser, store: DeviceStore = deviceStore): Promise<void> {
  await store.set(ACCOUNT_KEY, JSON.stringify(trimmed(user)));
}

export async function forgetAccount(store: DeviceStore = deviceStore): Promise<void> {
  await store.remove(ACCOUNT_KEY);
}

/** The account kept for this session's person, or null: nobody's, or somebody else's who used the phone before. */
export async function keptAccount(id: string | null, store: DeviceStore = deviceStore): Promise<SessionUser | null> {
  if (id === null) return null;
  try {
    const user = JSON.parse((await store.get(ACCOUNT_KEY)) ?? 'null') as SessionUser | null;
    return user?.id === id && typeof user.username === 'string' ? user : null;
  } catch {
    return null;
  }
}
