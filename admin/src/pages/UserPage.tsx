import { useState } from 'react';
import { isBelowMinimumAge, isMinor, isPlausibleBirthMonth } from '@kurda/shared';
import type { AdminUserModeration, AdminUserReport, AgeBadge, ApplySanctionRequest, ApplySanctionResult, AppealStatus, CaseSanctionView } from '@kurda/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import {
  PRIORITY_NAME,
  PRIORITY_TONE,
  categoryName,
  historyLine,
  liftEffect,
  sanctionName,
  statusName,
  statusTone,
  targetName,
} from '../moderation';
import { holds, href, ROLE_NAME } from '../navigation';
import { useSession } from '../session';
import type { PeopleListing } from '../recordingPeople';
import {
  ActionMenu,
  Badge,
  Button,
  Checkbox,
  Drawer,
  EmptyState,
  ErrorState,
  FieldRow,
  FormActions,
  Loading,
  PageHeader,
  Section,
  Select,
  Table,
  Tabs,
  TextInput,
  Time,
  UserLink,
  absoluteTime,
  errorLine,
  useDialogs,
  useLoad,
  useToast,
  type Column,
  type Tone,
} from '../ui';
import { AccountAge, AgeTag, SanctionLine } from './CasePeople';
import { PersonCard, RecordFigures } from './PersonRecord';
import { PERSON_KINDS, SanctionFields, newSanctionDraft, sanctionDraftProblems, type SanctionDraft } from './SanctionParts';
import { BanSummaryText, ContentChoiceFields, useContentSummary, type ContentChoiceValue } from './BanContent';
import { NoteBoard } from './Notes';
import { SamePersonPanel } from './SamePersonPanel';
import { correctionLine } from '../corrections';
import { banSummary, takesContent } from '../bans';
import { ItemsPanel, WalletPanel } from './UserEconomy';
import { DetailsPanel } from './DetailsPanel';
import { UsernameTicketPanel } from './UsernameTicketPanel';
import { BadgesTab } from './UserProgress';
import { usersListHref, type AccountKind, type BanState } from './Users';

/** `GET /admin/users/:id`: the moderation fields only for a reader who can moderate. */
export interface UserDetail extends Partial<AdminUserModeration> {
  id: string;
  username: string;
  /** A person's own account, a guest's, or a child's profile made by a parent; absent from an older API. */
  kind?: AccountKind;
  email: string;
  displayName: string | null;
  roles: string[];
  createdAt: string;
  /** Older APIs leave it out. */
  age?: AgeBadge;
  ban: BanState;
  bannedUntil: string | null;
  mutedUntil: string | null;
  balances: { zer: number };
  /** When their Hevalo+ membership ends, past or to come; null if they never had it (absent from an older API). */
  premiumUntil?: string | null;
  ledger: Array<{ currency: string; amount: number; reason: string; createdAt: string }>;
  sessions: Array<{ deviceName: string | null; createdAt: string; expiresAt: string }>;
  /** adminUsername: who did it, by name (absent from an older API; null when their account is gone). */
  actions: Array<{ action: string; reason: string; meta: unknown; adminId: string | null; adminUsername?: string | null; createdAt: string }>;
}

type TabKey = 'profile' | 'notes' | 'standing' | 'reports' | 'wallet' | 'items' | 'badges' | 'sessions' | 'audit';

/**
 * One person (#/users/<id>/<tab>): who they are, their standing with sanctions to give and lift, reports about and
 * by them, wallet and items, sessions, and the account's admin history. Support staff see the page without what
 * moderation knows (the API leaves it out), so Standing and Reports are for moderators; each other panel shows only
 * with the permission its API routes ask for.
 */
export function UserPage({ id, tab }: { id: string; tab?: string }): React.JSX.Element {
  const loaded = useLoad(() => api<UserDetail>(`/admin/users/${encodeURIComponent(id)}`), [id]);
  const session = useSession();
  const u = loaded.data;
  const canModerate = holds(session, 'moderation.act');
  const canAdjust = holds(session, 'economy.adjust');
  const progressTools = holds(session, 'progress.manage');
  const manageTeam = holds(session, 'team.manage');
  const moderation = !!u && u.sanctions !== undefined;

  const tabs: Array<{ key: TabKey; label: string; count?: number }> = [
    { key: 'profile', label: 'Profile' },
    ...(holds(session, 'notes.use') ? [{ key: 'notes' as const, label: 'Notes' }] : []),
    ...(moderation
      ? [
          { key: 'standing' as const, label: 'Standing', count: u!.sanctions!.filter((s) => s.active || s.pendingApproval).length || undefined },
          { key: 'reports' as const, label: 'Reports', count: u!.reportsAgainst!.length || undefined },
        ]
      : []),
    { key: 'wallet', label: 'Wallet & ledger' },
    { key: 'items', label: 'Items' },
    ...(progressTools ? [{ key: 'badges' as const, label: 'Badges' }] : []),
    { key: 'sessions', label: 'Sessions', count: u?.sessions.length || undefined },
    { key: 'audit', label: 'Audit' },
  ];
  const current: TabKey = tabs.some((t) => t.key === tab) ? (tab as TabKey) : 'profile';
  const back = { href: usersListHref(), label: 'Users' };

  if (loaded.error != null && !u) {
    return (
      <div>
        <PageHeader back={back} title="Person" />
        <ErrorState error={loaded.error} onRetry={() => void loaded.reload()} what="people" />
      </div>
    );
  }
  if (!u) {
    return (
      <div>
        <PageHeader back={back} title="Person" />
        <Loading rows={5} label="Loading this person…" />
      </div>
    );
  }

  const reload = (): void => void loaded.reload();
  const base = `#/users/${encodeURIComponent(u.id)}`;
  return (
    <div>
      <PageHeader
        back={back}
        title={`@${u.username}`}
        subtitle={u.displayName && u.displayName !== u.username ? u.displayName : undefined}
        meta={
          <>
            {standingBadge(u)}
            {u.kind && u.kind !== 'person' && <KindTag kind={u.kind} />}
            {u.age && <AgeTag age={u.age} />}
            {u.roles
              .filter((r) => Object.hasOwn(ROLE_NAME, r))
              .map((r) => (
                <Badge key={r} tone="info">
                  {ROLE_NAME[r]}
                </Badge>
              ))}
          </>
        }
      />
      <Tabs
        label="About this person"
        className="user-tabs"
        idBase="user"
        value={current}
        items={tabs.map((t) => ({ key: t.key, label: t.label, count: t.count, href: t.key === 'profile' ? base : `${base}/${t.key}` }))}
      />
      {loaded.error != null && <ErrorState error={loaded.error} onRetry={reload} what="people" compact />}
      <div role="tabpanel" id="user-panel" aria-labelledby={`user-tab-${current}`}>
        {current === 'profile' && moderation && <PersonPanel user={u} />}
        {current === 'profile' && <ProfileTab user={u} />}
        {current === 'profile' && holds(session, 'users.details') && (u.kind ?? 'person') === 'person' && (
          <DetailsPanel key={`${u.username} ${u.displayName ?? ''} ${u.email}`} user={u} onChanged={reload} />
        )}
        {current === 'profile' && holds(session, 'users.rename') && (u.kind ?? 'person') === 'person' && <UsernameTicketPanel user={u} />}
        {current === 'profile' && holds(session, 'users.age') && u.kind !== 'child' && <BirthMonthPanel user={u} onChanged={reload} />}
        {current === 'profile' && moderation && canModerate && <SamePersonPanel user={u} />}
        {current === 'profile' && manageTeam && <TeamRole user={u} onChanged={reload} />}
        {current === 'profile' && holds(session, 'messages.grant') && (u.kind ?? 'person') === 'person' && <SafetyReviewPanel user={u} />}
        {current === 'profile' && manageTeam && <VoiceRole user={u} onChanged={reload} />}
        {current === 'notes' && <NoteBoard personId={u.id} />}
        {current === 'standing' && moderation && <StandingTab user={u} canModerate={canModerate} onChanged={reload} />}
        {current === 'reports' && moderation && <ReportsTab user={u} />}
        {current === 'wallet' && <WalletPanel user={u} canAdjust={canAdjust} onChanged={reload} />}
        {current === 'items' && <ItemsPanel user={u} canAdjust={canAdjust} />}
        {current === 'badges' && progressTools && <BadgesTab user={u} />}
        {current === 'sessions' && <SessionsTab user={u} canModerate={canModerate} onChanged={reload} />}
        {current === 'audit' && <AuditTab user={u} />}
      </div>
    </div>
  );
}

/** What each kind of account is, as the profile's facts say it. */
const KIND_TEXT: Record<AccountKind, string> = {
  person: 'Their own account',
  guest: 'A guest, trying Hevalo without an account',
  child: 'A child’s profile, made and looked after by their parent; never shown to anyone outside their family',
};

/** A guest or a child's profile, said beside the name, since what may be done to and shown about them differs. */
export function KindTag({ kind }: { kind: Exclude<AccountKind, 'person'> }): React.JSX.Element {
  return <Badge tone="info">{kind === 'child' ? 'Child profile' : 'Guest'}</Badge>;
}

/**
 * The badge beside the name saying where the account stands; "Active" only when nothing limits it. Support staff get
 * no sanctions with the page, so for them it says only what the account record says.
 */
function standingBadge(u: UserDetail): React.JSX.Element {
  if (u.ban === 'perm_banned') return <Badge tone="bad">Banned</Badge>;
  if (u.ban === 'temp_banned') return <Badge tone="bad">Suspended</Badge>;
  if (u.mutedPermanently || (u.mutedUntil && new Date(u.mutedUntil).getTime() > Date.now())) return <Badge tone="warn">Muted</Badge>;
  if (limitsInForce(u).length > 0) return <Badge tone="warn">Limited</Badge>;
  return <Badge tone="ok">Active</Badge>;
}

/** Who they are as others see them, and their record in figures; the tabs beside it hold every one of them. */
function PersonPanel({ user: u }: { user: UserDetail }): React.JSX.Element | null {
  if (!u.record) return null;
  return (
    <Section title="At a glance" className="person-panel">
      <PersonCard person={u}>
        <span>@{u.username}</span>
        <AccountAge createdAt={u.createdAt} />
      </PersonCard>
      <h3 className="drawer-sub">On file</h3>
      <RecordFigures record={u.record} />
      <p className="record-links">
        <a href={`#/users/${encodeURIComponent(u.id)}/standing`}>Warnings, mutes and bans</a>
        <a href={`#/users/${encodeURIComponent(u.id)}/reports`}>Reports</a>
      </p>
    </Section>
  );
}

function ProfileTab({ user: u }: { user: UserDetail }): React.JSX.Element {
  const ageText: Record<AgeBadge, string> = { minor: 'Under 18', adult: '18 or over', unknown: 'No birth year on the account' };
  return (
    <>
      <Section title="Profile">
        <dl className="facts">
          <div>
            <dt>Username</dt>
            <dd>@{u.username}</dd>
          </div>
          <div>
            <dt>Display name</dt>
            <dd>{u.displayName ?? <span className="subtle">None</span>}</dd>
          </div>
          {u.kind && (
            <div>
              <dt>Account</dt>
              <dd>{KIND_TEXT[u.kind]}</dd>
            </div>
          )}
          <div>
            <dt>Email</dt>
            <dd>{u.email ?? <span className="subtle">None</span>}</dd>
          </div>
          {u.age && (
            <div>
              <dt>Age</dt>
              <dd>{ageText[u.age]}</dd>
            </div>
          )}
          <div>
            <dt>Joined</dt>
            <dd>
              <Time value={u.createdAt} mode="absolute" />
            </dd>
          </div>
          <div>
            <dt>Roles</dt>
            <dd>{u.roles.length ? u.roles.map((r) => ROLE_NAME[r] ?? r).join(', ') : <span className="subtle">None</span>}</dd>
          </div>
          <div>
            <dt>Id</dt>
            <dd className="mono">{u.id}</dd>
          </div>
        </dl>
      </Section>
    </>
  );
}

/**
 * Where a superadmin opens a safety review of this account's letters and private chats (SafetyReviews.tsx). Nothing
 * of them is read here: the review page asks for the reason first.
 */
function SafetyReviewPanel({ user: u }: { user: UserDetail }): React.JSX.Element {
  return (
    <Section
      title="Letters and private chats"
      description="Read only in their cases, when someone in the conversation reports one or an automatic check flags it."
      actions={
        <a className="button-link" href={`#/safety-reviews?user=${encodeURIComponent(u.id)}`}>
          Open a safety review…
        </a>
      }
    >
      <p className="section-text">
        For a child’s safety, a threat to someone, a legal request or a report that needs more context, a superadmin can open a safety review:
        read-only, for 24 hours, and recorded on the Access log. @{u.username} is not told.
      </p>
    </Section>
  );
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A superadmin corrects the birth month (PUT /admin/users/:id/birth-month) when someone shows it is wrong, with a reason
 * for the audit trail. The account goes where that month takes it, so what will happen is said and confirmed first;
 * under 13 closes the account, which the username is typed for. Never on the admin's own page.
 */
function BirthMonthPanel({ user: u, onChanged }: { user: UserDetail; onChanged: () => void }): React.JSX.Element | null {
  const { me } = useAuth();
  const [year, setYear] = useState('');
  const [month, setMonth] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const dialogs = useDialogs();
  const toast = useToast();
  const birth = { year: Number(year), month: Number(month) };
  const dateError = !year.trim() || !month ? 'Enter the year and the month.' : isPlausibleBirthMonth(birth) ? null : 'That month is not possible.';
  const reasonError = reason.trim() ? null : 'Say why, for the audit log.';

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setTouched(true);
    if (dateError || reasonError) return;
    const when = `${MONTHS[birth.month - 1]} ${birth.year}`;
    const closes = isBelowMinimumAge(birth);
    const yes = await dialogs.confirm(
      closes
        ? {
            title: `Close @${u.username}’s account?`,
            body: `Born in ${when}, they are under 13, so the account is closed and its data erased at once, as at sign-up. This cannot be undone.`,
            confirmLabel: 'Close the account',
            tone: 'danger',
            typed: { phrase: u.username },
          }
        : {
            title: `Set @${u.username}’s birth month to ${when}?`,
            body: isMinor(birth)
              ? 'That makes them under 18: the protections for minors apply, and their profile is shown to friends only.'
              : 'That makes them 18 or over: the protections for minors no longer apply, and any parental supervision ends.',
            confirmLabel: 'Correct it',
          },
    );
    if (!yes) return;
    setBusy(true);
    try {
      const res = await api<{ accountClosed: boolean }>(`/admin/users/${encodeURIComponent(u.id)}/birth-month`, {
        method: 'PUT',
        body: { birthYear: birth.year, birthMonth: birth.month, reason: reason.trim() },
      });
      toast.success(res.accountClosed ? 'The account is closed and its data erased.' : `Birth month set to ${when}.`);
      setYear('');
      setMonth('');
      setReason('');
      setTouched(false);
      onChanged();
    } catch (err) {
      toast.error(errorLine(err, 'people'));
    } finally {
      setBusy(false);
    }
  }

  // the API refuses an admin's own: another superadmin corrects it
  if (me?.id === u.id) return null;
  return (
    <Section title="Birth month" description="Correct it only when they show it is wrong. Under 13, the account is closed.">
      <form className="form" noValidate onSubmit={(e) => void submit(e)}>
        <FieldRow>
          <TextInput label="Year" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} error={touched ? dateError : undefined} required />
          <Select
            label="Month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            options={[{ value: '', label: 'Choose…', disabled: true }, ...MONTHS.map((name, i) => ({ value: String(i + 1), label: name }))]}
            required
          />
        </FieldRow>
        <TextInput label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} error={touched ? reasonError : undefined} required maxLength={500} />
        <FormActions>
          <Button type="submit" variant="primary" busy={busy}>
            Correct the birth month
          </Button>
        </FormActions>
      </form>
    </Section>
  );
}

/**
 * A superadmin gives or takes the content editor role (PUT /admin/users/:id/content-editor), which writes lessons and
 * records without seeing people or money. Asked with a reason for the account's history.
 */
function TeamRole({ user: u, onChanged }: { user: UserDetail; onChanged: () => void }): React.JSX.Element {
  const dialogs = useDialogs();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const has = u.roles.includes('content_editor');

  async function change(on: boolean): Promise<void> {
    const reason = await dialogs.prompt({
      title: on ? `Let ${u.username} write and record lessons?` : `Take lessons and recording away from ${u.username}?`,
      body: on
        ? 'They get the content editor role: the lessons, the stories and the audio studio, with a sign-in code of their own. Nothing about people or money.'
        : 'They lose the content editor role at once. Their recordings stay.',
      label: 'Why (kept in their history)',
      placeholder: on ? 'Records Hamo’s part of the conversations' : undefined,
      maxLength: 500,
      confirmLabel: on ? 'Give the role' : 'Take it away',
      tone: on ? 'default' : 'danger',
    });
    if (reason === null) return;
    setBusy(true);
    try {
      await api(`/admin/users/${encodeURIComponent(u.id)}/content-editor`, { method: 'PUT', body: { on, reason } });
      toast.success(on ? `${u.username} can now write and record lessons.` : `${u.username} no longer edits lessons.`);
      onChanged();
    } catch (err) {
      toast.error(errorLine(err, 'people'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Section
      title="Lessons and recording"
      description="Someone who writes lessons, or records in the audio studio, needs the content editor role: the lessons, the stories and the audio studio, and nothing about people or money. Someone who only lends a voice needs less: see Voice recording below."
      actions={
        has ? (
          <Button variant="danger" busy={busy} onClick={() => void change(false)}>
            Take it away
          </Button>
        ) : (
          <Button variant="primary" icon="mic" busy={busy} onClick={() => void change(true)}>
            Let them record and write lessons
          </Button>
        )
      }
    >
      <p className="subtle">
        {has
          ? `${u.username} is a content editor. They sign in at this console with their own account and code.`
          : `${u.username} is not on the team. Given the role, they sign in here with their own account and set up a sign-in code; if the console is limited to listed addresses (ADMIN_ACCESS_EMAILS), add theirs there too.`}
      </p>
      <p>
        <a href={href('team', u.id)}>Every role and what they may see and do, on the Team page</a>
      </p>
    </Section>
  );
}

/**
 * The voices this account records (PUT /admin/users/:id/voices), so the console opens on their lines, and the voice
 * actor role (PUT /admin/users/:id/voice-actor), which opens only those lines. Set by a superadmin, each with a reason.
 */
function VoiceRole({ user: u, onChanged }: { user: UserDetail; onChanged: () => void }): React.JSX.Element {
  const dialogs = useDialogs();
  const toast = useToast();
  const linked = useLoad(() => api<{ voices: string[] }>(`/admin/users/${encodeURIComponent(u.id)}/voices`), [u.id]);
  const people = useLoad(() => api<PeopleListing>('/admin/recording/people'), []);
  const [picked, setPicked] = useState<string[] | null>(null);
  const [busy, setBusy] = useState<'voices' | 'role' | null>(null);
  const isActor = u.roles.includes('voice_actor');
  const recordsAnything = u.roles.some((r) => r === 'superadmin' || r === 'content_editor' || r === 'admin');
  const saved = linked.data?.voices ?? [];
  const chosen = picked ?? saved;
  const changed = picked !== null && (picked.length !== saved.length || picked.some((v) => !saved.includes(v)));
  const nameOf = (id: string): string => people.data?.people.find((p) => p.id === id)?.name ?? id;

  async function saveVoices(): Promise<void> {
    const reason = await dialogs.prompt({
      title: chosen.length > 0 ? `${u.username} records ${chosen.map(nameOf).join(', ')}?` : `${u.username} records no voice?`,
      body: 'Their console opens on these voices’ lines. A voice actor can record only these.',
      label: 'Why (kept in the audit log)',
      placeholder: 'Records Hamo for the Road',
      maxLength: 500,
      confirmLabel: 'Save the voices',
    });
    if (reason === null) return;
    setBusy('voices');
    try {
      const res = await api<{ voices: string[] }>(`/admin/users/${encodeURIComponent(u.id)}/voices`, { method: 'PUT', body: { voices: chosen, reason } });
      linked.setData({ voices: res.voices });
      setPicked(null);
      toast.success(res.voices.length > 0 ? `${u.username} records ${res.voices.map(nameOf).join(', ')}.` : `${u.username} records no voice now.`);
    } catch (err) {
      toast.error(errorLine(err, 'people'));
    } finally {
      setBusy(null);
    }
  }

  async function changeRole(on: boolean): Promise<void> {
    const reason = await dialogs.prompt({
      title: on ? `Let ${u.username} record their voices?` : `Take recording away from ${u.username}?`,
      body: on
        ? 'They get the voice actor role: the Record by person page and the lines of the voices ticked here, with a sign-in code of their own. Nothing else in the console.'
        : 'They lose the voice actor role at once. Their recordings stay.',
      label: 'Why (kept in their history)',
      placeholder: on ? 'Records Xezo’s lines' : undefined,
      maxLength: 500,
      confirmLabel: on ? 'Give the role' : 'Take it away',
      tone: on ? 'default' : 'danger',
    });
    if (reason === null) return;
    setBusy('role');
    try {
      await api(`/admin/users/${encodeURIComponent(u.id)}/voice-actor`, { method: 'PUT', body: { on, reason } });
      toast.success(on ? `${u.username} can now record their voices.` : `${u.username} no longer records.`);
      onChanged();
    } catch (err) {
      toast.error(errorLine(err, 'people'));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Section
      title="Voice recording"
      description="Link someone to the voices they lend the course. Their console then opens on those voices’ lines, in order, on the Record by person page."
      actions={
        isActor ? (
          <Button variant="danger" busy={busy === 'role'} onClick={() => void changeRole(false)}>
            Take recording away
          </Button>
        ) : !recordsAnything ? (
          <Button icon="mic" busy={busy === 'role'} onClick={() => void changeRole(true)}>
            Let them record their voices
          </Button>
        ) : undefined
      }
    >
      {linked.error != null || people.error != null ? (
        <ErrorState error={linked.error ?? people.error} onRetry={() => void Promise.all([linked.reload(), people.reload()])} what="people" compact />
      ) : !linked.data || !people.data ? (
        <Loading rows={2} label="Reading the voices…" />
      ) : (
        <>
          <fieldset className="voice-links">
            <legend>Voices {u.username} records</legend>
            {people.data.people.map((p) => (
              <Checkbox
                key={p.id}
                label={p.name}
                checked={chosen.includes(p.id)}
                onChange={(on) => setPicked(on ? [...chosen, p.id] : chosen.filter((v) => v !== p.id))}
                disabled={busy !== null}
              />
            ))}
          </fieldset>
          <FormActions>
            <Button variant="primary" busy={busy === 'voices'} disabled={!changed} onClick={() => void saveVoices()}>
              Save the voices
            </Button>
          </FormActions>
          <p className="subtle">
            {isActor
              ? `${u.username} is a voice actor: they sign in here with their own account and code, see only Record by person, and can record only the voices ticked above.`
              : recordsAnything
                ? `${u.username}’s role already records anything; the voices ticked only decide where their console opens.`
                : `Given the role, ${u.username} signs in here with their own account and sets up a sign-in code; if the console is limited to listed addresses (ADMIN_ACCESS_EMAILS), add theirs there too.`}
          </p>
        </>
      )}
    </Section>
  );
}

/** A posting mute or a feature limit in force now: the account works, but not all of it. */
function limitsInForce(u: UserDetail): NonNullable<UserDetail['sanctions']> {
  return (u.sanctions ?? []).filter((s) => s.active && !s.pendingApproval && (s.kind === 'post_mute' || s.kind === 'feature_limit'));
}

/** Where they stand, in a line: what stops them now, and until when. */
export function standingLine(u: UserDetail, now = new Date()): string {
  const parts: string[] = [];
  if (u.ban === 'perm_banned') parts.push('Banned for good');
  else if (u.ban === 'temp_banned') parts.push(`Suspended until ${u.bannedUntil ? absoluteTime(new Date(u.bannedUntil)) : 'further notice'}`);
  if (u.mutedPermanently) parts.push('Can’t send messages, with no end');
  else if (u.mutedUntil && new Date(u.mutedUntil).getTime() > now.getTime()) parts.push(`Can’t send messages until ${absoluteTime(new Date(u.mutedUntil))}`);
  for (const s of limitsInForce(u)) parts.push(`${sanctionName(s.kind)}${s.endsAt ? ` until ${absoluteTime(new Date(s.endsAt))}` : ''}`);
  return parts.length ? parts.join(' · ') : 'In good standing: nothing limits this account.';
}

const APPEAL_TONE: Readonly<Record<AppealStatus, Tone>> = { open: 'info', upheld: 'neutral', overturned: 'ok', modified: 'warn' };
const APPEAL_NAME: Readonly<Record<AppealStatus, string>> = { open: 'Waiting', upheld: 'Upheld', overturned: 'Overturned', modified: 'Changed' };

function StandingTab({ user: u, canModerate, onChanged }: { user: UserDetail; canModerate: boolean; onChanged: () => void }): React.JSX.Element {
  const dialogs = useDialogs();
  const toast = useToast();
  const { me } = useAuth();
  const [sanctioning, setSanctioning] = useState(false);
  const self = !!me && me.id === u.id;
  const sanctions = u.sanctions ?? [];
  const current = sanctions.filter((s) => (s.active || s.pendingApproval) && !s.revokedAt);
  const past = sanctions.filter((s) => !current.includes(s));
  const muted = u.mutedPermanently || (!!u.mutedUntil && new Date(u.mutedUntil).getTime() > Date.now());
  const autoMuted = !!u.chatOffenses && (u.chatOffenses.permanent || (!!u.chatOffenses.mutedUntil && new Date(u.chatOffenses.mutedUntil).getTime() > Date.now()));

  async function withReason(opts: { title: string; body: string; confirmLabel: string; run: (reason: string) => Promise<string> }): Promise<void> {
    const reason = await dialogs.prompt({ title: opts.title, label: 'Why (for the record)', body: opts.body, multiline: true, maxLength: 2000, confirmLabel: opts.confirmLabel });
    if (!reason) return;
    try {
      toast.success(await opts.run(reason));
      onChanged();
    } catch (err) {
      toast.error(errorLine(err, 'moderation'));
    }
  }

  const lift = (s: CaseSanctionView): Promise<void> =>
    withReason({
      title: `Lift this ${s.kind === 'permanent_ban' ? 'ban' : sanctionName(s.kind).toLowerCase()}?`,
      body: liftEffect(s.kind, `@${u.username}`),
      confirmLabel: 'Lift it',
      run: async (reason) => {
        await api(`/admin/sanctions/${s.id}/revoke`, { method: 'POST', body: { reason } });
        return 'Lifted.';
      },
    });

  return (
    <>
      <Section
        title="Standing"
        actions={
          canModerate && !self ? (
            <Button variant="primary" icon="plus" onClick={() => setSanctioning(true)}>
              Sanction…
            </Button>
          ) : undefined
        }
      >
        <p className="standing-summary">
          {standingBadge(u)} <span>{standingLine(u)}</span>
        </p>
        {canModerate && !self && (u.ban !== 'active' || muted || autoMuted) && (
          <div className="quick-actions">
            {u.ban !== 'active' && (
              <Button
                onClick={() =>
                  void withReason({
                    title: `Lift the ${u.ban === 'perm_banned' ? 'ban' : 'suspension'} on @${u.username}?`,
                    body: 'They can sign in again at once, and are told it was lifted.',
                    confirmLabel: 'Lift it',
                    run: async (reason) => {
                      await api(`/admin/users/${u.id}/unban`, { method: 'POST', body: { reason } });
                      return 'They can sign in again.';
                    },
                  })
                }
              >
                Lift the {u.ban === 'perm_banned' ? 'ban' : 'suspension'}…
              </Button>
            )}
            {muted && (
              <Button
                onClick={() =>
                  void withReason({
                    title: `Lift the mute on @${u.username}?`,
                    // The API lifts every limit with it, not only the chat mute: say so.
                    body: 'Every mute and limit in force is lifted with it — on chat, on posting and on features. They can send messages and post again at once.',
                    confirmLabel: 'Lift it',
                    run: async (reason) => {
                      const r = await api<{ lifted: number }>(`/admin/users/${u.id}/unmute`, { method: 'POST', body: { reason } });
                      return r.lifted > 0 ? 'They can send messages again.' : 'There was no mute to lift.';
                    },
                  })
                }
              >
                Lift the mute…
              </Button>
            )}
            {autoMuted && (
              <Button
                onClick={() =>
                  void withReason({
                    title: 'Lift the automatic chat mute?',
                    body: `It came from ${u.chatOffenses!.count} flagged ${u.chatOffenses!.count === 1 ? 'message' : 'messages'}. The count starts again from nothing.`,
                    confirmLabel: 'Lift it',
                    run: async (reason) => {
                      await api(`/admin/users/${u.id}/chat-mute/lift`, { method: 'POST', body: { reason } });
                      return 'The automatic mute is lifted.';
                    },
                  })
                }
              >
                Lift the automatic chat mute…
              </Button>
            )}
          </div>
        )}
        {u.chatOffenses && u.chatOffenses.count > 0 && (
          <p className="note">
            {u.chatOffenses.count} {u.chatOffenses.count === 1 ? 'message was' : 'messages were'} flagged automatically
            {u.chatOffenses.permanent ? '; the automatic mute has no end.' : '.'}
          </p>
        )}
        {self && <p className="note">This is your own account: someone else handles it.</p>}
      </Section>

      <Section title="In force now">
        {current.length === 0 ? (
          <p className="section-text subtle">Nothing.</p>
        ) : (
          <ul className="sanction-list">
            {current.map((s) => (
              <SanctionLine
                key={s.id}
                s={s}
                link={s.caseId ? <CaseLink id={s.caseId} /> : undefined}
                actions={
                  canModerate && !self ? (
                    <ActionMenu label={`More for the ${sanctionName(s.kind).toLowerCase()}`} items={[{ label: 'Lift it…', onSelect: () => void lift(s), tone: 'danger' }]} />
                  ) : undefined
                }
              />
            ))}
          </ul>
        )}
      </Section>

      {past.length > 0 && (
        <Section title="Before">
          <ul className="sanction-list">
            {past.map((s) => (
              <SanctionLine key={s.id} s={s} link={s.caseId ? <CaseLink id={s.caseId} /> : undefined} />
            ))}
          </ul>
        </Section>
      )}

      <Section title="Appeals">
        {(u.appeals ?? []).length === 0 ? (
          <p className="section-text subtle">They have not asked for a review.</p>
        ) : (
          <ol className="appeal-list">
            {u.appeals!.map((a) => (
              <li key={a.id} className="appeal">
                <div className="appeal-head">
                  <Badge tone={APPEAL_TONE[a.status]}>{APPEAL_NAME[a.status]}</Badge>
                  <Time value={a.createdAt} />
                  {a.status === 'open' && <a href="#/appeals">Answer it in Appeals</a>}
                </div>
                <blockquote className="appeal-text" dir="auto">
                  {a.text}
                </blockquote>
                {a.decisionNote && (
                  <p className="fb-note" dir="auto">
                    <strong>Answer:</strong> {a.decisionNote}
                  </p>
                )}
              </li>
            ))}
          </ol>
        )}
      </Section>

      <Section title="Cases about them">
        {(u.cases ?? []).length === 0 ? (
          <p className="section-text subtle">None.</p>
        ) : (
          <ul className="link-list">
            {u.cases!.map((c) => (
              <li key={c.id}>
                <a href={`#/moderation/${c.id}`}>{categoryName(c.category)}</a>
                <Badge tone={PRIORITY_TONE[c.priority]}>{PRIORITY_NAME[c.priority]}</Badge>
                <Badge tone={statusTone(c.status)}>{statusName(c.status)}</Badge>
                <Time value={c.createdAt} />
              </li>
            ))}
          </ul>
        )}
      </Section>

      {sanctioning && <SanctionDrawer user={u} onClose={() => setSanctioning(false)} onDone={() => { setSanctioning(false); onChanged(); }} />}
    </>
  );
}

function CaseLink({ id }: { id: string | null }): React.JSX.Element | null {
  return id ? <a href={`#/moderation/${id}`}>Open the case</a> : null;
}

/**
 * A sanction from the person's page under a case decision's rules: a permanent ban waits for a second moderator when
 * there is one, applies at once for child safety, and is always confirmed by typing the username.
 */
function SanctionDrawer({ user: u, onClose, onDone }: { user: UserDetail; onClose: () => void; onDone: () => void }): React.JSX.Element {
  const [draft, setDraft] = useState<SanctionDraft>(() => newSanctionDraft('warning'));
  const [content, setContent] = useState<ContentChoiceValue>({ choice: 'keep', includeMessages: false });
  const banning = takesContent(draft.kind);
  const summary = useContentSummary(banning ? u.id : null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const dialogs = useDialogs();
  const toast = useToast();
  const problems = sanctionDraftProblems(draft);
  const who = `@${u.username}`;

  async function send(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setTried(true);
    if (problems.length > 0) return;
    let confirmUsername: string | undefined;
    const lines = banning
      ? banSummary({ username: u.username, kind: draft.kind, durationHours: draft.durationHours, choice: content.choice, includeMessages: content.includeMessages, summary })
      : [];
    if (draft.kind === 'permanent_ban') {
      const yes = await dialogs.confirm({
        title: `Ban ${who} for good?`,
        body: (
          <div className="dialog-text">
            <BanSummaryText lines={lines} />
            <p>
              When there is another moderator, the ban waits up to 72 hours for them to approve it and the account is suspended meanwhile. A child-safety
              ban applies at once.
            </p>
            <p>They are signed out everywhere, and their email, sign-ins and devices are kept from signing up again. They can ask for a review.</p>
          </div>
        ),
        confirmLabel: 'Ban for good',
        tone: 'danger',
        typed: { phrase: u.username, label: `Type ${u.username} to confirm` },
      });
      if (!yes) return;
      confirmUsername = u.username;
    } else if (draft.kind === 'suspension') {
      const yes = await dialogs.confirm({
        title: `Suspend ${who}?`,
        body: (
          <div className="dialog-text">
            <BanSummaryText lines={lines} />
            <p>They are signed out everywhere and can’t sign in until it ends. They can ask for a review.</p>
          </div>
        ),
        confirmLabel: 'Suspend',
        tone: 'danger',
      });
      if (!yes) return;
    }
    setBusy(true);
    setError(null);
    const body: ApplySanctionRequest & { content?: ContentChoiceValue } = {
      kind: draft.kind,
      policy: draft.policy as ApplySanctionRequest['policy'],
      statement: draft.statement.trim(),
      ...(draft.kind === 'warning' || draft.kind === 'permanent_ban' ? {} : { durationHours: draft.durationHours }),
      ...(draft.internalNote.trim() ? { internalNote: draft.internalNote.trim() } : {}),
      ...(confirmUsername ? { confirmUsername } : {}),
      ...(banning ? { content } : {}),
    };
    try {
      const res = await api<ApplySanctionResult>(`/admin/users/${u.id}/sanctions`, { method: 'POST', body });
      toast.success(
        res.pendingApproval
          ? 'Sent. The ban waits for a second moderator; the account is suspended until then.'
          : `${sanctionName(draft.kind)} given. ${who} has been told why.`,
      );
      onDone();
    } catch (err) {
      setError(errorLine(err, 'moderation'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Drawer
      open
      onClose={onClose}
      title={`Sanction ${who}`}
      footer={
        <FormActions>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <Button type="submit" form="user-sanction" variant={draft.kind === 'permanent_ban' || draft.kind === 'suspension' ? 'danger' : 'primary'} busy={busy}>
            {draft.kind === 'permanent_ban' ? 'Ban for good…' : `Give the ${sanctionName(draft.kind).toLowerCase()}`}
          </Button>
        </FormActions>
      }
    >
      <form id="user-sanction" className="form" noValidate onSubmit={(e) => void send(e)}>
        <p className="section-text">For something a case doesn’t cover. When a report is about it, decide it on the case instead: the reporters are told the outcome there.</p>
        <SanctionFields draft={draft} onChange={setDraft} who={who} kinds={PERSON_KINDS} />
        {banning && <ContentChoiceFields value={content} onChange={setContent} summary={summary} who={who} />}
        {banning && (
          <BanSummaryText
            lines={banSummary({ username: u.username, kind: draft.kind, durationHours: draft.durationHours, choice: content.choice, includeMessages: content.includeMessages, summary })}
          />
        )}
        {tried && problems.length > 0 && (
          <ul className="decision-problems" aria-live="polite">
            {problems.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        )}
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Drawer>
  );
}

const REPORT_STATUS: Readonly<Record<string, { name: string; tone: Tone }>> = {
  open: { name: 'Open', tone: 'info' },
  actioned: { name: 'Action taken', tone: 'ok' },
  no_violation: { name: 'No rule broken', tone: 'neutral' },
};

const REPORT_COLUMNS: ReadonlyArray<Column<AdminUserReport>> = [
  { key: 'rule', header: 'Rule', card: 'title', cell: (r) => <strong>{categoryName(r.category)}</strong> },
  { key: 'what', header: 'About', cell: (r) => targetName(r.targetType) },
  {
    key: 'status',
    header: 'Outcome',
    cell: (r) => {
      const s = REPORT_STATUS[r.status] ?? { name: r.status, tone: 'neutral' as Tone };
      return <Badge tone={s.tone}>{s.name}</Badge>;
    },
  },
  { key: 'when', header: 'When', sort: (a, b) => a.createdAt.localeCompare(b.createdAt), cell: (r) => <Time value={r.createdAt} /> },
];

/** "4 of 6 decided reports led to action" — how far to trust what they report. */
export function reportAccuracy(filed: readonly AdminUserReport[]): string | null {
  const decided = filed.filter((r) => r.status !== 'open');
  if (decided.length === 0) return null;
  const acted = decided.filter((r) => r.status === 'actioned').length;
  return `${acted} of ${decided.length} decided ${decided.length === 1 ? 'report' : 'reports'} led to action.`;
}

function ReportsTab({ user: u }: { user: UserDetail }): React.JSX.Element {
  const accuracy = reportAccuracy(u.reportsFiled ?? []);
  const caseLink = (r: AdminUserReport): React.ReactNode =>
    r.caseId ? (
      <a className="button-link" href={`#/moderation/${r.caseId}`}>
        Open the case
      </a>
    ) : null;
  return (
    <>
      <Section title="Reports about them" flush>
        <Table caption="Reports about them" columns={REPORT_COLUMNS} rows={u.reportsAgainst ?? []} rowKey={(r) => r.id} empty="Nobody has reported them." actions={caseLink} />
      </Section>
      <Section title="Reports they made" description={accuracy ?? undefined} flush>
        <Table caption="Reports they made" columns={REPORT_COLUMNS} rows={u.reportsFiled ?? []} rowKey={(r) => r.id} empty="They have not reported anyone." actions={caseLink} />
      </Section>
    </>
  );
}

function SessionsTab({ user: u, canModerate, onChanged }: { user: UserDetail; canModerate: boolean; onChanged: () => void }): React.JSX.Element {
  const dialogs = useDialogs();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function revoke(): Promise<void> {
    const yes = await dialogs.confirm({
      title: `Sign @${u.username} out everywhere?`,
      body: 'Every app and browser they are signed in on asks them to sign in again. Nothing else changes.',
      confirmLabel: 'Sign out everywhere',
      tone: 'danger',
    });
    if (!yes) return;
    setBusy(true);
    try {
      const r = await api<{ revoked: number }>(`/admin/users/${u.id}/sessions/revoke`, { method: 'POST' });
      toast.success(r.revoked === 1 ? 'Signed out of 1 session.' : `Signed out of ${r.revoked} sessions.`);
      onChanged();
    } catch (err) {
      toast.error(errorLine(err, 'moderation'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section
      title="Where they are signed in"
      description="Each app or browser that stays signed in. A sanction that closes the account signs them out by itself."
      actions={
        canModerate ? (
          <Button variant="danger" onClick={() => void revoke()} busy={busy} disabled={u.sessions.length === 0}>
            Sign out everywhere
          </Button>
        ) : undefined
      }
    >
      {u.sessions.length === 0 ? (
        <EmptyState title="Not signed in anywhere" icon="lock" compact />
      ) : (
        <ul className="link-list">
          {u.sessions.map((s, i) => (
            <li key={`${s.createdAt}-${i}`}>
              <strong>{s.deviceName || 'A device without a name'}</strong>
              <span className="subtle">
                signed in <Time value={s.createdAt} />
              </span>
              <span className="subtle">
                until <Time value={s.expiresAt} mode="date" />
              </span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

function AuditTab({ user: u }: { user: UserDetail }): React.JSX.Element {
  return (
    <Section title="What admins did to this account" description="The latest 20, newest first.">
      {u.actions.length === 0 ? (
        <EmptyState title="Nothing yet" icon="list" compact />
      ) : (
        <ol className="history-list">
          {u.actions.map((a, i) => (
            <li key={`${a.createdAt}-${i}`}>
              <Time value={a.createdAt} mode="absolute" />
              <span>
                <strong>{historyLine(a.action)}</strong> · {a.adminId ? <UserLink user={{ id: a.adminId, username: a.adminUsername }} /> : 'automatic'}
              </span>
              {a.action === 'details_correct' && <span className="cell-sub">{correctionLine(a.meta)}</span>}
              {a.reason && (
                <span className="cell-sub" dir="auto">
                  {a.reason}
                </span>
              )}
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
