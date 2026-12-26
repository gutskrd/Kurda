import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { describeError } from '../lib/api';
import { doesFollow, type FriendStatus, type GardenGlimpse } from '@kurda/shared';
import type { PublicProfile, UserSummary } from '../lib/types';
import { FullProfile, type FullProfileView } from '../profile/FullProfile';
import { FRIENDS_SHOWN, ProfileFriends } from '../profile/ProfileFriends';
import { UserActions } from '../profile/UserActions';
import { ProfileActivity } from '../profile/ProfileActivity';
import { PlayWithButton } from '../play/PlayButtons';
import { FollowButton } from '../social/FollowButton';
import { countryName } from '../lib/countries';
import { EmptyState, ErrorState } from '../components/states';
import { LockIcon, SendIcon } from '../components/icons';
import { ProfileCard } from '../ui/ProfileCard';
import { GardenEmblem } from '../garden/ProfileGarden';
import { FullProfileSkeleton } from '../components/skeletons';
import { Button } from '../components/Button';
import { useLocale, useT } from '../i18n/I18nProvider';

/** Another user's full profile (/app/users/:id), privacy-gated. */
export function UserProfile(): React.JSX.Element {
  const { id = '' } = useParams();
  const { client } = useAuth();
  const t = useT();
  const locale = useLocale();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [friends, setFriends] = useState<{ friends: UserSummary[]; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A suspended or banned account: said calmly, with nothing to try again.
  const [unavailable, setUnavailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  // What you are to each other, which the follow button changes.
  const [status, setStatus] = useState<FriendStatus>('none');
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setUnavailable(false);
    void (async () => {
      // Their friends with their profile, so the page is drawn once, whole.
      const [r, f] = await Promise.all([
        client.get<PublicProfile>(`/users/${id}`),
        client.get<{ friends: UserSummary[]; total?: number }>(`/users/${id}/friends?limit=${FRIENDS_SHOWN}`),
      ]);
      if (cancelled) return;
      const list = f.ok ? (f.data.friends ?? []) : [];
      setFriends(f.ok ? { friends: list, total: f.data.total ?? list.length } : null);
      if (r.ok && r.data?.username) {
        setProfile(r.data);
        setStatus(r.data.friendStatus);
      } else if (!r.ok && r.error.code === 'ACCOUNT_UNAVAILABLE') setUnavailable(true);
      else setError(r.ok ? t('net.loadFailedBody') : describeError(r.error, t));
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [client, id, attempt, t]);

  if (loading) return <FullProfileSkeleton />;
  // Either way the answer sits in the profile's own column, not across the whole page.
  if (unavailable || error || !profile)
    return (
      <div className="mkp-page">
        <div className="mkp-wrap">
          {unavailable ? (
            <EmptyState title={t('account.unavailable')} />
          ) : (
            <ErrorState title={t('profile.loadFailed')} message={error ?? t('net.loadFailedBody')} onRetry={() => setAttempt((n) => n + 1)} />
          )}
        </div>
      </div>
    );

  const name = profile.displayName || profile.username;
  /*
   * The menu about them in the banner's corner (share, report, block): the same component as on the profile popup and
   * in the friends list, so blocking and reporting have one set of words and rules.
   */
  const corner =
    status === 'self' ? null : (
      <UserActions
        userId={profile.userId}
        name={name}
        share
        // Their profile answers you 404 from now on, so staying would show an error where a person was.
        onBlocked={() => navigate('/app')}
      />
    );
  const actions = (
    <PersonActions userId={profile.userId} username={profile.username} name={name} status={status} garden={profile.garden ?? null} onStatus={setStatus} />
  );

  // Privacy-hidden: who it is still shows, in the same card as anyone's, so you can follow them.
  if (profile.private) {
    return (
      <div className="mkp-page">
        <div className="mkp-wrap">
          <ProfileCard
            wide
            name={name}
            username={profile.username}
            avatarUrl={profile.avatarUrl ?? profile.profilePhotoUrl}
            corner={corner}
            aside={actions}
            meta={
              <p className="mkp-private">
                <LockIcon size={15} />
                {t('profile.private')}
              </p>
            }
          />
        </div>
      </div>
    );
  }

  const view: FullProfileView = {
    id: profile.userId,
    name,
    username: profile.username,
    avatarUrl: profile.avatarUrl ?? profile.profilePhotoUrl,
    icon: profile.icon ?? null,
    background: profile.background ?? null,
    premium: profile.premium,
    levelInfo: profile.level,
    xp: profile.level?.xp ?? profile.xp ?? 0,
    streakDays: profile.streak ?? 0,
    // The reader among their followers from the press on, without reading the profile again.
    counts: profile.counts
      ? { ...profile.counts, followers: profile.counts.followers + Number(doesFollow(status)) - Number(doesFollow(profile.friendStatus)) }
      : null,
    bio: profile.bio,
    online: profile.online ?? false,
    country: profile.country ? { code: profile.country, name: countryName(profile.country, locale) ?? profile.country } : null,
    frameSku: profile.frameSku ?? null,
    frameUrl: profile.frameUrl ?? null,
    tag: profile.tag ?? null,
  };

  return (
    <FullProfile
      view={view}
      corner={corner}
      headerAction={actions}
      showcase={{
        garden: profile.garden,
        badges: profile.badges,
        earned: profile.earnedBadges,
        league: profile.league ?? (profile.tier ? { tier: profile.tier } : null),
      }}
      people={<ProfileFriends userId={profile.userId} initial={friends} />}
      activity={<ProfileActivity userId={profile.userId} sections={profile.sections} />}
    />
  );
}

/**
 * What you can do with another person: message, play and visit the garden once friends, and follow them, which the same
 * button takes back (social/FollowButton.tsx). Blocking is in the corner menu.
 */
function PersonActions({
  userId,
  username,
  name,
  status,
  garden,
  onStatus,
}: {
  userId: string;
  username: string;
  name: string;
  status: FriendStatus;
  /** their garden, which a friend may visit once something stands in it */
  garden: GardenGlimpse | null;
  onStatus: (next: FriendStatus) => void;
}): React.JSX.Element {
  const t = useT();
  const navigate = useNavigate();
  // Why following failed, such as following as many as anyone can (lib/limits.ts).
  const [err, setErr] = useState<string | null>(null);

  return (
    <div className="pc-acts">
      {status === 'self' && (
        <Link to="/app/profile" className="btn btn-secondary btn-sm">
          {t('profile.yours')}
        </Link>
      )}
      {status === 'friends' && (
        <>
          <Button size="sm" onClick={() => navigate(`/app/messages?to=${userId}&name=${encodeURIComponent(username)}`)}>
            <SendIcon size={16} />
            {t('profile.message')}
          </Button>
          {/* A game with this friend: the invite sheet with them chosen. */}
          <PlayWithButton userId={userId} name={name} />
        </>
      )}
      {/* A friend's garden to look round, leave a kind word in and water. */}
      {status === 'friends' && garden && garden.things.length > 0 && (
        <Link to={`/app/gardens/${encodeURIComponent(userId)}`} className="btn btn-secondary btn-sm">
          <GardenEmblem garden={garden} size={18} />
          {t('garden.friend.visit')}
        </Link>
      )}
      <FollowButton userId={userId} name={name} status={status} onStatus={onStatus} onError={setErr} />
      {err && (
        <div className="msg msg-error" role="alert">
          {err}
        </div>
      )}
    </div>
  );
}
