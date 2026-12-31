/** Pure notification-inbox helpers, with no React Native. */
import { dateText, DAY_MS, isPlayGame, letterNoticeOf, type IncomingInvite, type PlayGame, type PlusFrom } from '@kurda/shared';
import type { Translate } from '../api/errors';
import type { IconName } from '../theme/Icon';
import { socialDeepLink, str, type SocialDeepLink } from '../reports/deepLinks';
import { pictureReviewLink, pictureReviewOf, type PictureReviewLink } from '../pictures/review';

export interface InboxItem {
  id: string;
  category: string;
  title: string;
  body: string;
  data: Record<string, unknown>;
  createdAt: string;
  readAt: string | null;
}

/** Deep-link targets the inbox knows how to open. */
export type DeepLink =
  | { screen: 'EventQuests' }
  | { screen: 'Notifications' }
  | { screen: 'Profile'; params: { userId: string } }
  /** Who asked to follow the reader's private account. */
  | { screen: 'FollowRequests' }
  | { screen: 'Chat'; params: { userId: string; username: string } }
  /** An invite to play: accepted on the way, into the game's lobby. */
  | { screen: 'PlayInvite'; params: { inviteId: string; game: PlayGame; lobbyId: string } }
  /** A badge earned (one, or the day's bundle): the badges page. */
  | { screen: 'Badges' }
  /** Safe this week, moved up a league, a Pêla week: the league on Rankings. */
  | { screen: 'Rankings' }
  /** A friend's day, or your own when none is named. */
  | { screen: 'Roj'; params?: { userId: string } }
  /** A friend watered your garden or left a kind word: your garden, where the visit is listed. */
  | { screen: 'Garden' }
  /** An ask to join a circle, a circle's goal met, or a cheer: learning together, where each is answered or collected. */
  | { screen: 'Together' }
  /**
   * A free week about to end or a year about to renew: Hevalo+, where a member sees their plan and manages it. The note
   * after a first week-long streak opens it from that moment (`from`), so it leads with what members get for a streak.
   */
  | { screen: 'Plus'; params?: { from: PlusFrom } }
  /** The team gave them a free username change: the page where it is used. */
  | { screen: 'ChangeUsername' }
  /** The team corrected their name or username, or is moving the account to another address, which a new password stops. */
  | { screen: 'EditProfile' | 'ChangePassword' }
  | { screen: 'Joint'; params: { boardId: string } }
  /** Someone asked to come back to a group you run: the requests themselves, waiting on an answer. */
  | { screen: 'GroupRequests'; params: { groupId: string } }
  /**
   * A bird came to your window, or yours came home with an answer: the window, naming the correspondence (`bird`) so
   * its bird lands there before the letter is read; the window opens the correspondence itself when there is nothing to
   * land. Without a correspondence, just the window.
   */
  | { screen: 'Letters'; params?: { bird: string } }
  /** A parent and a teen connected, parted, or the teen's limits changed: Parental controls, or the teen's own page. */
  | { screen: 'SettingsPage'; params: { page: 'parental' } | { page: 'parentalTeen'; teenId: string } }
  /** A person's decision on a picture: the post, group or correspondence it belongs to, or your own profile. */
  | PictureReviewLink
  // Gifts, report outcomes and decisions on your account (reports/deepLinks.ts).
  | SocialDeepLink;

/**
 * What a group tells someone about their place in it: removed, banned, someone asking to come back (to its owner and
 * admins), and the answer to asking. A group is private, so a notice opens it only for a member or someone banned; the
 * removed, or the let back but not re-added, would only see "no such group", so those two open nothing.
 */
const GROUP_NOTICES = ['group_removed', 'group_banned', 'group_request', 'group_request_approved', 'group_request_declined'] as const;

export function isGroupNotice(data: Record<string, unknown>): boolean {
  return (GROUP_NOTICES as readonly unknown[]).includes(data.kind);
}

/**
 * What parental controls tell a parent or a teen: connected, ended, changed, another parent added, a new time zone, a
 * teen asking to stop or staying after all, and a birth month corrected.
 */
const PARENTAL_NOTICES = [
  'parental_connected',
  'parental_ended',
  'parental_changed',
  'parental_parent_added',
  'parental_zone',
  'parental_leave',
  'parental_birth',
] as const;

export function isParentalNotice(data: Record<string, unknown>): boolean {
  return (PARENTAL_NOTICES as readonly unknown[]).includes(data.kind);
}

/** What learning together tells someone: asked into a circle, a circle's work finished, and a friend's cheer. */
const TOGETHER_NOTICES = ['together_ask', 'together_built', 'together_reached', 'together_cheer'] as const;

export function isTogetherNotice(data: Record<string, unknown>): boolean {
  return (TOGETHER_NOTICES as readonly unknown[]).includes(data.kind);
}

/** News about a post: a friend's new one, a comment or an answer under one, a reaction, or one made together that is out. */
const POST_NOTICES = ['friend_post', 'commented', 'answered', 'reacted', 'joint_posted'] as const;

function isPostNotice(data: Record<string, unknown>): boolean {
  return (POST_NOTICES as readonly unknown[]).includes(data.kind);
}

/** The reminders before Hevalo+ charges: a free week ending, a plan renewing, and a monthly plan's yearly note. */
const PLUS_REMINDERS = ['plus_trial_ends', 'plus_renews', 'plus_anniversary'] as const;

export function isPlusReminder(data: Record<string, unknown>): boolean {
  return (PLUS_REMINDERS as readonly unknown[]).includes(data.kind);
}

/**
 * A notification's `data` as a navigation target, or null when there is no valid one; the caller then just marks it
 * read rather than opening a dead screen.
 */
export function resolveDeepLink(data: Record<string, unknown>): DeepLink | null {
  // Gifts, report outcomes and decisions on your account first (reports/deepLinks.ts).
  const social = socialDeepLink(data);
  if (social) return social;
  // A person's decision on a picture: what it belongs to, once it is shown (pictures/review.ts).
  const picture = pictureReviewOf(data);
  if (picture) return pictureReviewLink(picture);
  /*
   * The server writes a `kind` with the ids it needs rather than a screen name, so the app decides where each thing
   * lives.
   */
  if (data.kind === 'play_invite') {
    const inviteId = str(data.inviteId);
    const lobbyId = str(data.lobbyId);
    return inviteId && lobbyId && isPlayGame(data.game) ? { screen: 'PlayInvite', params: { inviteId, game: data.game, lobbyId } } : null;
  }
  // A group, about one's place in it: the requests waiting on an answer, or the group itself while it is still shown to
  // them.
  if (isGroupNotice(data)) {
    const groupId = str(data.groupId);
    if (!groupId) return null;
    if (data.kind === 'group_request') return { screen: 'GroupRequests', params: { groupId } };
    const letBackOnly = data.kind === 'group_request_approved' && (data.rejoined === false || data.rejoined === 'false');
    if (data.kind === 'group_removed' || letBackOnly) return null;
    return { screen: 'GroupThread', params: { groupId, name: str(data.groupName) ?? '' } };
  }
  // A message opens its conversation: a group's chat, or the chat with the person who wrote it.
  if (data.kind === 'group_message') {
    const groupId = str(data.groupId);
    return groupId ? { screen: 'GroupThread', params: { groupId, name: str(data.groupName) ?? '' } } : null;
  }
  if (data.kind === 'dm') {
    const userId = str(data.fromUserId);
    return userId ? { screen: 'Chat', params: { userId, username: str(data.username) ?? '' } } : null;
  }
  // A letter goes to the window with its bird named, rather than straight into the correspondence, so the bird still
  // lands; an invalid id is never followed.
  const letter = letterNoticeOf(data);
  if (letter) return letter.threadId ? { screen: 'Letters', params: { bird: letter.threadId } } : { screen: 'Letters' };
  // Parental controls: news to a parent about a teen opens that teen's page; the teen's own news, and an ending, open
  // the parental page as it stands now.
  if (isParentalNotice(data)) {
    const toParent = data.kind === 'parental_changed' || data.kind === 'parental_birth' ? data.to === 'parent' : data.kind !== 'parental_ended';
    const teenId = toParent ? str(data.teenId) : null;
    return { screen: 'SettingsPage', params: teenId ? { page: 'parentalTeen', teenId } : { page: 'parental' } };
  }
  // Progress: badges and the weekly league.
  if (data.kind === 'badge') return { screen: 'Badges' };
  if (data.kind === 'league_safe' || data.kind === 'league_promotion' || data.kind === 'league_trophy') return { screen: 'Rankings' };
  if (data.kind === 'garden_visit') return { screen: 'Garden' };
  if (isTogetherNotice(data)) return { screen: 'Together' };
  // Somebody who asked to follow you: where you let them in. Who follows you, a friend made, or who let you in: their profile, where one follows back.
  if (data.kind === 'follow_request') return { screen: 'FollowRequests' };
  if (data.kind === 'followed' || data.kind === 'friends_now' || data.kind === 'let_in') {
    const userId = str(data.fromUserId);
    return userId ? { screen: 'Profile', params: { userId } } : null;
  }
  // A friend's day opens as it does from their face; a reaction on your own day opens yours.
  if (data.kind === 'friend_day') {
    const userId = str(data.fromUserId);
    return userId ? { screen: 'Roj', params: { userId } } : null;
  }
  if (data.kind === 'reacted' && data.where === 'day') return { screen: 'Roj' };
  // What is about a post opens the post, a comment under it included.
  if (isPostNotice(data)) {
    const postId = str(data.postId);
    if (!postId) return null;
    return data.postType === 'image' ? { screen: 'MemeDetail', params: { postId } } : { screen: 'LibraryPost', params: { postId } };
  }
  // Being asked to make a post together opens it, where one says yes or no; so does a friend's answer to being asked.
  if (data.kind === 'joint_ask' || data.kind === 'joint_joined' || data.kind === 'joint_declined') {
    const boardId = str(data.boardId);
    return boardId ? { screen: 'Joint', params: { boardId } } : null;
  }
  // A mention opens what it is in: the post, also for a comment under it, or the profile it stands on.
  if (data.kind === 'mention') {
    const postId = str(data.postId);
    if (postId) return data.postType === 'image' ? { screen: 'MemeDetail', params: { postId } } : { screen: 'LibraryPost', params: { postId } };
    const userId = data.where === 'bio' ? str(data.fromUserId) : null;
    return userId ? { screen: 'Profile', params: { userId } } : null;
  }
  if (data.kind === 'username_ticket') return { screen: 'ChangeUsername' };
  if (data.kind === 'details_corrected') return { screen: 'EditProfile' };
  // Another password stops a move the person never asked for.
  if (data.kind === 'email_moving') return { screen: 'ChangePassword' };
  if (isPlusReminder(data)) return { screen: 'Plus' };
  if (data.kind === 'plus_week') return { screen: 'Plus', params: { from: 'week' } };
  switch (data.screen) {
    case 'EventQuests':
      return { screen: 'EventQuests' };
    case 'Profile': {
      const userId = str(data.userId);
      return userId ? { screen: 'Profile', params: { userId } } : null;
    }
    case 'Chat': {
      const userId = str(data.userId);
      const username = str(data.username);
      return userId && username ? { screen: 'Chat', params: { userId, username } } : null;
    }
    default:
      return null;
  }
}

/** The three stretches of time the list is cut into. */
export type NoticeGroup = 'today' | 'week' | 'earlier';

/**
 * Which stretch a notification falls in: today by the reader's calendar (not the last 24 hours, which would put last
 * night under "Today"), this week for the six days before, and earlier for the rest.
 */
export function noticeGroup(iso: string, now: number = Date.now()): NoticeGroup {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return 'earlier';
  if (new Date(at).toDateString() === new Date(now).toDateString()) return 'today';
  return now - at < 7 * DAY_MS ? 'week' : 'earlier';
}

/**
 * The list in its stretches, newest first within each, skipping empty ones. Sorting again keeps one that arrives out of
 * order from landing under the wrong heading.
 */
export function groupNotices<T extends Pick<InboxItem, 'createdAt'>>(items: readonly T[], now: number = Date.now()): Array<{ key: NoticeGroup; items: T[] }> {
  const order: NoticeGroup[] = ['today', 'week', 'earlier'];
  const sorted = [...items].sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
  return order
    .map((key) => ({ key, items: sorted.filter((i) => noticeGroup(i.createdAt, now) === key) }))
    .filter((g) => g.items.length > 0);
}

/** When, quietly and in the reader's words: "just now", "5m ago", "3h ago", "2d ago", and the date past a week. */
export function noticeTime(iso: string, t: Translate, locale: string, now: number = Date.now()): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return '';
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return t('time.justNow');
  if (minutes < 60) return t('time.minutesAgo', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('time.hoursAgo', { count: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return t('time.daysAgo', { count: days });
  return dateText(at, locale, { day: 'numeric', month: 'short' });
}

/**
 * When a notification came, short enough to sit after its words, as the website says it: "just now", "6m", "20h" today,
 * days this week, and the date earlier. The stretch is the list's heading, so time and heading never disagree.
 */
export function noticeWhen(iso: string, group: NoticeGroup, t: Translate, locale: string, now: number = Date.now()): string {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return t('time.aWhileAgo');
  if (group === 'earlier') {
    return dateText(at, locale, { day: 'numeric', month: 'short' });
  }
  const minutes = Math.max(0, Math.floor((now - at) / 60_000));
  if (minutes < 1) return t('time.justNow');
  if (minutes < 60) return t('time.minutes', { count: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t('time.hours', { count: hours });
  return t('time.daysAgo', { count: Math.floor(hours / 24) });
}

/**
 * What kind of thing a notification is, as its small picture says: the glyph, and whether it is a reward (in the sun's
 * gold) or not (in the text colour). Read from `data.kind`, then the linked screen, then the category, so an unknown
 * kind still gets its category's picture. An invite is a ticket, as everywhere else (play/Ticket.tsx).
 */
export interface NoticeKind {
  icon: IconName;
  reward: boolean;
}

export function noticeKind(item: Pick<InboxItem, 'category' | 'data'>): NoticeKind {
  switch (item.data.kind) {
    case 'play_invite':
      return { icon: 'ticket', reward: false };
    case 'gift':
    case 'post_gift':
      return { icon: 'gift', reward: true };
    case 'letter':
      return { icon: 'mail', reward: false };
    case 'badge':
      return { icon: 'medal', reward: true };
    case 'league_safe':
      return { icon: 'shield-fill', reward: true };
    case 'league_promotion':
      return { icon: 'move-up', reward: true };
    case 'league_trophy':
      return { icon: 'trophy', reward: true };
    case 'garden_visit':
      return { icon: 'heart', reward: false };
    case 'username_ticket':
      return { icon: 'ticket', reward: false };
    case 'details_corrected':
      return { icon: 'person', reward: false };
    case 'email_moving':
      return { icon: 'mail', reward: false };
    case 'plus_trial_ends':
    case 'plus_renews':
    case 'plus_anniversary':
      return { icon: 'crown', reward: false };
    // The note after a first week-long streak is about the learner's streak, not a reward.
    case 'plus_week':
      return { icon: 'flame', reward: false };
    // Learning together is about friends and family, even when gems wait at the end of it.
    case 'together_ask':
    case 'together_built':
    case 'together_reached':
    case 'together_cheer':
    case 'joint_ask':
    case 'joint_joined':
    case 'joint_declined':
    case 'joint_posted':
      return { icon: 'people', reward: false };
    case 'mention':
      return { icon: 'at', reward: false };
    case 'commented':
    case 'answered':
      return { icon: 'chat', reward: false };
    case 'reacted':
      return { icon: 'heart', reward: false };
    case 'let_in':
      return { icon: 'user-plus', reward: false };
    case 'report_outcome':
      return { icon: 'flag', reward: false };
    case 'sanction':
    case 'sanction_lifted':
    case 'appeal_decided':
      return { icon: 'shield', reward: false };
    case 'caring_message':
      return { icon: 'lifebuoy', reward: false };
    case 'picture_review':
      return { icon: 'image', reward: false };
    case 'group_removed':
      return { icon: 'sign-out', reward: false };
    case 'group_banned':
      return { icon: 'block', reward: false };
    case 'group_request':
      return { icon: 'user-plus', reward: false };
    case 'group_request_approved':
      return { icon: 'people', reward: false };
    case 'group_request_declined':
      return { icon: 'clock', reward: false };
  }
  // Everything parental controls tell a parent or a teen wears the parental glyph.
  if (isParentalNotice(item.data)) return { icon: 'parental', reward: false };
  switch (item.data.screen) {
    case 'Chat':
      return { icon: 'chat', reward: false };
    case 'Profile':
      return { icon: 'person', reward: false };
    case 'EventQuests':
      return { icon: 'target', reward: true };
  }
  switch (item.category) {
    case 'streak':
      return { icon: 'flame', reward: true };
    case 'friends':
      return { icon: 'people', reward: false };
    case 'games':
      return { icon: 'game', reward: false };
    case 'events':
      return { icon: 'calendar', reward: true };
    case 'progress':
      return { icon: 'trophy', reward: true };
    case 'moderation':
      return { icon: 'shield', reward: false };
    default:
      return { icon: 'bell', reward: false };
  }
}

/** Somebody a notification is about: whose picture it wears, and whose name is set in bold. */
export interface NoticeActor {
  name: string;
  photoUrl: string | null;
}

/** A friend as the social panel's answer lists them (`GET /me/social`): enough to put a face and a name to a gift or a letter. */
export interface NoticeFriend {
  userId: string;
  username: string;
  displayName?: string | null;
  avatarUrl?: string | null;
}

/**
 * Who a notification is from, where the app can know it. An invite names its host while it can still be answered (from
 * `GET /play/invites`). Whatever somebody else did names them by id, almost always a friend, so their picture is looked
 * up among those. Everything else is Hevalo's own news and wears his mark.
 */
export function noticeActor(item: Pick<InboxItem, 'data'>, invites: readonly IncomingInvite[] = [], friends: readonly NoticeFriend[] = []): NoticeActor | null {
  const { data } = item;
  if (data.kind === 'play_invite') {
    const invite = invites.find((i) => i.id === data.inviteId);
    return invite ? { name: invite.from.name, photoUrl: invite.from.avatarUrl } : null;
  }
  if (typeof data.fromUserId === 'string') {
    const who = friends.find((f) => f.userId === data.fromUserId);
    if (who) return { name: who.displayName || who.username, photoUrl: who.avatarUrl ?? null };
    // All but a letter name their sender in their data, as the server lets the recipient see them.
    return data.kind !== 'letter' && typeof data.fromName === 'string' && data.fromName ? { name: data.fromName, photoUrl: null } : null;
  }
  if (data.screen === 'Chat' && typeof data.username === 'string' && data.username && typeof data.userId === 'string') {
    return { name: data.username, photoUrl: null };
  }
  return null;
}

/**
 * A line with one name in it, split so the name can be bold: the text before, the name, the text after. The whole line
 * is `before` when the name is not in it (a translation that declines the name).
 */
export function splitName(text: string, name: string | null | undefined): { before: string; name: string; after: string } {
  const at = name ? text.indexOf(name) : -1;
  if (!name || at < 0) return { before: text, name: '', after: '' };
  return { before: text.slice(0, at), name, after: text.slice(at + name.length) };
}
