/**
 * One person on the Team page: their roles, every permission as a switch that starts where their roles put it, the
 * voices a recording permission covers, and how long a batch of changes lasts. Nothing is sent until the owner reviews
 * the batch and gives one reason for it; the server checks the owner's sign-in step again before saving.
 */
import { useEffect, useMemo, useState } from 'react';
import { isVoicePermission, PERMISSIONS, TEAM_ROLES, type Permission, type PermissionDef, type TeamRole, type VoicePermission, type VoiceScope } from '@kurda/shared';
import { api } from '../api';
import { setLeaveGuard } from '../nav';
import type { PeopleListing } from '../recordingPeople';
import { Badge, Banner, Button, Checkbox, Dialog, ErrorState, Loading, Note, PageHeader, Section, Time, useDialogs, useLoad, useToast, errorLine, shortDate } from '../ui';
import {
  changeOf,
  changesFor,
  describeChanges,
  expiryFor,
  permissionGroups,
  presetOf,
  ROLE_TEXT,
  roleLabel,
  sameSwitch,
  savedOf,
  signInText,
  splitRoles,
  UNTIL_CHOICES,
  type Draft,
  type Switch,
  type TeamPerson,
  type UntilKey,
} from '../team';

export function TeamPersonPage({ id }: { id: string }): React.JSX.Element {
  const loaded = useLoad(() => api<TeamPerson>(`/admin/team/${encodeURIComponent(id)}`), [id]);
  const back = { href: '#/team', label: 'Team' };
  if (loaded.error) {
    return (
      <div className="team-page">
        <PageHeader title="Team member" back={back} />
        <ErrorState error={loaded.error} onRetry={() => void loaded.reload()} what="the team" />
      </div>
    );
  }
  if (!loaded.data) {
    return (
      <div className="team-page">
        <PageHeader title="Team member" back={back} />
        <Loading rows={6} />
      </div>
    );
  }
  return <PersonView key={loaded.data.member.id} person={loaded.data} onSaved={(p) => loaded.setData(p)} />;
}

function PersonView({ person, onSaved }: { person: TeamPerson; onSaved: (p: TeamPerson) => void }): React.JSX.Element {
  const m = person.member;
  const name = m.displayName || m.username;
  const sign = signInText(m);
  return (
    <div className="team-page">
      <PageHeader
        title={name}
        subtitle={`@${m.username}`}
        back={{ href: '#/team', label: 'Team' }}
        meta={
          m.owner ? (
            <Badge tone="info">Owner</Badge>
          ) : (
            m.roles.map((r) => (
              <Badge key={r} tone="neutral">
                {roleLabel(r)}
              </Badge>
            ))
          )
        }
      />
      {m.banned && <Banner tone="bad" title="This account is banned">It can’t sign in to the console while the ban lasts.</Banner>}
      {!m.consoleAllowed && !m.banned && (
        <Banner tone="warn" title="Can’t sign in to the console yet">
          The console only lets in listed addresses, and theirs isn’t listed. Add it to ADMIN_ACCESS_EMAILS on the server first.
        </Banner>
      )}
      {m.owner ? (
        <Section title="Access">
          <p>The owner holds every permission, always. Nobody can change that, the owner included.</p>
        </Section>
      ) : (
        <Editor person={person} onSaved={onSaved} />
      )}
      <Section title="Signing in">
        <dl className="team-facts">
          <dt>Second step</dt>
          <dd>
            <Badge tone={sign.tone}>{sign.text}</Badge>
            {m.passkeys > 0 && m.authenticator && <span className="subtle"> and an authenticator code</span>}
          </dd>
          <dt>Last in the console</dt>
          <dd>{m.lastSeenAt ? <Time value={m.lastSeenAt} /> : <span className="subtle">Not yet</span>}</dd>
        </dl>
        {sign.tone === 'warn' && <Note tone="warn">The console asks them to set up a passkey or an authenticator before it opens anything.</Note>}
      </Section>
      <History person={person} />
    </div>
  );
}

/** The roles and the permission switches, with the bar that reviews and saves a batch. */
function Editor({ person, onSaved }: { person: TeamPerson; onSaved: (p: TeamPerson) => void }): React.JSX.Element {
  const m = person.member;
  const name = m.displayName || m.username;
  const dialogs = useDialogs();
  const toast = useToast();
  const voicesList = useLoad(() => api<PeopleListing>('/admin/recording/people'), []);
  const voiceName = (vid: string): string => voicesList.data?.people.find((p) => p.id === vid)?.name ?? vid;

  const saved = useMemo(() => savedOf(person), [person]);
  const preset = useMemo(() => presetOf(m.roles), [m.roles]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [until, setUntil] = useState<UntilKey>('forever');
  const [picker, setPicker] = useState<VoicePermission | null>(null);
  const [busy, setBusy] = useState<'roles' | 'perms' | null>(null);
  const { team: teamRoles, fixed } = splitRoles(m.roles);
  const [roles, setRoles] = useState<TeamRole[] | null>(null);

  const current = draft ?? saved;
  const pending = changesFor(person, current, null);
  const rolesChanged = roles !== null && (roles.length !== teamRoles.length || roles.some((r) => !teamRoles.includes(r)));
  const dirty = pending.length > 0 || rolesChanged;
  const lasting = pending.some((c) => c.effect !== 'inherit');
  const liveChanges = person.changes.filter((c) => c.live).length;
  const atPreset = PERMISSIONS.every((p) => sameSwitch(current[p.key], preset[p.key], p.key));

  useEffect(() => {
    if (!dirty) return;
    const onUnload = (e: BeforeUnloadEvent): void => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onUnload);
    setLeaveGuard(() =>
      dialogs.confirm({ title: 'Leave without saving?', body: `Your changes to ${name}’s access will be lost.`, confirmLabel: 'Leave', cancelLabel: 'Stay', tone: 'danger' }),
    );
    return () => {
      window.removeEventListener('beforeunload', onUnload);
      setLeaveGuard(null);
    };
  }, [dirty, dialogs, name]);

  const setSwitch = (key: Permission, next: Switch): void => setDraft({ ...current, [key]: next });

  async function saveRoles(): Promise<void> {
    if (!roles) return;
    const gives = roles.filter((r) => !teamRoles.includes(r));
    const takes = teamRoles.filter((r) => !roles.includes(r));
    const leaves = roles.length === 0 && fixed.length === 0;
    const lines = [gives.length ? `Gives: ${gives.map(roleLabel).join(', ')}.` : '', takes.length ? `Takes away: ${takes.map(roleLabel).join(', ')}.` : ''].filter(Boolean);
    const reason = await dialogs.prompt({
      title: leaves ? `Take ${name} off the team?` : `Change ${name}’s roles?`,
      body: (
        <>
          <p>{lines.join(' ')}</p>
          {leaves && <p>They lose every permission at once, and your changes for them are cleared. Their recordings and history stay.</p>}
        </>
      ),
      label: 'Why (kept in their history)',
      maxLength: 500,
      confirmLabel: leaves ? 'Take them off' : 'Save roles',
      tone: takes.length > 0 ? 'danger' : 'default',
    });
    if (reason === null) return;
    setBusy('roles');
    try {
      const res = await api<{ person: TeamPerson }>(`/admin/team/${encodeURIComponent(m.id)}/roles`, { method: 'PUT', body: { roles, reason } });
      setRoles(null);
      setDraft(null);
      toast.success(leaves ? `${name} is off the team.` : `${name}’s roles are saved.`);
      onSaved(res.person);
    } catch (err) {
      toast.error(errorLine(err, 'the team'));
    } finally {
      setBusy(null);
    }
  }

  async function savePermissions(): Promise<void> {
    const ends = expiryFor(until);
    const changes = changesFor(person, current, ends);
    if (changes.length === 0) return;
    const takesAway = changes.some((c) => c.effect === 'deny');
    const choice = UNTIL_CHOICES.find((c) => c.key === until);
    const reason = await dialogs.prompt({
      title: `Save ${changes.length === 1 ? 'one change' : `${changes.length} changes`} for ${name}?`,
      body: (
        <>
          <ul className="team-review">
            {describeChanges(changes, voiceName).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {lasting && <p className="subtle">{ends ? `${choice?.label}: until ${shortDate(new Date(ends))}, then back to what their roles give.` : 'Until you change it.'}</p>}
        </>
      ),
      label: 'Why (kept in their history)',
      maxLength: 500,
      confirmLabel: 'Save changes',
      tone: takesAway ? 'danger' : 'default',
    });
    if (reason === null) return;
    setBusy('perms');
    try {
      const res = await api<{ gained: Permission[]; lost: Permission[]; person: TeamPerson }>(`/admin/team/${encodeURIComponent(m.id)}/permissions`, {
        method: 'PUT',
        body: { changes, reason },
      });
      setDraft(null);
      setUntil('forever');
      const parts = [res.gained.length ? `gained ${res.gained.length}` : '', res.lost.length ? `lost ${res.lost.length}` : ''].filter(Boolean);
      toast.success(parts.length ? `Saved: ${name} ${parts.join(' and ')}.` : 'Saved.');
      onSaved(res.person);
    } catch (err) {
      toast.error(errorLine(err, 'the team'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <Section
        title="Roles"
        description="A role brings a starting set of permissions. The switches below adjust it for this person only."
        actions={
          rolesChanged && (
            <>
              <Button variant="ghost" onClick={() => setRoles(null)}>
                Cancel
              </Button>
              <Button variant="primary" busy={busy === 'roles'} disabled={pending.length > 0} onClick={() => void saveRoles()}>
                Save roles
              </Button>
            </>
          )
        }
      >
        <div className="team-roles">
          {TEAM_ROLES.map((r) => (
            <Checkbox
              key={r}
              label={ROLE_TEXT[r]?.label ?? r}
              hint={ROLE_TEXT[r]?.hint}
              checked={(roles ?? teamRoles).includes(r)}
              onChange={(on) => setRoles((now) => (on ? [...(now ?? teamRoles), r] : (now ?? teamRoles).filter((x) => x !== r)))}
            />
          ))}
        </div>
        {fixed.length > 0 && <p className="subtle">Also holds {fixed.map(roleLabel).join(', ')}, set on the server.</p>}
        {rolesChanged && pending.length > 0 && <Note tone="warn">Save or discard the permission changes below before changing roles.</Note>}
      </Section>

      <Section
        title="What they may see and do"
        description={
          liveChanges > 0
            ? `${liveChanges === 1 ? 'One permission differs' : `${liveChanges} permissions differ`} from what their roles give, by your choice.`
            : 'Everything is as their roles give. Turn a switch on or off to change it for this person.'
        }
        actions={
          !atPreset && (
            <Button variant="ghost" icon="redo" onClick={() => setDraft({ ...preset })}>
              Back to role defaults
            </Button>
          )
        }
      >
        {permissionGroups().map((g) => (
          <div key={g.key} className="team-group">
            <h3 className="team-group-title">{g.label}</h3>
            <ul className="team-perms">
              {g.items.map((def) => (
                <PermissionRow
                  key={def.key}
                  def={def}
                  value={current[def.key] ?? { on: false, voices: 'all' }}
                  saved={saved[def.key]}
                  preset={preset[def.key]}
                  change={changeOf(person, def.key)}
                  ownVoices={m.voices}
                  voiceName={voiceName}
                  onChange={(next) => setSwitch(def.key, next)}
                  onPickVoices={() => isVoicePermission(def.key) && setPicker(def.key)}
                />
              ))}
            </ul>
          </div>
        ))}
      </Section>

      {pending.length > 0 && (
        <div className="team-savebar" role="region" aria-label="Unsaved changes">
          <span className="team-savebar-count">
            <strong>{pending.length}</strong> unsaved {pending.length === 1 ? 'change' : 'changes'}
          </span>
          {lasting && (
            <label className="team-until">
              <span>Lasts</span>
              <select value={until} onChange={(e) => setUntil(e.target.value as UntilKey)}>
                {UNTIL_CHOICES.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <span className="team-savebar-actions">
            <Button variant="ghost" onClick={() => setDraft(null)}>
              Discard
            </Button>
            <Button variant="primary" busy={busy === 'perms'} onClick={() => void savePermissions()}>
              Review and save
            </Button>
          </span>
        </div>
      )}

      {picker && (
        <VoicePicker
          permission={picker}
          value={current[picker]?.voices ?? 'all'}
          presetOwn={preset[picker]?.voices === 'own'}
          ownVoices={m.voices}
          listing={voicesList.data ?? null}
          loadError={voicesList.error}
          onClose={() => setPicker(null)}
          onPick={(voices) => {
            setSwitch(picker, { on: true, voices });
            setPicker(null);
          }}
        />
      )}
    </>
  );
}

function voiceSummary(scope: VoiceScope, ownVoices: readonly string[], voiceName: (id: string) => string): string {
  if (scope === 'all') return 'Every voice';
  if (scope === 'own') return ownVoices.length ? `Their own: ${ownVoices.map(voiceName).join(', ')}` : 'Their own voices (none linked yet)';
  return `Only ${scope.map(voiceName).join(', ')}`;
}

function PermissionRow({
  def,
  value,
  saved,
  preset,
  change,
  ownVoices,
  voiceName,
  onChange,
  onPickVoices,
}: {
  def: PermissionDef;
  value: Switch;
  saved: Switch | undefined;
  preset: Switch | undefined;
  change: ReturnType<typeof changeOf>;
  ownVoices: readonly string[];
  voiceName: (id: string) => string;
  onChange: (next: Switch) => void;
  onPickVoices: () => void;
}): React.JSX.Element {
  const unsaved = !sameSwitch(value, saved, def.key);
  const fromRoles = !unsaved && !change && value.on && preset?.on;
  const voices = isVoicePermission(def.key);
  const badges = (
    <span className="team-badges">
      {def.ownerOnly && <Badge tone="neutral">Owner only</Badge>}
      {def.sensitive && !def.ownerOnly && <Badge tone="warn">Sensitive</Badge>}
      {unsaved ? (
        <Badge tone="info">Unsaved</Badge>
      ) : change ? (
        <Badge tone={change.effect === 'allow' ? 'ok' : 'warn'} title={`Set by ${change.setBy ?? 'the owner'}`}>
          {change.effect === 'allow' ? 'Given by you' : 'Taken away'}
          {change.expiresAt ? ` until ${shortDate(new Date(change.expiresAt))}` : ''}
        </Badge>
      ) : fromRoles ? (
        <Badge tone="neutral">From roles</Badge>
      ) : null}
    </span>
  );
  return (
    <li className={`team-perm${unsaved ? ' is-unsaved' : ''}`}>
      <Checkbox
        toggle
        label={
          <>
            {def.label} {badges}
          </>
        }
        hint={def.ownerOnly ? 'Only the owner holds this; it can’t be given to anyone.' : def.hint}
        checked={value.on}
        disabled={def.ownerOnly}
        onChange={(on) => onChange({ on, voices: on ? (preset?.on ? preset.voices : 'all') : value.voices })}
      />
      {voices && value.on && (
        <button type="button" className="team-voices" onClick={onPickVoices}>
          <span>{voiceSummary(value.voices, ownVoices, voiceName)}</span>
          <span className="link">Change</span>
        </button>
      )}
    </li>
  );
}

type Mode = 'all' | 'own' | 'some';

/** Which voices a recording permission covers: every voice, their own (a voice actor's preset), or the ones ticked. */
function VoicePicker({
  permission,
  value,
  presetOwn,
  ownVoices,
  listing,
  loadError,
  onClose,
  onPick,
}: {
  permission: VoicePermission;
  value: VoiceScope;
  presetOwn: boolean;
  ownVoices: readonly string[];
  listing: PeopleListing | null;
  loadError: unknown;
  onClose: () => void;
  onPick: (voices: VoiceScope) => void;
}): React.JSX.Element {
  const def = PERMISSIONS.find((p) => p.key === permission);
  const [mode, setMode] = useState<Mode>(value === 'all' ? 'all' : value === 'own' ? 'own' : 'some');
  const [ticked, setTicked] = useState<string[]>(Array.isArray(value) ? [...value] : value === 'own' ? [...ownVoices] : []);
  const ready = mode !== 'some' || ticked.length > 0;
  const pick = (): void => onPick(mode === 'all' ? 'all' : mode === 'own' ? 'own' : ticked);
  const options: Array<{ key: Mode; title: string; sub: string }> = [
    { key: 'all', title: 'Every voice', sub: 'Every character, cast voice and narrator.' },
    ...(presetOwn ? [{ key: 'own' as const, title: 'Their own voices', sub: 'The voices linked to their account, as the voice actor role gives.' }] : []),
    { key: 'some', title: 'Only the voices ticked below', sub: 'Up to 20.' },
  ];
  return (
    <Dialog
      open
      title={`Which voices: ${def?.label ?? permission}`}
      onClose={onClose}
      size="medium"
      footer={
        <>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="primary" disabled={!ready} onClick={pick}>
            Use these
          </button>
        </>
      }
    >
      <fieldset className="choice-row is-stacked team-scope">
        <legend className="field-label">Covers</legend>
        {options.map((o) => (
          <label key={o.key} className={`choice${mode === o.key ? ' is-on' : ''}`}>
            <input type="radio" name="team-voice-mode" checked={mode === o.key} onChange={() => setMode(o.key)} />
            <span>
              <strong>{o.title}</strong>
              <span className="choice-sub">{o.sub}</span>
            </span>
          </label>
        ))}
      </fieldset>
      {mode === 'some' &&
        (loadError ? (
          <ErrorState error={loadError} what="the voices" compact />
        ) : !listing ? (
          <Loading rows={3} />
        ) : (
          <fieldset className="team-voice-list">
            <legend className="field-label">Voices</legend>
            {listing.people.map((p) => (
              <Checkbox
                key={p.id}
                label={p.name}
                hint={ownVoices.includes(p.id) ? 'Linked to their account' : undefined}
                checked={ticked.includes(p.id)}
                disabled={!ticked.includes(p.id) && ticked.length >= 20}
                onChange={(on) => setTicked((now) => (on ? [...now, p.id] : now.filter((x) => x !== p.id)))}
              />
            ))}
          </fieldset>
        ))}
    </Dialog>
  );
}

/** The last role and permission changes for this person, newest first, each with its reason. */
function History({ person }: { person: TeamPerson }): React.JSX.Element {
  const label = (key: string): string => PERMISSIONS.find((p) => p.key === key)?.label ?? key;
  return (
    <Section title="History" description="Changes to their roles and permissions, newest first, with the reason given.">
      {person.history.length === 0 ? (
        <p className="subtle">No changes yet.</p>
      ) : (
        <ol className="team-history">
          {person.history.map((h, i) => {
            const meta = (h.meta ?? {}) as { role?: string; gained?: string[]; lost?: string[] };
            const what =
              h.action === 'role_grant'
                ? `Gave the ${roleLabel(meta.role ?? '')} role`
                : h.action === 'role_revoke'
                  ? `Took the ${roleLabel(meta.role ?? '')} role away`
                  : [meta.gained?.length ? `Gave ${meta.gained.map(label).join(', ')}` : '', meta.lost?.length ? `Took away ${meta.lost.map(label).join(', ')}` : '']
                      .filter(Boolean)
                      .join('; ') || 'Changed permissions';
            return (
              <li key={`${h.at}-${i}`}>
                <div className="team-history-what">{what}</div>
                <div className="team-history-why">“{h.reason}”</div>
                <div className="subtle">
                  {h.by ? `by ${h.by} · ` : ''}
                  <Time value={h.at} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Section>
  );
}
