/**
 * The console's notes (shared staff-notes.ts). Who may read a note is decided in the query itself, so a private note of
 * someone else's is never loaded, and to anyone but its writer it does not exist.
 */
import type pg from 'pg';
import { STAFF_NOTES_PAGE, STAFF_NOTES_PER_PERSON, type StaffNote, type StaffNoteKind, type StaffNotes } from '@kurda/shared';

export interface NoteReader {
  id: string;
  /** Holds the owner's role: may pin and delete any of the team's notes. */
  owner: boolean;
  /** May look accounts up; without it notes about an account stay out of sight. */
  people: boolean;
}

interface NoteRow {
  id: string;
  kind: StaffNoteKind;
  body: string;
  pinned: boolean;
  author_id: string;
  author_name: string | null;
  person_id: string | null;
  person_name: string | null;
  created_at: Date;
  edited_at: Date | null;
}

const COLUMNS = `n.id, n.kind, n.body, n.pinned, n.author_id, CASE WHEN a.deleted_at IS NULL THEN a.username::text END AS author_name,
       n.person_id, p.username::text AS person_name, n.created_at, n.edited_at
  FROM staff_notes n JOIN users a ON a.id = n.author_id LEFT JOIN users p ON p.id = n.person_id`;

/** The notes reader $1 may read; $2 says whether they may look accounts up. */
const READABLE = `(n.kind = 'team' OR n.author_id = $1) AND ($2::boolean OR n.person_id IS NULL)`;

function toNote(r: NoteRow, reader: NoteReader): StaffNote {
  const mine = r.author_id === reader.id;
  return {
    id: r.id,
    kind: r.kind,
    body: r.body,
    pinned: r.pinned,
    author: r.author_name === null ? null : { id: r.author_id, username: r.author_name },
    person: r.person_id === null || r.person_name === null ? null : { id: r.person_id, username: r.person_name },
    createdAt: r.created_at.toISOString(),
    editedAt: r.edited_at?.toISOString() ?? null,
    mine,
    mayManage: mine || reader.owner,
  };
}

export class StaffNoteService {
  constructor(private readonly db: pg.Pool) {}

  /** Pinned ones first, then the newest; `q` finds words anywhere in a note. */
  async list(reader: NoteReader, f: { kind?: StaffNoteKind; personId?: string; q?: string; offset?: number }): Promise<StaffNotes> {
    const { rows } = await this.db.query<NoteRow>(
      `SELECT ${COLUMNS}
        WHERE ${READABLE}
          AND ($3::text IS NULL OR n.kind = $3)
          AND ($4::uuid IS NULL OR n.person_id = $4)
          AND ($5::text IS NULL OR n.body ILIKE '%' || $5 || '%')
        ORDER BY n.pinned DESC, n.created_at DESC, n.id
        LIMIT $6 OFFSET $7`,
      [reader.id, reader.people, f.kind ?? null, f.personId ?? null, f.q ? f.q.replace(/[\\%_]/g, '\\$&') : null, STAFF_NOTES_PAGE + 1, f.offset ?? 0],
    );
    return { notes: rows.slice(0, STAFF_NOTES_PAGE).map((r) => toNote(r, reader)), more: rows.length > STAFF_NOTES_PAGE };
  }

  async read(reader: NoteReader, id: string): Promise<StaffNote | null> {
    const { rows } = await this.db.query<NoteRow>(`SELECT ${COLUMNS} WHERE ${READABLE} AND n.id = $3`, [reader.id, reader.people, id]);
    return rows[0] ? toNote(rows[0], reader) : null;
  }

  async write(
    reader: NoteReader,
    note: { kind: StaffNoteKind; body: string; personId?: string },
  ): Promise<{ ok: true; note: StaffNote } | { ok: false; reason: 'full' | 'nobody' }> {
    if (note.personId) {
      const known = await this.db.query(`SELECT 1 FROM users WHERE id = $1 AND deleted_at IS NULL`, [note.personId]);
      if (known.rowCount === 0) return { ok: false, reason: 'nobody' };
    }
    const { rows } = await this.db.query<{ id: string }>(
      `INSERT INTO staff_notes (author_id, kind, body, person_id)
       SELECT $1, $2, $3, $4 WHERE (SELECT count(*) FROM staff_notes WHERE author_id = $1) < $5
       RETURNING id`,
      [reader.id, note.kind, note.body, note.personId ?? null, STAFF_NOTES_PER_PERSON],
    );
    if (!rows[0]) return { ok: false, reason: 'full' };
    return { ok: true, note: (await this.read(reader, rows[0].id))! };
  }

  /** The words and the kind are only the writer's to change; the pin also the owner's on a team note. */
  async change(
    reader: NoteReader,
    id: string,
    to: { body?: string; kind?: StaffNoteKind; pinned?: boolean },
  ): Promise<StaffNote | 'missing' | 'not-yours'> {
    const now = await this.read(reader, id);
    if (!now) return 'missing';
    if (!now.mayManage || (!now.mine && (to.body !== undefined || to.kind !== undefined))) return 'not-yours';
    await this.db.query(
      `UPDATE staff_notes SET body = COALESCE($2, body), kind = COALESCE($3, kind), pinned = COALESCE($4, pinned),
              edited_at = CASE WHEN $2::text IS NOT NULL AND $2 <> body THEN now() ELSE edited_at END
        WHERE id = $1`,
      [id, to.body ?? null, to.kind ?? null, to.pinned ?? null],
    );
    return (await this.read(reader, id)) ?? 'missing';
  }

  async remove(reader: NoteReader, id: string): Promise<'gone' | 'missing' | 'not-yours'> {
    const now = await this.read(reader, id);
    if (!now) return 'missing';
    if (!now.mayManage) return 'not-yours';
    await this.db.query(`DELETE FROM staff_notes WHERE id = $1`, [id]);
    return 'gone';
  }
}
