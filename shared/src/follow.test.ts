import { describe, expect, it } from 'vitest';
import { doesFollow, hasAsked, isFollowedBy, whenFollowed, whenRemoved, whenUnfollowed, type FriendStatus } from './follow.js';

const ALL: FriendStatus[] = ['none', 'following', 'follower', 'friends', 'requested', 'requestedBack', 'blocked', 'self'];

describe('following', () => {
  it('makes friends of two people who follow each other, and of nobody else', () => {
    expect(ALL.map((now) => whenFollowed(now))).toEqual(['following', 'following', 'friends', 'friends', 'requested', 'requestedBack', 'blocked', 'self']);
  });

  it('asks a private account instead, and takes it back', () => {
    expect(ALL.map((now) => whenFollowed(now, true))).toEqual(['requested', 'following', 'requestedBack', 'friends', 'requested', 'requestedBack', 'blocked', 'self']);
    expect(ALL.filter(hasAsked)).toEqual(['requested', 'requestedBack']);
    expect((['requested', 'requestedBack'] as const).map(whenUnfollowed)).toEqual(['none', 'follower']);
  });

  it('leaves the other person’s half standing when one stops, or removes the other', () => {
    expect(ALL.map(whenUnfollowed)).toEqual(['none', 'none', 'follower', 'follower', 'none', 'follower', 'blocked', 'self']);
    expect(ALL.map(whenRemoved)).toEqual(['none', 'following', 'none', 'following', 'requested', 'requested', 'blocked', 'self']);
  });

  it('says who follows whom', () => {
    expect(ALL.filter(doesFollow)).toEqual(['following', 'friends']);
    expect(ALL.filter(isFollowedBy)).toEqual(['follower', 'friends', 'requestedBack']);
  });
});
