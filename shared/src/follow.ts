/**
 * Following: one person follows another, without asking unless the other's account is private, when it is asked for and they
 * let them in or not. Two people who follow each other are friends, and everything between friends (chats, gardens, days,
 * games, gifts) stands on that. The server and both apps share the words for where two people stand and how one tap changes it.
 */

/**
 * Where the reader and somebody else stand, as the reader sees it. `requested`: the reader asked to follow a private
 * account, which has not let them in; `requestedBack`: the same, of somebody who follows the reader.
 */
export type FriendStatus = 'none' | 'following' | 'follower' | 'friends' | 'requested' | 'requestedBack' | 'blocked' | 'self';

/** Once the reader asked a private account to follow it. */
export const whenAsked = (now: FriendStatus): FriendStatus => (now === 'none' ? 'requested' : now === 'follower' ? 'requestedBack' : now);

/** Once the reader follows them; `asks` when they let in who may, so it is asked for instead. */
export const whenFollowed = (now: FriendStatus, asks = false): FriendStatus =>
  asks ? whenAsked(now) : now === 'follower' || now === 'friends' ? 'friends' : now === 'none' ? 'following' : now;

/** Once the reader no longer follows them, or takes back having asked. */
export const whenUnfollowed = (now: FriendStatus): FriendStatus =>
  now === 'friends' || now === 'requestedBack' ? 'follower' : now === 'following' || now === 'requested' ? 'none' : now;

/** Once they no longer follow the reader, who removed them. */
export const whenRemoved = (now: FriendStatus): FriendStatus =>
  now === 'friends' ? 'following' : now === 'follower' ? 'none' : now === 'requestedBack' ? 'requested' : now;

export const doesFollow = (status: FriendStatus): boolean => status === 'following' || status === 'friends';
export const isFollowedBy = (status: FriendStatus): boolean => status === 'follower' || status === 'friends' || status === 'requestedBack';
/** Whether the reader asked a private account and waits for its answer. */
export const hasAsked = (status: FriendStatus): boolean => status === 'requested' || status === 'requestedBack';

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
  /** their account is private, so following them is asked for */
  asks?: true;
}

export interface FollowPage {
  people: FollowPerson[];
  total: number;
  /** Where the next page starts; null at the end. */
  next: string | null;
}
