/**
 * The console's notes against real Postgres: a team note is read by the staff and changed by its writer alone, a
 * private one exists for nobody else, the owner included, and notes about an account go with it.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import pg from 'pg';
import { STAFF_NOTE_MAX, STAFF_NOTES_PER_PERSON, type StaffNote, type StaffNotes } from '@kurda/shared';
import { buildApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { GdprService } from '../gdpr/service.js';
import { activate } from '../test/activate.js';
import { pass2fa } from '../test/admin-2fa.js';

const DATABASE_URL = process.env.DATABASE_URL;

describe.skipIf(!DATABASE_URL)('staff notes (integration)', () => {
  let app: FastifyInstance;
  let pool: pg.Pool;
  const s = Date.now().toString(36);
  const ids: string[] = [];
  type Person = { token: string; id: string };
  let owner: Person, support: Person, editor: Person, member: Person;

  async function register(name: string, ip: string, roles: string): Promise<Person> {
    const res = await app.inject({
      method: 'POST',
      url: '/auth/register',
      payload: { email: `${name}_${s}@it.kurda.app`, username: `${name}_${s}`.slice(0, 30), password: 'a-strong-password1', acceptTerms: true, birthYear: 1990, birthMonth: 6 },
      remoteAddress: ip,
    });
    await activate(app, pool, res);
    const id = res.json().user.id as string;
    ids.push(id);
    await pool.query(`UPDATE users SET roles = $2 WHERE id = $1`, [id, roles]);
    const token = res.json().tokens.accessToken as string;
    if (roles !== '{}') await pass2fa(app, token, '127.0.0.1');
    return { token, id };
  }

  const call = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, who: Person, payload?: Record<string, unknown>) =>
    app.inject({ method, url, headers: { authorization: `Bearer ${who.token}` }, ...(payload ? { payload } : {}) });
  const write = async (who: Person, note: Record<string, unknown>): Promise<StaffNote> => {
    const res = await call('POST', '/admin/notes', who, note);
    expect(res.statusCode, res.body).toBe(201);
    return res.json();
  };
  const read = async (who: Person, query = ''): Promise<string[]> => {
    const res = await call('GET', `/admin/notes${query}`, who);
    expect(res.statusCode, res.body).toBe(200);
    return (res.json() as StaffNotes).notes.filter((n) => n.author && ids.includes(n.author.id)).map((n) => n.body);
  };

  beforeAll(async () => {
    app = buildApp(loadConfig({ ...process.env, NODE_ENV: 'test', LOG_LEVEL: 'fatal' }));
    await app.ready();
    pool = new pg.Pool({ connectionString: DATABASE_URL });
    owner = await register('ntOwner', '10.217.0.1', '{superadmin}');
    support = await register('ntSupport', '10.217.0.2', '{support}');
    editor = await register('ntEditor', '10.217.0.3', '{content_editor}');
    member = await register('ntMember', '10.217.0.4', '{}');
  });

  afterAll(async () => {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL kurda.ledger_admin = 'on'`);
      await client.query(`DELETE FROM users WHERE id = ANY($1)`, [ids]);
      await client.query('COMMIT');
    } finally {
      client.release();
    }
    await pool.end();
    await app.close();
  });

  it('shows a team note to the team and a private one to nobody but its writer', async () => {
    const team = await write(support, { kind: 'team', body: '  Answer store mail before noon  ' });
    expect(team).toMatchObject({ kind: 'team', body: 'Answer store mail before noon', mine: true, mayManage: true, editedAt: null, person: null });
    const own = await write(support, { kind: 'private', body: 'Ask about Friday' });
    expect(await read(support)).toEqual(['Ask about Friday', 'Answer store mail before noon']);
    expect(await read(editor)).toEqual(['Answer store mail before noon']);
    expect(await read(owner)).toEqual(['Answer store mail before noon']);
    expect(await read(owner, '?kind=private')).toEqual([]);
    for (const [method, payload] of [['PATCH', { pinned: true }], ['DELETE', undefined]] as const) {
      expect((await call(method, `/admin/notes/${own.id}`, owner, payload)).statusCode).toBe(404);
    }
    expect((await call('GET', '/admin/notes', member)).statusCode).toBe(404);
    expect((await call('POST', '/admin/notes', member, { kind: 'team', body: 'hello' })).statusCode).toBe(404);
  });

  it('lets only the writer change the words, and the owner pin and delete what is the team’s', async () => {
    const note = await write(editor, { kind: 'team', body: 'Chapter 3 waits for a voice' });
    const at = `/admin/notes/${note.id}`;
    expect((await call('PATCH', at, support, { body: 'mine now' })).json().code).toBe('NOT_YOURS');
    expect((await call('PATCH', at, support, { pinned: true })).json().code).toBe('NOT_YOURS');
    expect((await call('PATCH', at, owner, { body: 'mine now' })).json().code).toBe('NOT_YOURS');
    expect((await call('PATCH', at, owner, { kind: 'private' })).json().code).toBe('NOT_YOURS');
    expect((await call('PATCH', at, owner, { pinned: true })).json()).toMatchObject({ pinned: true, mine: false, mayManage: true, editedAt: null });
    expect((await read(support))[0]).toBe('Chapter 3 waits for a voice');
    const changed = (await call('PATCH', at, editor, { body: 'Chapter 4 waits for a voice' })).json();
    expect(changed.editedAt).not.toBeNull();
    expect((await call('PATCH', at, editor, { kind: 'private' })).json().kind).toBe('private');
    expect(await read(owner)).not.toContain('Chapter 4 waits for a voice');
    await call('PATCH', at, editor, { kind: 'team' });
    expect((await call('DELETE', at, support)).json().code).toBe('NOT_YOURS');
    expect((await call('DELETE', at, owner)).statusCode).toBe(204);
    expect((await call('DELETE', at, owner)).statusCode).toBe(404);
  });

  it('finds words as they are typed, signs included', async () => {
    await write(editor, { kind: 'team', body: 'Discount of 50% ends Sunday' });
    expect(await read(support, `?q=${encodeURIComponent('50% ENDS')}`)).toEqual(['Discount of 50% ends Sunday']);
    expect(await read(support, `?q=${encodeURIComponent('5_%')}`)).toEqual([]);
  });

  it('keeps notes about an account from staff who may not look accounts up', async () => {
    const about = await write(support, { kind: 'team', body: 'Wrote twice about a lost streak', personId: member.id });
    expect(about.person?.id).toBe(member.id);
    expect(await read(owner, `?person=${member.id}`)).toEqual(['Wrote twice about a lost streak']);
    expect(await read(editor)).not.toContain('Wrote twice about a lost streak');
    expect((await call('GET', `/admin/notes?person=${member.id}`, editor)).statusCode).toBe(403);
    expect((await call('POST', '/admin/notes', editor, { kind: 'team', body: 'x', personId: member.id })).statusCode).toBe(403);
    expect((await call('POST', '/admin/notes', support, { kind: 'team', body: 'x', personId: '00000000-0000-4000-8000-000000000000' })).statusCode).toBe(404);
  });

  it('refuses an empty note, one too long, and one past the most a person keeps', async () => {
    for (const body of ['   ', 'a'.repeat(STAFF_NOTE_MAX + 1)]) expect((await call('POST', '/admin/notes', editor, { kind: 'private', body })).statusCode).toBe(400);
    expect((await call('PATCH', '/admin/notes/00000000-0000-4000-8000-000000000000', editor, {})).statusCode).toBe(400);
    await pool.query(`INSERT INTO staff_notes (author_id, kind, body) SELECT $1, 'private', 'old ' || g FROM generate_series(1, $2::int) g`, [editor.id, STAFF_NOTES_PER_PERSON]);
    expect((await call('POST', '/admin/notes', editor, { kind: 'private', body: 'one more' })).json().code).toBe('NOTES_FULL');
    const first = (await call('GET', '/admin/notes?kind=private', editor)).json() as StaffNotes;
    expect(first.more).toBe(true);
    const next = (await call('GET', `/admin/notes?kind=private&offset=${first.notes.length}`, editor)).json() as StaffNotes;
    expect(next.notes.some((n) => first.notes.some((f) => f.id === n.id))).toBe(false);
  });

  it('writes who did what in the audit log, and never a note’s words', async () => {
    const note = await write(support, { kind: 'private', body: 'words nobody else reads' });
    await call('DELETE', `/admin/notes/${note.id}`, support);
    // An entry is written once the reply has gone, so it is waited for rather than read at once.
    const rows = await vi.waitFor(async () => {
      const kept = await pool.query<{ action: string; line: string }>(`SELECT action, to_jsonb(l)::text AS line FROM admin_audit_log l WHERE admin_id = $1`, [support.id]);
      expect(kept.rows.map((r) => r.action)).toEqual(expect.arrayContaining(['POST /admin/notes', 'DELETE /admin/notes/:id']));
      return kept.rows;
    });
    expect(rows.some((r) => r.line.includes('words nobody else reads'))).toBe(false);
  });

  it('forgets the notes about an account with it, and a former colleague’s own; what they left the team stays', async () => {
    const gdpr = new GdprService(pool);
    await gdpr.closeNow(member.id, 'guest_left');
    expect((await pool.query(`SELECT 1 FROM staff_notes WHERE person_id = $1`, [member.id])).rowCount).toBe(0);
    await write(support, { kind: 'private', body: 'my own list' });
    await gdpr.closeNow(support.id, 'guest_left');
    const { rows } = await pool.query<{ kind: string }>(`SELECT DISTINCT kind FROM staff_notes WHERE author_id = $1`, [support.id]);
    expect(rows).toEqual([{ kind: 'team' }]);
    const left = ((await call('GET', '/admin/notes', owner)).json() as StaffNotes).notes.find((n) => n.body === 'Answer store mail before noon');
    expect(left?.author).toBeNull();
  });
});
