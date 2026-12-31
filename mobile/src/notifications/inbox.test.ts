import { describe, expect, it } from 'vitest';
import type { IncomingInvite } from '@kurda/shared';
import { TRANSLATIONS, type TranslationKey } from '../i18n/translations';
import { interpolate } from '../i18n/format';
import { groupNotices, noticeActor, noticeGroup, noticeKind, noticeTime, noticeWhen, resolveDeepLink, splitName } from './inbox.js';
import { NOTICE, NOTICE_ROW_HEIGHT } from './rowMetrics';

describe('resolveDeepLink', () => {
  it('resolves known targets with required params', () => {
    expect(resolveDeepLink({ screen: 'EventQuests' })).toEqual({ screen: 'EventQuests' });
    expect(resolveDeepLink({ screen: 'Chat', userId: 'u1', username: 'ada' })).toEqual({
      screen: 'Chat',
      params: { userId: 'u1', username: 'ada' },
    });
  });

  it('opens an invite to play, and a gift in the chat it came in, from what the server writes', () => {
    expect(resolveDeepLink({ kind: 'play_invite', inviteId: 'i1', game: 'stories', lobbyId: 'g1' })).toEqual({
      screen: 'PlayInvite',
      params: { inviteId: 'i1', game: 'stories', lobbyId: 'g1' },
    });
    // A gift opens its chat with the gift to unwrap (reports/deepLinks.ts, ahead of everything else).
    const dm = '2b7c4a10-0000-4000-8000-000000000001';
    const group = '3c8d5b20-0000-4000-8000-000000000007';
    expect(resolveDeepLink({ kind: 'gift', giftId: 'x', batchId: 'b', chat: `dm:${dm}` })).toEqual({
      screen: 'Chat',
      params: { userId: dm, username: '', openGift: 'x' },
    });
    expect(resolveDeepLink({ kind: 'gift', chat: `group:${group}` })).toEqual({
      screen: 'GroupThread',
      params: { groupId: group, name: '', openGift: undefined },
    });
  });

  it('opens nothing for an invite or a gift it cannot place', () => {
    expect(resolveDeepLink({ kind: 'play_invite', inviteId: 'i1', game: 'chess', lobbyId: 'g1' })).toBeNull();
    expect(resolveDeepLink({ kind: 'play_invite', game: 'stories' })).toBeNull();
    expect(resolveDeepLink({ kind: 'gift', chat: 'somewhere' })).toBeNull();
    expect(resolveDeepLink({ kind: 'gift' })).toBeNull();
  });

  it('returns null for missing params or unknown screens (friendly fallback)', () => {
    // The quiz's game rooms are gone, and with them the screen they opened.
    expect(resolveDeepLink({ screen: 'Game', roomId: 'r1' })).toBeNull();
    expect(resolveDeepLink({ screen: 'Profile' })).toBeNull();
    expect(resolveDeepLink({ screen: 'Nope' })).toBeNull();
    expect(resolveDeepLink({})).toBeNull();
  });
});

describe('a person’s decision on a picture', () => {
  const POST = '3f1c2a10-0000-4000-8000-000000000001';
  it('opens what an approval shows, wears a picture, and leaves a removal to Account standing', () => {
    expect(resolveDeepLink({ kind: 'picture_review', outcome: 'approved', surface: 'post', asked: false, target: { type: 'library_post', id: POST } })).toEqual({
      screen: 'LibraryPost',
      params: { postId: POST },
    });
    expect(resolveDeepLink({ kind: 'picture_review', outcome: 'upheld', surface: 'post', asked: true, target: null })).toBeNull();
    expect(noticeKind({ category: 'moderation', data: { kind: 'picture_review' } })).toEqual({ icon: 'image', reward: false });
    expect(resolveDeepLink({ kind: 'sanction', sanctionId: 's1', sanction: 'content_removal', policy: 'violence' })).toEqual({ screen: 'AccountStanding' });
  });
});

describe('a letter’s notification', () => {
  const T = '6f9b1c2e-1d2a-4b3c-8d4e-5f6a7b8c9d0e';

  it('opens the window with its bird named, so the bird lands before the letter is read', () => {
    expect(resolveDeepLink({ kind: 'letter', threadId: T, how: 'window' })).toEqual({ screen: 'Letters', params: { bird: T } });
    expect(resolveDeepLink({ kind: 'letter', threadId: T, how: 'home', letterId: T })).toEqual({ screen: 'Letters', params: { bird: T } });
    // From before `how`, a pen pal’s letter all the same.
    expect(resolveDeepLink({ kind: 'letter', threadId: T })).toEqual({ screen: 'Letters', params: { bird: T } });
  });

  it('opens just the window for a correspondence it cannot name, and never follows an id that is not one', () => {
    expect(resolveDeepLink({ kind: 'letter' })).toEqual({ screen: 'Letters' });
    expect(resolveDeepLink({ kind: 'letter', threadId: '../me' })).toEqual({ screen: 'Letters' });
    expect(resolveDeepLink({ kind: 'letter', threadId: 'x'.repeat(36) })).toEqual({ screen: 'Letters' });
  });
});

describe('a group’s notices about one’s place in it', () => {
  const group = '3c8d5b20-0000-4000-8000-000000000007';

  it('opens the group for someone it is still shown to, and a request to come back on the requests themselves', () => {
    // Banned, or back in: the group's screen has something to say to them.
    for (const kind of ['group_banned', 'group_request_declined']) {
      expect(resolveDeepLink({ kind, groupId: group })).toEqual({ screen: 'GroupThread', params: { groupId: group, name: '' } });
    }
    expect(resolveDeepLink({ kind: 'group_request_approved', rejoined: 'true', groupId: group })).toEqual({ screen: 'GroupThread', params: { groupId: group, name: '' } });
    expect(resolveDeepLink({ kind: 'group_request', groupId: group })).toEqual({ screen: 'GroupRequests', params: { groupId: group } });
    expect(resolveDeepLink({ kind: 'group_banned' })).toBeNull();
  });

  it('opens nothing for someone a group has left out: its screen would only say there is no such group', () => {
    expect(resolveDeepLink({ kind: 'group_removed', groupId: group })).toBeNull();
    expect(resolveDeepLink({ kind: 'group_request_approved', rejoined: 'false', groupId: group })).toBeNull();
    expect(resolveDeepLink({ kind: 'group_request_approved', rejoined: false, groupId: group })).toBeNull();
  });

  it('wears a picture of what happened', () => {
    const icon = (kind: string) => noticeKind({ category: 'friends', data: { kind, groupId: group } });
    expect(icon('group_removed')).toEqual({ icon: 'sign-out', reward: false });
    expect(icon('group_banned')).toEqual({ icon: 'block', reward: false });
    expect(icon('group_request')).toEqual({ icon: 'user-plus', reward: false });
    expect(icon('group_request_approved')).toEqual({ icon: 'people', reward: false });
    expect(icon('group_request_declined')).toEqual({ icon: 'clock', reward: false });
  });
});

describe('progress notifications', () => {
  it('opens the badges for a badge, one or the day’s bundle', () => {
    expect(resolveDeepLink({ kind: 'badge', key: 'agir', tier: '2' })).toEqual({ screen: 'Badges' });
    expect(resolveDeepLink({ kind: 'badge', day: '2026-10-14' })).toEqual({ screen: 'Badges' });
  });

  it('opens the garden for a friend’s visit, with a heart rather than a reward', () => {
    expect(resolveDeepLink({ kind: 'garden_visit', what: 'watered', fromName: 'Rojîn' })).toEqual({ screen: 'Garden' });
    expect(noticeKind({ category: 'garden', data: { kind: 'garden_visit' } })).toEqual({ icon: 'heart', reward: false });
  });

  it('opens learning together for an ask, a work finished, a goal reached and a cheer, drawn as friends', () => {
    const notices = [
      { kind: 'together_ask', circleId: 'c1', fromName: 'Berîvan', fromUserId: 'u2' },
      { kind: 'together_built', circleId: 'c1' },
      { kind: 'together_reached', circleId: 'c1' },
      { kind: 'together_cheer', fromName: 'Berîvan', fromUserId: 'u2' },
    ];
    for (const data of notices) {
      expect(resolveDeepLink(data)).toEqual({ screen: 'Together' });
      expect(noticeKind({ category: 'friends', data })).toEqual({ icon: 'people', reward: false });
    }
  });

  it('opens where the news of people is: a profile, a day, or the post it is about', () => {
    const by = { fromUserId: 'u2', fromName: 'Berîvan' };
    expect(resolveDeepLink({ kind: 'follow_request', ...by })).toEqual({ screen: 'FollowRequests' });
    for (const kind of ['followed', 'friends_now', 'let_in']) expect(resolveDeepLink({ kind, ...by })).toEqual({ screen: 'Profile', params: { userId: 'u2' } });
    expect(resolveDeepLink({ kind: 'friend_day', what: 'day', ...by })).toEqual({ screen: 'Roj', params: { userId: 'u2' } });
    expect(resolveDeepLink({ kind: 'reacted', where: 'day', rojId: 'r1', ...by })).toEqual({ screen: 'Roj' });
    for (const kind of ['friend_post', 'commented', 'answered', 'reacted', 'joint_posted']) {
      expect(resolveDeepLink({ kind, postId: 'p1', postType: 'library', ...by })).toEqual({ screen: 'LibraryPost', params: { postId: 'p1' } });
      expect(resolveDeepLink({ kind, postId: 'i1', postType: 'image', ...by })).toEqual({ screen: 'MemeDetail', params: { postId: 'i1' } });
      expect(resolveDeepLink({ kind, ...by })).toBeNull();
    }
    for (const kind of ['joint_ask', 'joint_joined', 'joint_declined']) expect(resolveDeepLink({ kind, boardId: 'b1' })).toEqual({ screen: 'Joint', params: { boardId: 'b1' } });
    for (const kind of ['joint_ask', 'joint_joined', 'joint_declined', 'joint_posted']) expect(noticeKind({ category: 'friends', data: { kind } })).toEqual({ icon: 'people', reward: false });
    expect(noticeActor({ data: { kind: 'commented', ...by } })).toEqual({ name: 'Berîvan', photoUrl: null });
    expect(noticeKind({ category: 'posts', data: { kind: 'reacted' } })).toEqual({ icon: 'heart', reward: false });
  });

  it('opens what a mention is in: the post, also for a comment under it, or the profile it stands on', () => {
    const by = { kind: 'mention', fromUserId: 'u2', fromName: 'Berîvan' };
    expect(resolveDeepLink({ ...by, where: 'post', postId: 'p1', postType: 'library' })).toEqual({ screen: 'LibraryPost', params: { postId: 'p1' } });
    expect(resolveDeepLink({ ...by, where: 'comment', postId: 'i1', postType: 'image', commentId: 'c1' })).toEqual({ screen: 'MemeDetail', params: { postId: 'i1' } });
    expect(resolveDeepLink({ ...by, where: 'bio' })).toEqual({ screen: 'Profile', params: { userId: 'u2' } });
    expect(resolveDeepLink({ kind: 'mention', where: 'post' })).toBeNull();
    expect(noticeKind({ category: 'friends', data: { ...by, where: 'bio' } })).toEqual({ icon: 'at', reward: false });
  });

  it('opens the username page for the team’s free change', () => {
    const data = { kind: 'username_ticket' };
    expect(resolveDeepLink(data)).toEqual({ screen: 'ChangeUsername' });
    expect(noticeKind({ category: 'events', data })).toEqual({ icon: 'ticket', reward: false });
  });

  it('opens the profile to edit after a correction by the team, and another password for a move nobody asked for', () => {
    expect(resolveDeepLink({ kind: 'details_corrected' })).toEqual({ screen: 'EditProfile' });
    expect(noticeKind({ category: 'events', data: { kind: 'details_corrected' } })).toEqual({ icon: 'person', reward: false });
    expect(resolveDeepLink({ kind: 'email_moving' })).toEqual({ screen: 'ChangePassword' });
    expect(noticeKind({ category: 'events', data: { kind: 'email_moving' } })).toEqual({ icon: 'mail', reward: false });
  });

  it('opens Hevalo+ for a free week ending, a plan renewing or a monthly plan’s yearly note, drawn with the crown', () => {
    for (const kind of ['plus_trial_ends', 'plus_renews', 'plus_anniversary']) {
      const data = { kind, at: '2026-12-20T10:00:00.000Z', plan: 'yearly', platform: 'ios' };
      expect(resolveDeepLink(data)).toEqual({ screen: 'Plus' });
      expect(noticeKind({ category: 'events', data })).toEqual({ icon: 'crown', reward: false });
    }
  });

  it('opens Hevalo+ from a first week-long streak’s note, which wears the streak’s flame', () => {
    const data = { kind: 'plus_week' };
    expect(resolveDeepLink(data)).toEqual({ screen: 'Plus', params: { from: 'week' } });
    expect(noticeKind({ category: 'streak', data })).toEqual({ icon: 'flame', reward: false });
  });

  it('opens the league on Rankings for safe, a promotion and a Pêla week', () => {
    for (const kind of ['league_safe', 'league_promotion', 'league_trophy']) {
      expect(resolveDeepLink({ kind, weekKey: '2026-10-05', tier: 'cem' })).toEqual({ screen: 'Rankings' });
    }
  });
});

describe('the notification list, cut into stretches of time', () => {
  // A Tuesday afternoon, local time.
  const now = new Date(2026, 9, 20, 15, 0).getTime();
  const at = (days: number, hours = 0) => new Date(now - days * 86_400_000 - hours * 3_600_000).toISOString();

  it('puts this morning under Today, last night under This week, and last month under Earlier', () => {
    expect(noticeGroup(at(0, 6), now)).toBe('today');
    // The evening before is yesterday by the calendar, even though it is under 24 hours ago.
    expect(noticeGroup(new Date(2026, 9, 19, 22, 0).toISOString(), now)).toBe('week');
    expect(noticeGroup(at(6), now)).toBe('week');
    expect(noticeGroup(at(8), now)).toBe('earlier');
    expect(noticeGroup('not a date', now)).toBe('earlier');
  });

  it('keeps each stretch newest first and leaves out an empty one', () => {
    const items = [{ createdAt: at(10) }, { createdAt: at(0, 1) }, { createdAt: at(0, 3) }, { createdAt: at(12) }];
    const groups = groupNotices(items, now);
    expect(groups.map((g) => g.key)).toEqual(['today', 'earlier']);
    expect(groups[0]!.items).toEqual([{ createdAt: at(0, 1) }, { createdAt: at(0, 3) }]);
    expect(groups[1]!.items).toEqual([{ createdAt: at(10) }, { createdAt: at(12) }]);
  });
});

describe('when a notification came, in the reader\'s words', () => {
  const now = Date.parse('2026-10-20T15:00:00.000Z');
  const say = (locale: 'en' | 'ku') => (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS[locale][key], vars);

  it('counts minutes, hours and days, and gives a date past a week', () => {
    expect(noticeTime('2026-10-20T14:59:40.000Z', say('en'), 'en', now)).toBe('just now');
    expect(noticeTime('2026-10-20T14:48:00.000Z', say('en'), 'en', now)).toBe('12m ago');
    expect(noticeTime('2026-10-20T12:00:00.000Z', say('en'), 'en', now)).toBe('3h ago');
    expect(noticeTime('2026-10-17T15:00:00.000Z', say('en'), 'en', now)).toBe('3d ago');
    expect(noticeTime('2026-10-01T15:00:00.000Z', say('en'), 'en', now)).toBe('Oct 1');
  });

  it('says it in Kurmancî for a Kurmancî reader, not in English letters', () => {
    expect(noticeTime('2026-10-20T14:48:00.000Z', say('ku'), 'ku', now)).toBe(interpolate(TRANSLATIONS.ku['time.minutesAgo'], { count: 12 }));
  });
});

describe('when a notification came, after its words on the same line', () => {
  // A Tuesday afternoon, local time.
  const now = new Date(2026, 9, 20, 15, 0).getTime();
  const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
  const say = (locale: 'en' | 'de') => (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS[locale][key], vars);

  it('says just now, minutes and hours today, days this week, and the date earlier, as the website does', () => {
    expect(noticeWhen(ago(0), 'today', say('en'), 'en', now)).toBe('just now');
    expect(noticeWhen(ago(6), 'today', say('en'), 'en', now)).toBe('6m');
    expect(noticeWhen(ago(20 * 60), 'today', say('en'), 'en', now)).toBe('20h');
    expect(noticeWhen(ago(3 * 24 * 60), 'week', say('en'), 'en', now)).toBe('3d ago');
    expect(noticeWhen(new Date(2026, 9, 1, 12, 0).toISOString(), 'earlier', say('en'), 'en', now)).toBe('Oct 1');
  });

  it('says it in the reader’s language, and something calm for a date it cannot read', () => {
    expect(noticeWhen(ago(6), 'today', say('de'), 'de', now)).toBe('6 Min.');
    expect(noticeWhen('not a date', 'earlier', say('en'), 'en', now)).toBe('a while ago');
  });
});

describe('what a notification is, and who it is from', () => {
  it('names who sent a gift or a letter when they are a friend, and nobody when they are not', () => {
    const friends = [{ userId: 'u-berfin', username: 'berfin', displayName: 'Berfin', avatarUrl: '/b.png' }];
    expect(noticeActor({ data: { kind: 'gift', fromUserId: 'u-berfin' } }, [], friends)).toEqual({ name: 'Berfin', photoUrl: '/b.png' });
    expect(noticeActor({ data: { kind: 'letter', fromUserId: 'u-berfin' } }, [], [{ userId: 'u-berfin', username: 'berfin' }])).toEqual({ name: 'berfin', photoUrl: null });
    expect(noticeActor({ data: { kind: 'gift', fromUserId: 'u-stranger' } }, [], friends)).toBeNull();
    expect(noticeActor({ data: { kind: 'badge' } }, [], friends)).toBeNull();
  });

  it('wears the face of whoever did it, whatever it was', () => {
    const friends = [{ userId: 'u-berfin', username: 'berfin', displayName: 'Berfin', avatarUrl: '/b.png' }];
    for (const kind of ['joint_ask', 'joint_joined', 'joint_declined', 'follow_request', 'followed', 'together_ask', 'dm', 'group_message']) {
      expect(noticeActor({ data: { kind, fromUserId: 'u-berfin', fromName: 'Berfin' } }, [], friends), kind).toEqual({ name: 'Berfin', photoUrl: '/b.png' });
    }
  });

  it('draws each kind the server sends with its own glyph, a reward in gold', () => {
    // An invite is a ticket.
    expect(noticeKind({ category: 'games', data: { kind: 'play_invite' } })).toEqual({ icon: 'ticket', reward: false });
    expect(noticeKind({ category: 'games', data: { kind: 'play_invite', game: 'rhyme-match' } })).toEqual({ icon: 'ticket', reward: false });
    expect(noticeKind({ category: 'games', data: { kind: 'play_invite', game: 'chess' } })).toEqual({ icon: 'ticket', reward: false });
    expect(noticeKind({ category: 'friends', data: { kind: 'gift' } })).toEqual({ icon: 'gift', reward: true });
    expect(noticeKind({ category: 'progress', data: { kind: 'badge' } })).toEqual({ icon: 'medal', reward: true });
    expect(noticeKind({ category: 'moderation', data: { kind: 'caring_message' } })).toEqual({ icon: 'lifebuoy', reward: false });
    expect(noticeKind({ category: 'friends', data: { screen: 'Chat' } }).icon).toBe('chat');
    // A kind the app has not met yet still gets its category's picture.
    expect(noticeKind({ category: 'streak', data: { kind: 'something_new' } })).toEqual({ icon: 'flame', reward: true });
    expect(noticeKind({ category: 'unheard_of', data: {} }).icon).toBe('bell');
  });

  it('names the host of an invite only while it can still be answered', () => {
    const invite = { id: 'i1', from: { name: 'Azad', avatarUrl: '/a.png' } } as IncomingInvite;
    const item = { data: { kind: 'play_invite', inviteId: 'i1' } };
    expect(noticeActor(item, [invite])).toEqual({ name: 'Azad', photoUrl: '/a.png' });
    expect(noticeActor(item, [])).toBeNull();
  });

  it('names the sender of a message, and nobody for a notice from Hevalo', () => {
    expect(noticeActor({ data: { screen: 'Chat', userId: 'u3', username: 'rojhat' } })).toEqual({ name: 'rojhat', photoUrl: null });
    expect(noticeActor({ data: { kind: 'badge' } })).toBeNull();
  });

  it('cuts a line round the name, so the name alone can be bold', () => {
    expect(splitName('Azad invited you to Peyvok', 'Azad')).toEqual({ before: '', name: 'Azad', after: ' invited you to Peyvok' });
    expect(splitName('بانگهێشتی کردیت Azad', 'Azad')).toEqual({ before: 'بانگهێشتی کردیت ', name: 'Azad', after: '' });
    expect(splitName('A new badge', 'Azad')).toEqual({ before: 'A new badge', name: '', after: '' });
    expect(splitName('A new badge', null)).toEqual({ before: 'A new badge', name: '', after: '' });
  });
});

describe('a notification row and its skeleton', () => {
  /*
   * The skeleton promises the row's height (a picture with its padding), which holds only while the two text lines are
   * exactly as tall as the picture.
   */
  it('has text as tall as its picture, so the grey rows are the real rows\' height', () => {
    expect(NOTICE.titleLine + NOTICE.lineGap + NOTICE.bodyLine).toBe(NOTICE.avatar);
    // The picture at the row's end is the face's size, so neither makes the row taller.
    expect(NOTICE.picture).toBe(NOTICE.avatar);
    expect(NOTICE_ROW_HEIGHT).toBe(NOTICE.avatar + 2 * NOTICE.padV);
    // On the 4/8 rhythm, with a heading a fingertip tall.
    expect(NOTICE_ROW_HEIGHT % 4).toBe(0);
    expect(NOTICE.heading).toBeGreaterThanOrEqual(44);
  });
});
