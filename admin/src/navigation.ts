/**
 * The console's map: every page, its group, and the permission it needs (shared staff-permissions.ts), the same one
 * its API routes ask for. `GET /admin/session` says what this account holds, so the nav offers only what the API
 * allows. Hiding a link is not access control: the API checks every request again.
 */
import type { Permission, VoicePermission } from '@kurda/shared';
import type { IconName } from './ui/icons';

/** What this session holds, from GET /admin/session. */
export interface SessionAccess {
  /** Every staff role, the legacy `admin` and `founder` included. */
  staffRoles: readonly string[];
  permissions: readonly string[];
  /** The owner, who holds everything and manages the team. */
  owner?: boolean;
  /** For each recording permission held, the voices it covers: null for every voice. */
  voiceAccess?: Partial<Record<VoicePermission, readonly string[] | null>>;
  /** The voices this account records (Hamo, a narrator…): the console opens on them. */
  voices?: readonly string[];
}

/** A page's guard, as its API routes have it: one permission, or any of several for pages that serve several jobs. */
export type Access = { anyone: true } | { permission: Permission } | { anyOf: readonly Permission[] };

export function canOpen(access: Access, session: SessionAccess): boolean {
  if ('anyone' in access) return true;
  if ('permission' in access) return session.permissions.includes(access.permission);
  return access.anyOf.some((p) => session.permissions.includes(p));
}

/** Whether this session holds `permission`. */
export function holds(session: SessionAccess, permission: Permission): boolean {
  return session.permissions.includes(permission);
}

/** Whether this session may record (or remove) a line of `voice`: the permission held and the voice in its scope. */
export function mayUseVoice(session: SessionAccess, permission: VoicePermission, voice: string | null): boolean {
  if (!holds(session, permission)) return false;
  const scope = session.voiceAccess?.[permission];
  if (scope === undefined || scope === null) return true;
  return voice !== null && scope.includes(voice);
}

const need = (permission: Permission): Access => ({ permission });
const STUDIO = need('audio.listen');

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
  { id: 'analytics', label: 'Analytics', group: 'overview', icon: 'chart', page: 'analytics', access: need('analytics.view'), keywords: 'dau mau retention funnel' },
  { id: 'notes', label: 'Notes', group: 'overview', icon: 'note', page: 'notes', access: need('notes.use'), keywords: 'write memo remember team private public' },

  // Recording has its own group near the top, opening on each person's own lines before the studio's sides.
  { id: 'record-people', label: 'By person', title: 'Record by person', group: 'record', icon: 'person', page: 'record', access: { anyOf: ['audio.listen', 'audio.record'] }, keywords: 'voice actor people hamo xezo xezal hevalo narrator script lines to record dashboard' },
  { id: 'record-letters', label: 'Alphabet and words', title: 'Record the alphabet and words', group: 'record', icon: 'words', page: 'audio', sub: 'letters', access: STUDIO, keywords: 'audio studio letters alphabet words colours numbers days months voice microphone' },
  { id: 'record-lessons', label: 'Lesson sentences', title: 'Record lesson sentences', group: 'record', icon: 'book', page: 'audio', sub: 'lessons', access: STUDIO, keywords: 'audio studio words sentences voice microphone' },
  { id: 'record-conversations', label: 'Conversations', title: 'Record conversations', group: 'record', icon: 'chat', page: 'audio', sub: 'conversations', access: STUDIO, keywords: 'audio studio dialogue conversation parts people voices together microphone' },
  { id: 'record-stories', label: 'Story sentences', title: 'Record story sentences', group: 'record', icon: 'story', page: 'audio', sub: 'stories', access: STUDIO, keywords: 'audio studio stories voice microphone narration' },
  { id: 'record-dictionary', label: 'Dictionary pronunciations', group: 'record', icon: 'speaker', page: 'audio', sub: 'dictionary', access: STUDIO, keywords: 'audio studio speakers words pronunciation' },
  { id: 'record-characters', label: 'Characters', group: 'record', icon: 'face', page: 'audio', sub: 'characters', access: { anyOf: ['audio.listen', 'audio.characters'] }, keywords: 'audio studio speakers hevalo hamo xezo lip sync mouth timelines' },

  { id: 'users', label: 'Users', group: 'people', icon: 'users', page: 'users', access: need('users.view'), keywords: 'accounts people ban mute wallet' },
  { id: 'first-posts', label: 'First posts', group: 'people', icon: 'wave', page: 'first-posts', access: need('people.welcome'), keywords: 'newcomers welcome new members answer reply comment belonging' },
  { id: 'email', label: 'Email', group: 'people', icon: 'mail', page: 'email', access: { anyOf: ['email.read', 'email.settings'] }, keywords: 'support inbox mail sending resend reply' },
  { id: 'team', label: 'Team', group: 'people', icon: 'staff', page: 'team', access: need('team.manage'), keywords: 'staff admins permissions roles access voices rights invite remove' },

  { id: 'moderation', label: 'Queue', title: 'Moderation queue', group: 'moderation', icon: 'flag', page: 'moderation', access: need('moderation.act'), keywords: 'reports cases moderation' },
  { id: 'videos', label: 'Videos', group: 'moderation', icon: 'video', page: 'videos', access: need('videos.manage'), keywords: 'stories my day clips reactions likes shares most loved contest competition winner watch who may post members' },
  { id: 'picture-checks', label: 'Picture checks', group: 'moderation', icon: 'image', page: 'picture-checks', access: need('moderation.act'), keywords: 'pictures photos images held uploads nudity gore refused asked reported review approve remove' },
  { id: 'appeals', label: 'Appeals', group: 'moderation', icon: 'scale', page: 'appeals', access: need('moderation.act'), keywords: 'review standing sanctions' },
  { id: 'ban-approvals', label: 'Ban approvals', group: 'moderation', icon: 'gavel', page: 'ban-approvals', access: need('moderation.act'), keywords: 'permanent ban second admin' },
  { id: 'possible-returns', label: 'Possible returns', group: 'moderation', icon: 'returns', page: 'possible-returns', access: need('moderation.act'), keywords: 'same person evasion new account held hold device returning' },
  { id: 'aimod', label: 'Automated flags', group: 'moderation', icon: 'shield-alert', page: 'aimod', access: need('moderation.act'), keywords: 'ai text image flags' },
  { id: 'antibot', label: 'Bot flags', group: 'moderation', icon: 'bot', page: 'antibot', access: need('antibot.review'), keywords: 'antibot spam bots' },
  { id: 'feedback', label: 'Feedback', group: 'moderation', icon: 'star', page: 'feedback', access: need('feedback.read'), keywords: 'ratings stars reviews inbox' },
  { id: 'playbook', label: 'Playbook', group: 'moderation', icon: 'notebook', page: 'playbook', access: need('moderation.act'), keywords: 'csam self-harm child safety how to help' },
  { id: 'safety-reviews', label: 'Safety reviews', group: 'moderation', icon: 'lifebuoy', page: 'safety-reviews', access: need('moderation.act'), keywords: 'read letters private messages chats dm review grant police legal request child safety' },

  { id: 'lessons', label: 'Lessons', group: 'content', icon: 'book', page: 'lessons', access: need('content.edit'), keywords: 'content exercises courses' },
  { id: 'stories', label: 'Stories', group: 'content', icon: 'story', page: 'stories', access: need('stories.edit'), keywords: 'reading quiz' },
  { id: 'tags', label: 'Profile tags', group: 'content', icon: 'tag', page: 'tags', access: need('tags.manage'), keywords: 'identity titles labels' },
  { id: 'events', label: 'Live events', group: 'content', icon: 'calendar', page: 'events', access: need('events.manage'), keywords: 'quests seasonal newroz' },
  { id: 'logo-days', label: 'Logo days', group: 'content', icon: 'face', page: 'logo-days', access: need('logo.manage'), keywords: 'hevalo icon festive newroz yelda flag language day mood face' },

  { id: 'words', label: 'Words & dictionary', group: 'games', icon: 'words', page: 'words', access: need('words.edit'), keywords: 'word pool import wiktionary' },
  { id: 'wordle', label: 'Peyvok', group: 'games', icon: 'grid', page: 'wordle', access: need('words.edit'), keywords: 'coverage word game' },
  { id: 'rhyme', label: 'Rhyme', group: 'games', icon: 'rhyme', page: 'rhyme', access: need('words.edit'), keywords: 'rhymes base words' },
  { id: 'race', label: 'Race texts', group: 'games', icon: 'keyboard', page: 'race', access: need('words.edit'), keywords: 'typing race' },
  { id: 'game-content', label: 'Learning game content', title: 'Game content', group: 'games', icon: 'game', page: 'game-content', access: need('content.edit'), keywords: 'learning games sentences passages cards review readiness import build a sentence' },

  { id: 'leagues', label: 'Leagues', group: 'progress', icon: 'trophy', page: 'leagues', access: need('progress.manage'), keywords: 'weekly groups settle merge promotion xp rankings' },
  { id: 'badges', label: 'Badges', group: 'progress', icon: 'award', page: 'badges', access: need('progress.manage'), keywords: 'achievements rarity catalogue award revoke' },

  { id: 'economy', label: 'Overview', title: 'Economy', group: 'economy', icon: 'coins', page: 'economy', access: need('economy.view'), keywords: 'economy supply drift zer' },
  { id: 'shop', label: 'Shop', group: 'economy', icon: 'store', page: 'shop', access: need('shop.manage'), keywords: 'items prices catalogue' },
  { id: 'pictures', label: 'Pictures', group: 'economy', icon: 'image', page: 'pictures', access: need('shop.manage'), keywords: 'art images badges emblems frames avatars icons replace upload customise events' },
  { id: 'earn-rules', label: 'Earn rules', group: 'economy', icon: 'earn', page: 'earn-rules', access: need('earn.manage'), keywords: 'earning zer promotion tournament' },
  { id: 'fraud', label: 'Fraud', group: 'economy', icon: 'alert', page: 'fraud', access: need('fraud.review'), keywords: 'purchases holds iap' },
  { id: 'approvals', label: 'Approvals', group: 'economy', icon: 'approve', page: 'approvals', access: need('config.approve'), keywords: 'config second admin pending' },

  { id: 'flags', label: 'Feature flags', group: 'settings', icon: 'toggle', page: 'flags', access: need('flags.manage'), keywords: 'experiments a/b tests' },
  { id: 'offline', label: 'Offline mode', group: 'settings', icon: 'offline', page: 'offline', access: need('maintenance.manage'), keywords: 'maintenance downtime take down closed outage pause message' },
  { id: 'app-updates', label: 'App updates', group: 'settings', icon: 'phone', page: 'app-updates', access: need('appversion.manage'), keywords: 'phone version force update minimum latest store outdated old app' },
  { id: 'security-log', label: 'Security log', group: 'settings', icon: 'shield', page: 'security-log', access: need('security.view'), keywords: 'hacks attacks sign-ins failed logins lockouts alerts intruders suspicious' },
  { id: 'audit', label: 'Audit log', group: 'settings', icon: 'history', page: 'audit', access: need('audit.view'), keywords: 'history trail admin changes' },
  { id: 'access-log', label: 'Access log', group: 'settings', icon: 'eye', page: 'access-log', access: need('messages.grant'), keywords: 'who read letters private messages chats safety reviews transparency' },
  { id: 'trusted-networks', label: 'Trusted networks', group: 'settings', icon: 'globe', page: 'trusted-networks', access: need('networks.manage'), keywords: 'school class shared address sign-up limit allow list' },
  { id: 'security', label: 'My security', group: 'settings', icon: 'lock', page: 'security', access: { anyone: true }, keywords: '2fa two-factor authenticator' },
  { id: 'system', label: 'System', group: 'settings', icon: 'gear', page: 'system', access: need('system.view'), keywords: 'jobs leaderboards push media storage' },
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
    const hay = `${n.label} ${n.title ?? ''} ${groupLabel(n.group)} ${n.keywords ?? ''}`.toLowerCase();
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
