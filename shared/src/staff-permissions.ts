/**
 * What each member of staff may see and do in the console. A permission opens one family of console pages and the API
 * routes behind them. A role brings a preset of permissions, and the owner may add or take away single permissions for
 * one person on the Team page, for a while or until changed, the recording ones limited to chosen voices if wished.
 * The API checks every request against `staffAccess`; the console only hides what the API would refuse.
 */
import { isPrivileged, LEGACY_ADMIN_ROLE, VOICE_ACTOR_ROLE } from './admin-roles.js';

export const PERMISSION_GROUPS = [
  { key: 'overview', label: 'Overview' },
  { key: 'record', label: 'Recording' },
  { key: 'people', label: 'People' },
  { key: 'moderation', label: 'Moderation' },
  { key: 'content', label: 'Content' },
  { key: 'games', label: 'Games' },
  { key: 'progress', label: 'Leagues and badges' },
  { key: 'economy', label: 'Economy' },
  { key: 'settings', label: 'Settings' },
] as const;
export type PermissionGroup = (typeof PERMISSION_GROUPS)[number]['key'];

interface PermissionSpec {
  key: string;
  group: PermissionGroup;
  label: string;
  hint: string;
  /** May be limited to some voices: the recording permissions. */
  voices?: true;
  /** Only the owner holds it; it cannot be given to anyone. */
  ownerOnly?: true;
  /** Hard to undo or reaching private data: the Team page marks it. */
  sensitive?: true;
}

export const PERMISSIONS = [
  { key: 'analytics.view', group: 'overview', label: 'See analytics', hint: 'Dashboards, retention and experiment results.' },
  { key: 'notes.use', group: 'overview', label: 'Notes', hint: 'Read and write the team’s notes, and keep private ones.' },

  { key: 'audio.listen', group: 'record', label: 'Hear recordings', hint: 'Open the recording studio: every recording and what is still missing.' },
  { key: 'audio.record', group: 'record', label: 'Record and send takes', hint: 'Record lines and upload takes, for every voice or only the chosen ones.', voices: true },
  { key: 'audio.remove', group: 'record', label: 'Remove takes', hint: 'Delete a recording so the line can be recorded again.', voices: true },
  { key: 'audio.characters', group: 'record', label: 'Speakers and mouth timing', hint: 'Choose which character says a recording and set its lip-sync.' },

  { key: 'users.view', group: 'people', label: 'Look people up', hint: 'Search accounts and open a person’s page.' },
  { key: 'users.rename', group: 'people', label: 'Free username changes', hint: 'Send someone a free change of their username.' },
  { key: 'users.details', group: 'people', label: 'Correct names and email addresses', hint: 'Fix someone’s name, username or email address when they ask for it.', sensitive: true },
  { key: 'users.age', group: 'people', label: 'Correct a birth month', hint: 'Fix someone’s age; under 13 closes the account at once.', sensitive: true },
  { key: 'email.read', group: 'people', label: 'Support inbox', hint: 'Read and answer email sent to support.' },
  { key: 'email.settings', group: 'people', label: 'Email sending', hint: 'See and change how Hevalo sends email.' },
  { key: 'people.welcome', group: 'people', label: 'Welcome newcomers', hint: 'See first posts nobody has answered yet, and answer them by name.' },
  { key: 'certificates.manage', group: 'people', label: 'Certificates', hint: 'Look up and withdraw course certificates.' },

  { key: 'moderation.act', group: 'moderation', label: 'Moderation', hint: 'The queue, cases, picture checks, sanctions and appeals.' },
  { key: 'moderation.hold', group: 'moderation', label: 'Legal holds', hint: 'Keep a case’s evidence past its year for a court or the police.', sensitive: true },
  { key: 'messages.grant', group: 'moderation', label: 'Open private messages', hint: 'Open a safety review of letters and chats, and read its access log.', ownerOnly: true, sensitive: true },
  { key: 'videos.manage', group: 'moderation', label: 'Videos', hint: 'The videos people share on their day: their numbers, watching them, and who may share one.' },
  { key: 'antibot.review', group: 'moderation', label: 'Bot flags', hint: 'Accounts the bot checks have flagged.' },
  { key: 'feedback.read', group: 'moderation', label: 'Feedback', hint: 'Ratings and messages people send from the apps.' },

  { key: 'content.edit', group: 'content', label: 'Write lessons and game content', hint: 'Drafts of lessons and the learning games’ sentences, passages and cards.' },
  { key: 'content.publish', group: 'content', label: 'Publish lessons and game content', hint: 'Review drafts and put them live for learners.' },
  { key: 'stories.edit', group: 'content', label: 'Stories', hint: 'Write, edit and publish the reading stories.' },
  { key: 'tags.manage', group: 'content', label: 'Profile tags', hint: 'The tags people can show on their profile.' },
  { key: 'events.manage', group: 'content', label: 'Live events and tournaments', hint: 'Seasonal events, quests and tournaments.' },
  { key: 'logo.manage', group: 'content', label: 'Logo days', hint: 'Which of Hevalo’s faces the app’s logo wears, and when.' },

  { key: 'words.edit', group: 'games', label: 'Words and word games', hint: 'The word pool, Peyvok, rhymes and typing race texts.' },
  { key: 'dictionary.import', group: 'games', label: 'Import the dictionary', hint: 'Replace the dictionary from a file. There is no undo.', sensitive: true },

  { key: 'progress.manage', group: 'progress', label: 'Leagues and badges', hint: 'Settle leagues, set badge rarity, award and take back badges.' },

  { key: 'economy.view', group: 'economy', label: 'Economy overview', hint: 'Supply, spending and drift of Zêr and gems.' },
  { key: 'economy.adjust', group: 'economy', label: 'Change wallets and items', hint: 'Give or take Zêr, items and Hevalo+ for one person.', sensitive: true },
  { key: 'shop.manage', group: 'economy', label: 'Shop and pictures', hint: 'Shop items, bundles, store packs and the app’s pictures.' },
  { key: 'earn.manage', group: 'economy', label: 'Earn rules', hint: 'How much Zêr each thing pays.' },
  { key: 'fraud.review', group: 'economy', label: 'Fraud', hint: 'Decide purchases held for a fraud check.' },
  { key: 'config.approve', group: 'economy', label: 'Approvals', hint: 'Propose changes and approve another admin’s.' },

  { key: 'flags.manage', group: 'settings', label: 'Feature flags', hint: 'Switch features on and off and run experiments.' },
  { key: 'system.view', group: 'settings', label: 'System', hint: 'Jobs, leaderboards, test notifications and storage.' },
  { key: 'maintenance.manage', group: 'settings', label: 'Offline mode', hint: 'Take Hevalo offline with a message, and bring it back.', sensitive: true },
  { key: 'appversion.manage', group: 'settings', label: 'App updates', hint: 'The newest and the oldest phone app versions allowed.', sensitive: true },
  { key: 'security.view', group: 'settings', label: 'Security log', hint: 'Sign-ins, failed codes, lockouts and alerts.' },
  { key: 'audit.view', group: 'settings', label: 'Audit and access logs', hint: 'Every staff action, and who read private messages.' },
  { key: 'networks.manage', group: 'settings', label: 'Trusted networks', hint: 'Shared school addresses allowed more sign-ups.' },
  { key: 'team.manage', group: 'settings', label: 'Team and permissions', hint: 'Add staff and choose what each can see and do.', ownerOnly: true, sensitive: true },
] as const satisfies readonly PermissionSpec[];

export type Permission = (typeof PERMISSIONS)[number]['key'];
export type PermissionDef = PermissionSpec & { key: Permission };

const BY_KEY: ReadonlyMap<string, PermissionDef> = new Map(PERMISSIONS.map((p) => [p.key, p as PermissionDef]));
export const PERMISSION_KEYS: readonly Permission[] = PERMISSIONS.map((p) => p.key);

export function isPermission(key: string): key is Permission {
  return BY_KEY.has(key);
}

export function permissionDef(key: Permission): PermissionDef {
  return BY_KEY.get(key)!;
}

/** The recording permissions, which may be limited to some voices. */
export type VoicePermission = 'audio.record' | 'audio.remove';
export const VOICE_PERMISSIONS: readonly VoicePermission[] = ['audio.record', 'audio.remove'];

export function isVoicePermission(key: string): key is VoicePermission {
  return (VOICE_PERMISSIONS as readonly string[]).includes(key);
}

/** The owner's role: every permission, always, and nothing on the Team page can narrow it. */
export const OWNER_ROLE = 'superadmin';

/** The roles the Team page gives and takes away; the owner's and the legacy role are set only on the server. */
export const TEAM_ROLES = ['content_editor', 'moderator', 'support', 'voice_actor'] as const;
export type TeamRole = (typeof TEAM_ROLES)[number];

/**
 * What each role brings before anything is added or taken away for one person. A voice actor records only the voices
 * linked to their account.
 */
const ROLE_PRESETS: Readonly<Record<string, readonly Permission[]>> = {
  [LEGACY_ADMIN_ROLE]: [
    'analytics.view',
    'notes.use',
    'audio.listen',
    'audio.record',
    'audio.remove',
    'audio.characters',
    'email.read',
    'email.settings',
    'people.welcome',
    'certificates.manage',
    'moderation.act',
    'videos.manage',
    'antibot.review',
    'feedback.read',
    'stories.edit',
    'tags.manage',
    'events.manage',
    'words.edit',
    'dictionary.import',
    'progress.manage',
    'economy.view',
    'shop.manage',
    'earn.manage',
    'fraud.review',
    'config.approve',
    'flags.manage',
    'system.view',
  ],
  content_editor: ['notes.use', 'audio.listen', 'audio.record', 'audio.remove', 'audio.characters', 'content.edit', 'content.publish', 'stories.edit', 'words.edit'],
  moderator: ['notes.use', 'users.view', 'users.rename', 'people.welcome', 'moderation.act', 'videos.manage', 'feedback.read'],
  support: ['notes.use', 'users.view', 'users.rename', 'email.read', 'people.welcome', 'feedback.read'],
  [VOICE_ACTOR_ROLE]: ['audio.record'],
  founder: ['tags.manage'],
};

/** Roles whose preset limits recording to the person's own voices rather than every voice. */
const OWN_VOICES_ROLES: readonly string[] = [VOICE_ACTOR_ROLE];

/** What a role brings by itself, in catalogue order. */
export function rolePreset(role: string): Permission[] {
  if (role === OWNER_ROLE) return [...PERMISSION_KEYS];
  const set = new Set(ROLE_PRESETS[role] ?? []);
  return PERMISSION_KEYS.filter((p) => set.has(p));
}

/** Which voices a recording permission covers: all of them, the person's own linked voices, or the ones listed. */
export type VoiceScope = 'all' | 'own' | readonly string[];

/** One per-person change the owner made on the Team page. */
export interface PermissionChange {
  permission: Permission;
  effect: 'allow' | 'deny';
  /** For a recording permission: only these voices; null for every voice. */
  voices: readonly string[] | null;
  /** ISO time it lapses; null until changed. */
  expiresAt: string | null;
}

export interface StaffAccess {
  /** Holds the owner's role: everything, whatever the changes say. */
  owner: boolean;
  permissions: Permission[];
  /** For each recording permission held, the voices it covers. */
  voices: Partial<Record<VoicePermission, VoiceScope>>;
}

/** The longest a change on the Team page may run before it lapses on its own. */
export const PERMISSION_CHANGE_MAX_DAYS = 366;
/** The most voices one recording permission may be limited to. */
export const PERMISSION_VOICES_MAX = 20;

/** One change the Team page sends: give, take away, or go back to what the person's roles bring ('inherit'). */
export interface PermissionChangeRequest {
  permission: string;
  effect: 'allow' | 'deny' | 'inherit';
  voices?: readonly string[] | null;
  expiresAt?: string | null;
}

export type PermissionChangeProblem = 'UNKNOWN_PERMISSION' | 'DUPLICATE' | 'OWNER_ONLY' | 'VOICES_NOT_ALLOWED' | 'BAD_EXPIRY';

/**
 * Why a batch of changes cannot be saved, or null when it can: every permission known and named once, none of the
 * owner's own, voices only on a recording permission being given, and an end time in the future within the limit.
 */
export function permissionChangeProblem(
  changes: readonly PermissionChangeRequest[],
  now: number = Date.now(),
): { code: PermissionChangeProblem; permission: string } | null {
  const seen = new Set<string>();
  for (const c of changes) {
    if (!isPermission(c.permission)) return { code: 'UNKNOWN_PERMISSION', permission: c.permission };
    if (seen.has(c.permission)) return { code: 'DUPLICATE', permission: c.permission };
    seen.add(c.permission);
    if (permissionDef(c.permission).ownerOnly) return { code: 'OWNER_ONLY', permission: c.permission };
    const voices = c.voices ?? null;
    if (voices !== null && (c.effect !== 'allow' || !isVoicePermission(c.permission) || voices.length < 1 || voices.length > PERMISSION_VOICES_MAX)) {
      return { code: 'VOICES_NOT_ALLOWED', permission: c.permission };
    }
    const ends = c.expiresAt ?? null;
    if (ends !== null) {
      const at = Date.parse(ends);
      if (c.effect === 'inherit' || !Number.isFinite(at) || at <= now || at > now + PERMISSION_CHANGE_MAX_DAYS * 86_400_000) {
        return { code: 'BAD_EXPIRY', permission: c.permission };
      }
    }
  }
  return null;
}

/** Whether a change still applies at `now` (milliseconds). */
export function changeLive(change: Pick<PermissionChange, 'expiresAt'>, now: number): boolean {
  return change.expiresAt === null || Date.parse(change.expiresAt) > now;
}

/**
 * The permissions a person holds: the union of their roles' presets, then the owner's live changes (a deny takes a
 * permission away, an allow adds it, with its voices). An owner-only permission is never added by a change, and an
 * account without a staff role holds nothing, whatever was once set for it.
 */
export function staffAccess(roles: readonly string[], changes: readonly PermissionChange[], now: number = Date.now()): StaffAccess {
  if (roles.includes(OWNER_ROLE)) {
    return { owner: true, permissions: [...PERMISSION_KEYS], voices: { 'audio.record': 'all', 'audio.remove': 'all' } };
  }
  if (!isPrivileged(roles)) return { owner: false, permissions: [], voices: {} };
  const held = new Set<Permission>();
  const voices: Partial<Record<VoicePermission, VoiceScope>> = {};
  for (const role of roles) {
    for (const p of rolePreset(role)) {
      held.add(p);
      if (isVoicePermission(p)) voices[p] = OWN_VOICES_ROLES.includes(role) && voices[p] !== 'all' ? 'own' : 'all';
    }
  }
  for (const c of changes) {
    if (!changeLive(c, now) || !isPermission(c.permission)) continue;
    if (c.effect === 'deny') {
      held.delete(c.permission);
      if (isVoicePermission(c.permission)) delete voices[c.permission];
    } else if (!permissionDef(c.permission).ownerOnly) {
      held.add(c.permission);
      if (isVoicePermission(c.permission)) voices[c.permission] = c.voices === null ? 'all' : [...c.voices];
    }
  }
  return { owner: false, permissions: PERMISSION_KEYS.filter((p) => held.has(p)), voices };
}

/** The voice ids a scope covers, given the person's own linked voices; null for every voice. */
export function scopeVoices(scope: VoiceScope | undefined, ownVoices: readonly string[]): readonly string[] | null {
  if (scope === undefined) return [];
  if (scope === 'all') return null;
  if (scope === 'own') return ownVoices;
  return scope;
}
