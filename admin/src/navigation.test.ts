import { describe, expect, it } from 'vitest';
import {
  activeEntry,
  canOpen,
  GO_KEYS,
  isDetailRoute,
  landingRoute,
  mayOpenPage,
  NAV,
  parseRoute,
  phoneTabs,
  RECORD_ID,
  searchNav,
  visibleNav,
  type SessionAccess,
} from './navigation';

const MODERATOR: SessionAccess = { staffRoles: ['moderator'], capabilities: ['users.view', 'users.moderate', 'moderation.act'] };
const EDITOR: SessionAccess = { staffRoles: ['content_editor'], capabilities: ['content.edit', 'content.publish', 'events.manage'] };
const LEGACY: SessionAccess = { staffRoles: ['admin'], capabilities: ['moderation.act'] };
const SUPPORT: SessionAccess = { staffRoles: ['support'], capabilities: ['users.view', 'economy.view'] };
const FOUNDER: SessionAccess = { staffRoles: ['founder'], capabilities: [] };
const OWNER: SessionAccess = { staffRoles: ['admin', 'superadmin'], capabilities: ['moderation.act', 'users.view', 'users.moderate', 'content.edit'] };
const VOICE_ACTOR: SessionAccess = { staffRoles: ['voice_actor'], capabilities: [], voices: ['xezo'] };

const ids = (s: SessionAccess): string[] => visibleNav(s).map((n) => n.id);

describe('who sees which page — what the API allows, not a guess', () => {
  it('a moderator sees the queue and the people, and not what refuses them', () => {
    expect(ids(MODERATOR)).toEqual([
      'dashboard',
      'users',
      'moderation',
      'picture-checks',
      'appeals',
      'ban-approvals',
      'possible-returns',
      'aimod',
      'feedback',
      'playbook',
      'safety-reviews',
      'security',
    ]);
    // The API answers a moderator 403 on these.
    for (const page of ['analytics', 'shop', 'economy', 'antibot', 'lessons', 'audit']) expect(mayOpenPage(page, MODERATOR)).toBe(false);
  });

  it('a content editor sees recording, lessons, stories and the games, and nothing about people', () => {
    expect(ids(EDITOR)).toEqual([
      'dashboard',
      'record-people',
      'record-letters',
      'record-lessons',
      'record-conversations',
      'record-stories',
      'record-dictionary',
      'record-characters',
      'lessons',
      'stories',
      'words',
      'wordle',
      'rhyme',
      'race',
      'game-content',
      'security',
    ]);
  });

  it('the legacy admin role opens what its routes are guarded by, and not the RBAC-only pages', () => {
    const seen = ids(LEGACY);
    for (const id of ['analytics', 'record-lessons', 'moderation', 'antibot', 'stories', 'events', 'shop', 'fraud', 'approvals', 'flags', 'system'])
      expect(seen).toContain(id);
    // Users, Lessons and the audit log are requireAdmin(…) with RBAC roles only.
    for (const id of ['users', 'lessons', 'audit']) expect(seen).not.toContain(id);
  });

  it('opens the leagues and badges to the legacy admin role and superadmin their routes are guarded by, and to nobody else', () => {
    const tools = ['leagues', 'badges'];
    const superadminOnly: SessionAccess = { staffRoles: ['superadmin'], capabilities: ['moderation.act', 'users.view'] };
    for (const id of tools) expect(ids(LEGACY)).toContain(id);
    for (const id of tools) expect(ids(superadminOnly)).toContain(id);
    for (const s of [MODERATOR, EDITOR, SUPPORT, FOUNDER]) {
      for (const page of tools) expect(mayOpenPage(page, s)).toBe(false);
    }
    expect(NAV.filter((n) => tools.includes(n.id)).every((n) => n.group === 'progress')).toBe(true);
    expect(searchNav(visibleNav(LEGACY), 'settle').map((n) => n.id)).toEqual(['leagues']);
    // Game ranks and seasons have ended, and their pages with them.
    expect(NAV.map((n) => n.id)).not.toContain('ranks');
    expect(NAV.map((n) => n.id)).not.toContain('seasons');
  });

  it('support sees the people, the support inbox and the feedback, a founder the tags', () => {
    expect(ids(SUPPORT)).toEqual(['dashboard', 'users', 'email', 'feedback', 'security']);
    expect(ids(FOUNDER)).toEqual(['dashboard', 'tags', 'security']);
  });

  it('an owner with both roles sees every page', () => {
    expect(ids(OWNER)).toEqual(NAV.map((n) => n.id));
  });

  it('starts every role on the first page it can open', () => {
    expect(landingRoute(MODERATOR)).toBe('dashboard');
    expect(landingRoute(FOUNDER)).toBe('dashboard');
  });

  it('opens recording by person first in its group, and to a voice actor nothing else of the console', () => {
    expect(NAV.filter((n) => n.group === 'record')[0]!.id).toBe('record-people');
    expect(ids(VOICE_ACTOR)).toEqual(['dashboard', 'record-people', 'security']);
    for (const page of ['audio', 'lessons', 'stories', 'users', 'game-content']) expect(mayOpenPage(page, VOICE_ACTOR)).toBe(false);
  });

  it('starts someone who lends a voice on their own lines', () => {
    expect(landingRoute(VOICE_ACTOR)).toBe('record/xezo');
    expect(landingRoute({ ...EDITOR, voices: ['hamo', 'narrator-kmr'] })).toBe('record');
    // A voice with no role that opens the page is no way in.
    expect(landingRoute({ ...MODERATOR, voices: ['hamo'] })).toBe('dashboard');
    expect(landingRoute({ ...EDITOR, voices: [] })).toBe('dashboard');
  });

  it('opens the Access log to superadmins only, and safety reviews only to those who moderate', () => {
    expect(mayOpenPage('access-log', OWNER)).toBe(true);
    for (const s of [MODERATOR, EDITOR, LEGACY, SUPPORT, FOUNDER, VOICE_ACTOR]) expect(mayOpenPage('access-log', s)).toBe(false);
    for (const s of [MODERATOR, LEGACY, OWNER]) expect(mayOpenPage('safety-reviews', s)).toBe(true);
    for (const s of [EDITOR, SUPPORT, FOUNDER, VOICE_ACTOR]) expect(mayOpenPage('safety-reviews', s)).toBe(false);
  });

  it('opens nothing it does not know', () => {
    expect(mayOpenPage('nowhere', OWNER)).toBe(false);
    expect(canOpen({ anyone: true }, { staffRoles: [], capabilities: [] })).toBe(true);
  });
});

describe('addresses', () => {
  it('reads a page, the parts below it and its query', () => {
    expect(parseRoute('#/users/7d1c')).toMatchObject({ page: 'users', rest: ['7d1c'] });
    expect(parseRoute('#/moderation/case-9')).toMatchObject({ page: 'moderation', rest: ['case-9'] });
    const r = parseRoute('#/audio/lessons?show=missing&lesson=s1%3A2');
    expect(r).toMatchObject({ page: 'audio', rest: ['lessons'] });
    expect(r.query.get('show')).toBe('missing');
    expect(r.query.get('lesson')).toBe('s1:2');
    expect(parseRoute('')).toMatchObject({ page: '', rest: [] });
  });

  it('keeps every old address working', () => {
    expect(parseRoute('#/alphabet')).toMatchObject({ page: 'audio', rest: ['letters'] });
    expect(parseRoute('#/content/l-1')).toMatchObject({ page: 'lessons', rest: ['l-1'] });
    expect(parseRoute('#/config')).toMatchObject({ page: 'approvals' });
    expect(parseRoute('#/experiments')).toMatchObject({ page: 'flags' });
    expect(parseRoute('#/ops')).toMatchObject({ page: 'system' });
    expect(parseRoute('#/games')).toMatchObject({ page: 'words' });
    // Pages that kept their name are themselves.
    for (const page of ['moderation', 'antibot', 'aimod', 'users', 'analytics', 'events', 'economy', 'fraud', 'shop', 'tags', 'audit', 'security', 'stories', 'audio'])
      expect(parseRoute(`#/${page}`).page).toBe(page);
  });

  it('marks the most specific nav link as the current page', () => {
    expect(activeEntry(parseRoute('#/audio/stories'))?.id).toBe('record-stories');
    expect(activeEntry(parseRoute('#/audio'))?.id).toBe('record-letters');
    expect(activeEntry(parseRoute('#/stories/abc'))?.id).toBe('stories');
  });
});

describe('finding a page', () => {
  it('finds a page by its name, its group or the words people use for it', () => {
    const all = visibleNav(OWNER);
    expect(searchNav(all, 'record').map((n) => n.id)).toEqual(['record-people', 'record-letters', 'record-lessons', 'record-conversations', 'record-stories', 'record-dictionary', 'record-characters']);
    expect(searchNav(all, 'voice actor').map((n) => n.id)).toEqual(['record-people']);
    expect(searchNav(all, 'pronunciation').map((n) => n.id)).toEqual(['record-dictionary']);
    expect(searchNav(all, 'lip sync').map((n) => n.id)).toEqual(['record-characters']);
    expect(searchNav(all, 'microphone').map((n) => n.id)).toEqual(['record-letters', 'record-lessons', 'record-conversations', 'record-stories']);
    expect(searchNav(all, 'ban').map((n) => n.id)).toEqual(['users', 'ban-approvals']);
    expect(searchNav(all, 'audit log').map((n) => n.id)).toEqual(['audit']);
    expect(searchNav(all, '')).toHaveLength(all.length);
  });
});

describe('the phone’s frame', () => {
  const tabs = (s: SessionAccess): string[] => phoneTabs(visibleNav(s)).map((n) => n.id);

  it('gives each role Home and the two pages it works in most', () => {
    expect(tabs(MODERATOR)).toEqual(['dashboard', 'moderation', 'users']);
    expect(tabs(EDITOR)).toEqual(['dashboard', 'record-people', 'lessons']);
    expect(tabs(VOICE_ACTOR)).toEqual(['dashboard', 'record-people']);
  });

  it('treats a record below a page as a detail, but not a page’s own tab or a list’s own part', () => {
    const detail = (hash: string): boolean => isDetailRoute(parseRoute(hash));
    expect(detail('#/moderation')).toBe(false);
    expect(detail('#/moderation/3f2b7c1e-0a4d-4c55-9d2e-1b9a7e6f0c11')).toBe(true);
    expect(detail('#/users/3f2b7c1e-0a4d-4c55-9d2e-1b9a7e6f0c11')).toBe(true);
    expect(detail('#/game-content/readiness')).toBe(false);
    expect(detail('#/audio/lessons')).toBe(false);
    expect(detail('#/nowhere/at-all')).toBe(false);
  });

  it('has one go-to key per page, each for a page that exists', () => {
    const keys = GO_KEYS.map((g) => g.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(GO_KEYS.filter((g) => !NAV.some((n) => n.id === g.id))).toEqual([]);
  });

  it('knows a pasted id from a word', () => {
    expect(RECORD_ID.test('3F2B7C1E-0A4D-4C55-9D2E-1B9A7E6F0C11')).toBe(true);
    expect(RECORD_ID.test('moderation')).toBe(false);
  });
});
