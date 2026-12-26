import { useState } from 'react';
import { useApiGet } from '../lib/useApi';
import { useProfileModal } from '../profile/ProfileModal';
import { UserActions } from '../profile/UserActions';
import { ErrorState, EmptyState } from '../components/states';
import { FriendListSkeleton } from '../components/skeletons';
import { Avatar } from '../components/Avatar';
import { useT } from '../i18n/I18nProvider';
import { PlayWithButton } from '../play/PlayButtons';
import type { UserSummary } from '../lib/types';
import { LinkButton } from '../components/Button';
import { TogetherLink } from '../together/TogetherCard';
import { SearchIcon } from '../components/icons';
import { useUnfriend } from '../social/unfriend';
import { useArrival } from '../lib/motion';

function Row({ user, actions }: { user: UserSummary; actions: React.ReactNode }): React.JSX.Element {
  const { openProfile } = useProfileModal();
  return (
    <div className="friend-row">
      <button
        type="button"
        className="friend-id"
        onClick={() => openProfile({ kind: 'user', userId: user.userId, username: user.username })}
      >
        <Avatar url={user.avatarUrl} online={user.online} />
        <span className="friend-name">{user.displayName || user.username}</span>
        <span className="friend-handle">@{user.username}</span>
      </button>
      {actions}
    </div>
  );
}

/** A set update that takes `id` out. */
const without =
  (id: string) =>
  (s: ReadonlySet<string>): ReadonlySet<string> => {
    const next = new Set(s);
    next.delete(id);
    return next;
  };

/**
 * Friends (/app/friends): the people who follow you and whom you follow. Finding new people is Search's job, linked at
 * the top.
 */
export function Friends(): React.JSX.Element {
  const t = useT();
  const friends = useApiGet<{ friends: UserSummary[] }>('/friends');
  const unfriendNow = useUnfriend();
  /** Friends blocked or unfollowed here, gone from the list before the server answers (reports/block.ts, social/unfriend.ts). */
  const [goneHere, setGoneHere] = useState<ReadonlySet<string>>(() => new Set());

  /**
   * Unfollows a friend, gone from the list as soon as it is confirmed. Unfollowing (reversible) and blocking (silent,
   * absolute) both live in the row's ⋯ (profile/UserActions.tsx), where unfollowing is confirmed and a block says what it
   * does first.
   */
  async function unfriend(userId: string): Promise<void> {
    setGoneHere((s) => new Set(s).add(userId));
    await unfriendNow(userId, () => setGoneHere(without(userId)));
  }

  const yours = (friends.data?.friends ?? []).filter((u) => !goneHere.has(u.userId));
  // Your friends rise in once as the list first arrives, as the phone's lists do (styles/motion.css).
  const arriving = useArrival(yours.length > 0, 'friends');

  return (
    <div className="container container-narrow">
      <div className="page-header page-header-row">
        <div>
          <h1 className="page-title">{t('friends.title')}</h1>
          <p className="page-sub">{t('friends.subtitle')}</p>
        </div>
        <LinkButton to="/app/search" variant="secondary" size="sm">
          <SearchIcon size={16} />
          {t('rail.findPeople')}
        </LinkButton>
      </div>
      {yours.length > 0 && <TogetherLink />}

      <section className="friend-section">
        <h2 className="friend-heading">{t('friends.yours')}</h2>
        {friends.loading ? (
          <FriendListSkeleton />
        ) : friends.error ? (
          <ErrorState message={friends.error} onRetry={friends.reload} />
        ) : yours.length === 0 ? (
          <EmptyState title={t('friends.noneTitle')} message={t('follow.howFriends')} />
        ) : (
          <div className={arriving ? 'post-list rise-in' : 'post-list'}>
            {yours.map((u) => (
              <Row
                key={u.userId}
                user={u}
                actions={
                  <>
                    {/* A game with them: the invite sheet with them chosen. */}
                    <PlayWithButton userId={u.userId} name={u.displayName || u.username} className="btn btn-secondary btn-sm friend-play" iconOnly />
                    {/* Everything else about them: unfollow, report, block. */}
                    <UserActions
                      userId={u.userId}
                      name={u.displayName || u.username}
                      remove={{
                        label: t('follow.stop'),
                        title: t('follow.stopAsk', { name: u.displayName || u.username }),
                        onConfirm: () => unfriend(u.userId),
                      }}
                      onBlocked={() => setGoneHere((s) => new Set(s).add(u.userId))}
                      onBlockRefused={() => setGoneHere(without(u.userId))}
                    />
                  </>
                }
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
