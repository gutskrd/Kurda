import { useState } from 'react';
import { STAFF_NOTE_MAX, type StaffNote, type StaffNoteKind, type StaffNotes } from '@kurda/shared';
import { api } from '../api';
import {
  ActionMenu,
  Badge,
  Button,
  EmptyState,
  ErrorState,
  Icon,
  Loading,
  PageHeader,
  Section,
  Tabs,
  Textarea,
  Time,
  UserLink,
  errorLine,
  useDebounced,
  useDialogs,
  useLeaveGuard,
  useLoad,
  useToast,
  type MenuItem,
} from '../ui';

/** Past this a note is folded in the list, so one long note never pushes the others off a phone. */
const LONG = { characters: 600, lines: 10 };

const WORDS: Record<StaffNoteKind, { tab: string; label: string; hint: string; save: string; saved: string; empty: string }> = {
  team: {
    tab: 'For the team',
    label: 'New note for the team',
    hint: 'The team can read it, members never. No passwords, please.',
    save: 'Save for the team',
    saved: 'Saved for the team.',
    empty: 'No notes for the team yet',
  },
  private: {
    tab: 'Only for me',
    label: 'New note for yourself',
    hint: 'Nobody else can open it. No passwords, please.',
    save: 'Save for me',
    saved: 'Saved, only for you.',
    empty: 'No notes of your own yet',
  },
};

/** The team's notes and one's own (#/notes). */
export function Notes(): React.JSX.Element {
  return (
    <div>
      <PageHeader title="Notes" subtitle="Write down what the team should know, or what only you need." />
      <NoteBoard />
    </div>
  );
}

/** Both kinds of notes with a place to write; with a `personId`, the ones about that account. */
export function NoteBoard({ personId }: { personId?: string }): React.JSX.Element {
  const toast = useToast();
  const [kind, setKind] = useState<StaffNoteKind>('team');
  // Each kind keeps its own unsaved words, so changing the tab never sends a private thought to the team.
  const [drafts, setDrafts] = useState<Record<StaffNoteKind, string>>({ team: '', private: '' });
  // One line until somebody starts to write, so the notes themselves are in sight on a phone.
  const [writing, setWriting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<{ id: string; body: string; was: string } | null>(null);
  const [typed, setTyped] = useState('');
  const q = useDebounced(typed.trim());
  const [later, setLater] = useState<StaffNotes | null>(null);
  const [fetching, setFetching] = useState(false);

  const address = (offset = 0): string => {
    const query = new URLSearchParams({ kind });
    if (personId) query.set('person', personId);
    if (q) query.set('q', q);
    if (offset) query.set('offset', String(offset));
    return `/admin/notes?${query.toString()}`;
  };
  const list = useLoad(async () => {
    const first = await api<StaffNotes>(address());
    setLater(null);
    return { kind, q, ...first };
  }, [kind, q, personId]);
  const shown = list.data?.kind === kind ? list.data : undefined;
  const notes = shown ? [...shown.notes, ...(later?.notes ?? [])] : null;
  const more = later ? later.more : (shown?.more ?? false);

  const words = WORDS[kind];
  const draft = drafts[kind];
  const open = writing || draft !== '';
  useLeaveGuard(Object.values(drafts).some((d) => d.trim() !== '') || (editing !== null && editing.body !== editing.was), {
    title: 'Leave without saving?',
    body: 'What you wrote here will be lost.',
  });

  async function save(): Promise<void> {
    setSaving(true);
    try {
      await api('/admin/notes', { method: 'POST', body: { kind, body: draft.trim(), ...(personId ? { personId } : {}) } });
      setDrafts((d) => ({ ...d, [kind]: '' }));
      setWriting(false);
      toast.success(words.saved);
      await list.reload();
    } catch (err) {
      toast.error(errorLine(err, 'note'));
    } finally {
      setSaving(false);
    }
  }

  async function change(note: StaffNote, to: { body?: string; kind?: StaffNoteKind; pinned?: boolean }, said: string): Promise<boolean> {
    try {
      await api(`/admin/notes/${note.id}`, { method: 'PATCH', body: to });
      toast.success(said);
      await list.reload();
      return true;
    } catch (err) {
      toast.error(errorLine(err, 'note'));
      return false;
    }
  }

  async function showMore(): Promise<void> {
    setFetching(true);
    try {
      const next = await api<StaffNotes>(address(notes?.length ?? 0));
      setLater((had) => ({ notes: [...(had?.notes ?? []), ...next.notes], more: next.more }));
    } catch (err) {
      toast.error(errorLine(err, 'notes'));
    } finally {
      setFetching(false);
    }
  }

  return (
    <>
      <Tabs
        label="Who reads them"
        idBase="notes"
        value={kind}
        onChange={setKind}
        items={(['team', 'private'] as const).map((k) => ({ key: k, label: WORDS[k].tab }))}
      />
      <div role="tabpanel" id="notes-panel" aria-labelledby={`notes-tab-${kind}`}>
        <Section>
          <form
            className="note-form"
            onFocus={() => setWriting(true)}
            onSubmit={(e) => {
              e.preventDefault();
              if (draft.trim() && !saving) void save();
            }}
          >
            <Textarea
              label={words.label}
              hint={open ? words.hint : undefined}
              className={open ? undefined : 'is-resting'}
              rows={open ? 3 : 1}
              placeholder="Write a note…"
              maxLength={STAFF_NOTE_MAX}
              dir="auto"
              value={draft}
              onChange={(e) => setDrafts((d) => ({ ...d, [kind]: e.target.value }))}
            />
            {open && (
              <Button type="submit" variant="primary" busy={saving} disabled={!draft.trim()}>
                {words.save}
              </Button>
            )}
          </form>
        </Section>
        <Section flush>
          {!personId && (typed !== '' || (notes !== null && notes.length > 0)) && (
            <div className="table-tools" role="search">
              <div className="search-box">
                <Icon name="search" size={18} />
                <input type="search" aria-label="Search the notes" placeholder="Search the notes" maxLength={100} value={typed} onChange={(e) => setTyped(e.target.value)} />
              </div>
            </div>
          )}
          {list.error != null && !shown ? (
            <ErrorState error={list.error} onRetry={() => void list.reload()} what="notes" />
          ) : !notes ? (
            <Loading rows={3} label="Loading the notes…" />
          ) : notes.length === 0 && q ? (
            <EmptyState icon="search" title={`No note says “${q}”`} action={<Button onClick={() => setTyped('')}>Clear the search</Button>} />
          ) : notes.length === 0 ? (
            <EmptyState icon="note" title={words.empty}>
              Write the first one above.
            </EmptyState>
          ) : (
            <ul className="note-list" aria-label={words.tab}>
              {notes.map((n) => (
                <li key={n.id} className="note-item">
                  <NoteHead note={n} about={!personId} onEdit={() => setEditing({ id: n.id, body: n.body, was: n.body })} onChange={change} onGone={() => void list.reload()} />
                  {editing?.id === n.id ? (
                    <EditNote
                      body={editing.body}
                      onBody={(body) => setEditing({ ...editing, body })}
                      onCancel={() => setEditing(null)}
                      onSave={async () => {
                        if (await change(n, { body: editing.body.trim() }, 'Note changed.')) setEditing(null);
                      }}
                    />
                  ) : (
                    <NoteBody text={n.body} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
        {more && (
          <Button busy={fetching} onClick={() => void showMore()}>
            Show more
          </Button>
        )}
      </div>
    </>
  );
}

function NoteHead({
  note: n,
  about,
  onEdit,
  onChange,
  onGone,
}: {
  note: StaffNote;
  /** Name the account the note is about; left out on that account's own page. */
  about: boolean;
  onEdit: () => void;
  onChange: (note: StaffNote, to: { kind?: StaffNoteKind; pinned?: boolean }, said: string) => Promise<boolean>;
  onGone: () => void;
}): React.JSX.Element {
  const toast = useToast();
  const dialogs = useDialogs();

  async function share(): Promise<void> {
    if (await dialogs.confirm({ title: 'Share this note with the team?', body: 'Everyone on the team will be able to read it.', confirmLabel: 'Share' })) {
      await onChange(n, { kind: 'team' }, 'The team can read it now.');
    }
  }
  async function remove(): Promise<void> {
    if (!(await dialogs.confirm({ title: 'Delete this note?', body: 'It cannot be brought back.', confirmLabel: 'Delete', tone: 'danger' }))) return;
    try {
      await api(`/admin/notes/${n.id}`, { method: 'DELETE' });
      toast.success('Note deleted.');
      onGone();
    } catch (err) {
      toast.error(errorLine(err, 'note'));
    }
  }

  const items: MenuItem[] = [];
  if (n.mine) items.push({ label: 'Edit', onSelect: onEdit });
  if (n.mayManage) items.push({ label: n.pinned ? 'Unpin' : 'Pin to the top', onSelect: () => void onChange(n, { pinned: !n.pinned }, n.pinned ? 'Unpinned.' : 'Pinned to the top.') });
  if (n.mine && n.kind === 'private') items.push({ label: 'Share with the team', onSelect: () => void share() });
  if (n.mine && n.kind === 'team') items.push({ label: 'Keep it only for me', onSelect: () => void onChange(n, { kind: 'private' }, 'Only you can read it now.') });
  if (n.mayManage) items.push({ label: 'Delete', tone: 'danger', onSelect: () => void remove() });

  return (
    <div className="note-head">
      <div className="note-meta">
        {n.pinned && (
          <Badge tone="ok">
            <Icon name="pin" size={14} /> Pinned
          </Badge>
        )}
        {n.kind === 'team' && <strong>{n.mine ? 'You' : n.author ? `@${n.author.username}` : 'Someone who left'}</strong>}
        <Time value={n.createdAt} />
        {n.editedAt && <span>edited</span>}
        {about && n.person && (
          <span className="note-about">
            about <UserLink user={n.person} />
          </span>
        )}
      </div>
      {items.length > 0 && <ActionMenu label="More for this note" items={items} />}
    </div>
  );
}

function EditNote({ body, onBody, onSave, onCancel }: { body: string; onBody: (body: string) => void; onSave: () => Promise<void>; onCancel: () => void }): React.JSX.Element {
  const [busy, setBusy] = useState(false);
  return (
    <form
      className="note-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (!body.trim() || busy) return;
        setBusy(true);
        void onSave().finally(() => setBusy(false));
      }}
    >
      <Textarea label="Change the note" rows={3} maxLength={STAFF_NOTE_MAX} dir="auto" autoFocus value={body} onChange={(e) => onBody(e.target.value)} />
      <div className="note-form-foot">
        <Button onClick={onCancel}>Cancel</Button>
        <Button type="submit" variant="primary" busy={busy} disabled={!body.trim()}>
          Save
        </Button>
      </div>
    </form>
  );
}

/** A web address in a note, without the full stop or bracket that ends the sentence round it. */
const ADDRESS = /(https:\/\/[^\s<>"']*[^\s<>"'.,;:!?)\]])/;

function NoteBody({ text }: { text: string }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const long = text.length > LONG.characters || text.split('\n').length > LONG.lines;
  return (
    <>
      <p className={`note-body${long && !open ? ' is-folded' : ''}`} dir="auto">
        {text.split(ADDRESS).map((part, i) =>
          i % 2 === 1 ? (
            <a key={i} href={part} target="_blank" rel="noreferrer noopener">
              {part}
            </a>
          ) : (
            part
          ),
        )}
      </p>
      {long && (
        <button type="button" className="link" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Show less' : 'Show all'}
        </button>
      )}
    </>
  );
}
