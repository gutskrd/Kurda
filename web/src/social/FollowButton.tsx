import { useState } from 'react';
import { doesFollow, hasAsked, isFollowedBy, whenFollowed, whenUnfollowed, type FriendStatus } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { ConfirmButton } from '../components/ConfirmButton';
import { useT } from '../i18n/I18nProvider';
import type { MessageKey } from '../i18n/en';
import { showNotice } from '../lib/notice';
import { failureText, useOptimistic } from '../lib/optimistic';
import { ParentalNote, useParentalOff } from '../parental/ParentalNote';
import { useRail } from './RailProvider';

/** The button's word for each standing (shared follow.ts); yourself and somebody blocked have no button. */
const WORD: Partial<Record<FriendStatus, MessageKey>> = { none: 'follow.do', follower: 'follow.back', following: 'follow.on', friends: 'follow.friends', requested: 'follow.requested', requestedBack: 'follow.requested' };

/** Followed, or asked for where the account is private: a press takes either back. */
const reached = (status: FriendStatus): boolean => doesFollow(status) || hasAsked(status);

/**
 * Follows somebody, or says that you do or have asked to: then it is quiet, and a second press unfollows. The change shows at once and
 * goes back if the server refuses it (lib/optimistic.ts).
 */
export function FollowButton({
  userId,
  name,
  status,
  onStatus,
  onError,
}: {
  userId: string;
  /** Who, for "Unfollow …?". */
  name: string;
  status: FriendStatus;
  /** Where the two of you stand once the server has it: following back makes friends. */
  onStatus?: (next: FriendStatus) => void;
  /** Why it failed, such as following as many as anyone can (lib/limits.ts), or null at the next press; else a notice says it. */
  onError?: (message: string | null) => void;
}): React.JSX.Element | null {
  const { client } = useAuth();
  const { refresh } = useRail();
  const t = useT();
  const off = useParentalOff('friends');
  // What a press made of it, for a screen reader, since the button is named for what the next press does.
  const [said, setSaid] = useState('');
  const [state, want] = useOptimistic<FriendStatus, { status: FriendStatus }>(
    status,
    (next) => (reached(next) ? client.post(`/users/${userId}/follow`) : client.delete(`/users/${userId}/follow`)),
    {
      fromAnswer: (data) => data.status,
      onSaved: (data) => {
        // They follow the reader, so a friendship began or ended: the social column reads its friends again.
        if (isFollowedBy(data.status)) refresh();
        onStatus?.(data.status);
      },
      onFailed: (error) => {
        setSaid('');
        (onError ?? showNotice)(failureText(error, t));
      },
    },
  );

  const word = WORD[state];
  if (!word) return null;
  // Closed to this reader, they see why in its place; somebody already followed can still be unfollowed.
  if (off && !reached(state)) return <ParentalNote control="friends" compact />;

  function press(change: (now: FriendStatus) => FriendStatus): void {
    const next = change(state);
    onError?.(null);
    want(next);
    setSaid(reached(next) ? t(WORD[next]!) : '');
  }

  return (
    <>
      {reached(state) ? (
        <ConfirmButton className="btn btn-secondary btn-sm" label={t(word)} title={t('follow.stopAsk', { name })} onConfirm={() => press(whenUnfollowed)} />
      ) : (
        <Button size="sm" onClick={() => press((now) => whenFollowed(now))}>
          {t(word)}
        </Button>
      )}
      <span className="sr-only" role="status">
        {said}
      </span>
    </>
  );
}
