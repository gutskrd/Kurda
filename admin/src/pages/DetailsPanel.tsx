import { useState } from 'react';
import { isPrivileged, type AccountCorrection, type AccountDetailsView } from '@kurda/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useSession } from '../session';
import { Button, ErrorState, FieldRow, FormActions, Section, TextInput, Time, errorLine, useDialogs, useLoad, useToast } from '../ui';

interface Person {
  id: string;
  username: string;
  displayName: string | null;
  email: string | null;
  roles: string[];
}

/**
 * Corrects somebody's name, username or email address (PUT /admin/users/:id/details) with the reason their history keeps.
 * Only what was changed is sent, and what will happen is said first: another address is asked to confirm before the
 * account moves there, so until then the panel says it is waiting, and it can be taken back. The details of someone on
 * the team are the owner's to correct.
 */
export function DetailsPanel({ user: u, onChanged }: { user: Person; onChanged: () => void }): React.JSX.Element | null {
  const { me } = useAuth();
  const { owner } = useSession();
  const theirs = owner || (me?.id !== u.id && !isPrivileged(u.roles));
  const path = `/admin/users/${encodeURIComponent(u.id)}/details`;
  const loaded = useLoad(() => (theirs ? api<AccountDetailsView>(path) : Promise.resolve<AccountDetailsView>({ moving: null })), [path, theirs]);
  const dialogs = useDialogs();
  const toast = useToast();
  const [name, setName] = useState(u.displayName ?? '');
  const [username, setUsername] = useState(u.username);
  const [email, setEmail] = useState(u.email ?? '');
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);

  const changed: Omit<AccountCorrection, 'reason'> = {
    ...(name.trim() !== (u.displayName ?? '') ? { displayName: name.trim() || null } : {}),
    ...(username.trim() !== u.username ? { username: username.trim() } : {}),
    ...(email.trim() !== (u.email ?? '') ? { email: email.trim() } : {}),
  };
  const nothing = Object.keys(changed).length === 0;
  const usernameError = username.trim() ? null : 'Everyone needs a username.';
  const emailError = changed.email === '' ? 'Enter the new address.' : null;
  const reasonError = nothing ? 'Nothing above is changed yet.' : reason.trim() ? null : 'Say why, for their history.';

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setTouched(true);
    if (usernameError || emailError || reasonError) return;
    const yes = await dialogs.confirm({
      title: `Correct @${u.username}’s details?`,
      body: (
        <ul className="dialog-text">
          {changed.displayName !== undefined && <li>Name: {changed.displayName ? <bdi>{changed.displayName}</bdi> : 'taken away, so their username is shown'}</li>}
          {changed.username !== undefined && <li>Username: @{changed.username}. Nobody else can take the old one for a while.</li>}
          {changed.email !== undefined && (
            <li>
              Email: we send {changed.email} a link. The account moves when they choose a new password with it.
              {u.email ? ' Their old address is told now, and can stop it.' : ''}
            </li>
          )}
          <li>They are told what changed, not your reason.</li>
        </ul>
      ),
      confirmLabel: 'Correct them',
    });
    if (!yes) return;
    setBusy(true);
    try {
      await api(path, { method: 'PUT', body: { ...changed, reason: reason.trim() } });
      toast.success(changed.email === undefined ? 'Corrected. They have been told.' : `A link is on its way to ${changed.email}.`);
      setEmail(u.email ?? '');
      setReason('');
      setTouched(false);
      loaded.reload();
      onChanged();
    } catch (err) {
      toast.error(errorLine(err, 'people'));
    } finally {
      setBusy(false);
    }
  }

  async function takeBack(address: string): Promise<void> {
    const yes = await dialogs.confirm({ title: 'Take the link back?', body: `The link sent to ${address} stops working, and the account keeps its address.`, confirmLabel: 'Take it back' });
    if (!yes) return;
    try {
      await api(`${path}/email`, { method: 'DELETE' });
      toast.success('The link no longer works.');
    } catch (err) {
      toast.error(errorLine(err, 'people'));
    } finally {
      loaded.reload();
    }
  }

  if (!theirs) return null;
  const moving = loaded.data?.moving;
  return (
    <Section title="Name, username and email" description="Correct them when the person asks, or when something in them is wrong or not allowed.">
      {loaded.error != null && <ErrorState error={loaded.error} onRetry={loaded.reload} compact />}
      <form className="form" noValidate onSubmit={(e) => void submit(e)}>
        <FieldRow>
          <TextInput label="Name" value={name} onChange={(e) => setName(e.target.value)} hint="Empty shows their username." maxLength={60} dir="auto" />
          <TextInput
            label="Username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            error={touched ? usernameError : undefined}
            required
            maxLength={30}
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
          />
        </FieldRow>
        <TextInput
          label="Email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={touched ? emailError : undefined}
          hint="Another address has to confirm before the account moves there."
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
        />
        {moving && (
          <div className="section-text">
            <p>
              Waiting for <strong>{moving.email}</strong> to confirm: the link was sent <Time value={moving.at} /> and works until <Time value={moving.until} mode="absolute" />.
            </p>
            <Button onClick={() => void takeBack(moving.email)}>Take the link back</Button>
          </div>
        )}
        <TextInput label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} error={touched ? reasonError : undefined} required maxLength={500} />
        <FormActions>
          <Button type="submit" variant="primary" busy={busy}>
            Correct the details
          </Button>
        </FormActions>
      </form>
    </Section>
  );
}
