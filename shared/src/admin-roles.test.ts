import { describe, expect, it } from 'vitest';
import { isAdmin, isAdminRole, isPrivileged, PRIVILEGED_ROLES, VOICE_ACTOR_ROLE } from './admin-roles.js';

describe('admin roles', () => {
  it('recognizes admin roles', () => {
    expect(isAdminRole('superadmin')).toBe(true);
    expect(isAdminRole('moderator')).toBe(true);
    expect(isAdminRole('user')).toBe(false);
    expect(isAdmin(['user', 'support'])).toBe(true);
    expect(isAdmin(['user'])).toBe(false);
  });

  it('counts the legacy role, the founder and the voice actor as staff behind the second factor', () => {
    for (const role of ['admin', 'founder', VOICE_ACTOR_ROLE]) expect(isPrivileged([role])).toBe(true);
    expect(PRIVILEGED_ROLES).toContain(VOICE_ACTOR_ROLE);
    expect(isAdmin([VOICE_ACTOR_ROLE])).toBe(false);
    expect(isPrivileged(['user'])).toBe(false);
  });
});
