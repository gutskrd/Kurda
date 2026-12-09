/** The admin roles and capabilities the API's guards check, kept in shared so the admin console's nav reads the same lists. */
export {
  ADMIN_ROLES,
  CAPABILITIES,
  LEGACY_ADMIN_ROLE,
  PRIVILEGED_ROLES,
  PROGRESS_TOOL_ROLES,
  VOICE_ACTOR_ROLE,
  capabilitiesFor,
  hasCapability,
  isAdmin,
  isAdminRole,
  isPrivileged,
  type AdminRole,
  type Capability,
} from '@kurda/shared';
