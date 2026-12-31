import { useCallback, useEffect, useMemo, useRef } from 'react';
import { doesFollow, hasAsked, isFollowedBy, whenFollowed, whenRemoved, whenUnfollowed, type FriendStatus } from '@kurda/shared';
import { useIntents } from '../api/optimistic';
import { useAuth } from '../auth/AuthContext';
import { useAccountGate } from '../auth/AccountGate';
import { haptic } from '../feedback/haptics';
import { useI18n } from '../i18n/I18nContext';
import { useUnread } from '../messages/unread';
import { Alert } from '../theme/Alert';
import { useNewest } from '../theme/useNewest';

/** Whom a tap is about, with where the reader stands with them as the server last said. */
export interface Followed {
  userId: string;
  name: string;
  status: FriendStatus;
  /** Their account is private: they are asked, and followed once they say yes. */
  asks?: boolean;
}

export interface Following {
  /** Where the reader stands with somebody, a change still on its way included. */
  standing: (person: Pick<Followed, 'userId' | 'status'>) => FriendStatus;
  follow: (person: Followed) => void;
  /** Stop following, or take back having asked: at once for somebody who does not follow back, after a yes for a friend. */
  stop: (person: Followed) => void;
  /** Take somebody off the reader's followers, after a yes. */
  remove: (person: Followed) => void;
}

/** Whether the reader follows them or asked to: what the follow button turns on and off. */
const reached = (status: FriendStatus): boolean => doesFollow(status) || hasAsked(status);

const listeners = new Set<(userId: string, status: FriendStatus) => void>();

/**
 * Following and its undoing, shown at once and sent behind it. `onStanding` hears every change the server confirmed,
 * whichever screen made it, so a list under an open profile already agrees with it when the reader comes back.
 */
export function useFollow(onStanding: (userId: string, status: FriendStatus) => void): Following {
  const { client, user } = useAuth();
  const { require } = useAccountGate();
  const { t } = useI18n();
  const { counts, refresh } = useUnread();

  const heard = useRef(onStanding);
  useNewest(heard, onStanding);
  useEffect(() => {
    const listener = (userId: string, status: FriendStatus): void => heard.current(userId, status);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const standings = useIntents<string, FriendStatus, { status: FriendStatus }>(
    async (userId, wanted, confirmed) => {
      const id = encodeURIComponent(userId);
      const res =
        reached(wanted) === reached(confirmed)
          ? await client.delete<{ status: FriendStatus }>(`/me/followers/${id}`)
          : reached(wanted)
            ? await client.post<{ status: FriendStatus }>(`/users/${id}/follow`, undefined, { repeatable: true })
            : await client.delete<{ status: FriendStatus }>(`/users/${id}/follow`);
      if (res.ok) {
        for (const listener of listeners) listener(userId, res.data.status);
        // Somebody followed back is no longer a new follower waiting to be seen.
        if (isFollowedBy(confirmed) && counts.followers > 0) refresh();
      }
      return res;
    },
    { answered: (data) => data.status },
  );

  const standing = useCallback<Following['standing']>(({ userId, status }) => standings.shown(userId, status), [standings]);

  return useMemo<Following>(() => {
    const ask = (title: string, note: string | undefined, yes: string, run: () => void, ends = true): void =>
      Alert.alert(title, note, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: yes, style: ends ? 'destructive' : 'default', onPress: run },
      ]);
    return {
      standing,
      follow: (person) => {
        if (!require('friends')) return;
        const now = standing(person);
        const go = (): void => {
          haptic('tap');
          standings.want(person.userId, whenFollowed(now, person.asks), person.status);
        };
        // Following back is what lets somebody write to them, so a young reader is told so each time.
        if (user?.knownAdult === true) go();
        else ask(t('follow.youngAsk', { name: person.name }), t('follow.youngNote'), t('follow.do'), go, false);
      },
      stop: (person) => {
        const now = standing(person);
        const go = (): void => standings.want(person.userId, whenUnfollowed(now), person.status);
        if (now === 'friends') ask(t('follow.stopAsk', { name: person.name }), t('follow.endsFriends'), t('follow.stop'), go);
        else go();
      },
      remove: (person) => {
        const now = standing(person);
        const note = now === 'friends' ? `${t('follow.endsFriends')} ${t('follow.notTold')}` : t('follow.notTold');
        ask(t('follow.removeAsk', { name: person.name }), note, t('common.remove'), () => standings.want(person.userId, whenRemoved(now), person.status));
      },
    };
  }, [require, standing, standings, t, user?.knownAdult]);
}
