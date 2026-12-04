import { createContext, Suspense, useCallback, useContext, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { Modal } from '../components/Modal';
import { ProfileCardSkeleton } from '../components/skeletons';
import { lazyPart } from '../lib/lazyPart';
import { useT } from '../i18n/I18nProvider';

/** What the modal is showing: your own profile, or another user by id. */
export type ProfileTarget = { kind: 'me' } | { kind: 'user'; userId: string; username?: string };

// Until the card's code arrives, the popup shows the skeleton it shows while the profile itself loads.
const ProfileContent = lazyPart(() => import('./ProfileContent').then((m) => m.ProfileContent));

interface Ctx {
  openProfile: (target: ProfileTarget) => void;
  closeProfile: () => void;
}
const ProfileCtx = createContext<Ctx | null>(null);

export function useProfileModal(): Ctx {
  const ctx = useContext(ProfileCtx);
  if (!ctx) throw new Error('useProfileModal must be used within ProfileModalProvider');
  return ctx;
}

export function ProfileModalProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const t = useT();
  const { maintenance } = useAuth();
  const [target, setTarget] = useState<ProfileTarget | null>(null);
  const openProfile = useCallback((t: ProfileTarget) => setTarget(t), []);
  const close = useCallback(() => setTarget(null), []);

  return (
    <ProfileCtx.Provider value={{ openProfile, closeProfile: close }}>
      {children}
      {/* Hidden while Hevalo is offline rather than failing over the offline screen; it reopens and reloads after. */}
      <Modal open={target !== null && !maintenance} onClose={close} label={t('profile.title')}>
        {target && (
          <Suspense fallback={<ProfileCardSkeleton />}>
            <ProfileContent target={target} />
          </Suspense>
        )}
      </Modal>
    </ProfileCtx.Provider>
  );
}
