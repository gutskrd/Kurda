import { useState } from 'react';
import { USERNAME_CHANGE_ZER, type UsernameTicketView } from '@kurda/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { useSession } from '../session';
import { Button, ErrorState, FormActions, Loading, Section, TextInput, Time, errorLine, useDialogs, useLoad, useToast } from '../ui';

/**
 * Sends somebody one free username change (POST /admin/users/:id/username-ticket), with the reason their history keeps.
 * It is theirs until they use it, so while they hold one there is only when it was sent, by whom and why. Nobody but the
 * owner sends one to themselves.
 */
export function UsernameTicketPanel({ user: u }: { user: { id: string; username: string } }): React.JSX.Element | null {
  const { me } = useAuth();
  const { owner } = useSession();
  const path = `/admin/users/${encodeURIComponent(u.id)}/username-ticket`;
  const loaded = useLoad(() => api<UsernameTicketView>(path), [path]);
  const dialogs = useDialogs();
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const reasonError = reason.trim() ? null : 'Say why, for their history.';

  async function submit(e: React.FormEvent): Promise<void> {
    e.preventDefault();
    setTouched(true);
    if (reasonError) return;
    const yes = await dialogs.confirm({
      title: `Send @${u.username} a free username change?`,
      body: 'They get a notification and can use it whenever they like. They do not see your reason.',
      confirmLabel: 'Send it',
    });
    if (!yes) return;
    setBusy(true);
    try {
      await api(path, { method: 'POST', body: { reason: reason.trim() } });
      toast.success(`@${u.username} can change their username once for free.`);
      setReason('');
      setTouched(false);
    } catch (err) {
      toast.error(errorLine(err, 'people'));
    } finally {
      setBusy(false);
      loaded.reload();
    }
  }

  if (me?.id === u.id && !owner) return null;
  const view = loaded.data;
  return (
    <Section title="Free username change" description={`The first change is free. After that an adult pays ${USERNAME_CHANGE_ZER} Zêr, and anyone younger waits.`}>
      {!view ? (
        loaded.error ? (
          <ErrorState error={loaded.error} onRetry={loaded.reload} />
        ) : (
          <Loading />
        )
      ) : view.ticket ? (
        <p className="section-text">
          A free change is waiting for them: sent <Time value={view.ticket.at} />
          {view.ticket.by ? ` by @${view.ticket.by}` : ''}. Reason: {view.ticket.reason}
        </p>
      ) : (
        <form className="form" noValidate onSubmit={(e) => void submit(e)}>
          {view.nextFree && <p className="section-text">Their next change is free anyway. A ticket is kept for the one after it.</p>}
          <TextInput label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} error={touched ? reasonError : undefined} required maxLength={500} />
          <FormActions>
            <Button type="submit" variant="primary" busy={busy}>
              Send a free change
            </Button>
          </FormActions>
        </form>
      )}
    </Section>
  );
}
