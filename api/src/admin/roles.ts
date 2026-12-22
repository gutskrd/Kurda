/** The staff roles the API's guards and session read, kept in shared so the admin console reads the same lists. */
export {
  ADMIN_ROLES,
  LEGACY_ADMIN_ROLE,
  PRIVILEGED_ROLES,
  VOICE_ACTOR_ROLE,
  isAdmin,
  isAdminRole,
  isPrivileged,
  type AdminRole,
} from '@kurda/shared';
