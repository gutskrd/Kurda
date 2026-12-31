/**
 * How much of each thing one person may have at once, the same numbers for the API, which enforces them, and both apps,
 * which say so first. Each is far above normal use and low enough that a script cannot fill the database or a stranger's
 * screen. The server checks inside the write's transaction under a lock on the person, so two requests cannot both slip
 * under; lowering a number keeps what is already over it and refuses only new ones. Staff tools are exempt.
 */
import { CHAT_VOICES_PER_DAY } from './chat-voice.js';
import { MAX_GROUP_MEMBERS } from './group-roles.js';
import { OWN_STICKERS_A_DAY, OWN_STICKERS_MAX } from './own-stickers.js';
import { REPORTS_PER_DAY } from './reports.js';
import { ROJ_MEMORIES_MAX, ROJ_PER_DAY_MAX } from './roj.js';
import { ROJ_VIDEOS_PER_DAY } from './roj-video.js';

/** Groups one person owns at once, archived ones aside: several communities' worth, too few for a spammer's hundred rooms. */
export const MAX_GROUPS_OWNED = 10;
/** Groups one person is in at once, owned ones included: more rooms than anyone can follow. */
export const MAX_GROUP_MEMBERSHIPS = 50;
/** People one person follows, their friends included, since friends follow each other. How many follow one person has no limit. */
export const MAX_FOLLOWING = 1000;
/**
 * Accounts one person has blocked. Blocking keeps a person safe, so this is far above what human harassment produces; it
 * only bounds a script, and reporting is always there too.
 */
export const MAX_BLOCKS = 5000;
/** Accounts one person has muted, which keeps their posts off the wall without a block; bounded only against a script. */
export const MAX_MUTES = 5000;
/** Words saved from the dictionary: years of learning, and still a list a phone can show. */
export const MAX_SAVED_WORDS = 5000;
/** Game invites one person sent still awaiting an answer; an invite lasts fifteen minutes and asks up to seven friends. */
export const MAX_PENDING_PLAY_INVITES = 30;
/** Games one person hosts at once per kind: a fourth closes their oldest unstarted lobby and is refused only when all three are in play. */
export const MAX_HOSTED_GAMES = 3;
/** Unfinished drafts kept on the server; the apps keep new drafts on the device. */
export const MAX_OPEN_DRAFTS = 20;
/**
 * Signed-in devices one account holds: room for someone's phones, tablet and computers, too few to pass one membership
 * around a group. A new sign-in is never refused: the session used longest ago ends instead.
 */
export const MAX_SESSIONS = 10;
/** Phones one account gets notifications on; a new one replaces the one seen longest ago. */
export const MAX_PUSH_DEVICES = 20;
/** Posts one person keeps saved. Saving is done on purpose, so a full list is refused, never trimmed behind their back. */
export const MAX_SAVED_POSTS = 1000;
/** Likes kept per person. A like past this lets their oldest go, so nothing is ever refused and the list stays bounded. */
export const KEPT_LIKES = 2000;
/** Reposts kept per person; past this their oldest repost leaves their profile. */
export const KEPT_REPOSTS = 1000;

/*
 * Daily ceilings, counted per UTC day: well beyond a busy person's day, low enough that a script cannot flood other
 * people's screens or the database. Each refusal says when the count starts again.
 */
/** New likes a day. */
export const LIKES_PER_DAY = 1000;
/** New reposts a day: a repost puts a post on the reposter's profile, so fewer than likes. */
export const REPOSTS_PER_DAY = 100;
/** People newly followed a day: a script that follows everybody, or follows and unfollows to be noticed, runs out here. */
export const FOLLOWS_PER_DAY = 200;
/** Comments a day, on written and picture posts together. */
export const COMMENTS_PER_DAY = 300;
/** Messages a day in direct chats, and as many again in group chats: a very talkative day, never a flood. */
export const MESSAGES_PER_DAY = 2000;
/** Posts and drafts one member may start in a rolling 24 hours, written and picture posts together. */
export const POSTS_PER_DAY = 30;

/** Everything a refusal can be about, and how many of it one person may have. */
export const LIMITS = {
  groups_owned: MAX_GROUPS_OWNED,
  group_memberships: MAX_GROUP_MEMBERSHIPS,
  group_members: MAX_GROUP_MEMBERS,
  following: MAX_FOLLOWING,
  blocks: MAX_BLOCKS,
  mutes: MAX_MUTES,
  saved_words: MAX_SAVED_WORDS,
  play_invites_pending: MAX_PENDING_PLAY_INVITES,
  hosted_games: MAX_HOSTED_GAMES,
  library_drafts: MAX_OPEN_DRAFTS,
  reports_per_day: REPORTS_PER_DAY,
  saved_posts: MAX_SAVED_POSTS,
  likes_per_day: LIKES_PER_DAY,
  reposts_per_day: REPOSTS_PER_DAY,
  follows_per_day: FOLLOWS_PER_DAY,
  comments_per_day: COMMENTS_PER_DAY,
  messages_per_day: MESSAGES_PER_DAY,
  voices_per_day: CHAT_VOICES_PER_DAY,
  posts_per_day: POSTS_PER_DAY,
  own_stickers: OWN_STICKERS_MAX,
  own_stickers_per_day: OWN_STICKERS_A_DAY,
  roj_per_day: ROJ_PER_DAY_MAX,
  videos_per_day: ROJ_VIDEOS_PER_DAY,
  roj_memories: ROJ_MEMORIES_MAX,
} as const;

export type LimitKind = keyof typeof LIMITS;

export const LIMIT_KINDS = Object.keys(LIMITS) as LimitKind[];

/** The code for limits that had no code of their own: 409, with `LimitDetails`. */
export const LIMIT_REACHED = 'LIMIT_REACHED';

/** A limit refusal's `details`: which limit, its number, and `theirs` when it is the other person's (somebody a group is handed to). */
export interface LimitDetails {
  limit: LimitKind;
  max: number;
  theirs?: boolean;
}

/**
 * Limits that had their own code before `LIMIT_REACHED` keep it, so older apps still read them; each now also carries
 * `LimitDetails`, and means its own kind when it arrives without.
 */
const CODE_KIND: Readonly<Record<string, LimitKind>> = {
  GROUP_FULL: 'group_members',
  DRAFT_LIMIT: 'library_drafts',
  REPORT_LIMIT: 'reports_per_day',
  TOO_MANY_GAMES: 'hosted_games',
};

export function isLimitKind(value: unknown): value is LimitKind {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LIMITS, value);
}

/** The details a refusal for `limit` is sent with. */
export function limitDetails(limit: LimitKind, opts: { theirs?: boolean } = {}): LimitDetails {
  return { limit, max: LIMITS[limit], ...(opts.theirs ? { theirs: true } : {}) };
}

/** Which limit an API error is about, or null; the number is the server's when sent, so older apps still say the one in force. */
export function limitOf(error: { code?: string; details?: unknown } | null | undefined): LimitDetails | null {
  const code = error?.code;
  if (!code || (code !== LIMIT_REACHED && CODE_KIND[code] === undefined)) return null;
  const d = typeof error.details === 'object' && error.details !== null ? (error.details as Record<string, unknown>) : {};
  const limit = isLimitKind(d.limit) ? d.limit : (CODE_KIND[code] ?? null);
  if (!limit) return null;
  const max = typeof d.max === 'number' && Number.isFinite(d.max) && d.max > 0 ? d.max : LIMITS[limit];
  return { limit, max, ...(d.theirs === true ? { theirs: true } : {}) };
}

/** What a list of one's own groups (`GET /me/groups`) says about the group limits. */
export interface GroupLimitState {
  owned: number;
  memberships: number;
  /** why a new group cannot be started now, or null when it can */
  create: LimitDetails | null;
  /** why another group cannot be joined now, or null when it can */
  join: LimitDetails | null;
}

/** Where a person stands against the group limits, counted as the server counts: archived groups no longer count. */
export function groupLimits(groups: ReadonlyArray<{ myRole: string; archivedAt?: string | null }>): GroupLimitState {
  const live = groups.filter((g) => !g.archivedAt);
  const owned = live.filter((g) => g.myRole === 'owner').length;
  const memberships = live.length;
  const full = memberships >= MAX_GROUP_MEMBERSHIPS ? limitDetails('group_memberships') : null;
  return {
    owned,
    memberships,
    create: owned >= MAX_GROUPS_OWNED ? limitDetails('groups_owned') : full,
    join: full,
  };
}
