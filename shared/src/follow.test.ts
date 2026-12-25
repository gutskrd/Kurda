import { describe, expect, it } from 'vitest';
import { doesFollow, isFollowedBy, whenFollowed, whenRemoved, whenUnfollowed, type FriendStatus } from './follow.js';

const ALL: FriendStatus[] = ['none', 'following', 'follower', 'friends', 'blocked', 'self'];

describe('following', () => {
  it('makes friends of two people who follow each other, and of nobody else', () => {
    expect(ALL.map(whenFollowed)).toEqual(['following', 'following', 'friends', 'friends', 'blocked', 'self']);
  });

  it('leaves the other person’s half standing when one stops, or removes the other', () => {
    expect(ALL.map(whenUnfollowed)).toEqual(['none', 'none', 'follower', 'follower', 'blocked', 'self']);
    expect(ALL.map(whenRemoved)).toEqual(['none', 'following', 'none', 'following', 'blocked', 'self']);
  });

  it('says who follows whom', () => {
    expect(ALL.filter(doesFollow)).toEqual(['following', 'friends']);
    expect(ALL.filter(isFollowedBy)).toEqual(['follower', 'friends']);
  });
});
