/**
 * The console's map: every page, its group, and who may open it. Each page names the guard its API routes use (a
 * capability or a list of roles) and `GET /admin/session` says what this account holds, so the nav offers only what
 * the API allows. Hiding a link is not access control: the API checks every request again.
 */
import { LEGACY_ADMIN_ROLE, PROGRESS_TOOL_ROLES, type Capability } from '@kurda/shared';
import type { IconName } from './ui/icons';

/** What this session holds, from GET /admin/session. */
export interface SessionAccess {
  /** Every staff role, the legacy `admin` and `founder` included. */
  staffRoles: readonly string[];
  capabilities: readonly string[];
  /** The voices this account records (Hamo, a narrator…): the console opens on them. */
  voices?: readonly string[];
}

/** A page's guard, as its API routes have it. */
export type Access = { anyone: true } | { capability: Capability } | { roles: readonly string[] };

export function canOpen(access: Access, session: SessionAccess): boolean {
  if ('anyone' in access) return true;
  if ('capability' in access) return session.capabilities.includes(access.capability);
  return access.roles.some((r) => session.staffRoles.includes(r));
}

// The guards behind the pages (api/src/…), one line each to follow a route's guard.
const LEGACY_ADMIN = { roles: [LEGACY_ADMIN_ROLE] } as const; // requireRoles('admin'): analytics, economy, events, flags, jobs…
const RECORDERS = { roles: ['superadmin', 'content_editor', 'admin'] } as const; // ALPHABET_AUDIO_ROLES / LESSON_AUDIO_ROLES
// RECORDING_ROLES (api/src/recording/access.ts): the studio's, and the voice actor, who records their own lines and opens nothing else
const VOICES = { roles: ['superadmin', 'content_editor', 'admin', 'voice_actor'] } as const;
const STORY_EDITORS = { roles: ['superadmin', 'content_editor', 'admin'] } as const; // STORY_EDITOR_ROLES
const GAME_EDITORS = { roles: ['admin', 'superadmin', 'content_editor'] } as const; // game-content-routes, race-routes
const LESSON_EDITORS = { roles: ['superadmin', 'content_editor'] } as const; // requireAdmin(totp, 'superadmin', 'content_editor')
const USER_VIEWERS = { roles: ['superadmin', 'moderator', 'support'] } as const; // user-admin-routes canView
const MODERATORS = { capability: 'moderation.act' } as const;
const SHOP_EDITORS = { roles: ['admin', 'superadmin'] } as const; // /admin/shop/items, /shop/items, /admin/art
const APPROVERS = { roles: ['admin', 'superadmin'] } as const; // /admin/config/changes
const TAG_EDITORS = { roles: ['admin', 'superadmin', 'founder'] } as const; // /admin/tags
const SUPERADMINS = { roles: ['superadmin'] } as const; // /admin/audit, /admin/security, /admin/maintenance, /admin/message-access/log
const FEEDBACK_READERS = { roles: ['moderator', 'superadmin', 'admin', 'support'] } as const; // feedback/routes.ts FEEDBACK_READERS
const SUPPORT_READERS = { roles: ['superadmin', 'admin', 'support'] } as const; // email/admin-routes.ts SUPPORT_READERS (the settings half: EMAIL_ADMINS)
const PROGRESS_TOOLS = { roles: PROGRESS_TOOL_ROLES } as const; // leagues/routes.ts, badges/routes.ts

export const NAV_GROUPS = [
  { key: 'overview', label: 'Overview' },
  { key: 'record', label: 'Record audio' },
  { key: 'people', label: 'People' },
  { key: 'moderation', label: 'Moderation' },
  { key: 'content', label: 'Content' },
  { key: 'games', label: 'Games' },
  { key: 'progress', label: 'Leagues & badges' },
  { key: 'economy', label: 'Economy' },
  { key: 'settings', label: 'Settings' },
] as const;
export type NavGroupKey = (typeof NAV_GROUPS)[number]['key'];

/**
 * One link in the nav. `page` is the page it opens and `sub` the first part
 * of the address below it (#/audio/lessons opens the audio page on its lessons
 * side); `keywords` are other words a person might search for it by.
 */
export interface NavEntry {
  id: string;
  label: string;
  group: NavGroupKey;
  icon: IconName;
  page: string;
  sub?: string;
  access: Access;
  keywords?: string;
  /** The page's name away from its group (phone top bar, browser tab), where the label alone is unclear ("Overview"). */
  title?: string;
}

export const NAV: readonly NavEntry[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'overview', icon: 'home', page: 'dashboard', access: { anyone: true }, keywords: 'home start summary' },
  { id: 'analytics', label: 'Analytics', group: 'overview', icon: 'chart', page: 'analytics', access: LEGACY_ADMIN, keywords: 'dau mau retention funnel' },

  // Recording has its own group near the top, opening on each person's own lines before the studio's sides.
  { id: 'record-people', label: 'Record by person', group: 'record', icon: 'users', page: 'record', access: VOICES, keywords: 'voice actor people hamo xezo xezal hevalo narrator script lines to record dashboard' },
  { id: 'record-letters', label: 'Record the alphabet and words', group: 'record', icon: 'letters', page: 'audio', sub: 'letters', access: RECORDERS, keywords: 'audio studio letters alphabet words colours numbers days months voice microphone' },
  { id: 'record-lessons', label: 'Record lesson sentences', group: 'record', icon: 'mic', page: 'audio', sub: 'lessons', access: RECORDERS, keywords: 'audio studio words sentences voice microphone' },
  { id: 'record-conversations', label: 'Record conversations', group: 'record', icon: 'chat', page: 'audio', sub: 'conversations', access: RECORDERS, keywords: 'audio studio dialogue conversation parts people voices together microphone' },
  { id: 'record-stories', label: 'Record story sentences', group: 'record', icon: 'story', page: 'audio', sub: 'stories', access: RECORDERS, keywords: 'audio studio stories voice microphone narration' },
  { id: 'record-dictionary', label: 'Dictionary pronunciations', group: 'record', icon: 'words', page: 'audio', sub: 'dictionary', access: RECORDERS, keywords: 'audio studio speakers words pronunciation' },
  { id: 'record-characters', label: 'Characters', group: 'record', icon: 'face', page: 'audio', sub: 'characters', access: RECORDERS, keywords: 'audio studio speakers hevalo hamo xezo lip sync mouth timelines' },

  { id: 'users', label: 'Users', group: 'people', icon: 'users', page: 'users', access: USER_VIEWERS, keywords: 'accounts people ban mute wallet' },
  { id: 'email', label: 'Email', group: 'people', icon: 'inbox', page: 'email', access: SUPPORT_READERS, keywords: 'support inbox mail sending resend reply' },

  { id: 'moderation', label: 'Queue', title: 'Moderation queue', group: 'moderation', icon: 'flag', page: 'moderation', access: MODERATORS, keywords: 'reports cases moderation' },
  { id: 'picture-checks', label: 'Picture checks', group: 'moderation', icon: 'image', page: 'picture-checks', access: MODERATORS, keywords: 'pictures photos images held uploads nudity gore refused asked reported review approve remove' },
  { id: 'appeals', label: 'Appeals', group: 'moderation', icon: 'scale', page: 'appeals', access: MODERATORS, keywords: 'review standing sanctions' },
  { id: 'ban-approvals', label: 'Ban approvals', group: 'moderation', icon: 'approve', page: 'ban-approvals', access: MODERATORS, keywords: 'permanent ban second admin' },
  { id: 'possible-returns', label: 'Possible returns', group: 'moderation', icon: 'users', page: 'possible-returns', access: MODERATORS, keywords: 'same person evasion new account held hold device returning' },
  { id: 'aimod', label: 'Automated flags', group: 'moderation', icon: 'shield', page: 'aimod', access: MODERATORS, keywords: 'ai text image flags' },
  { id: 'antibot', label: 'Bot flags', group: 'moderation', icon: 'bot', page: 'antibot', access: LEGACY_ADMIN, keywords: 'antibot spam bots' },
  { id: 'feedback', label: 'Feedback', group: 'moderation', icon: 'star', page: 'feedback', access: FEEDBACK_READERS, keywords: 'ratings stars reviews inbox' },
  { id: 'playbook', label: 'Playbook', group: 'moderation', icon: 'book', page: 'playbook', access: MODERATORS, keywords: 'csam self-harm child safety how to help' },
  { id: 'safety-reviews', label: 'Safety reviews', group: 'moderation', icon: 'lock', page: 'safety-reviews', access: MODERATORS, keywords: 'read letters private messages chats dm review grant police legal request child safety' },

  { id: 'lessons', label: 'Lessons', group: 'content', icon: 'book', page: 'lessons', access: LESSON_EDITORS, keywords: 'content exercises courses' },
  { id: 'stories', label: 'Stories', group: 'content', icon: 'story', page: 'stories', access: STORY_EDITORS, keywords: 'reading quiz' },
  { id: 'tags', label: 'Profile tags', group: 'content', icon: 'tag', page: 'tags', access: TAG_EDITORS, keywords: 'identity titles labels' },
  { id: 'events', label: 'Live events', group: 'content', icon: 'calendar', page: 'events', access: LEGACY_ADMIN, keywords: 'quests seasonal newroz' },

  { id: 'words', label: 'Words & dictionary', group: 'games', icon: 'words', page: 'words', access: GAME_EDITORS, keywords: 'word pool import wiktionary' },
  { id: 'wordle', label: 'Peyvok', group: 'games', icon: 'grid', page: 'wordle', access: GAME_EDITORS, keywords: 'coverage word game' },
  { id: 'rhyme', label: 'Rhyme', group: 'games', icon: 'rhyme', page: 'rhyme', access: GAME_EDITORS, keywords: 'rhymes base words' },
  { id: 'race', label: 'Race texts', group: 'games', icon: 'keyboard', page: 'race', access: GAME_EDITORS, keywords: 'typing race' },
  // The learning games' own content, behind the capability its API routes ask for (api/src/games/routes.ts).
  { id: 'game-content', label: 'Learning game content', title: 'Game content', group: 'games', icon: 'list', page: 'game-content', access: { capability: 'content.edit' }, keywords: 'learning games sentences passages cards review readiness import build a sentence' },

  { id: 'leagues', label: 'Leagues', group: 'progress', icon: 'waves', page: 'leagues', access: PROGRESS_TOOLS, keywords: 'weekly groups settle merge promotion xp rankings' },
  { id: 'badges', label: 'Badges', group: 'progress', icon: 'award', page: 'badges', access: PROGRESS_TOOLS, keywords: 'achievements rarity catalogue award revoke' },

  { id: 'economy', label: 'Overview', title: 'Economy', group: 'economy', icon: 'coins', page: 'economy', access: LEGACY_ADMIN, keywords: 'economy supply drift zer' },
  { id: 'shop', label: 'Shop', group: 'economy', icon: 'store', page: 'shop', access: SHOP_EDITORS, keywords: 'items prices catalogue' },
  { id: 'pictures', label: 'Pictures', group: 'economy', icon: 'upload', page: 'pictures', access: SHOP_EDITORS, keywords: 'art images badges emblems frames avatars icons replace upload customise events' },
  { id: 'earn-rules', label: 'Earn rules', group: 'economy', icon: 'coins', page: 'earn-rules', access: LEGACY_ADMIN, keywords: 'earning zer promotion tournament' },
  { id: 'fraud', label: 'Fraud', group: 'economy', icon: 'alert', page: 'fraud', access: LEGACY_ADMIN, keywords: 'purchases holds iap' },
  { id: 'approvals', label: 'Approvals', group: 'economy', icon: 'approve', page: 'approvals', access: APPROVERS, keywords: 'config second admin pending' },

  { id: 'flags', label: 'Feature flags', group: 'settings', icon: 'toggle', page: 'flags', access: LEGACY_ADMIN, keywords: 'experiments a/b tests' },
  { id: 'offline', label: 'Offline mode', group: 'settings', icon: 'pause', page: 'offline', access: SUPERADMINS, keywords: 'maintenance downtime take down closed outage pause message' },
  { id: 'app-updates', label: 'App updates', group: 'settings', icon: 'download', page: 'app-updates', access: SUPERADMINS, keywords: 'phone version force update minimum latest store outdated old app' },
  { id: 'security-log', label: 'Security log', group: 'settings', icon: 'shield', page: 'security-log', access: SUPERADMINS, keywords: 'hacks attacks sign-ins failed logins lockouts alerts intruders suspicious' },
  { id: 'audit', label: 'Audit log', group: 'settings', icon: 'list', page: 'audit', access: SUPERADMINS, keywords: 'history trail admin changes' },
  { id: 'access-log', label: 'Access log', group: 'settings', icon: 'eye', page: 'access-log', access: SUPERADMINS, keywords: 'who read letters private messages chats safety reviews transparency' },
  { id: 'trusted-networks', label: 'Trusted networks', group: 'settings', icon: 'server', page: 'trusted-networks', access: SUPERADMINS, keywords: 'school class shared address sign-up limit allow list' },
  { id: 'security', label: 'My security', group: 'settings', icon: 'lock', page: 'security', access: { anyone: true }, keywords: '2fa two-factor authenticator' },
  { id: 'system', label: 'System', group: 'settings', icon: 'server', page: 'system', access: LEGACY_ADMIN, keywords: 'jobs leaderboards push media storage' },
];

/** Every page's guard, including pages reached only from another page or an old address. */
const PAGE_ACCESS: Record<string, Access> = Object.fromEntries(NAV.map((n) => [n.page, n.access]));

/** Old addresses, so bookmarks still land: the first part is swapped and the rest kept. */
export const ALIASES: Readonly<Record<string, string>> = {
  alphabet: 'audio/letters',
  content: 'lessons',
  config: 'approvals',
  experiments: 'flags',
  ops: 'system',
  games: 'words',
};

export interface Route {
  /** The page key: #/lessons/<id> → lessons. */
  page: string;
  /** The parts below it: #/lessons/<id> → [<id>]. */
  rest: string[];
  query: URLSearchParams;
}

/** Read an address (`#/audio/lessons?show=missing`), old names translated. */
export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '');
  const [path = '', search = ''] = raw.split('?');
  const parts = path.split('/').filter(Boolean).map((p) => {
    try {
      return decodeURIComponent(p);
    } catch {
      return p;
    }
  });
  const [first = '', ...rest] = parts;
  const alias = ALIASES[first];
  if (alias) {
    const [page = '', ...more] = alias.split('/');
    return { page, rest: [...more, ...rest], query: new URLSearchParams(search) };
  }
  return { page: first, rest, query: new URLSearchParams(search) };
}

/** The address of a page: href('audio', 'lessons') → #/audio/lessons. */
export function href(page: string, ...rest: string[]): string {
  return `#/${[page, ...rest].map(encodeURIComponent).join('/')}`;
}

export function visibleNav(session: SessionAccess): NavEntry[] {
  return NAV.filter((n) => canOpen(n.access, session));
}

/** Whether this session may open a page; unknown pages are not anyone's. */
export function mayOpenPage(page: string, session: SessionAccess): boolean {
  const access = PAGE_ACCESS[page];
  return access ? canOpen(access, session) : false;
}

export function isKnownPage(page: string): boolean {
  return page in PAGE_ACCESS;
}

/** Where a session starts: a voice on their own lines, anyone else on the first page in the nav they can open. */
export function landingRoute(session: SessionAccess): string {
  const voices = session.voices ?? [];
  if (voices.length > 0 && mayOpenPage('record', session)) return voices.length === 1 ? `record/${encodeURIComponent(voices[0]!)}` : 'record';
  const first = visibleNav(session)[0] ?? NAV[0]!;
  return first.sub ? `${first.page}/${first.sub}` : first.page;
}

/** The nav entry an address belongs to (the most specific one). */
export function activeEntry(route: Route): NavEntry | undefined {
  const sub = route.rest[0];
  return NAV.find((n) => n.page === route.page && n.sub !== undefined && n.sub === sub) ?? NAV.find((n) => n.page === route.page);
}

/** The nav entries whose label, group or keywords contain every word typed. */
export function searchNav(entries: readonly NavEntry[], query: string): NavEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...entries];
  const groupLabel = (g: NavGroupKey): string => NAV_GROUPS.find((x) => x.key === g)?.label ?? '';
  return entries.filter((n) => {
    const hay = `${n.label} ${groupLabel(n.group)} ${n.keywords ?? ''}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Role names as people say them. */
export const ROLE_NAME: Readonly<Record<string, string>> = {
  superadmin: 'Superadmin',
  content_editor: 'Content editor',
  moderator: 'Moderator',
  support: 'Support',
  admin: 'Admin',
  founder: 'Founder',
  voice_actor: 'Voice actor',
};

/** A nav entry's own address: #/audio/lessons for the lessons side of the audio page. */
export function entryHref(entry: NavEntry): string {
  return entry.sub ? href(entry.page, entry.sub) : href(entry.page);
}

/** Parts below a page that are its tabs, not a record of their own (#/game-content/readiness). */
const TAB_PARTS: Readonly<Record<string, readonly string[]>> = { 'game-content': ['readiness', 'words'] };

/**
 * A record below a nav page (a case, a user, a lesson, a group): the phone's top bar offers Back to the page's list and
 * the tab bar steps aside for the record's own buttons.
 */
export function isDetailRoute(route: Route): boolean {
  const entry = activeEntry(route);
  if (!entry) return false;
  const below = route.rest.slice(entry.sub ? 1 : 0);
  if (below.length === 0) return false;
  return !(below.length === 1 && TAB_PARTS[route.page]?.includes(below[0]!));
}

/** The phone's bottom tabs past Home, in order of how often each role works there; the first two a session can open. */
const TAB_CANDIDATES = ['moderation', 'users', 'record-people', 'lessons', 'stories', 'analytics', 'flags'] as const;

/** The tab's own short name, where the nav's label is too long for a tab. */
export const TAB_LABEL: Readonly<Record<string, string>> = {
  dashboard: 'Home',
  moderation: 'Queue',
  'record-people': 'Record',
  flags: 'Flags',
};

/** Home and up to two pages for this session's work; Search and More follow them in the bar. */
export function phoneTabs(entries: readonly NavEntry[]): NavEntry[] {
  const home = entries.find((n) => n.id === 'dashboard');
  const work = TAB_CANDIDATES.map((id) => entries.find((n) => n.id === id)).filter((n): n is NavEntry => n !== undefined).slice(0, 2);
  return home ? [home, ...work] : work;
}

/** Go-to keys: g, then a letter, opens a page from anywhere, as long as this session may open it. */
export const GO_KEYS: readonly { key: string; id: string }[] = [
  { key: 'h', id: 'dashboard' },
  { key: 'q', id: 'moderation' },
  { key: 'p', id: 'picture-checks' },
  { key: 'u', id: 'users' },
  { key: 'r', id: 'record-people' },
  { key: 'l', id: 'lessons' },
  { key: 's', id: 'stories' },
  { key: 'a', id: 'analytics' },
  { key: 'f', id: 'feedback' },
];

/** A UUID, the shape of every user's and case's id: pasted into search, it opens the record. */
export const RECORD_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
