// @vitest-environment jsdom
/**
 * My security: the passkeys, recovery codes and signed-in devices a person manages themselves, what each change asks
 * before it happens, and how a guarded change waits for a fresh check and then goes through.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { rolePreset } from '@kurda/shared';
import { screen, waitFor, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { setToken } from '../api';
import { AuthProvider } from '../auth';
import { parseRoute } from '../navigation';
import { SessionProvider, sessionFrom } from '../session';
import { StepUp } from '../shell/StepUp';
import { failure, fakeApi, json, on, type Call } from '../test/fetch';
import { renderUi } from '../test/render';
import { Security } from './Security';

afterEach(() => {
  setToken(null);
});

const desk = { id: 'pk1', name: 'Desk Mac', synced: true, createdAt: '2026-11-02T10:00:00Z', lastUsedAt: '2026-12-19T09:00:00Z' };
const phone = { id: 'pk2', name: 'iPhone', synced: false, createdAt: '2026-11-05T10:00:00Z', lastUsedAt: null };
const here = { id: 's1', deviceName: 'Console on Mac', startedAt: '2026-12-19T08:00:00Z', lastSeenAt: '2026-12-20T08:00:00Z', current: true };
const tablet = { id: 's2', deviceName: 'Hevalo on Android', startedAt: '2026-12-01T08:00:00Z', lastSeenAt: '2026-12-18T08:00:00Z', current: false };

const me = on('GET', '/me', json({ user: { id: 'u1', username: 'hamo', roles: ['admin'] } }));
const account = (over: Record<string, unknown> = {}) =>
  on('GET', '/admin/account/security', json({ passkeys: [desk, phone], codes: false, recoveryCodesLeft: 8, provedRecently: false, ...over }));
const sessions = (list: (typeof here & { keyBound?: boolean })[] = [here, tablet]) => on('GET', '/me/sessions', json({ sessions: list }));
const codes = Array.from({ length: 10 }, (_, i) => `AB${i}C-DEFG-HJKM-NPQ${i}`);

function page(ui: ReactNode = <Security />): void {
  setToken('tok');
  renderUi(
    <AuthProvider>
      <SessionProvider value={sessionFrom({ roles: [], staffRoles: ['admin'], permissions: rolePreset('admin'), verifyWith: 'passkey', recoveryCodesLeft: 8 })}>
        {ui}
        <StepUp />
      </SessionProvider>
    </AuthProvider>,
  );
}

const writes = (calls: Call[]): Call[] => calls.filter((c) => c.method !== 'GET');

describe('My security', () => {
  it('lists each passkey with where it lives and when it was last used', async () => {
    fakeApi(me, account(), sessions());
    page();
    expect(await screen.findByText('Desk Mac')).toBeInTheDocument();
    expect(screen.getByText('iPhone')).toBeInTheDocument();
    expect(screen.getByText(/Synced to your other devices/)).toBeInTheDocument();
    expect(screen.getByText(/On this device only/)).toBeInTheDocument();
    expect(screen.getByText(/Not used yet/)).toBeInTheDocument();
    expect(screen.getByText('8 of 10')).toBeInTheDocument();
  });

  it('renames a passkey in place', async () => {
    const user = userEvent.setup();
    const { calls } = fakeApi(me, account(), sessions(), on('PATCH', '/admin/passkeys/pk2', json({ ok: true })));
    page();
    await user.click(await screen.findByRole('button', { name: 'Actions for iPhone' }));
    await user.click(screen.getByRole('menuitem', { name: 'Rename' }));
    const box = screen.getByRole('textbox', { name: 'Name' });
    await user.clear(box);
    await user.type(box, 'Work phone');
    await user.click(screen.getByRole('button', { name: 'Save name' }));
    expect(await screen.findByText('Work phone')).toBeInTheDocument();
    expect(writes(calls)).toEqual([{ method: 'PATCH', path: '/admin/passkeys/pk2', body: { name: 'Work phone' } }]);
  });

  it('keeps the last passkey: Remove is off when only one is left', async () => {
    const user = userEvent.setup();
    fakeApi(me, account({ passkeys: [desk] }), sessions());
    page();
    await user.click(await screen.findByRole('button', { name: 'Actions for Desk Mac' }));
    expect(screen.getByRole('menuitem', { name: 'Remove' })).toBeDisabled();
    expect(screen.getByText(/Your last passkey can’t be removed/)).toBeInTheDocument();
  });

  it('asks before removing a passkey, then asks for a fresh check and removes it once proved', async () => {
    const user = userEvent.setup();
    let proved = false;
    const { calls } = fakeApi(
      me,
      account(),
      sessions(),
      on('DELETE', '/admin/passkeys/pk2', () => (proved ? json({ ok: true }) : failure(403, 'STEP_UP_REQUIRED', 'Confirm it’s you first.', { methods: ['code'] }))),
      on('POST', '/admin/step-up', () => {
        proved = true;
        return json({ ok: true });
      }),
    );
    page();
    await user.click(await screen.findByRole('button', { name: 'Actions for iPhone' }));
    await user.click(screen.getByRole('menuitem', { name: 'Remove' }));
    const confirm = screen.getByRole('alertdialog', { name: 'Remove “iPhone”?' });
    await user.click(within(confirm).getByRole('button', { name: 'Remove passkey' }));
    const check = await screen.findByRole('alertdialog', { name: 'Confirm it’s you' });
    await user.type(within(check).getByRole('textbox', { name: 'Six-digit code' }), '123456');
    await waitFor(() => expect(screen.queryByRole('alertdialog', { name: 'Confirm it’s you' })).not.toBeInTheDocument());
    expect(await screen.findByText('Passkey “iPhone” removed.')).toBeInTheDocument();
    expect(writes(calls).map((c) => `${c.method} ${c.path}`)).toEqual(['DELETE /admin/passkeys/pk2', 'POST /admin/step-up', 'DELETE /admin/passkeys/pk2']);
    expect(writes(calls)[1]!.body).toEqual({ code: '123456' });
  });

  it('drops the change quietly when the fresh check is cancelled', async () => {
    const user = userEvent.setup();
    const { calls } = fakeApi(
      me,
      account(),
      sessions(),
      on('POST', '/admin/recovery-codes', failure(403, 'STEP_UP_REQUIRED', 'Confirm it’s you first.', { methods: ['passkey'] })),
    );
    page();
    await screen.findByText('Desk Mac');
    await user.click(screen.getAllByRole('button', { name: 'Make new codes' })[0]!);
    await user.click(within(screen.getByRole('alertdialog', { name: 'Make new recovery codes?' })).getByRole('button', { name: 'Make new codes' }));
    const check = await screen.findByRole('alertdialog', { name: 'Confirm it’s you' });
    expect(within(check).getByRole('button', { name: 'Use passkey' })).toBeInTheDocument();
    await user.click(within(check).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(writes(calls).map((c) => c.path)).toEqual(['/admin/recovery-codes']);
    // A cancelled check is the person’s own choice: no error is shown for it.
    expect(screen.queryByText(/making new codes/i)).not.toBeInTheDocument();
  });

  it('shows a new set of codes once, and Done waits until they are saved', async () => {
    const user = userEvent.setup();
    fakeApi(me, account({ recoveryCodesLeft: 1 }), sessions(), on('POST', '/admin/recovery-codes', json({ codes })));
    page();
    expect(await screen.findByText('Only 1 recovery code left')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: 'Make new codes' })[0]!);
    await user.click(within(screen.getByRole('alertdialog', { name: 'Make new recovery codes?' })).getByRole('button', { name: 'Make new codes' }));
    const dialog = await screen.findByRole('dialog', { name: 'Your new recovery codes' });
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(10);
    expect(within(dialog).getByText(codes[0]!)).toBeInTheDocument();
    const done = within(dialog).getByRole('button', { name: 'Done' });
    expect(done).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox', { name: 'I’ve saved these codes somewhere safe' }));
    expect(done).toBeEnabled();
    await user.click(done);
    expect(screen.queryByRole('dialog', { name: 'Your new recovery codes' })).not.toBeInTheDocument();
  });

  it('says what to do next after a sign-in with a recovery code', async () => {
    fakeApi(me, account({ recoveryCodesLeft: 7 }), sessions());
    page(<Security route={parseRoute('#/security?after=recovery')} />);
    expect(await screen.findByText('You signed in with a recovery code')).toBeInTheDocument();
    expect(await screen.findByText(/7 recovery codes are left/)).toBeInTheDocument();
  });

  it('nudges an account still on authenticator codes towards a passkey', async () => {
    fakeApi(me, account({ passkeys: [], codes: true }), sessions());
    page();
    expect(await screen.findByText('Add a passkey')).toBeInTheDocument();
    expect(screen.getByText(/A passkey can’t be phished/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Authenticator app' })).toBeInTheDocument();
  });

  it('says which sessions are locked to their browser, and how to lock this one', async () => {
    fakeApi(me, account(), sessions([here, { ...tablet, keyBound: true }]));
    page();
    expect(await screen.findByText(/Locked to its browser/)).toBeInTheDocument();
    expect(screen.getByText(/Not locked to this browser: sign out and in again to lock it/)).toBeInTheDocument();
  });

  it('signs out another device, and signs out everywhere else after asking', async () => {
    const user = userEvent.setup();
    const { calls } = fakeApi(me, account(), sessions(), on('DELETE', '/me/sessions/s2', json({ revoked: true, current: false })), on('DELETE', '/me/sessions?except=current', json({ revoked: 1 })));
    page();
    const row = (await screen.findByText('Hevalo on Android')).closest('li')!;
    await user.click(within(row as HTMLElement).getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByText('Signed out of Hevalo on Android.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign out everywhere else' }));
    await user.click(within(screen.getByRole('alertdialog', { name: 'Sign out everywhere else?' })).getByRole('button', { name: 'Sign out others' }));
    await waitFor(() => expect(writes(calls).map((c) => `${c.method} ${c.path}`)).toEqual(['DELETE /me/sessions/s2', 'DELETE /me/sessions?except=current']));
    // This device’s own row never offers to sign itself out.
    const mine = screen.getByText('Console on Mac').closest('li')!;
    expect(within(mine as HTMLElement).queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    expect(within(mine as HTMLElement).getByText('This device')).toBeInTheDocument();
  });
});
