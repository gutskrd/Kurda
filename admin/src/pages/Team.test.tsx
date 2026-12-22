// @vitest-environment jsdom
/**
 * The Team page against a fake API: the list puts the owner first and warns about anyone without a second step; a
 * person's switches start where their roles and the owner's changes put them, and a batch is reviewed in words and
 * sent once with its reason and end; a recording permission is limited to ticked voices; the owner's own page has no
 * switches; and someone new joins with a role and a reason.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { PERMISSION_KEYS, staffAccess, type PermissionChange } from '@kurda/shared';
import { setToken } from '../api';
import { parseRoute } from '../navigation';
import { SessionProvider, type AdminSession } from '../session';
import { fakeApi, json, on, type Call, type Route } from '../test/fetch';
import { renderUi } from '../test/render';
import type { TeamMember, TeamPerson } from '../team';
import { Team } from './Team';

const OWNER_ID = '7a000000-0000-4000-8000-000000000001';
const MOD_ID = '7a000000-0000-4000-8000-000000000002';
const NEW_ID = '7a000000-0000-4000-8000-000000000003';
const SESSION: AdminSession = { roles: ['superadmin'], staffRoles: ['superadmin'], permissions: [...PERMISSION_KEYS], owner: true, needsEnrollment: false, needsVerification: false };

function member(over: Partial<TeamMember>): TeamMember {
  return {
    id: MOD_ID,
    username: 'rojin',
    displayName: 'Rojin',
    roles: ['moderator'],
    owner: false,
    changes: 0,
    permissions: staffAccess(over.roles ?? ['moderator'], []).permissions,
    voices: [],
    passkeys: 1,
    authenticator: true,
    lastSeenAt: new Date(Date.now() - 3_600_000).toISOString(),
    consoleAllowed: true,
    banned: false,
    ...over,
  };
}

function person(m: TeamMember, changes: PermissionChange[] = []): TeamPerson {
  const access = staffAccess(m.roles, changes);
  return {
    member: { ...m, changes: changes.length, permissions: access.permissions },
    changes: changes.map((c) => ({ ...c, voices: c.voices ? [...c.voices] : null, setAt: new Date().toISOString(), setBy: 'hamo', live: true })),
    access: { permissions: access.permissions, voices: access.voices },
    history: [],
  };
}

const OWNER = member({ id: OWNER_ID, username: 'hamo', displayName: 'Hamo', roles: ['superadmin'], owner: true, passkeys: 2 });
const MOD = member({});
const VOICES = { people: [{ id: 'xezo', name: 'Xezo' }, { id: 'hamo', name: 'Hamo' }], mine: [], ownVoicesOnly: false };

function show(hash: string, ...routes: Route[]): ReturnType<typeof fakeApi> {
  setToken('tok');
  location.hash = hash;
  const api = fakeApi(...routes);
  renderUi(
    <SessionProvider value={SESSION}>
      <Team route={parseRoute(hash)} />
    </SessionProvider>,
  );
  return api;
}

const puts = (calls: Call[]): Call[] => calls.filter((c) => c.method === 'PUT');

afterEach(() => {
  setToken(null);
  location.hash = '';
  vi.unstubAllGlobals();
});

describe('the team list', () => {
  it('lists the owner first, links each person and warns about a missing second step', async () => {
    show('#/team', on('GET', '/admin/team', json({ members: [OWNER, MOD, member({ id: NEW_ID, username: 'azad', displayName: null, passkeys: 0, authenticator: false })] })));
    const rojin = await screen.findByRole('link', { name: 'Rojin' });
    expect(rojin).toHaveAttribute('href', `#/team/${MOD_ID}`);
    expect(screen.getByText('Everything')).toBeInTheDocument();
    expect(screen.getByText('One person has no passkey or authenticator yet.', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('No second step yet')).toBeInTheDocument();
  });
});

describe('one person’s access', () => {
  it('reviews a batch in words and sends it once, with its reason and end', async () => {
    const user = userEvent.setup();
    const after = person(MOD, [
      { permission: 'moderation.act', effect: 'deny', voices: null, expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString() },
      { permission: 'analytics.view', effect: 'allow', voices: null, expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString() },
    ]);
    const { calls } = show(
      `#/team/${MOD_ID}`,
      on('GET', `/admin/team/${MOD_ID}`, json(person(MOD))),
      on('GET', '/admin/recording/people', json(VOICES)),
      on('PUT', `/admin/team/${MOD_ID}/permissions`, json({ gained: ['analytics.view'], lost: ['moderation.act'], person: after })),
    );
    const act = await screen.findByRole('checkbox', { name: /^Moderation/ });
    expect(act).toBeChecked();
    await user.click(act);
    await user.click(screen.getByRole('checkbox', { name: /See analytics/ }));

    const bar = screen.getByRole('region', { name: 'Unsaved changes' });
    expect(bar).toHaveTextContent('2 unsaved changes');
    await user.selectOptions(within(bar).getByLabelText('Lasts'), 'week');
    await user.click(within(bar).getByRole('button', { name: 'Review and save' }));

    const ask = await screen.findByRole('alertdialog', { name: 'Save 2 changes for Rojin?' });
    expect(ask).toHaveTextContent('See analytics: given');
    expect(ask).toHaveTextContent('taken away');
    await user.type(within(ask).getByLabelText('Why (kept in their history)'), 'Covers the queue for a week');
    await user.click(within(ask).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    const body = puts(calls)[0]!.body as { changes: Array<{ permission: string; effect: string; expiresAt: string }>; reason: string };
    expect(body.reason).toBe('Covers the queue for a week');
    expect(body.changes.map((c) => `${c.permission}:${c.effect}`).sort()).toEqual(['analytics.view:allow', 'moderation.act:deny']);
    const days = (Date.parse(body.changes[0]!.expiresAt) - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
    expect(await screen.findByText('Saved: Rojin gained 1 and lost 1.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Unsaved changes' })).not.toBeInTheDocument();
    expect(screen.getAllByText(/Taken away until/).length).toBeGreaterThan(0);
  });

  it('limits recording to the voices ticked', async () => {
    const user = userEvent.setup();
    const { calls } = show(
      `#/team/${MOD_ID}`,
      on('GET', `/admin/team/${MOD_ID}`, json(person(MOD))),
      on('GET', '/admin/recording/people', json(VOICES)),
      on('PUT', `/admin/team/${MOD_ID}/permissions`, json({ gained: ['audio.record'], lost: [], person: person(MOD) })),
    );
    await user.click(await screen.findByRole('checkbox', { name: /Record and send takes/ }));
    await user.click(screen.getByRole('button', { name: /Every voice/ }));
    const picker = await screen.findByRole('dialog', { name: 'Which voices: Record and send takes' });
    await user.click(within(picker).getByRole('radio', { name: /Only the voices ticked below/ }));
    await user.click(await within(picker).findByRole('checkbox', { name: 'Xezo' }));
    await user.click(within(picker).getByRole('button', { name: 'Use these' }));
    expect(screen.getByRole('button', { name: /Only Xezo/ })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Review and save' }));
    const ask = await screen.findByRole('dialog', { name: 'Save one change for Rojin?' });
    expect(ask).toHaveTextContent('Record and send takes: given (only Xezo)');
    await user.type(within(ask).getByLabelText('Why (kept in their history)'), 'Records Xezo’s lines');
    await user.click(within(ask).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]!.body).toEqual({ changes: [{ permission: 'audio.record', effect: 'allow', voices: ['xezo'], expiresAt: null }], reason: 'Records Xezo’s lines' });
  });

  it('shows the owner’s access as fixed, with no switches', async () => {
    show(`#/team/${OWNER_ID}`, on('GET', `/admin/team/${OWNER_ID}`, json(person(OWNER))));
    expect(await screen.findByText(/The owner holds every permission, always/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
  });

  it('changes roles with a reason', async () => {
    const user = userEvent.setup();
    const { calls } = show(
      `#/team/${MOD_ID}`,
      on('GET', `/admin/team/${MOD_ID}`, json(person(MOD))),
      on('GET', '/admin/recording/people', json(VOICES)),
      on('PUT', `/admin/team/${MOD_ID}/roles`, json({ roles: ['moderator', 'support'], person: person({ ...MOD, roles: ['moderator', 'support'] }) })),
    );
    const roles = await screen.findByRole('region', { name: 'Roles' });
    await user.click(within(roles).getByRole('checkbox', { name: /^Support/ }));
    await user.click(within(roles).getByRole('button', { name: 'Save roles' }));
    const ask = await screen.findByRole('dialog', { name: 'Change Rojin’s roles?' });
    expect(ask).toHaveTextContent('Gives: Support.');
    await user.type(within(ask).getByLabelText('Why (kept in their history)'), 'Helps with the inbox');
    await user.click(within(ask).getByRole('button', { name: 'Save roles' }));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]!.body).toEqual({ roles: ['moderator', 'support'], reason: 'Helps with the inbox' });
  });
});

describe('adding someone', () => {
  it('finds the account, gives a role with a reason and opens their page', async () => {
    const user = userEvent.setup();
    const { calls } = show(
      '#/team',
      on('GET', '/admin/team', json({ members: [OWNER] })),
      on('GET', /^\/admin\/users\?q=azad/, json({ users: [{ id: NEW_ID, username: 'azad', roles: [] }] })),
      on('PUT', `/admin/team/${NEW_ID}/roles`, json({ roles: ['support'], person: person(member({ id: NEW_ID, username: 'azad', roles: ['support'] })) })),
    );
    await user.click(await screen.findByRole('button', { name: 'Add someone' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add someone to the team' });
    await user.type(within(dialog).getByLabelText('Their Hevalo account'), 'azad');
    await user.click(await within(dialog).findByRole('button', { name: /@azad/ }));
    expect(within(dialog).getByRole('button', { name: 'Add to the team' })).toBeDisabled();
    await user.click(within(dialog).getByRole('checkbox', { name: /^Support/ }));
    await user.type(within(dialog).getByLabelText('Why (kept in their history)'), 'Answers the support inbox');
    await user.click(within(dialog).getByRole('button', { name: 'Add to the team' }));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]!.body).toEqual({ roles: ['support'], reason: 'Answers the support inbox' });
    await waitFor(() => expect(location.hash).toBe(`#/team/${NEW_ID}`));
  });
});
