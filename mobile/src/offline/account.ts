/**
 * The account as this phone last read it, kept only while it has lessons downloaded, so the app can open signed in with
 * no connection and play them (auth/AuthContext.tsx). It holds what the app needs to show lessons and keep a parent's
 * limits, never the email address; the account is read again from Hevalo as soon as it answers.
 */
import type { SessionUser } from '../auth/AuthContext';
import { deviceStore, type DeviceStore } from '../keyboard/deviceStore';

const ACCOUNT_KEY = 'hevalo:offline:account';

/** The account without what an offline lesson never needs. */
function trimmed(user: SessionUser): SessionUser {
  return {
    id: user.id,
    email: '',
    username: user.username,
    displayName: user.displayName,
    profilePhotoUrl: null,
    emailVerified: user.emailVerified,
    ...(user.guest !== undefined ? { guest: user.guest } : {}),
    ...(user.kind !== undefined ? { kind: user.kind } : {}),
    ...(user.minor !== undefined ? { minor: user.minor } : {}),
    ...(user.knownAdult !== undefined ? { knownAdult: user.knownAdult } : {}),
    ...(user.timezone !== undefined ? { timezone: user.timezone } : {}),
    ...(user.premiumUntil !== undefined ? { premiumUntil: user.premiumUntil } : {}),
    ...(user.premium !== undefined ? { premium: user.premium } : {}),
    ...(user.lessonLang !== undefined ? { lessonLang: user.lessonLang } : {}),
    ...(user.lessonLocale !== undefined ? { lessonLocale: user.lessonLocale } : {}),
    ...(user.supervision !== undefined ? { supervision: user.supervision } : {}),
    ...(user.child !== undefined ? { child: user.child } : {}),
  };
}

export async function keepAccount(user: SessionUser, store: DeviceStore = deviceStore): Promise<void> {
  await store.set(ACCOUNT_KEY, JSON.stringify(trimmed(user)));
}

export async function forgetAccount(store: DeviceStore = deviceStore): Promise<void> {
  await store.remove(ACCOUNT_KEY);
}

/** The kept account, or null when this phone has no lessons downloaded. */
export async function keptAccount(store: DeviceStore = deviceStore): Promise<SessionUser | null> {
  const raw = await store.get(ACCOUNT_KEY);
  if (!raw) return null;
  try {
    const user = JSON.parse(raw) as SessionUser;
    return typeof user?.id === 'string' && typeof user.username === 'string' ? user : null;
  } catch {
    return null;
  }
}
