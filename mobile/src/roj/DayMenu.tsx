import { useEffect, useRef } from 'react';
import { doesFollow, type FriendStatus, type RojPerson } from '@kurda/shared';
import { useKept } from '../api/kept';
import { useAuth } from '../auth/AuthContext';
import { useQuiet } from '../feed/quiet';
import { useI18n } from '../i18n/I18nContext';
import { aboutOf, AboutAccount, type AboutFacts } from '../profile/AboutAccount';
import { shownName } from '../social/format';
import { useFollow } from '../social/useFollow';
import { useRoj, dropPerson } from './store';
import { RojActions, type RojAction } from './RojSheets';
import { useNewest } from '../theme/useNewest';

/** The “⋯” of somebody's day: reporting it, who they are, and hearing no more of them. */

type Theirs = AboutFacts & { friendStatus: FriendStatus };

/** Their profile, read unless it is here already: what the page about them says, and where the reader stands with them. */
function useTheirs(id: string): [Theirs | null, (now: Theirs) => void] {
  const { client } = useAuth();
  const [theirs, setTheirs] = useKept<Theirs | null>(`profile:${id}`, null);
  const here = theirs !== null;
  useEffect(() => {
    if (here) return;
    let live = true;
    void client.get<Theirs>(`/users/${encodeURIComponent(id)}`).then((res) => {
      if (live && res.ok) setTheirs(res.data);
    });
    return () => {
      live = false;
    };
  }, [client, id, here, setTheirs]);
  return [theirs, setTheirs];
}

export function DayMenu({
  person,
  passing = false,
  onPick,
  onReport,
  onAbout,
  onLeft,
  onClose,
}: {
  person: RojPerson;
  /** It came by among the posts, unasked for, so fewer from them can be asked for too. */
  passing?: boolean;
  /** Puts the sheet away and then does what was chosen, on the page it covered. */
  onPick: (then: () => void) => void;
  onReport: () => void;
  onAbout: () => void;
  /** They were muted or are no longer followed, so their day is put away. */
  onLeft?: () => void;
  onClose: () => void;
}): React.JSX.Element {
  const { t } = useI18n();
  const quiet = useQuiet();
  const row = useRoj();
  const { id } = person;
  const name = shownName(person);
  const [theirs, setTheirs] = useTheirs(id);
  // Until the profile is there, somebody whose day stands in the row is taken for a friend: then ending it is asked about.
  const status = theirs?.friendStatus ?? (row.friends.some((d) => d.user.id === id) ? 'friends' : 'none');
  const following = useFollow((of, now) => {
    if (of === id && theirs) setTheirs({ ...theirs, friendStatus: now });
  });
  const follows = doesFollow(following.standing({ userId: id, status }));

  const leave = (then?: () => void): void =>
    onPick(() => {
      onLeft?.();
      dropPerson(id);
      then?.();
    });
  // Unfollowed, after the question asked of a friend: seen here as the button is, before the server has answered.
  const before = useRef(follows);
  const left = useRef(leave);
  useNewest(left, leave);
  useEffect(() => {
    if (before.current && !follows) left.current();
    before.current = follows;
  }, [follows]);

  const who = { authorId: id, authorName: name };
  const actions: RojAction[] = [
    ...(passing ? [{ key: 'less', icon: 'user-minus' as const, label: t('feed.lessFrom', { name }), onPress: () => onPick(() => quiet.less(who)) }] : []),
    { key: 'report', icon: 'flag', label: t('moderation.report'), destructive: true, onPress: () => onPick(onReport) },
    { key: 'about', icon: 'person', label: t('profile.about'), onPress: () => onPick(onAbout) },
    { key: 'mute', icon: 'mute', label: t('feed.muteWho', { name }), onPress: () => leave(() => quiet.mute(who)) },
    ...(follows ? [{ key: 'unfollow', icon: 'user-minus' as const, label: t('follow.stop'), onPress: () => following.stop({ userId: id, name, status }) }] : []),
  ];
  return <RojActions visible title={name} plain actions={actions} onClose={onClose} />;
}

/** The page about them, with what is known of them until their profile is read. */
export function DayAbout({ person, onClose }: { person: RojPerson; onClose: () => void }): React.JSX.Element {
  const [theirs] = useTheirs(person.id);
  return <AboutAccount visible person={aboutOf(theirs ?? person)} onClose={onClose} />;
}
