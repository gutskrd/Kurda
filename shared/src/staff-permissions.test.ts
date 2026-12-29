import { describe, expect, it } from 'vitest';
import {
  PERMISSION_GROUPS,
  PERMISSION_KEYS,
  PERMISSIONS,
  permissionChangeProblem,
  permissionDef,
  rolePreset,
  scopeVoices,
  staffAccess,
  TEAM_ROLES,
  type PermissionChange,
} from './staff-permissions.js';

const NOW = Date.parse('2026-12-20T12:00:00Z');
const change = (c: Partial<PermissionChange> & Pick<PermissionChange, 'permission' | 'effect'>): PermissionChange => ({ voices: null, expiresAt: null, ...c });

describe('the permission catalogue', () => {
  it('names each permission once, in a known group, with words for the Team page', () => {
    expect(new Set(PERMISSION_KEYS).size).toBe(PERMISSIONS.length);
    const groups = PERMISSION_GROUPS.map((g) => g.key) as string[];
    for (const p of PERMISSIONS) {
      expect(groups).toContain(p.group);
      expect(p.label.length).toBeGreaterThan(3);
      expect(p.hint).toMatch(/\.$/);
    }
  });

  it('keeps the Team page and private messages for the owner alone', () => {
    const ownerOnly = PERMISSIONS.filter((p) => 'ownerOnly' in p).map((p) => p.key);
    expect(ownerOnly.sort()).toEqual(['messages.grant', 'team.manage']);
  });

  it('limits only the recording permissions to voices', () => {
    expect(PERMISSIONS.filter((p) => 'voices' in p).map((p) => p.key)).toEqual(['audio.record', 'audio.remove']);
  });
});

describe('role presets', () => {
  it('gives the owner everything', () => {
    expect(rolePreset('superadmin')).toEqual([...PERMISSION_KEYS]);
  });

  it('gives each role its pages', () => {
    expect(rolePreset('moderator')).toEqual(['notes.use', 'users.view', 'users.rename', 'people.welcome', 'moderation.act', 'videos.manage', 'feedback.read']);
    expect(rolePreset('support')).toEqual(['notes.use', 'users.view', 'users.rename', 'email.read', 'people.welcome', 'feedback.read']);
    expect(rolePreset('voice_actor')).toEqual(['audio.record']);
    expect(rolePreset('founder')).toEqual(['tags.manage']);
    expect(rolePreset('content_editor')).toEqual(
      expect.arrayContaining(['audio.listen', 'audio.record', 'content.edit', 'content.publish', 'stories.edit', 'words.edit']),
    );
    expect(rolePreset('content_editor')).not.toContain('dictionary.import');
    expect(rolePreset('admin')).toEqual(expect.arrayContaining(['analytics.view', 'moderation.act', 'shop.manage', 'dictionary.import']));
    expect(rolePreset('admin')).not.toContain('users.view');
    expect(rolePreset('admin')).not.toContain('content.edit');
  });

  it('never presets an owner-only permission to anyone but the owner', () => {
    for (const role of [...TEAM_ROLES, 'admin', 'founder']) {
      expect(rolePreset(role).filter((p) => 'ownerOnly' in permissionDef(p))).toEqual([]);
    }
  });

  it('gives a member nothing', () => {
    expect(rolePreset('user')).toEqual([]);
  });
});

describe('staff access', () => {
  it('is the union of the roles’ presets', () => {
    const access = staffAccess(['moderator', 'support'], [], NOW);
    expect(access.permissions).toEqual(['notes.use', 'users.view', 'users.rename', 'email.read', 'people.welcome', 'moderation.act', 'videos.manage', 'feedback.read']);
    expect(access.owner).toBe(false);
  });

  it('adds and takes away single permissions for one person', () => {
    const access = staffAccess(
      ['moderator'],
      [change({ permission: 'analytics.view', effect: 'allow' }), change({ permission: 'feedback.read', effect: 'deny' })],
      NOW,
    );
    expect(access.permissions).toContain('analytics.view');
    expect(access.permissions).not.toContain('feedback.read');
  });

  it('lets a change lapse at its time', () => {
    const lapsed = change({ permission: 'analytics.view', effect: 'allow', expiresAt: '2026-12-20T11:59:59Z' });
    const live = change({ permission: 'fraud.review', effect: 'allow', expiresAt: '2026-12-21T00:00:00Z' });
    const access = staffAccess(['support'], [lapsed, live], NOW);
    expect(access.permissions).not.toContain('analytics.view');
    expect(access.permissions).toContain('fraud.review');
  });

  it('never hands out an owner-only permission, whatever a change says', () => {
    const access = staffAccess(['moderator'], [change({ permission: 'team.manage', effect: 'allow' }), change({ permission: 'messages.grant', effect: 'allow' })], NOW);
    expect(access.permissions).not.toContain('team.manage');
    expect(access.permissions).not.toContain('messages.grant');
  });

  it('cannot narrow the owner', () => {
    const access = staffAccess(['superadmin'], [change({ permission: 'audit.view', effect: 'deny' })], NOW);
    expect(access.owner).toBe(true);
    expect(access.permissions).toEqual([...PERMISSION_KEYS]);
  });

  it('gives an account without a staff role nothing, whatever was once set for it', () => {
    expect(staffAccess(['user'], [change({ permission: 'analytics.view', effect: 'allow' })], NOW).permissions).toEqual([]);
  });

  it('records every voice for the studio’s roles and only their own for a voice actor', () => {
    expect(staffAccess(['content_editor'], [], NOW).voices['audio.record']).toBe('all');
    expect(staffAccess(['voice_actor'], [], NOW).voices['audio.record']).toBe('own');
    expect(staffAccess(['voice_actor', 'content_editor'], [], NOW).voices['audio.record']).toBe('all');
    expect(staffAccess(['content_editor', 'voice_actor'], [], NOW).voices['audio.record']).toBe('all');
  });

  it('limits recording to the voices the owner chose', () => {
    const access = staffAccess(['content_editor'], [change({ permission: 'audio.record', effect: 'allow', voices: ['hamo', 'narrator-kmr'] })], NOW);
    expect(access.voices['audio.record']).toEqual(['hamo', 'narrator-kmr']);
    expect(access.voices['audio.remove']).toBe('all');
    const denied = staffAccess(['content_editor'], [change({ permission: 'audio.remove', effect: 'deny' })], NOW);
    expect(denied.permissions).not.toContain('audio.remove');
    expect(denied.voices['audio.remove']).toBeUndefined();
  });

  it('turns a scope into voice ids', () => {
    expect(scopeVoices('all', ['hamo'])).toBeNull();
    expect(scopeVoices('own', ['hamo'])).toEqual(['hamo']);
    expect(scopeVoices(['xezal'], ['hamo'])).toEqual(['xezal']);
    expect(scopeVoices(undefined, ['hamo'])).toEqual([]);
  });
});

describe('checking a batch of changes before it is saved', () => {
  const day = 86_400_000;
  const at = (ms: number): string => new Date(NOW + ms).toISOString();

  it('takes ordinary gives, take-aways and resets, with voices and an end time where they belong', () => {
    expect(
      permissionChangeProblem(
        [
          { permission: 'audio.record', effect: 'allow', voices: ['hamo', 'xezo'], expiresAt: at(30 * day) },
          { permission: 'economy.adjust', effect: 'deny', expiresAt: at(day) },
          { permission: 'users.view', effect: 'inherit' },
        ],
        NOW,
      ),
    ).toBeNull();
  });

  it('refuses an unknown permission, the same one twice, and the owner’s own', () => {
    expect(permissionChangeProblem([{ permission: 'root.all', effect: 'allow' }], NOW)?.code).toBe('UNKNOWN_PERMISSION');
    expect(permissionChangeProblem([{ permission: 'users.view', effect: 'allow' }, { permission: 'users.view', effect: 'deny' }], NOW)?.code).toBe('DUPLICATE');
    expect(permissionChangeProblem([{ permission: 'team.manage', effect: 'allow' }], NOW)).toEqual({ code: 'OWNER_ONLY', permission: 'team.manage' });
    expect(permissionChangeProblem([{ permission: 'messages.grant', effect: 'deny' }], NOW)?.code).toBe('OWNER_ONLY');
  });

  it('keeps voices to a recording permission being given', () => {
    expect(permissionChangeProblem([{ permission: 'users.view', effect: 'allow', voices: ['hamo'] }], NOW)?.code).toBe('VOICES_NOT_ALLOWED');
    expect(permissionChangeProblem([{ permission: 'audio.record', effect: 'deny', voices: ['hamo'] }], NOW)?.code).toBe('VOICES_NOT_ALLOWED');
    expect(permissionChangeProblem([{ permission: 'audio.record', effect: 'allow', voices: [] }], NOW)?.code).toBe('VOICES_NOT_ALLOWED');
  });

  it('wants an end time in the future and within the year', () => {
    expect(permissionChangeProblem([{ permission: 'users.view', effect: 'allow', expiresAt: at(-1) }], NOW)?.code).toBe('BAD_EXPIRY');
    expect(permissionChangeProblem([{ permission: 'users.view', effect: 'allow', expiresAt: at(400 * day) }], NOW)?.code).toBe('BAD_EXPIRY');
    expect(permissionChangeProblem([{ permission: 'users.view', effect: 'allow', expiresAt: 'soon' }], NOW)?.code).toBe('BAD_EXPIRY');
    expect(permissionChangeProblem([{ permission: 'users.view', effect: 'inherit', expiresAt: at(day) }], NOW)?.code).toBe('BAD_EXPIRY');
  });
});
