/**
 * Following: one person follows another, without asking. Two people who follow each other are friends, and everything
 * between friends (chats, gardens, days, games, gifts) stands on that. The server and both apps share the words for where
 * two people stand and how one tap changes it.
 */

/** Where the reader and somebody else stand, as the reader sees it. */
export type FriendStatus = 'none' | 'following' | 'follower' | 'friends' | 'blocked' | 'self';

/** Once the reader follows them. */
export const whenFollowed = (now: FriendStatus): FriendStatus => (now === 'follower' || now === 'friends' ? 'friends' : now === 'none' ? 'following' : now);

/** Once the reader no longer follows them. */
export const whenUnfollowed = (now: FriendStatus): FriendStatus => (now === 'friends' ? 'follower' : now === 'following' ? 'none' : now);

/** Once they no longer follow the reader, who removed them. */
export const whenRemoved = (now: FriendStatus): FriendStatus => (now === 'friends' ? 'following' : now === 'follower' ? 'none' : now);

export const doesFollow = (status: FriendStatus): boolean => status === 'following' || status === 'friends';
export const isFollowedBy = (status: FriendStatus): boolean => status === 'follower' || status === 'friends';

/** The three numbers of a profile, each what this reader would find behind it. */
export interface ProfileCounts {
  posts: number;
  followers: number;
  following: number;
}

/** The lists behind two of them, and the friends among both. */
export const FOLLOW_LISTS = ['followers', 'following', 'friends'] as const;
export type FollowList = (typeof FOLLOW_LISTS)[number];

/** Somebody in one of those lists, with where the reader stands with them, for the button at the end of the row. */
export interface FollowPerson {
  userId: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  status: FriendStatus;
}

export interface FollowPage {
  people: FollowPerson[];
  total: number;
  /** Where the next page starts; null at the end. */
  next: string | null;
}
