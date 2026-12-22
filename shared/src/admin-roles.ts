/**
 * The staff roles: who counts as staff at all, and so must clear the console's second factor. What each role may do is
 * its preset of permissions (staff-permissions.ts), which the API checks on every request.
 */

export const ADMIN_ROLES = ['superadmin', 'content_editor', 'moderator', 'support'] as const;
export type AdminRole = (typeof ADMIN_ROLES)[number];

/** The legacy catch-all role, whose preset keeps what it reached before permissions; any staff check must count it. */
export const LEGACY_ADMIN_ROLE = 'admin';

/**
 * Someone who only records for the course: the "Record by person" page and its uploads, for the voices linked to the
 * account (api/src/recording). Not in ADMIN_ROLES, as `isAdmin` means a full staff role; its preset is recording alone.
 */
export const VOICE_ACTOR_ROLE = 'voice_actor';

/**
 * Every role that can reach anything under /admin, and so must clear 2FA. 'founder' curates tags through /admin/tags
 * and the voice actor records through /admin/recording and the upload routes. Deliberately no exceptions: a role
 * reaching staff surface without 2FA is the hole the gate closes.
 */
export const PRIVILEGED_ROLES: readonly string[] = [...ADMIN_ROLES, LEGACY_ADMIN_ROLE, 'founder', VOICE_ACTOR_ROLE];

/** True if the user can reach admin surface at all (RBAC role or the legacy one). */
export function isPrivileged(roles: readonly string[]): boolean {
  return roles.some((r) => PRIVILEGED_ROLES.includes(r));
}

export function isAdminRole(role: string): role is AdminRole {
  return (ADMIN_ROLES as readonly string[]).includes(role);
}

/** True if any of the user's roles is an admin role. */
export function isAdmin(roles: readonly string[]): boolean {
  return roles.some(isAdminRole);
}
