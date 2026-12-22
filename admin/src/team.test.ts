import { describe, expect, it } from 'vitest';
import { staffAccess, type PermissionChange } from '@kurda/shared';
import { changesFor, describeChanges, expiryFor, presetOf, savedOf, sameVoices, signInText, splitRoles, type Draft, type TeamPerson } from './team';

function personWith(roles: string[], changes: PermissionChange[] = []): TeamPerson {
  const access = staffAccess(roles, changes);
  return {
    member: {
      id: 'u1',
      username: 'rojda',
      displayName: null,
      roles,
      owner: false,
      changes: changes.length,
      permissions: access.permissions,
      voices: [],
      passkeys: 0,
      authenticator: true,
      lastSeenAt: null,
      consoleAllowed: true,
      banned: false,
    },
    changes: changes.map((c) => ({ ...c, voices: c.voices ? [...c.voices] : null, setAt: '2026-12-01T00:00:00Z', setBy: 'hamo', live: true })),
    access: { permissions: access.permissions, voices: access.voices },
    history: [],
  };
}

describe('the batch of changes the Team page sends', () => {
  it('sends nothing while every switch is as saved', () => {
    const person = personWith(['moderator']);
    expect(changesFor(person, savedOf(person), null)).toEqual([]);
  });

  it('gives and takes away single permissions, each with the chosen end', () => {
    const person = personWith(['moderator']);
    const draft: Draft = { ...savedOf(person), 'moderation.act': { on: false, voices: 'all' }, 'analytics.view': { on: true, voices: 'all' } };
    const ends = '2026-12-28T00:00:00.000Z';
    expect(changesFor(person, draft, ends)).toEqual([
      { permission: 'analytics.view', effect: 'allow', voices: null, expiresAt: ends },
      { permission: 'moderation.act', effect: 'deny', expiresAt: ends },
    ]);
  });

  it('limits a recording permission to the ticked voices', () => {
    const person = personWith(['moderator']);
    const draft: Draft = { ...savedOf(person), 'audio.record': { on: true, voices: ['xezo', 'hamo'] } };
    expect(changesFor(person, draft, null)).toEqual([{ permission: 'audio.record', effect: 'allow', voices: ['xezo', 'hamo'], expiresAt: null }]);
  });

  it('sends a return to the roles’ preset rather than a change equal to it', () => {
    const person = personWith(['moderator'], [{ permission: 'moderation.act', effect: 'deny', voices: null, expiresAt: null }]);
    expect(savedOf(person)['moderation.act']?.on).toBe(false);
    const draft: Draft = { ...savedOf(person), 'moderation.act': { on: true, voices: 'all' } };
    expect(changesFor(person, draft, null)).toEqual([{ permission: 'moderation.act', effect: 'inherit' }]);
  });

  it('treats a voice actor’s own voices as their preset', () => {
    const person = personWith(['voice_actor'], [{ permission: 'audio.record', effect: 'allow', voices: ['xezo'], expiresAt: null }]);
    expect(presetOf(['voice_actor'])['audio.record']).toEqual({ on: true, voices: 'own' });
    const draft: Draft = { ...savedOf(person), 'audio.record': { on: true, voices: 'own' } };
    expect(changesFor(person, draft, null)).toEqual([{ permission: 'audio.record', effect: 'inherit' }]);
  });

  it('reads a batch back in words', () => {
    const lines = describeChanges(
      [
        { permission: 'audio.record', effect: 'allow', voices: ['xezo'] },
        { permission: 'moderation.act', effect: 'deny' },
        { permission: 'users.view', effect: 'inherit' },
      ],
      (id) => (id === 'xezo' ? 'Xezo' : id),
    );
    expect(lines).toEqual(['Record and send takes: given (only Xezo)', expect.stringMatching(/: taken away$/), expect.stringMatching(/: back to what their roles give$/)]);
  });
});

describe('the Team page’s small answers', () => {
  it('compares voice lists in any order', () => {
    expect(sameVoices(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameVoices(['a'], 'all')).toBe(false);
    expect(sameVoices('own', 'own')).toBe(true);
  });

  it('works out when a batch ends', () => {
    const now = Date.parse('2026-12-21T10:00:00Z');
    expect(expiryFor('forever', now)).toBeNull();
    expect(expiryFor('week', now)).toBe('2026-12-28T10:00:00.000Z');
  });

  it('keeps the roles set on the server apart from the ones the page changes', () => {
    expect(splitRoles(['admin', 'moderator', 'superadmin'])).toEqual({ team: ['moderator'], fixed: ['admin'] });
  });

  it('warns about a member without a second step', () => {
    expect(signInText({ passkeys: 2, authenticator: true })).toEqual({ text: '2 passkeys', tone: 'ok' });
    expect(signInText({ passkeys: 0, authenticator: true }).text).toBe('Authenticator code');
    expect(signInText({ passkeys: 0, authenticator: false }).tone).toBe('warn');
  });
});
