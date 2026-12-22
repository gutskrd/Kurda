/**
 * The owner's Team page: everyone on the staff, how each signs in, and a way to bring someone new onto the team. Each
 * person's own page (TeamPerson.tsx) holds their roles and single permissions; only the owner opens either.
 */
import { useState } from 'react';
import { TEAM_ROLES, type TeamRole } from '@kurda/shared';
import { api } from '../api';
import { go } from '../nav';
import type { Route } from '../navigation';
import { Badge, Button, Checkbox, Dialog, EmptyState, ErrorState, Note, PageHeader, Section, Table, Textarea, Time, useDebounced, useLoad, useToast, errorLine, type Column } from '../ui';
import { ROLE_TEXT, roleLabel, signInText, type TeamMember } from '../team';
import { TeamPersonPage } from './TeamPerson';
import './team.css';

export function Team({ route }: { route: Route }): React.JSX.Element {
  const id = route.rest[0];
  return id ? <TeamPersonPage id={id} /> : <TeamList />;
}

function TeamList(): React.JSX.Element {
  const list = useLoad(() => api<{ members: TeamMember[] }>('/admin/team'), []);
  const [adding, setAdding] = useState(false);
  const members = list.data?.members ?? null;
  const unsecured = (members ?? []).filter((m) => signInText(m).tone === 'warn').length;

  const columns: Column<TeamMember>[] = [
    {
      key: 'name',
      header: 'Person',
      card: 'title',
      sort: (a, b) => a.username.localeCompare(b.username),
      cell: (m) => (
        <span className="team-who">
          <a className="link" href={`#/team/${encodeURIComponent(m.id)}`}>
            {m.displayName || m.username}
          </a>
          <span className="subtle">@{m.username}</span>
        </span>
      ),
    },
    {
      key: 'roles',
      header: 'Roles',
      cell: (m) => (
        <span className="team-badges">
          {m.owner ? (
            <Badge tone="info">Owner</Badge>
          ) : (
            m.roles.map((r) => (
              <Badge key={r} tone="neutral">
                {roleLabel(r)}
              </Badge>
            ))
          )}
        </span>
      ),
    },
    {
      key: 'access',
      header: 'Access',
      cell: (m) =>
        m.owner ? 'Everything' : m.changes > 0 ? `${m.changes} ${m.changes === 1 ? 'change' : 'changes'} by you` : <span className="subtle">As their roles give</span>,
    },
    {
      key: 'signin',
      header: 'Sign-in',
      cell: (m) => {
        const s = signInText(m);
        return (
          <span className="team-badges">
            <Badge tone={s.tone}>{s.text}</Badge>
            {!m.consoleAllowed && <Badge tone="bad">Can’t sign in</Badge>}
            {m.banned && <Badge tone="bad">Banned</Badge>}
          </span>
        );
      },
    },
    {
      key: 'seen',
      header: 'Last in the console',
      sort: (a, b) => (a.lastSeenAt ?? '').localeCompare(b.lastSeenAt ?? ''),
      cell: (m) => (m.lastSeenAt ? <Time value={m.lastSeenAt} /> : <span className="subtle">Not yet</span>),
    },
  ];

  return (
    <div className="team-page">
      <PageHeader
        title="Team"
        subtitle="Who works on Hevalo, how each person signs in, and what each may see and do."
        actions={
          <Button variant="primary" icon="plus" onClick={() => setAdding(true)}>
            Add someone
          </Button>
        }
      />
      {unsecured > 0 && (
        <Note tone="warn">
          {unsecured === 1 ? 'One person has' : `${unsecured} people have`} no passkey or authenticator yet. The console asks for one before it opens anything to
          them.
        </Note>
      )}
      <Section flush>
        <Table
          caption="The team"
          columns={columns}
          rows={members}
          rowKey={(m) => m.id}
          loading={list.loading}
          error={list.error}
          onRetry={() => void list.reload()}
          what="the team"
          empty={
            <EmptyState title="Nobody else is on the team" icon="users" compact>
              Add someone to give them a role.
            </EmptyState>
          }
        />
      </Section>
      {adding && <AddMember onClose={() => setAdding(false)} />}
    </div>
  );
}

interface FoundUser {
  id: string;
  username: string;
  roles: string[];
}

/** Find an account, choose its roles and say why; the person's page opens once they are on the team. */
function AddMember({ onClose }: { onClose: () => void }): React.JSX.Element {
  const toast = useToast();
  const [q, setQ] = useState('');
  const query = useDebounced(q.trim(), 300);
  const found = useLoad(
    () => (query.length < 2 ? Promise.resolve({ users: [] as FoundUser[] }) : api<{ users: FoundUser[] }>(`/admin/users?q=${encodeURIComponent(query)}&limit=8`)),
    [query],
  );
  const [picked, setPicked] = useState<FoundUser | null>(null);
  const [roles, setRoles] = useState<TeamRole[]>([]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const ready = picked !== null && roles.length > 0 && reason.trim().length > 0;

  async function add(): Promise<void> {
    if (!picked || !ready) return;
    setBusy(true);
    try {
      await api(`/admin/team/${encodeURIComponent(picked.id)}/roles`, { method: 'PUT', body: { roles, reason: reason.trim() } });
      toast.success(`${picked.username} is on the team.`);
      onClose();
      go(`team/${picked.id}`);
    } catch (err) {
      toast.error(errorLine(err, 'the team'));
    } finally {
      setBusy(false);
    }
  }

  const onTeam = (u: FoundUser): boolean => u.roles.some((r) => r === 'superadmin' || r === 'admin' || (TEAM_ROLES as readonly string[]).includes(r));

  return (
    <Dialog
      open
      title="Add someone to the team"
      onClose={onClose}
      size="medium"
      footer={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={!ready || busy} aria-busy={busy || undefined} onClick={() => void add()}>
            Add to the team
          </button>
        </>
      }
    >
      {!picked ? (
        <div className="team-add">
          <label className="field-label" htmlFor="team-add-q">
            Their Hevalo account
          </label>
          <input id="team-add-q" data-autofocus type="search" value={q} placeholder="Username" autoComplete="off" onChange={(e) => setQ(e.target.value)} />
          {found.error ? (
            <ErrorState error={found.error} onRetry={() => void found.reload()} what="people" compact />
          ) : query.length >= 2 && found.data?.users.length === 0 && !found.loading ? (
            <p className="subtle">No account matches.</p>
          ) : (
            <ul className="team-found" aria-label="Accounts found">
              {(found.data?.users ?? []).map((u) => (
                <li key={u.id}>
                  {onTeam(u) ? (
                    <a className="team-found-row" href={`#/team/${encodeURIComponent(u.id)}`} onClick={onClose}>
                      <span>@{u.username}</span>
                      <Badge tone="neutral">On the team</Badge>
                    </a>
                  ) : (
                    <button type="button" className="team-found-row" onClick={() => setPicked(u)}>
                      <span>@{u.username}</span>
                      <span className="subtle">Choose</span>
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="field-hint">They need their own Hevalo account with a confirmed email first.</p>
        </div>
      ) : (
        <div className="team-add">
          <p className="team-add-who">
            <strong>@{picked.username}</strong>
            <button type="button" className="link" onClick={() => setPicked(null)}>
              Choose someone else
            </button>
          </p>
          <fieldset className="team-roles">
            <legend className="field-label">Their roles</legend>
            {TEAM_ROLES.map((r) => (
              <Checkbox
                key={r}
                label={ROLE_TEXT[r]?.label ?? r}
                hint={ROLE_TEXT[r]?.hint}
                checked={roles.includes(r)}
                onChange={(on) => setRoles((now) => (on ? [...now, r] : now.filter((x) => x !== r)))}
              />
            ))}
          </fieldset>
          <Textarea label="Why (kept in their history)" rows={2} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          <p className="field-hint">You can fine-tune single permissions on their page next. Your sign-in step is checked again before this is saved.</p>
        </div>
      )}
    </Dialog>
  );
}
