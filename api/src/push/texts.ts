/**
 * A push's words in the reader's language. Notices are written in English for the in-app list, with the facts in
 * `data`; at delivery each kind is worded again from those facts in the reader's app language (`users.locale`), so a
 * push that waited in the queue follows a change of language. A kind with no copy here keeps the notice's own words:
 * letters and streak reminders are written in the reader's language already, and an admin's test push is the admin's.
 */
import {
  badgeDef, dateTag, GAME_NAMES, isAppLocale, isPlayGame, localeDir, localeFromTag, persianDigits, ROJ_NOW, safeTimeZone,
  type AppLocale, type GroupBanDuration, type PlayGame,
} from '@kurda/shared';
import { emailDay } from '../email/dates.js';
import type { Notification } from './service.js';
import { ar } from './copy/ar.js';
import { ckb } from './copy/ckb.js';
import { de } from './copy/de.js';
import { en } from './copy/en.js';
import { es } from './copy/es.js';
import { fa } from './copy/fa.js';
import { fr } from './copy/fr.js';
import { ku } from './copy/ku.js';
import { nl } from './copy/nl.js';
import { sv } from './copy/sv.js';
import { tr } from './copy/tr.js';

/** Every line a push can be, each a title and a body whose `{slots}` are filled from the notice's data. */
export const PUSH_LINES = [
  'groupRemoved',
  'groupBannedDay',
  'groupBannedWeek',
  'groupBannedForGood',
  'groupRequestOne',
  'groupRequestMany',
  'groupBack',
  'groupAddAgain',
  'groupDeclinedWait',
  'groupDeclinedClosed',
  'familyJoined',
  'familyAdded',
  'familyEnded',
  'familyRemoved',
  'familyLeft',
  'familyAsked',
  'familyThirteen',
  'familyPinLockedHour',
  'familyPinLockedHours',
  'parentalConnected',
  'parentalParentAdded',
  'parentalEndedByTeen',
  'parentalEndedLeft',
  'parentalEndedByParent',
  'parentalEndedAccount',
  'parentalEndedAgeTeen',
  'parentalEndedAgeParent',
  'parentalLeaveAsked',
  'parentalLeaveKept',
  'parentalBirthTeen',
  'parentalBirthParent',
  'parentalChangedTeen',
  'parentalChangedParent',
  'parentalZone',
  'leaguePromotion',
  'leagueTrophy',
  'badgeOne',
  'badgeSecret',
  'badgeMany',
  'messageGroupVoice',
  'messageDirectVoice',
  'messageGroupSticker',
  'messageDirectSticker',
  'messageGroupPost',
  'messageDirectPost',
  'messageGroupGift',
  'messageGroupGame',
  'messageDirectGift',
  'messageDirectGame',
  'messageGroupHidden',
  'messageDirectHidden',
  'gardenWatered',
  'gardenWord',
  'togetherAsked',
  'togetherBuilt',
  'togetherCheered',
  'jointAsked',
  'jointJoined',
  'jointDeclined',
  'jointPosted',
  'mentionedPost',
  'mentionedComment',
  'mentionedBio',
  'plusTrialEnds',
  'usernameTicket',
  'detailsCorrected',
  'emailMoving',
  'followed',
  'friendsNow',
  'followRequest',
  'letIn',
  'sharedPhoto',
  'sharedPoll',
  'sharedVoice',
  'sharedWords',
  'sharedDay',
  'commented',
  'answered',
  'reactedPost',
  'reactedDay',
  'postGift',
  'postGiftUnnamed',
] as const;

export type PushLineKey = (typeof PUSH_LINES)[number];

export interface PushLine {
  title: string;
  body: string;
}

/** One language's pushes. */
export interface PushLanguage {
  lines: Readonly<Record<PushLineKey, PushLine>>;
  /** What the games are called where that is not their one Kurmancî name (shared `GAME_NAMES`). */
  games: Readonly<Partial<Record<PlayGame, string>>> & { readonly stories: string };
  /** what a group ban goes on with when its admin gave a reason, the reason quoted */
  banReason: string;
  /** the sentence a group ban ends with */
  askBack: string;
  /** The months, January first, as the apps name them, for a language whose runtime names them oddly or not at all. */
  months?: readonly string[];
  /** Badge names in the language's own script; without them a badge goes by its Kurmancî name, as in the apps. */
  badges?: Readonly<Record<string, string>>;
}

export const PUSH_COPY: Readonly<Record<AppLocale, PushLanguage>> = { en, ku, ckb, de, nl, fr, es, sv, tr, ar, fa };

/** Who a push goes to, as delivery reads them along with their phones. */
export interface PushReader {
  userId: string;
  locale?: string | null;
  timeZone?: string | null;
  /** Under 18 or of unknown age: a message push names its writer and keeps the words for the chat. */
  minor?: boolean;
}

/** The language of a reader's pushes: their app language, a browser tag's language, or else English. */
export function pushLocale(locale: string | null | undefined): AppLocale {
  return isAppLocale(locale) ? locale : (localeFromTag(locale) ?? 'en');
}

const FSI = '⁨';
const PDI = '⁩';
const SLOT = /\{(\w+)\}/g;

/**
 * A template with its slots filled, or null when one has no value. In right-to-left text each filled-in value is set
 * apart, as in emails (email/templates.ts), so a Latin name keeps its own direction and the sentence keeps its order.
 */
function fill(template: string, vars: Readonly<Record<string, string>>, rtl: boolean): string | null {
  let complete = true;
  const out = template.replace(SLOT, (_whole, key: string) => {
    const value = Object.hasOwn(vars, key) ? vars[key] : undefined;
    if (value === undefined) {
      complete = false;
      return '';
    }
    return rtl ? FSI + value + PDI : value;
  });
  return complete ? out : null;
}

/** What a notice says: its line, the values for its slots, and the sentences a group ban goes on with. */
interface Said {
  line: PushLineKey;
  vars: Record<string, string>;
  more: ReadonlyArray<'banReason' | 'askBack'>;
  /** what a friend wrote, said in place of the line's own body */
  words?: string;
}

/** A line once every value it needs is there; a notice missing one keeps its own words. */
function say(line: PushLineKey, vars: Record<string, string | null> = {}, more: Said['more'] = []): Said | null {
  const filled: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars)) {
    if (value === null) return null;
    filled[key] = value;
  }
  return { line, vars: filled, more };
}

const named = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null);
/** A count as the reader's language writes it. */
const counted = (n: number, { locale }: Dating): string => (locale === 'fa' ? persianDigits(n) : String(n));
const whole = (v: unknown): number | null => (typeof v === 'string' && /^\d{1,9}$/.test(v) ? Number(v) : null);

/** A line about something a person wrote: their own words stand under it, but never on a young reader's lock screen. */
function quote(line: PushLineKey, data: Readonly<Record<string, string>>, reader: PushReader): Said | null {
  const about = say(line, { name: named(data.fromName) });
  const words = reader.minor ? null : named(data.words);
  return about && words ? { ...about, words } : about;
}

/** What each thing a friend can share is announced as (social/friend-news.ts). */
const SHARED_LINES: ReadonlyMap<string | undefined, PushLineKey> = new Map([
  ['photo', 'sharedPhoto'],
  ['poll', 'sharedPoll'],
  ['voice', 'sharedVoice'],
  ['words', 'sharedWords'],
  ['day', 'sharedDay'],
]);

const gameName = (game: unknown, { lang }: Dating): string | null =>
  isPlayGame(game) ? (lang.games[game] ?? (game === 'stories' ? lang.games.stories : GAME_NAMES[game])) : null;

const BAN_LINES: ReadonlyMap<string, PushLineKey> = new Map<GroupBanDuration, PushLineKey>([
  ['1d', 'groupBannedDay'],
  ['7d', 'groupBannedWeek'],
  ['perm', 'groupBannedForGood'],
]);

/** How dates read in one push: the reader's language and time zone. */
interface Dating {
  locale: AppLocale;
  lang: PushLanguage;
  timeZone: string;
}

/** A day where the reader is, "5 November 2026", with the app's own month names where the language has them. */
function dayOf(iso: unknown, { locale, lang, timeZone }: Dating): string | null {
  if (typeof iso !== 'string') return null;
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  if (!lang.months) return emailDay(at, locale, timeZone);
  const parts = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone }).formatToParts(at);
  const part = (type: Intl.DateTimeFormatPartTypes): number => Number(parts.find((p) => p.type === type)?.value);
  return `${part('day')} ${lang.months[part('month') - 1]} ${part('year')}`;
}

/** A birth month, "March 2011". */
function monthOf(year: number | null, month: number | null, { locale, lang }: Dating): string | null {
  if (year === null || month === null || month < 1 || month > 12) return null;
  if (lang.months) return `${lang.months[month - 1]} ${year}`;
  return new Intl.DateTimeFormat(dateTag(locale), { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(year, month - 1, 15));
}

/**
 * What a notice says, read from its kind and data only, so nothing the English keeps back is said in another
 * language: the day's badge push never names a secret badge, a request to rejoin never names who asked, and the end of
 * a parent's supervision never says why their account may no longer supervise.
 */
function sayWhat(data: Readonly<Record<string, string>>, reader: PushReader, dating: Dating): Said | null {
  const group = named(data.groupName);
  const teen = named(data.teenName) ?? named(data.teenUsername);
  const parent = named(data.parentName) ?? named(data.parentUsername);
  switch (data.kind) {
    case 'group_removed':
      return say('groupRemoved', { group });
    case 'group_banned': {
      const line = BAN_LINES.get(String(data.duration));
      const reason = named(data.reason);
      if (!line) return null;
      return reason ? say(line, { group, reason }, ['banReason', 'askBack']) : say(line, { group }, ['askBack']);
    }
    case 'group_request': {
      const count = whole(data.count);
      if (!count) return null;
      return count === 1 ? say('groupRequestOne', { group }) : say('groupRequestMany', { group, count: counted(count, dating) });
    }
    case 'group_request_approved':
      if (data.rejoined === 'true') return say('groupBack', { group });
      return data.rejoined === 'false' ? say('groupAddAgain', { group }) : null;
    case 'group_request_declined':
      if (data.until !== undefined) return say('groupDeclinedWait', { group, date: dayOf(data.until, dating) });
      return data.closed === 'true' ? say('groupDeclinedClosed', { group }) : null;

    case 'family_joined':
      return say('familyJoined', { name: named(data.name) });
    case 'family_added':
      return say('familyAdded', { owner: named(data.ownerName) });
    case 'family_ended':
      return say('familyEnded', { owner: named(data.ownerName) });
    case 'family_removed':
      return say('familyRemoved', { owner: named(data.ownerName) });
    case 'family_left':
      return say('familyLeft', { name: named(data.name) });
    // children no longer ask, but a notice of an ask made before still reads in the parent's language
    case 'family_asked':
      return say('familyAsked', { child: named(data.childName) });
    case 'family_thirteen':
      return say('familyThirteen', { child: named(data.childName) });
    case 'family_pin_locked': {
      const minutes = whole(data.minutes);
      if (!minutes) return null;
      const hours = Math.round(minutes / 60);
      return hours === 1 ? say('familyPinLockedHour') : say('familyPinLockedHours', { hours: counted(hours, dating) });
    }

    case 'parental_connected':
      return say('parentalConnected', { teen });
    case 'parental_parent_added':
      return say('parentalParentAdded', { parent, teen });
    case 'parental_ended':
      switch (data.by) {
        // to the parent a teen disconnected, who is named; to a teen whose own request ran its days, the parent is
        case 'teen':
          return parent ? say('parentalEndedLeft', { parent }) : say('parentalEndedByTeen', { teen });
        case 'parent':
          return say('parentalEndedByParent', { parent });
        case 'account':
          return say('parentalEndedAccount', { parent });
        // the same notice goes to the teen who turned 18 and to each of their parents
        case 'age':
          return data.teenId === reader.userId ? say('parentalEndedAgeTeen') : say('parentalEndedAgeParent', { teen });
        default:
          return null;
      }
    case 'parental_leave':
      if (data.state === 'asked') return say('parentalLeaveAsked', { teen, date: dayOf(data.endsAt, dating) });
      return data.state === 'kept' ? say('parentalLeaveKept', { teen }) : null;
    case 'parental_birth': {
      const month = monthOf(whole(data.birthYear), whole(data.birthMonth), dating);
      if (data.to === 'teen') return say('parentalBirthTeen', { parent, month });
      return data.to === 'parent' ? say('parentalBirthParent', { parent, teen, month }) : null;
    }
    case 'parental_changed':
      if (data.to === 'teen') return say('parentalChangedTeen', { parent });
      return data.to === 'parent' ? say('parentalChangedParent', { parent, teen }) : null;
    case 'parental_zone':
      return say('parentalZone', { teen, zone: named(data.timeZone) });

    case 'league_promotion':
      return say('leaguePromotion');
    case 'league_trophy':
      return say('leagueTrophy');
    case 'badge': {
      // Only the day's bundled push carries a count; the list's notice of each badge is never pushed.
      const count = whole(data.count);
      if (data.day === undefined || !count) return null;
      if (count > 1) return say('badgeMany', { count: counted(count, dating) });
      const def = data.key === undefined ? undefined : badgeDef(data.key);
      if (!def || def.secret) return say('badgeSecret');
      return say('badgeOne', { badge: dating.lang.badges?.[def.key] ?? def.nameKu });
    }

    // A message's own words are never translated, so only a voice message, a sticker, a gift, a game card or a post passed on, which has none, is worded here. A
    // young reader's lock screen shows who wrote, not what: anyone holding the phone could read it.
    case 'group_message':
      if (data.what === 'voice') return say('messageGroupVoice', { group, name: named(data.fromName) });
      if (data.what === 'sticker') return say('messageGroupSticker', { group, name: named(data.fromName) });
      if (data.what === 'post') return say('messageGroupPost', { group, name: named(data.fromName) });
      if (data.what === 'gift') return say('messageGroupGift', { group, name: named(data.fromName) });
      if (data.what === 'game') return say('messageGroupGame', { group, name: named(data.fromName), game: gameName(data.game, dating) });
      return reader.minor ? say('messageGroupHidden', { group, name: named(data.fromName) }) : null;
    case 'dm':
      if (data.what === 'voice') return say('messageDirectVoice', { name: named(data.fromName) });
      if (data.what === 'sticker') return say('messageDirectSticker', { name: named(data.fromName) });
      if (data.what === 'post') return say('messageDirectPost', { name: named(data.fromName) });
      if (data.what === 'gift') return say('messageDirectGift', { name: named(data.fromName) });
      if (data.what === 'game') return say('messageDirectGame', { name: named(data.fromName), game: gameName(data.game, dating) });
      return reader.minor ? say('messageDirectHidden', { name: named(data.fromName) }) : null;

    case 'garden_visit':
      if (data.what === 'watered') return say('gardenWatered', { name: named(data.fromName) });
      return data.what === 'word' ? say('gardenWord', { name: named(data.fromName) }) : null;

    case 'together_ask':
      return say('togetherAsked', { name: named(data.fromName) });
    case 'together_built':
      return say('togetherBuilt', {});
    case 'together_cheer':
      return say('togetherCheered', { name: named(data.fromName) });
    case 'joint_ask':
      return say('jointAsked', { name: named(data.fromName) });
    case 'joint_joined':
      return say('jointJoined', { name: named(data.fromName) });
    case 'joint_declined':
      return say('jointDeclined', { name: named(data.fromName) });
    case 'joint_posted':
      return say('jointPosted', {});
    case 'mention': {
      const line = data.where === 'comment' ? 'mentionedComment' : data.where === 'bio' ? 'mentionedBio' : 'mentionedPost';
      return say(line, { name: named(data.fromName) });
    }
    case 'followed':
      return say('followed', { name: named(data.fromName) });
    case 'friends_now':
      return say('friendsNow', { name: named(data.fromName) });
    case 'follow_request':
      return say('followRequest', { name: named(data.fromName) });
    case 'let_in':
      return say('letIn', { name: named(data.fromName) });
    case 'friend_post':
    case 'friend_day': {
      const line = SHARED_LINES.get(data.what);
      return line ? quote(line, data, reader) : null;
    }
    case 'commented':
      return quote('commented', data, reader);
    case 'answered':
      return quote('answered', data, reader);
    // a face taken on the spot has no emoji of its own
    case 'reacted':
      return say(data.where === 'day' ? 'reactedDay' : 'reactedPost', { name: named(data.fromName), emoji: data.emoji === ROJ_NOW ? '🤳' : named(data.emoji) });
    case 'post_gift':
      return named(data.fromName) ? say('postGift', { name: named(data.fromName) }) : say('postGiftUnnamed');
    case 'username_ticket':
      return say('usernameTicket');
    case 'details_corrected':
      return say('detailsCorrected');
    case 'email_moving':
      return say('emailMoving');
    case 'plus_trial_ends':
      return say('plusTrialEnds', { date: dayOf(data.at, dating) });
    default:
      return null;
  }
}

/** A notice's push in its reader's language, or null to send the notice's own words. */
export function pushText(notification: Pick<Notification, 'data'>, reader: PushReader): { title: string; body: string } | null {
  const locale = pushLocale(reader.locale);
  const lang = PUSH_COPY[locale];
  const said = sayWhat(notification.data ?? {}, reader, { locale, lang, timeZone: safeTimeZone(reader.timeZone) });
  if (!said) return null;
  const rtl = localeDir(locale) === 'rtl';
  const line = lang.lines[said.line];
  const title = fill(line.title, said.vars, rtl);
  const body = [line.body, ...said.more.map((part) => lang[part])].map((part) => fill(part, said.vars, rtl));
  if (title === null || body.some((part) => part === null)) return null;
  return { title, body: said.words ?? body.join(' ') };
}

/** The English of a notice, as its writer stores it for the list, from the same copy as its push and without anybody's own words. */
export function noticeText(data: Readonly<Record<string, string>>): { title: string; body: string } {
  const said = pushText({ data: { ...data, words: '' } }, { userId: '', locale: 'en' });
  if (!said) throw new Error(`no words for a notice of kind ${data.kind ?? 'none'}`);
  return said;
}
