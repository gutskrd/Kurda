import { useCallback, useMemo, useState } from 'react';
import type { GardenGlimpse, KurdishSign, Mention, PendingPicture, ProfileBadge, ProfileCounts, ProfileLeague, ShowcaseBadge } from '@kurda/shared';
import { asBefore } from '../api/asBefore';
import { lastSeen } from '../api/lastSeen';
import { useAuth } from '../auth/AuthContext';
import { useTabFocusLoad } from '../navigation/tabFocusLoad';
import { useBackOnline } from '../net/backOnline';
import { pendingOf } from '../pictures/review';
import type { Visibility } from '../social/format';
import type { Streak } from '../streak/format';
import type { ProfileSections } from './sections';
import type { ProfileCosmetics } from './types';

/**
 * What the Profile tab shows of you. The session user carries identity only, so the profile comes from `/me`, the wallet
 * from `/me/wallet`, owned items from `/me/inventory`, and the figures, league, showcase and frame from the profile
 * everybody sees. The page opens on how it last stood on this phone, and what is on screen stays while it is read again.
 */

/** The parts of `/me` a profile shows. `ProfileCosmetics` is declared the same way as on the website, from the same endpoint. */
interface Me extends ProfileCosmetics {
  id: string;
  username: string;
  displayName: string | null;
  bio: string | null;
  /** The people it calls; absent where it calls nobody. */
  bioMentions?: Mention[];
  xp: number;
  streak: Streak;
  profilePhotoUrl: string | null;
  /** When the account was made; the year shows behind the three dots. */
  createdAt?: string | null;
  /** Who may open the profile; absent on an older server. */
  profileVisibility?: Visibility;
  /** "Kurdish and you", which friends see; null while not shown, absent on an older server. */
  kurdishSign?: KurdishSign | null;
  /** A new photo waiting for a person: only you see it, everyone else the one before. */
  profilePhotoPending?: PendingPicture | null;
}

interface PublicProfile {
  counts?: ProfileCounts | null;
  league?: ProfileLeague | null;
  badges?: ShowcaseBadge[];
  frameSku?: string | null;
  frameUrl?: string | null;
  garden?: GardenGlimpse | null;
  earnedBadges?: ProfileBadge[];
  sections?: ProfileSections | null;
}

/** League, showcase and frame. */
interface Progress {
  league: ProfileLeague | null;
  badges: ShowcaseBadge[];
  frameSku: string | null;
  /** A shop frame's picture; a season frame is drawn from its SKU. */
  frameUrl: string | null;
  /** Their garden; undefined on a server without gardens. */
  garden: GardenGlimpse | null | undefined;
  /** Every badge earned, newest first; absent on an older server, which sends only the three. */
  earned: ProfileBadge[] | undefined;
  /** Which activity sections others see, so the ones you hid are marked on your own tabs. */
  sections: ProfileSections | null;
}

interface OwnProfile {
  me: Me;
  zer: number;
  iconsOwned: number;
  people: ProfileCounts | null;
  progress: Progress;
}

/** Of `/me` only what the page draws is kept: not the email, the birthday, or what you said of Kurdish and you. */
const lookOf = ({ id, username, displayName, bio, bioMentions, xp, level, streak, profilePhotoUrl, avatarUrl, background, icon, premium, tag, country, createdAt }: Me): Me => ({
  id, username, displayName, bio, bioMentions, xp, level, streak, profilePhotoUrl, avatarUrl, background, icon, premium, tag, country, createdAt,
});

const lastProfile = lastSeen<OwnProfile>('hevalo_profile_last_v1', (kept) => {
  const own = kept as Partial<OwnProfile>;
  return typeof own.me?.id === 'string' && own.me.streak && Array.isArray(own.progress?.badges) ? (own as OwnProfile) : null;
});

/** A new photo waiting for a person; its picture is missing on an older server. */
type Waiting = { photo: PendingPicture | null };

export function useOwnProfile(userId: string | null) {
  const { client } = useAuth();
  const [own, setOwn] = useState<Partial<OwnProfile>>({});
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [asked, setAsked] = useState(false);
  const [missed, setMissed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const { me, zer, iconsOwned, people, progress } = own;
  const last = lastProfile.useLast(
    userId,
    useMemo(
      () => (me && progress && zer !== undefined && iconsOwned !== undefined && people !== undefined ? { me: lookOf(me), zer, iconsOwned, people, progress } : null),
      [me, zer, iconsOwned, people, progress],
    ),
  );

  const read = useTabFocusLoad(
    useCallback(
      async (live: () => boolean) => {
        const [m, w, inv, p] = await Promise.all([
          client.get<{ user: Me }>('/me'),
          client.get<{ balances: { zer: number } }>('/me/wallet'),
          client.get<{ items: { category: string }[] }>('/me/inventory'),
          userId ? client.get<PublicProfile>(`/users/${userId}`) : null,
        ]);
        if (!live()) return false;
        setOwn((was) => asBefore(was, {
          ...was,
          ...(m.ok ? { me: m.data.user } : null),
          ...(w.ok ? { zer: w.data.balances.zer } : null),
          ...(inv.ok ? { iconsOwned: (inv.data.items ?? []).filter((i) => i.category === 'icon').length } : null),
          ...(p?.ok
            ? {
                people: p.data.counts ?? null,
                progress: {
                  league: p.data.league ?? null,
                  badges: p.data.badges ?? [],
                  frameSku: p.data.frameSku ?? null,
                  frameUrl: p.data.frameUrl ?? null,
                  garden: p.data.garden,
                  earned: p.data.earnedBadges,
                  sections: p.data.sections ?? null,
                },
              }
            : null),
        }));
        if (m.ok) {
          const photo = pendingOf(m.data.user.profilePhotoPending);
          setWaiting(photo && { photo });
        }
        setAsked(true);
        setRefreshing(false);
        const whole = m.ok && w.ok && inv.ok && (p === null || p.ok);
        setMissed(!whole);
        return whole;
      },
      [client, userId],
    ),
  );
  const shown = { ...last, ...own };
  // Without a profile to show, the page says so and asks again itself.
  useBackOnline(read, missed && shown.me !== undefined);

  const lastMe = last?.me;
  /** A change made on the page itself, shown before the next read. */
  const change = useCallback(
    (next: Partial<Me>) =>
      setOwn((was) => {
        const before = was.me ?? lastMe;
        return before ? { ...was, me: { ...before, ...next } } : was;
      }),
    [lastMe],
  );
  /** A photo just put up (undefined leaves the one before), and whether it still waits. */
  const wear = (url: string | null | undefined, held: Waiting | null): void => {
    if (url !== undefined) change({ profilePhotoUrl: url });
    setWaiting(held);
  };
  /** The three badges chosen again. */
  const showcase = (keys: readonly string[]): void => {
    const now = shown.progress;
    if (now) setOwn((was) => ({ ...was, progress: { ...now, badges: keys.flatMap((k) => (now.earned ?? now.badges).filter((b) => b.key === k)) } }));
  };

  return {
    me: shown.me ?? null,
    zer: shown.zer ?? null,
    iconsOwned: shown.iconsOwned ?? null,
    people: shown.people ?? null,
    progress: shown.progress ?? null,
    /** Until there is something to show, the numbers are grey placeholders, not zeros. */
    settled: asked || Boolean(last),
    read,
    refreshing,
    /** A pull, which says so until the answers are here. */
    pull: (): void => {
      setRefreshing(true);
      read();
    },
    waiting,
    change,
    wear,
    showcase,
  };
}
