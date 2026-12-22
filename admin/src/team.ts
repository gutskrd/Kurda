/**
 * The Team page as data: what GET /admin/team answers, each person's switches as the owner left them, and the batch of
 * changes to send (PUT /admin/team/:id/permissions) worked out against what the person's roles bring, kept apart from
 * the page so it tests without a browser. A switch put back to what the roles give sends 'inherit', so nothing is kept
 * that would outlive a later change of role.
 */
import {
  isVoicePermission,
  OWNER_ROLE,
  PERMISSION_GROUPS,
  PERMISSIONS,
  rolePreset,
  staffAccess,
  type Permission,
  type PermissionChangeRequest,
  type PermissionDef,
  type TeamRole,
  type VoicePermission,
  type VoiceScope,
} from '@kurda/shared';

export interface TeamMember {
  id: string;
  username: string;
  displayName: string | null;
  roles: string[];
  owner: boolean;
  changes: number;
  /** What they hold now: their roles' presets with the owner's changes applied. */
  permissions: Permission[];
  voices: string[];
  passkeys: number;
  authenticator: boolean;
  lastSeenAt: string | null;
  consoleAllowed: boolean;
  banned: boolean;
}

export interface TeamChange {
  permission: Permission;
  effect: 'allow' | 'deny';
  voices: string[] | null;
  expiresAt: string | null;
  setAt: string;
  setBy: string | null;
  live: boolean;
}

export interface TeamPerson {
  member: TeamMember;
  changes: TeamChange[];
  access: { permissions: Permission[]; voices: Partial<Record<VoicePermission, VoiceScope>> };
  history: Array<{ action: string; reason: string; by: string | null; at: string; meta: unknown }>;
}

/** The team roles in the order the page offers them, in the words it uses. */
export const ROLE_TEXT: Record<string, { label: string; hint: string }> = {
  superadmin: { label: 'Owner', hint: 'Everything, always.' },
  content_editor: { label: 'Content editor', hint: 'Lessons, stories, words and the recording studio.' },
  moderator: { label: 'Moderator', hint: 'The moderation queue, looking people up and feedback.' },
  support: { label: 'Support', hint: 'Looking people up, the support inbox and feedback.' },
  voice_actor: { label: 'Voice actor', hint: 'Records the lines of the voices linked to them, and nothing else.' },
  admin: { label: 'Admin', hint: 'The older all-round role, set on the server.' },
  founder: { label: 'Founder', hint: 'Profile tags, set on the server.' },
};

export const roleLabel = (role: string): string => ROLE_TEXT[role]?.label ?? role;

/** One switch on a person's page: whether the permission is held, and for a recording one, which voices. */
export interface Switch {
  on: boolean;
  voices: VoiceScope;
}

export type Draft = Partial<Record<Permission, Switch>>;

/** What the person's roles bring by themselves: the switches before any change. */
export function presetOf(roles: readonly string[]): Draft {
  const base = staffAccess(roles, []);
  return Object.fromEntries(
    PERMISSIONS.map((p) => [p.key, { on: base.permissions.includes(p.key), voices: (isVoicePermission(p.key) && base.voices[p.key]) || 'all' }]),
  ) as Draft;
}

/** The switches as saved: what the person holds now. */
export function savedOf(person: TeamPerson): Draft {
  return Object.fromEntries(
    PERMISSIONS.map((p) => [
      p.key,
      { on: person.access.permissions.includes(p.key), voices: (isVoicePermission(p.key) && person.access.voices[p.key]) || 'all' },
    ]),
  ) as Draft;
}

export function sameVoices(a: VoiceScope, b: VoiceScope): boolean {
  if (typeof a === 'string' || typeof b === 'string') return a === b;
  return a.length === b.length && [...a].sort().join() === [...b].sort().join();
}

export function sameSwitch(a: Switch | undefined, b: Switch | undefined, permission: Permission): boolean {
  if (!a || !b) return a === b;
  if (a.on !== b.on) return false;
  return !a.on || !isVoicePermission(permission) || sameVoices(a.voices, b.voices);
}

/**
 * The batch that turns the saved switches into the drafted ones: only permissions whose switch moved, each as a give,
 * a take-away, or a return to the roles' preset. `expiresAt` applies to every give and take-away in the batch.
 */
export function changesFor(person: TeamPerson, draft: Draft, expiresAt: string | null): PermissionChangeRequest[] {
  const preset = presetOf(person.member.roles);
  const saved = savedOf(person);
  const out: PermissionChangeRequest[] = [];
  for (const { key } of PERMISSIONS) {
    const want = draft[key];
    if (!want || sameSwitch(want, saved[key], key)) continue;
    if (sameSwitch(want, preset[key], key)) {
      out.push({ permission: key, effect: 'inherit' });
    } else if (want.on) {
      const voices = isVoicePermission(key) && Array.isArray(want.voices) ? [...want.voices] : null;
      out.push({ permission: key, effect: 'allow', voices, expiresAt });
    } else {
      out.push({ permission: key, effect: 'deny', expiresAt });
    }
  }
  return out;
}

/** The batch read back in words, for the confirmation before it is sent. */
export function describeChanges(changes: readonly PermissionChangeRequest[], voiceName: (id: string) => string = (id) => id): string[] {
  const label = (key: string): string => PERMISSIONS.find((p) => p.key === key)?.label ?? key;
  return changes.map((c) => {
    if (c.effect === 'inherit') return `${label(c.permission)}: back to what their roles give`;
    if (c.effect === 'deny') return `${label(c.permission)}: taken away`;
    const only = c.voices?.length ? ` (only ${c.voices.map(voiceName).join(', ')})` : '';
    return `${label(c.permission)}: given${only}`;
  });
}

/** The live change behind a switch, if the owner made one. */
export function changeOf(person: TeamPerson, permission: Permission): TeamChange | undefined {
  return person.changes.find((c) => c.live && c.permission === permission);
}

/** The catalogue in its groups, for the person's page. */
export function permissionGroups(): Array<{ key: string; label: string; items: PermissionDef[] }> {
  return PERMISSION_GROUPS.map((g) => ({ key: g.key, label: g.label, items: PERMISSIONS.filter((p) => p.group === g.key) as PermissionDef[] }));
}

/** How long a batch of changes lasts, as the page offers it. */
export const UNTIL_CHOICES = [
  { key: 'forever', label: 'Until changed', days: null },
  { key: 'day', label: 'For one day', days: 1 },
  { key: 'week', label: 'For a week', days: 7 },
  { key: 'month', label: 'For 30 days', days: 30 },
  { key: 'quarter', label: 'For 90 days', days: 90 },
] as const;
export type UntilKey = (typeof UNTIL_CHOICES)[number]['key'];

export function expiryFor(until: UntilKey, now: number = Date.now()): string | null {
  const days = UNTIL_CHOICES.find((c) => c.key === until)?.days ?? null;
  return days === null ? null : new Date(now + days * 86_400_000).toISOString();
}

/** The team roles a person holds, and those set only on the server, which the page shows but cannot change. */
export function splitRoles(roles: readonly string[]): { team: TeamRole[]; fixed: string[] } {
  const team = (['content_editor', 'moderator', 'support', 'voice_actor'] as const).filter((r) => roles.includes(r));
  return { team: [...team], fixed: roles.filter((r) => !(team as readonly string[]).includes(r) && r !== OWNER_ROLE) };
}

/** How the person proves it is them, in the words the list uses, and whether that is a worry. */
export function signInText(m: Pick<TeamMember, 'passkeys' | 'authenticator'>): { text: string; tone: 'ok' | 'warn' } {
  if (m.passkeys > 0) return { text: m.passkeys === 1 ? 'Passkey' : `${m.passkeys} passkeys`, tone: 'ok' };
  if (m.authenticator) return { text: 'Authenticator code', tone: 'ok' };
  return { text: 'No second step yet', tone: 'warn' };
}

/** A sentence on what the preset roles bring, for a person whose switches are all as their roles give. */
export function presetSummary(roles: readonly string[]): string {
  const held = new Set(roles.flatMap((r) => rolePreset(r)));
  return held.size === 0 ? 'Their roles bring nothing yet.' : `Their roles bring ${held.size} of ${PERMISSIONS.length} permissions.`;
}
