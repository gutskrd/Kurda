import { useState } from 'react';
import { PERMISSION_GROUPS, PERMISSIONS } from '@kurda/shared';
import { api, ApiError, setToken } from '../api';
import { useAuth } from '../auth';
import { go } from '../nav';
import { NAV_GROUPS, ROLE_NAME, visibleNav, type Route } from '../navigation';
import { createPasskey, passkeyName, passkeysSupported, PasskeyProblem } from '../passkey';
import { copyRecoveryCodes, saveRecoveryCodes } from '../recoveryCodes';
import { useSession } from '../session';
import { ActionMenu, Badge, Banner, Button, Checkbox, Dialog, ErrorState, Icon, Loading, PageHeader, Section, Time, errorLine, useDialogs, useLoad, useToast } from '../ui';

/** The most passkeys one account may hold (api/src/admin/passkeys.ts). */
const MAX_PASSKEYS = 10;

interface Passkey {
  id: string;
  name: string;
  synced: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

interface AccountSecurity {
  passkeys: Passkey[];
  /** An authenticator app gives this account codes; false once it has a passkey. */
  codes: boolean;
  recoveryCodesLeft: number;
}

interface SignedIn {
  id: string;
  deviceName: string | null;
  startedAt: string;
  lastSeenAt: string;
  current: boolean;
  /** Works only in the browser it was opened in (sessionKey.ts). */
  keyBound?: boolean;
}

/** What locks a session, said only where it is news: a locked one, and this console's when it is not. */
function lockNote(device: SignedIn): string | null {
  if (device.keyBound) return device.current ? 'Locked to this browser' : 'Locked to its browser';
  return device.current ? 'Not locked to this browser: sign out and in again to lock it' : null;
}

/**
 * My security: how this person signs in to the console (passkeys, or an authenticator where they have none yet), their
 * recovery codes, where they are signed in, and the roles that decide what the console opens for them. A change to a
 * sign-in method asks for a fresh check first (shell/StepUp.tsx).
 */
export function Security({ route }: { route?: Route }): React.JSX.Element {
  const { me } = useAuth();
  const session = useSession();
  const toast = useToast();
  const dialogs = useDialogs();
  const account = useLoad(() => api<AccountSecurity>('/admin/account/security'), []);
  const devices = useLoad(() => api<{ sessions: SignedIn[] }>('/me/sessions'), []);
  const [adding, setAdding] = useState(false);
  const [newCodes, setNewCodes] = useState<string[] | null>(null);
  const [making, setMaking] = useState(false);
  const afterRecovery = route?.query.get('after') === 'recovery';
  const canPasskey = passkeysSupported();
  const roles = session.staffRoles.length ? session.staffRoles : session.roles;
  const pages = visibleNav(session);
  const data = account.data;

  async function addPasskey(): Promise<void> {
    if (adding) return;
    setAdding(true);
    try {
      const options = await api<Record<string, unknown>>('/admin/passkeys/new/options', { method: 'POST' });
      const answer = await createPasskey(options);
      const res = await api<{ passkey: Passkey; recoveryCodes?: string[] }>('/admin/passkeys/new', { method: 'POST', body: { answer, name: passkeyName() } });
      toast.success(`Passkey “${res.passkey.name}” added.`);
      if (res.recoveryCodes?.length) setNewCodes(res.recoveryCodes);
      await account.reload();
    } catch (err) {
      if (err instanceof PasskeyProblem && err.reason === 'cancelled') toast.info(err.message);
      else if (err instanceof PasskeyProblem) toast.error(err.message);
      else if (err instanceof ApiError && err.code === 'PASSKEY_LIMIT') toast.error(`You have ${MAX_PASSKEYS} passkeys. Remove one before adding another.`);
      else if (!(err instanceof ApiError && err.code === 'STEP_UP_REQUIRED')) toast.error(errorLine(err, 'adding the passkey'));
    } finally {
      setAdding(false);
    }
  }

  async function rename(key: Passkey): Promise<void> {
    const name = await dialogs.prompt({
      title: 'Rename passkey',
      label: 'Name',
      initial: key.name,
      maxLength: 60,
      confirmLabel: 'Save name',
      validate: (v) => (v.trim() ? null : 'Give the passkey a name, like the device it is on.'),
    });
    if (name === null || name.trim() === key.name) return;
    try {
      await api(`/admin/passkeys/${encodeURIComponent(key.id)}`, { method: 'PATCH', body: { name: name.trim() } });
      account.setData((prev) => ({ ...prev!, passkeys: prev!.passkeys.map((p) => (p.id === key.id ? { ...p, name: name.trim() } : p)) }));
    } catch (err) {
      toast.error(errorLine(err, 'renaming the passkey'));
    }
  }

  async function remove(key: Passkey): Promise<void> {
    const yes = await dialogs.confirm({
      title: `Remove “${key.name}”?`,
      body: 'You won’t be able to sign in with it any more. Your other passkeys keep working, and any other console you are signed in to must confirm it’s you again.',
      confirmLabel: 'Remove passkey',
      tone: 'danger',
    });
    if (!yes) return;
    try {
      await api(`/admin/passkeys/${encodeURIComponent(key.id)}`, { method: 'DELETE' });
      toast.success(`Passkey “${key.name}” removed.`);
      await account.reload();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PASSKEY_LAST') toast.error('Add another passkey before removing your last one.');
      else if (!(err instanceof ApiError && err.code === 'STEP_UP_REQUIRED')) toast.error(errorLine(err, 'removing the passkey'));
    }
  }

  async function makeCodes(): Promise<void> {
    const yes = await dialogs.confirm({
      title: 'Make new recovery codes?',
      body: 'You get ten new codes, and every code you saved before stops working.',
      confirmLabel: 'Make new codes',
    });
    if (!yes || making) return;
    setMaking(true);
    try {
      const res = await api<{ codes: string[] }>('/admin/recovery-codes', { method: 'POST' });
      setNewCodes(res.codes);
      await account.reload();
    } catch (err) {
      if (!(err instanceof ApiError && err.code === 'STEP_UP_REQUIRED')) toast.error(errorLine(err, 'making new codes'));
    } finally {
      setMaking(false);
    }
  }

  async function signOutDevice(device: SignedIn): Promise<void> {
    try {
      const res = await api<{ current: boolean }>(`/me/sessions/${encodeURIComponent(device.id)}`, { method: 'DELETE' });
      if (res.current) {
        setToken(null);
        location.reload();
        return;
      }
      toast.success(`Signed out of ${device.deviceName ?? 'that device'}.`);
      await devices.reload();
    } catch (err) {
      toast.error(errorLine(err, 'signing that device out'));
    }
  }

  async function signOutOthers(): Promise<void> {
    const yes = await dialogs.confirm({
      title: 'Sign out everywhere else?',
      body: 'Every other phone, computer and app signed in to your account is signed out now. This device stays signed in.',
      confirmLabel: 'Sign out others',
      tone: 'danger',
    });
    if (!yes) return;
    try {
      await api('/me/sessions?except=current', { method: 'DELETE' });
      toast.success('Signed out everywhere else.');
      await devices.reload();
    } catch (err) {
      toast.error(errorLine(err, 'signing the other devices out'));
    }
  }

  const others = (devices.data?.sessions ?? []).filter((s) => !s.current);
  const left = data?.recoveryCodesLeft ?? session.recoveryCodesLeft ?? 0;

  return (
    <div>
      <PageHeader title="My security" subtitle={me ? `Signed in as @${me.username}.` : undefined} />

      {afterRecovery && (
        <Banner
          tone="warn"
          title="You signed in with a recovery code"
          actions={
            <Button variant="ghost" onClick={() => go('security')}>
              Dismiss
            </Button>
          }
        >
          If a passkey or phone is lost, remove it below and add a new passkey now. {left === 1 ? 'One recovery code is' : `${left} recovery codes are`} left.
        </Banner>
      )}
      {data && data.codes && (
        <Banner
          tone="info"
          title="Add a passkey"
          actions={
            canPasskey ? (
              <Button variant="primary" icon="fingerprint" busy={adding} onClick={() => void addPasskey()}>
                Add a passkey
              </Button>
            ) : undefined
          }
        >
          A passkey can’t be phished: it works only on the real console. Once you add one, authenticator codes are turned off for your account.
        </Banner>
      )}
      {data && !afterRecovery && data.recoveryCodesLeft <= 2 && (
        <Banner
          tone="warn"
          title={data.recoveryCodesLeft === 0 ? 'You have no recovery codes' : `Only ${data.recoveryCodesLeft} recovery ${data.recoveryCodesLeft === 1 ? 'code' : 'codes'} left`}
          actions={
            <Button busy={making} onClick={() => void makeCodes()}>
              Make new codes
            </Button>
          }
        >
          Without them, losing your passkey or phone locks you out of the console until someone who runs Hevalo resets it.
        </Banner>
      )}

      <Section
        title="Passkeys"
        description="Your phone, computer or security key confirms it’s you with your face, fingerprint or screen lock."
        actions={
          data && data.passkeys.length > 0 && canPasskey ? (
            <Button icon="plus" busy={adding} disabled={data.passkeys.length >= MAX_PASSKEYS} onClick={() => void addPasskey()}>
              Add a passkey
            </Button>
          ) : undefined
        }
      >
        {account.error ? (
          <ErrorState error={account.error} onRetry={() => void account.reload()} what="your sign-in methods" compact />
        ) : !data ? (
          <Loading rows={2} />
        ) : data.passkeys.length === 0 ? (
          <p className="section-text">
            {canPasskey
              ? 'You have no passkeys yet. Add one on each device you use for the console, such as your phone and your computer.'
              : 'This browser can’t make passkeys. Open the console in an up-to-date browser on your phone or computer to add one.'}
          </p>
        ) : (
          <ul className="ms-list">
            {data.passkeys.map((key) => (
              <li key={key.id} className="ms-row">
                <span className="ms-icon" aria-hidden="true">
                  <Icon name="key" />
                </span>
                <span className="ms-main">
                  <span className="ms-name">{key.name}</span>
                  <span className="ms-meta">
                    {key.synced ? 'Synced to your other devices' : 'On this device only'} · Added <Time value={key.createdAt} mode="date" /> ·{' '}
                    {key.lastUsedAt ? (
                      <>
                        Last used <Time value={key.lastUsedAt} />
                      </>
                    ) : (
                      'Not used yet'
                    )}
                  </span>
                </span>
                <ActionMenu
                  label={`Actions for ${key.name}`}
                  items={[
                    { label: 'Rename', onSelect: () => void rename(key) },
                    { label: 'Remove', tone: 'danger', disabled: data.passkeys.length === 1, onSelect: () => void remove(key) },
                  ]}
                />
              </li>
            ))}
          </ul>
        )}
        {data && data.passkeys.length === 1 && (
          <p className="note">Add a second passkey on another device, so losing one never locks you out. Your last passkey can’t be removed.</p>
        )}
      </Section>

      {data?.codes && (
        <Section title="Authenticator app">
          <p className="section-text">
            <Badge tone="ok">On</Badge> Codes from your authenticator app confirm it’s you when you sign in. Adding a passkey turns codes off.
          </p>
        </Section>
      )}

      <Section
        title="Recovery codes"
        description="Each code lets you in once if you lose your passkey or phone."
        actions={
          data ? (
            <Button busy={making} onClick={() => void makeCodes()}>
              Make new codes
            </Button>
          ) : undefined
        }
      >
        {data ? (
          <p className="section-text">
            <strong>{data.recoveryCodesLeft} of 10</strong> left. Keep them somewhere private, like a password manager. Making a new set ends the old one.
          </p>
        ) : account.error ? null : (
          <Loading rows={1} />
        )}
      </Section>

      <Section
        title="Where you’re signed in"
        description="The console and the Hevalo app. A console session ends after 12 hours, asks for you again after 30 minutes without use, and works only in the browser it was opened in."
        actions={
          others.length > 0 ? (
            <Button variant="danger" onClick={() => void signOutOthers()}>
              Sign out everywhere else
            </Button>
          ) : undefined
        }
      >
        {devices.error ? (
          <ErrorState error={devices.error} onRetry={() => void devices.reload()} what="where you’re signed in" compact />
        ) : !devices.data ? (
          <Loading rows={2} />
        ) : (
          <ul className="ms-list">
            {devices.data.sessions.map((device) => (
              <li key={device.id} className="ms-row">
                <span className="ms-icon" aria-hidden="true">
                  <Icon name="monitor" />
                </span>
                <span className="ms-main">
                  <span className="ms-name">
                    {device.deviceName ?? 'Unknown device'} {device.current && <Badge tone="ok">This device</Badge>}
                  </span>
                  <span className="ms-meta">
                    Signed in <Time value={device.startedAt} mode="date" /> · Active <Time value={device.lastSeenAt} />
                    {lockNote(device) && <> · {lockNote(device)}</>}
                  </span>
                </span>
                {!device.current && (
                  <Button variant="ghost" onClick={() => void signOutDevice(device)}>
                    Sign out
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Your roles">
        <div className="badges">
          {roles.length ? roles.map((r) => <Badge key={r}>{ROLE_NAME[r] ?? r}</Badge>) : <span className="subtle">None</span>}
        </div>
        {session.owner ? (
          <p className="section-text">You are the owner: you hold every permission and decide what the rest of the team may do.</p>
        ) : (
          session.permissions.length > 0 && (
            <>
              <h3 className="drawer-sub">What you may do</h3>
              <ul className="plain-list">
                {PERMISSION_GROUPS.map((g) => {
                  const here = PERMISSIONS.filter((p) => p.group === g.key && session.permissions.includes(p.key));
                  return here.length ? (
                    <li key={g.key}>
                      <strong>{g.label}:</strong> {here.map((p) => p.label).join(', ')}
                    </li>
                  ) : null;
                })}
              </ul>
            </>
          )
        )}
        <h3 className="drawer-sub">The pages you can open</h3>
        <ul className="plain-list">
          {NAV_GROUPS.map((g) => {
            const here = pages.filter((p) => p.group === g.key);
            return here.length ? (
              <li key={g.key}>
                <strong>{g.label}:</strong> {here.map((p) => p.label).join(', ')}
              </li>
            ) : null;
          })}
        </ul>
        {!session.owner && <p className="note">The owner decides what each member of the team may do; ask them if you need more.</p>}
      </Section>

      {newCodes && <NewCodes codes={newCodes} onDone={() => setNewCodes(null)} />}
    </div>
  );
}

/** A new set of recovery codes, shown this once: copy or save them, then close. */
function NewCodes({ codes, onDone }: { codes: string[]; onDone: () => void }): React.JSX.Element {
  const toast = useToast();
  const [kept, setKept] = useState(false);
  return (
    <Dialog
      open
      dismissable={false}
      title="Your new recovery codes"
      onClose={() => {
        if (kept) onDone();
      }}
      footer={
        <Button variant="primary" disabled={!kept} onClick={onDone}>
          Done
        </Button>
      }
    >
      <p className="dialog-text">Each code lets you in once. Save them now: they won’t be shown again, and your old codes no longer work.</p>
      <ol className="ms-codes" aria-label="Recovery codes">
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ol>
      <div className="row">
        <Button icon="copy" onClick={() => void copyRecoveryCodes(codes).then((ok) => (ok ? toast.success('Copied all ten codes.') : toast.error('This browser would not copy them. Download them instead.')))}>
          Copy
        </Button>
        <Button icon="download" onClick={() => saveRecoveryCodes(codes)}>
          Download
        </Button>
      </div>
      <Checkbox label="I’ve saved these codes somewhere safe" checked={kept} onChange={setKept} />
    </Dialog>
  );
}
