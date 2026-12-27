/** Pure social view helpers, with no React Native. */

import { compactCount, type FriendStatus, type MentionRule } from '@kurda/shared';
import type { TranslationKey } from '../i18n/translations';
import type { Translate } from '../api/errors';

/** The name a person is shown by: the one they chose, else their username. */
export function shownName(person: { username: string; displayName?: string | null }): string {
  return person.displayName?.trim() || person.username;
}

/** Who can see your profile. Four rungs, since the column's default is 'members' and every account starts there. */
export type Visibility = 'everyone' | 'members' | 'friends' | 'nobody';

/** In the order Settings offers them: widest first, narrowest last. */
export const VISIBILITIES: readonly Visibility[] = ['everyone', 'members', 'friends', 'nobody'];

/**
 * The word on the button that follows somebody and says that you do. A profile offers to follow a follower back; a row in
 * a list says it in one word. Null where there is nothing to do: yourself, and somebody blocked, which the block list undoes.
 */
export function followLabel(status: FriendStatus, inRow = false): TranslationKey | null {
  switch (status) {
    case 'none':
      return 'follow.do';
    case 'follower':
      return inRow ? 'follow.do' : 'follow.back';
    case 'following':
      return 'follow.on';
    case 'friends':
      return 'follow.friends';
    case 'requested':
    case 'requestedBack':
      return 'follow.requested';
    default:
      return null;
  }
}

/** What each one actually means, in a sentence. */
export const VISIBILITY_HINT: Record<Visibility, TranslationKey> = {
  everyone: 'settings.visibility.everyoneHint',
  members: 'settings.visibility.membersHint',
  friends: 'settings.visibility.friendsHint',
  nobody: 'settings.visibility.nobodyHint',
};

/**
 * Whether a rung is offered at all. A minor's profile is never on the open web, and below 16 it is for friends only:
 * the server refuses both, so the phone does not offer them.
 */
export function visibilityOffered(visibility: Visibility, minor: boolean, under16 = false): boolean {
  if (under16 && visibility === 'members') return false;
  return !(minor && visibility === 'everyone');
}

/** Who may mention somebody, in the words of who may see a day. */
export const MENTION_LABEL: Record<MentionRule, TranslationKey> = {
  everyone: 'roj.who.everyone',
  friends: 'roj.who.friends',
  nobody: 'roj.who.nobody',
};

export const VISIBILITY_LABEL: Record<Visibility, TranslationKey> = {
  everyone: 'settings.visibility.everyone',
  members: 'settings.visibility.members',
  friends: 'settings.visibility.friends',
  nobody: 'settings.visibility.nobody',
};

/** The same in a word; for a private account the wider two mean the people it let in. */
export function visibilityWord(visibility: Visibility, closed: boolean): TranslationKey {
  return closed && (visibility === 'everyone' || visibility === 'members') ? 'follow.followers' : VISIBILITY_LABEL[visibility];
}

/** "1 mutual friend", "3 mutual friends", "1.2K mutual friends": one key for one and one for the rest, as the shop's counts do. */
export function mutualText(t: Translate, count: number, locale: string): string {
  return count === 1 ? t('friends.mutualOne') : t('friends.mutual', { count: compactCount(count, locale) });
}
