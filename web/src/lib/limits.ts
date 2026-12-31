import { limitOf, type LimitDetails, type LimitKind } from '@kurda/shared';
import type { MessageKey } from '../i18n/en';
import type { ApiError } from './types';
import type { Translate } from '../i18n/I18nProvider';

/** Just enough of the i18n contract to write a sentence; no React in here. */

/**
 * What each limit says when reached (@kurda/shared limits): the limit, its number, and what makes room, never blaming
 * the reader. `theirs` is for someone else's limit, such as groups a friend is already in. The phone uses the same sentences
 * (mobile/src/limits/limitCopy.ts).
 */
const LIMIT_COPY: Record<LimitKind, { mine: MessageKey; theirs?: MessageKey }> = {
  groups_owned: { mine: 'limits.groupsOwned', theirs: 'limits.groupsOwnedTheirs' },
  group_memberships: { mine: 'limits.groupMemberships', theirs: 'limits.groupMembershipsTheirs' },
  group_members: { mine: 'limits.groupMembers' },
  following: { mine: 'limits.following' },
  follows_per_day: { mine: 'limits.followsToday' },
  blocks: { mine: 'limits.blocks' },
  mutes: { mine: 'limits.mutes' },
  saved_words: { mine: 'limits.savedWords' },
  own_stickers: { mine: 'limits.ownStickers' },
  own_stickers_per_day: { mine: 'limits.ownStickersToday' },
  play_invites_pending: { mine: 'limits.playInvites' },
  // Existing sentences from before the limit list.
  hosted_games: { mine: 'stories.error.tooMany' },
  library_drafts: { mine: 'limits.drafts' },
  reports_per_day: { mine: 'report.error.limit' },
  saved_posts: { mine: 'limits.savedPosts' },
  likes_per_day: { mine: 'limits.likesToday' },
  reposts_per_day: { mine: 'limits.repostsToday' },
  comments_per_day: { mine: 'limits.commentsToday' },
  messages_per_day: { mine: 'limits.messagesToday' },
  voices_per_day: { mine: 'limits.voicesToday' },
  videos_per_day: { mine: 'limits.videosToday' },
  posts_per_day: { mine: 'limits.postsToday' },
  roj_per_day: { mine: 'limits.postsToday' },
  roj_memories: { mine: 'limits.savedPosts' },
};

/** The sentence for a limit reached, with its number. */
export function limitText(limit: LimitDetails, t: Translate): string {
  const copy = LIMIT_COPY[limit.limit];
  return t(limit.theirs && copy.theirs ? copy.theirs : copy.mine, { max: limit.max });
}

/** The sentence for an API error that is a limit, or null. */
export function limitErrorText(error: ApiError | null | undefined, t: Translate): string | null {
  const limit = limitOf(error);
  return limit ? limitText(limit, t) : null;
}
