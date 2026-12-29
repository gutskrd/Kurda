import { limitOf, type LimitDetails, type LimitKind } from '@kurda/shared';
import type { ApiError } from '../api/types';
import type { TranslationKey } from '../i18n/translations';

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

/**
 * The sentence each limit says when it is reached (@kurda/shared limits): the limit, its number, and what makes
 * room, never blame. `theirs` is for someone else's limit, such as a friend who is in as many groups as anyone can be. The web app says
 * the same sentences (web/src/lib/limits.ts).
 */
const LIMIT_COPY: Record<LimitKind, { mine: TranslationKey; theirs?: TranslationKey }> = {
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
  // Codes the games and reports used before the shared limit list existed.
  hosted_games: { mine: 'stories.error.tooManyGames' },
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
  roj_per_day: { mine: 'limits.rojToday' },
  roj_memories: { mine: 'limits.rojMemories' },
};

/** The sentence for a limit reached, with its number. */
export function limitText(limit: LimitDetails, t: Translate): string {
  const copy = LIMIT_COPY[limit.limit];
  return t(limit.theirs && copy.theirs ? copy.theirs : copy.mine, { max: limit.max });
}

/** The sentence for an error from the API when it is a limit, or null when it is not one. */
export function limitErrorText(error: ApiError | null | undefined, t: Translate): string | null {
  const limit = limitOf(error);
  return limit ? limitText(limit, t) : null;
}
