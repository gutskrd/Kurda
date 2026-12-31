import type { ApiClient } from '../api/client';
import type { Translate } from '../api/errors';
import type { Locale, TranslationKey } from '../i18n/translations';
import { birthMonthLabel } from '../auth/birthMonth';
import { formatDate } from '../parental/format';
import type { RootNavigation } from '../navigation/rootStack';
import { acceptInvite } from '../play/api';
import { GAME_NAME_KEY } from '../play/labels';
import { lobbyRoute } from '../play/routes';
import { badgeDef, dateText, isPlayGame, letterNoticeOf, ROJ_NOW } from '@kurda/shared';
import { badgeName, isKnownBadge } from '../badges/format';
import { knownTier, leagueName } from '../leagues/format';
import { formatDay } from '../reports/sendErrors';
import { isGroupNotice, isParentalNotice, isPlusReminder, type DeepLink, type InboxItem } from './inbox';
import { pictureReviewOf, pictureReviewText } from '../pictures/review';
import { isHoldNotice } from '../reports/hold';
import { noticeGiftCount } from '../gifts/quantity';

/**
 * Where a tapped notification goes, for both the inbox and the notification centre. An invite is accepted on the way
 * and lands in the game's lobby; one that can no longer be accepted still opens the game, which says why. A gift opens
 * its chat with the gift to unwrap (reports/deepLinks.ts). A caring message has no screen: the caller shows it where
 * tapped.
 */
export async function followDeepLink(link: DeepLink, navigation: RootNavigation, client: ApiClient): Promise<void> {
  switch (link.screen) {
    case 'Chat':
      navigation.navigate('Chat', link.params);
      return;
    case 'Profile':
      navigation.navigate('UserProfile', { userId: link.params.userId });
      return;
    case 'EventQuests':
      navigation.navigate('EventQuests');
      return;
    case 'Notifications':
      navigation.navigate('Notifications');
      return;
    case 'Badges':
      navigation.navigate('Badges');
      return;
    case 'Rankings':
      navigation.navigate('Rankings', { span: 'week' });
      return;
    case 'PlayInvite': {
      const res = await acceptInvite(client, link.params.inviteId);
      const route = res.ok ? lobbyRoute(res.data.game, res.data.lobbyId) : lobbyRoute(link.params.game, link.params.lobbyId);
      navigation.navigate(route.name, route.params as never);
      return;
    }
    default: {
      // A screen another part of the app adds to DeepLink (a group thread, My reports, Account standing) opens by its
      // own name and params.
      const other = link as { screen: string; params?: object };
      (navigation.navigate as (screen: string, params?: object) => void)(other.screen, other.params);
    }
  }
}

/**
 * A notification's title and body. The server stores finished English text; for an invite, gift, progress or group news
 * the app writes its own line from the kind, in the reader's language. English readers keep the server's line, which
 * can name the friend where the data cannot.
 */
export function notificationText(item: Pick<InboxItem, 'title' | 'body' | 'data'>, t: Translate, locale: string): { title: string; body: string } {
  // A person's decision on a picture is the app's own words in every language, the same as the screens that said it
  // was being checked.
  const picture = pictureReviewOf(item.data);
  if (picture) return pictureReviewText(picture, t);
  // A hold is a check rather than a penalty, and is said as one.
  if (isHoldNotice(item)) return { title: t('hold.heading'), body: t('hold.statement') };
  if (locale === 'en') return { title: item.title, body: item.body };
  if (item.data.kind === 'play_invite' && isPlayGame(item.data.game)) {
    return { title: t('play.notification.inviteTitle'), body: t('play.notification.inviteBody', { game: t(GAME_NAME_KEY[item.data.game]) }) };
  }
  if (item.data.kind === 'gift') return { title: t('play.notification.giftTitle'), body: t('play.notification.giftBody') };
  if (item.data.kind === 'post_gift') {
    const name = typeof item.data.fromName === 'string' && item.data.fromName ? item.data.fromName : null;
    // Several gifts say how many, never what they are; a giver the reader may not see is left unnamed.
    const count = noticeGiftCount(item.data, locale as Locale);
    const title = name
      ? count
        ? t('post.gifts.noticeMany', { name, count })
        : t('post.gifts.notice', { name })
      : count
        ? t('post.gifts.noticeSomeoneMany', { count })
        : t('post.gifts.noticeSomeone');
    return { title, body: '' };
  }
  // Your own bird home with an answer is said as that, so the tap promises what the window then shows.
  const letter = letterNoticeOf(item.data);
  if (letter) {
    return letter.how === 'home'
      ? { title: t('letters.notify.homeTitle'), body: t('letters.notify.homeBody') }
      : { title: t('letters.notify.title'), body: t('letters.notify.body') };
  }
  const fromFriends = gardenText(item.data, t) ?? togetherText(item.data, t) ?? mentionText(item.data, t) ?? postText(item.data, t);
  const progress =
    progressText(item.data, t) ?? fromFriends ?? groupText(item.data, t, locale) ?? parentalText(item.data, t, locale as Locale) ?? plusText(item.data, t, locale);
  if (progress) return progress;
  if (item.data.kind === 'details_corrected') return { title: t('notifications.detailsCorrected.title'), body: t('notifications.detailsCorrected.body') };
  if (item.data.kind === 'email_moving') return { title: t('notifications.emailMoving.title'), body: t('notifications.emailMoving.body') };
  if (item.data.kind === 'username_ticket') return { title: t('notifications.usernameTicket.title'), body: t('notifications.usernameTicket.body') };
  return { title: item.title, body: item.body };
}

/**
 * Parental news in the reader's language, from the names in `data`. A change says who made it, worded for whoever it
 * went to (`to`); an ending says how, never why an account went. Without the names it needs, the server's line stays.
 */
function parentalText(data: Record<string, unknown>, t: Translate, locale: Locale): { title: string; body: string } | null {
  if (!isParentalNotice(data)) return null;
  const said = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : null);
  const teen = said(data.teenName) ?? said(data.teenUsername);
  const parent = said(data.parentName) ?? said(data.parentUsername);
  const line = (title: TranslationKey, body: TranslationKey | null, vars: Record<string, string>) => (body ? { title: t(title), body: t(body, vars) } : null);
  switch (data.kind) {
    case 'parental_connected':
      return teen ? line('parental.notice.connectedTitle', 'parental.notice.connected', { teen }) : null;
    case 'parental_ended': {
      // To the teen whose own request ran its days: the parent it was about, by name.
      if (data.by === 'teen' && !teen && parent) return { title: t('parental.notice.endedLeft', { name: parent }), body: '' };
      const body: TranslationKey | null =
        data.by === 'teen' && teen
          ? 'parental.notice.endedByTeen'
          : data.by === 'age' && teen
            ? 'parental.notice.endedAge'
            : data.by === 'account' && parent
              ? 'parental.notice.endedAccount'
              : parent
                ? 'parental.notice.endedByParent'
                : null;
      return line('parental.notice.endedTitle', body, { teen: teen ?? '', parent: parent ?? '' });
    }
    case 'parental_changed':
      if (!parent) return null;
      return data.to === 'parent' && teen
        ? line('parental.notice.changedTitle', 'parental.notice.changedParent', { parent, teen })
        : line('parental.notice.changedTitle', 'parental.notice.changedTeen', { parent });
    case 'parental_parent_added':
      return teen && parent ? line('parental.notice.addedTitle', 'parental.notice.added', { parent, teen }) : null;
    case 'parental_leave': {
      if (!teen) return null;
      if (data.state === 'kept') return { title: t('parental.notice.kept', { name: teen }), body: '' };
      const ends = said(data.endsAt);
      return ends ? { title: t('parental.notice.leave', { name: teen }), body: t('parental.notice.leave.body', { date: formatDate(ends, locale) }) } : null;
    }
    case 'parental_birth': {
      const year = Number(data.birthYear);
      const month = Number(data.birthMonth);
      if (!parent || !Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) return null;
      const when = birthMonthLabel(t, locale, year, month);
      // Another parent reads it about the teen, the teen about themselves.
      return data.to === 'parent' && teen
        ? { title: t('parental.notice.birthFor', { parent, teen, month: when }), body: '' }
        : { title: t('parental.notice.birth', { name: parent, month: when }), body: t('parental.notice.birth.body') };
    }
    default: {
      // A time zone named as its place ("Europe/Berlin" as "Berlin").
      const zone = said(data.timeZone)?.split('/').pop()?.replace(/_/g, ' ');
      return teen && zone ? line('parental.notice.zoneTitle', 'parental.notice.zone', { teen, zone }) : null;
    }
  }
}

/**
 * A group's news about one's place in it, in the reader's language, from `data`: the group's name, a ban's length and
 * reason, how many ask to come back, whether the person is back in, and when they may ask again. Without the group's
 * name the server's line stays.
 */
function groupText(data: Record<string, unknown>, t: Translate, locale: string): { title: string; body: string } | null {
  const group = typeof data.groupName === 'string' && data.groupName ? data.groupName : null;
  if (!group || !isGroupNotice(data)) return null;
  switch (data.kind) {
    case 'group_removed':
      return { title: t('notifications.group.removedTitle'), body: t('notifications.group.removed', { group }) };
    case 'group_banned': {
      const span = data.duration === '1d' ? 'notifications.group.bannedDay' : data.duration === '7d' ? 'notifications.group.bannedWeek' : data.duration === 'perm' ? 'notifications.group.bannedForGood' : null;
      if (!span) return null;
      // The reason is theirs as typed: ended, so the next sentence does not run on from it.
      const said = typeof data.reason === 'string' ? data.reason.trim() : '';
      const reason = said ? t('groups.standing.reason', { reason: /[.!?…؟]$/.test(said) ? said : `${said}.` }) : null;
      return { title: t('notifications.group.bannedTitle'), body: [t(span, { group }), reason, t('notifications.group.askBack')].filter(Boolean).join(' ') };
    }
    case 'group_request': {
      const count = Number(data.count);
      return {
        title: t('groups.requests.title'),
        body: count > 1 ? t('notifications.group.requestMany', { group, count }) : t('notifications.group.requestOne', { group }),
      };
    }
    case 'group_request_approved': {
      // Let back but not put back in: nobody joins a group by themselves, so an admin has to add them.
      const back = data.rejoined === 'true' || data.rejoined === true;
      return { title: t('notifications.group.approvedTitle'), body: t(back ? 'notifications.group.approvedBack' : 'notifications.group.approvedAdd', { group }) };
    }
    default: {
      const until = typeof data.until === 'string' ? data.until : null;
      return {
        title: t('notifications.group.declinedTitle'),
        body: until ? t('notifications.group.declinedWait', { group, date: formatDay(until, locale) }) : t('notifications.group.declinedClosed', { group }),
      };
    }
  }
}

/** A friend's visit to the reader's garden, naming them; without the name the server's line stays. */
function gardenText(data: Record<string, unknown>, t: Translate): { title: string; body: string } | null {
  if (data.kind !== 'garden_visit') return null;
  const name = typeof data.fromName === 'string' && data.fromName.trim() ? data.fromName.trim() : null;
  if (!name) return null;
  if (data.what === 'watered') return { title: t('notifications.gardenWatered.title'), body: t('notifications.gardenWatered.body', { name }) };
  return data.what === 'word' ? { title: t('notifications.gardenWord.title'), body: t('notifications.gardenWord.body', { name }) } : null;
}

/**
 * A free week about to end, a Hevalo+ year or six months about to renew, or a monthly plan's yearly note, with the day it
 * happens in the reader's own calendar words; and the one note after a first week-long streak.
 */
function plusText(data: Record<string, unknown>, t: Translate, locale: string): { title: string; body: string } | null {
  if (data.kind === 'plus_week') return { title: t('notifications.plusWeek.title'), body: t('notifications.plusWeek.body') };
  if (!isPlusReminder(data)) return null;
  const at = typeof data.at === 'string' ? new Date(data.at) : null;
  if (!at || Number.isNaN(at.getTime())) return null;
  const date = dateText(at, locale, { day: 'numeric', month: 'long', year: 'numeric' });
  if (data.kind === 'plus_trial_ends') return { title: t('notifications.plusTrialEnds.title', { date }), body: t('notifications.plusTrialEnds.body') };
  if (data.kind === 'plus_anniversary') return { title: t('notifications.plusAnniversary.title', { date }), body: t('notifications.plusAnniversary.body') };
  const title = data.plan === 'halfyear' ? t('notifications.plusRenewsHalf.title', { date }) : t('notifications.plusRenews.title', { date });
  return { title, body: t('notifications.plusRenews.body') };
}

/**
 * Learning together's news: an ask to join a circle and a cheer, naming the friend, and a circle's work finished or an
 * earlier goal met, which need no name. Without the friend's name the server's line stays.
 */
function togetherText(data: Record<string, unknown>, t: Translate): { title: string; body: string } | null {
  if (data.kind === 'together_built') return { title: t('notifications.togetherBuilt.title'), body: t('notifications.togetherBuilt.body') };
  if (data.kind === 'together_reached') return { title: t('notifications.togetherReached.title'), body: t('notifications.togetherReached.body') };
  if (data.kind !== 'together_ask' && data.kind !== 'together_cheer') return null;
  const name = typeof data.fromName === 'string' && data.fromName.trim() ? data.fromName.trim() : null;
  if (!name) return null;
  return data.kind === 'together_ask'
    ? { title: t('notifications.togetherAsked.title'), body: t('notifications.togetherAsked.body', { name }) }
    : { title: t('notifications.togetherCheered.title'), body: t('notifications.togetherCheered.body', { name }) };
}

/** A post made together, being let in, a comment, an answer or a reaction, naming who it is from; without the name the server's line stays. */
function postText(data: Record<string, unknown>, t: Translate): { title: string; body: string } | null {
  if (data.kind === 'joint_posted') return { title: t('notifications.jointPosted.title'), body: t('notifications.jointPosted.body') };
  const name = typeof data.fromName === 'string' && data.fromName.trim() ? data.fromName.trim() : null;
  if (!name) return null;
  if (data.kind === 'joint_ask') return { title: t('notifications.jointAsked.title', { name }), body: t('notifications.jointAsked.body') };
  if (data.kind === 'joint_joined') return { title: t('notifications.jointJoined.title', { name }), body: t('notifications.jointJoined.body') };
  if (data.kind === 'joint_declined') return { title: t('notifications.jointDeclined.title', { name }), body: t('notifications.jointDeclined.body') };
  if (data.kind === 'let_in') return { title: t('notifications.letIn.title', { name }), body: t('notifications.letIn.body') };
  if (data.kind === 'commented') return { title: t('notifications.commented.title', { name }), body: t('notifications.commented.body') };
  if (data.kind === 'answered') return { title: t('notifications.answered.title', { name }), body: t('notifications.answered.body') };
  if (data.kind !== 'reacted' || typeof data.emoji !== 'string') return null;
  // a face taken on the spot has no emoji of its own
  const emoji = data.emoji === ROJ_NOW ? '🤳' : data.emoji;
  return data.where === 'day'
    ? { title: t('notifications.reactedDay.title', { name, emoji }), body: t('notifications.reactedDay.body') }
    : { title: t('notifications.reactedPost.title', { name, emoji }), body: t('notifications.reactedPost.body') };
}

/** Being mentioned, naming who did it and where; without the name the server's line stays. */
function mentionText(data: Record<string, unknown>, t: Translate): { title: string; body: string } | null {
  if (data.kind !== 'mention') return null;
  const name = typeof data.fromName === 'string' && data.fromName.trim() ? data.fromName.trim() : null;
  const line: TranslationKey | null =
    data.where === 'post' ? 'notifications.mention.post' : data.where === 'comment' ? 'notifications.mention.comment' : data.where === 'bio' ? 'notifications.mention.bio' : null;
  return name && line ? { title: t('notifications.mention.title', { name }), body: t(line) } : null;
}

/**
 * A badge or league notification in the reader's language, from its kind and ids alone (the server's line is English
 * and names the badge in Kurmancî). Calm words: what happened, never what you might lose.
 */
function progressText(data: Record<string, unknown>, t: Translate): { title: string; body: string } | null {
  switch (data.kind) {
    case 'badge': {
      const key = isKnownBadge(data.key) ? data.key : null;
      if (!key) return { title: t('notifications.badge.title'), body: t('notifications.badge.dayBody') };
      return badgeDef(key)?.secret
        ? { title: t('notifications.badge.title'), body: t('notifications.badge.secretBody') }
        : { title: t('notifications.badge.title'), body: t('notifications.badge.body', { name: badgeName(t, key) }) };
    }
    case 'league_safe':
      return { title: t('notifications.leagueSafe.title'), body: t('notifications.leagueSafe.body') };
    case 'league_promotion': {
      const tier = knownTier(data.tier);
      return {
        title: t('notifications.leagueUp.title'),
        body: tier ? t('notifications.leagueUp.body', { tier: leagueName(t, tier) }) : t('notifications.leagueUp.bodyPlain'),
      };
    }
    case 'league_trophy':
      return { title: t('notifications.leagueTrophy.title'), body: t('notifications.leagueTrophy.body') };
    default:
      return null;
  }
}
