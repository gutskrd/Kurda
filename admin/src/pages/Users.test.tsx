// @vitest-environment jsdom
/**
 * People, against a fake API: the list with its search and filters in the
 * address, and a person's page tab by tab — what each shows, and exactly
 * what each action sends.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PERMISSION_KEYS, rolePreset } from '@kurda/shared';
import { screen, waitFor, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { setToken } from '../api';
import { AuthProvider } from '../auth';
import { SessionProvider, type AdminSession } from '../session';
import { failure, fakeApi, json, on, type Call, type Route } from '../test/fetch';
import { ME_ID, SUBJECT_ID, sanction } from '../test/moderation';
import { renderUi } from '../test/render';
import type { UserDetail } from './UserPage';
import { USERS_Q_MAX, Users, usersPath } from './Users';

const HOUR = 3_600_000;
const ago = (h: number): string => new Date(Date.now() - h * HOUR).toISOString();
const ahead = (h: number): string => new Date(Date.now() + h * HOUR).toISOString();

const MODERATOR: AdminSession = { roles: ['moderator'], staffRoles: ['moderator'], permissions: rolePreset('moderator'), needsEnrollment: false, needsVerification: false };
const OWNER: AdminSession = { ...MODERATOR, roles: ['superadmin'], staffRoles: ['superadmin'], permissions: [...PERMISSION_KEYS], owner: true };
const SUPPORT: AdminSession = { roles: ['support'], staffRoles: ['support'], permissions: rolePreset('support'), needsEnrollment: false, needsVerification: false };

const me: Route = on('GET', '/me', json({ user: { id: ME_ID, username: 'rojda', roles: ['moderator'] } }));

function person(over: Partial<UserDetail> = {}): UserDetail {
  return {
    id: SUBJECT_ID,
    username: 'baran',
    email: 'baran@example.org',
    displayName: 'Baran',
    roles: ['user'],
    createdAt: ago(24 * 90),
    age: 'adult',
    ban: 'active',
    bannedUntil: null,
    mutedUntil: null,
    balances: { zer: 1200 },
    ledger: [
      { currency: 'zer', amount: -300, reason: 'shop_purchase', createdAt: ago(30) },
      { currency: 'zer', amount: 500, reason: 'admin_adjustment', createdAt: ago(48) },
    ],
    sessions: [{ deviceName: 'Pixel 8', createdAt: ago(2), expiresAt: ahead(24 * 30) }],
    actions: [{ action: 'mute', reason: 'insults in the beginners group', meta: null, adminId: 'a-1', adminUsername: 'rojda', createdAt: ago(24 * 40) }],
    reportsAgainst: [{ id: 'r-1', targetType: 'group_message', category: 'harassment', status: 'actioned', caseId: 'case-1', createdAt: ago(24 * 41) }],
    reportsFiled: [
      { id: 'r-2', targetType: 'user', category: 'spam', status: 'actioned', caseId: 'case-2', createdAt: ago(24 * 10) },
      { id: 'r-3', targetType: 'dm_message', category: 'hate', status: 'no_violation', caseId: 'case-3', createdAt: ago(24 * 5) },
    ],
    sanctions: [
      sanction({ id: 's-now', kind: 'post_mute', active: true, startsAt: ago(2), endsAt: ahead(70), caseId: 'case-1', createdAt: ago(2) }),
      sanction({ id: 's-old', caseId: null }),
    ],
    appeals: [{ id: 'ap-1', sanctionId: 's-now', caseId: null, text: 'It was a joke.', status: 'open', decisionNote: null, createdAt: ago(1), decidedAt: null }],
    cases: [{ id: 'case-1', status: 'actioned', priority: 2, category: 'harassment', summary: 'Group message reported', createdAt: ago(24 * 41) }],
    linkedAccounts: [
      { id: 'u-alt', username: 'baran2', via: 'device', days: 2, lastSeenTogether: ago(24 * 3), banned: true },
      { id: 'u-flat', username: 'rojda7', via: 'network', days: 3, lastSeenTogether: ago(30), banned: false },
      { id: 'u-once', username: 'dilan4', via: 'network', days: 1, lastSeenTogether: ago(24 * 20), banned: false },
    ],
    chatOffenses: null,
    mutedPermanently: false,
    ...over,
  };
}

const detailRoute = (u: UserDetail): Route => on('GET', `/admin/users/${u.id}`, json(u));
const posts = (calls: Call[], path: string): Call[] => calls.filter((c) => c.method === 'POST' && c.path === path);

function show(hash: string, session: AdminSession, ...routes: Route[]): ReturnType<typeof fakeApi> {
  setToken('tok');
  location.hash = hash;
  const api = fakeApi(me, ...routes);
  renderUi(
    <AuthProvider>
      <SessionProvider value={session}>
        <Users />
      </SessionProvider>
    </AuthProvider>,
  );
  return api;
}

afterEach(() => {
  setToken(null);
  location.hash = '';
  vi.unstubAllGlobals();
});

describe('the list', () => {
  const rows = {
    users: [
      { id: 'u-1', username: 'rojin', email: 'rojin@example.org', ban: 'temp_banned', muted: false, roles: ['user'], createdAt: ago(3) },
      { id: 'u-2', username: 'dilan', email: 'dilan@example.org', ban: 'active', muted: true, roles: ['user', 'moderator'], createdAt: ago(30) },
      { id: 'u-3', username: 'azad', email: 'azad@example.org', ban: 'active', muted: false, limited: true, roles: ['user'], createdAt: ago(40) },
    ],
    total: 60,
  };

  it('loads itself, with the total, and each person’s standing and roles', async () => {
    const { calls } = show('#/users', MODERATOR, on('GET', /^\/admin\/users\?/, json(rows)));
    expect(await screen.findByText('@rojin')).toBeInTheDocument();
    expect(screen.getByText('60 accounts, newest first.')).toBeInTheDocument();
    const [, first, second, third] = screen.getAllByRole('row');
    expect(within(first!).getByText('Suspended')).toBeInTheDocument();
    expect(within(second!).getByText('Muted')).toBeInTheDocument();
    expect(within(second!).getByText('Moderator')).toBeInTheDocument();
    // A posting mute is not "Active".
    expect(within(third!).getByText('Limited')).toBeInTheDocument();
    expect(within(third!).queryByText('Active')).not.toBeInTheDocument();
    expect(within(first!).getByRole('link', { name: 'Open @rojin' })).toHaveAttribute('href', '#/users/u-1');
    expect(calls.some((c) => c.path === usersPath('', '', 0))).toBe(true);
  });

  it('keeps the search, the filter and the page in the address', async () => {
    const user = userEvent.setup();
    const { calls } = show('#/users', MODERATOR, on('GET', /^\/admin\/users\?/, json(rows)));
    await screen.findByText('@rojin');
    await user.selectOptions(screen.getByLabelText('Show'), 'restricted');
    await waitFor(() => expect(location.hash).toBe('#/users?filter=restricted'));
    await waitFor(() => expect(calls.some((c) => c.path === '/admin/users?limit=25&offset=0&filter=restricted')).toBe(true));
    await user.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() => expect(location.hash).toBe('#/users?filter=restricted&page=2'));
    await waitFor(() => expect(calls.some((c) => c.path === '/admin/users?limit=25&offset=25&filter=restricted')).toBe(true));
    await user.type(screen.getByLabelText('Search people'), 'roj');
    await waitFor(() => expect(location.hash).toBe('#/users?q=roj&filter=restricted'));
    await waitFor(() => expect(calls.some((c) => c.path === '/admin/users?limit=25&offset=0&q=roj&filter=restricted')).toBe(true));
  });

  it('cuts a pasted search to what the API takes, in the box and in the request', async () => {
    const long = 'x'.repeat(USERS_Q_MAX + 50);
    show(`#/users?q=${long}`, MODERATOR, on('GET', /^\/admin\/users\?/, json(rows)));
    expect(await screen.findByText('@rojin')).toBeInTheDocument();
    expect(screen.getByLabelText('Search people')).toHaveAttribute('maxLength', String(USERS_Q_MAX));
    expect(new URLSearchParams(usersPath(long, '', 0).split('?')[1]).get('q')).toHaveLength(USERS_Q_MAX);
  });

  it('says when nobody matches', async () => {
    show('#/users?q=zzz', MODERATOR, on('GET', /^\/admin\/users\?/, json({ users: [], total: 0 })));
    expect(await screen.findByText(/Nobody matches/)).toBeInTheDocument();
  });

  it('says a failed load failed, not that there is nobody', async () => {
    show('#/users', MODERATOR, on('GET', /^\/admin\/users\?/, failure(500, 'INTERNAL', 'boom')));
    expect(await screen.findByText('The server had a problem')).toBeInTheDocument();
    expect(screen.queryByText('No accounts yet.')).not.toBeInTheDocument();
  });
});

describe('a person', () => {
  const at = `#/users/${SUBJECT_ID}`;

  it('opens on the profile, with their age, standing and who may be the same person', async () => {
    const matches = {
      items: [
        {
          other: { id: 'u-alt', username: 'baran2', createdAt: ago(24 * 3), unavailable: true, held: false },
          relation: 'may_be_return_of',
          entryId: 'pr-1',
          status: 'open',
          strength: 'strong',
          signals: [{ kind: 'device', strength: 'strong', at: ago(24 * 3), event: 'signup' }],
          lastSeenAt: ago(24 * 3),
        },
        {
          other: { id: 'u-flat', username: 'rojda7', createdAt: ago(24 * 200), unavailable: false, held: false },
          relation: 'shares_evidence',
          entryId: null,
          status: null,
          strength: 'medium',
          signals: [{ kind: 'network_repeated', strength: 'medium', at: ago(30), event: 'sweep', days: 3 }],
          lastSeenAt: ago(30),
        },
      ],
      total: 2,
      nextOffset: null,
    };
    show(at, MODERATOR, detailRoute(person()), on('GET', `/admin/users/${SUBJECT_ID}/possible-matches?offset=0&limit=20`, json(matches)));
    expect(await screen.findByRole('heading', { name: '@baran' })).toBeInTheDocument();
    expect(screen.getByText('baran@example.org')).toBeInTheDocument();
    expect(screen.getByText('18 or over')).toBeInTheDocument();
    const panel = await screen.findByRole('list', { name: 'Accounts that may be the same person as @baran' });
    expect(within(panel).getByRole('link', { name: '@baran2' })).toBeInTheDocument();
    expect(within(panel).getByText('The same phone or tablet', { exact: false })).toBeInTheDocument();
    expect(within(panel).getByText('Banned or suspended')).toBeInTheDocument();
    // a network says on how many days, and is never more than medium on its own
    expect(within(panel).getByText(/Their home network, on separate days · 3 days/)).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'Decide on Possible returns' })).toHaveAttribute('href', '#/possible-returns');
    expect(screen.getByText('1–2 of 2')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Profile' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: /Standing/ })).toHaveAttribute('href', `${at}/standing`);
    expect(screen.getByRole('link', { name: 'Users' })).toHaveAttribute('href', '#/users');
    // A posting mute in force: the header does not call the account "Active".
    expect(screen.getByText('Limited')).toBeInTheDocument();
    expect(screen.queryByText('Active')).not.toBeInTheDocument();
  });

  it('calls an account with nothing in force "Active"', async () => {
    show(at, MODERATOR, detailRoute(person({ sanctions: [] })));
    expect(await screen.findByText('Active')).toBeInTheDocument();
    expect(screen.queryByText('Limited')).not.toBeInTheDocument();
  });

  it('marks a minor where nobody can miss it', async () => {
    show(at, MODERATOR, detailRoute(person({ age: 'minor' })));
    expect(await screen.findByText('Under 18')).toBeInTheDocument();
    expect(screen.getAllByText('Minor').length).toBeGreaterThan(0);
  });

  it('shows their standing: what is in force, before, their appeals and the cases about them', async () => {
    show(`${at}/standing`, MODERATOR, detailRoute(person()));
    expect(await screen.findByText(/Posting mute until/)).toBeInTheDocument();
    const now = screen.getByRole('region', { name: 'In force now' });
    expect(within(now).getByText('Posting mute')).toBeInTheDocument();
    expect(within(now).getByRole('link', { name: 'Open the case' })).toHaveAttribute('href', '#/moderation/case-1');
    expect(within(screen.getByRole('region', { name: 'Before' })).getByText('Chat mute')).toBeInTheDocument();
    expect(screen.getByText('It was a joke.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Answer it in Appeals' })).toHaveAttribute('href', '#/appeals');
  });

  it('gives a sanction with the rule, the length and the words they read', async () => {
    const user = userEvent.setup();
    const { calls } = show(`${at}/standing`, MODERATOR, detailRoute(person()), on('POST', `/admin/users/${SUBJECT_ID}/sanctions`, json({ sanctions: [], pendingApproval: false }, 201)));
    await user.click(await screen.findByRole('button', { name: 'Sanction…' }));
    const drawer = await screen.findByRole('dialog', { name: 'Sanction @baran' });
    await user.selectOptions(within(drawer).getByLabelText('Action'), 'chat_mute');
    await user.click(within(drawer).getByRole('radio', { name: '3 d' }));
    await user.selectOptions(within(drawer).getByLabelText(/^Rule broken/), 'harassment');
    // The rule's standard words, until someone types their own.
    expect(within(drawer).getByLabelText(/What @baran is told/)).toHaveValue('Your messages broke Hevalo’s rule on bullying and harassment.');
    expect(within(drawer).getByLabelText(/^Rule broken/).querySelector('option[value="self_harm"]')).toBeNull();
    await user.type(within(drawer).getByLabelText('Note for moderators'), 'Third time this week.');
    await user.click(within(drawer).getByRole('button', { name: 'Give the chat mute' }));
    await waitFor(() => expect(posts(calls, `/admin/users/${SUBJECT_ID}/sanctions`)).toHaveLength(1));
    expect(posts(calls, `/admin/users/${SUBJECT_ID}/sanctions`)[0]!.body).toEqual({
      kind: 'chat_mute',
      policy: 'harassment',
      statement: 'Your messages broke Hevalo’s rule on bullying and harassment.',
      durationHours: 72,
      internalNote: 'Third time this week.',
    });
    expect(await screen.findByText('Chat mute given. @baran has been told why.')).toBeInTheDocument();
  });

  it('says what is missing before sending', async () => {
    const user = userEvent.setup();
    const { calls } = show(`${at}/standing`, MODERATOR, detailRoute(person()));
    await user.click(await screen.findByRole('button', { name: 'Sanction…' }));
    const drawer = await screen.findByRole('dialog');
    await user.click(within(drawer).getByRole('button', { name: 'Give the warning' }));
    expect(within(drawer).getByText('Choose the rule that was broken.')).toBeInTheDocument();
    expect(calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('bans for life only after the username is typed, and says when a second moderator must approve', async () => {
    const user = userEvent.setup();
    const { calls } = show(`${at}/standing`, MODERATOR, detailRoute(person()), on('POST', `/admin/users/${SUBJECT_ID}/sanctions`, json({ sanctions: [], pendingApproval: true }, 201)));
    await user.click(await screen.findByRole('button', { name: 'Sanction…' }));
    const drawer = await screen.findByRole('dialog');
    await user.selectOptions(within(drawer).getByLabelText('Action'), 'suspension');
    await user.click(within(drawer).getByRole('radio', { name: 'Permanent' }));
    expect(within(drawer).getByLabelText('Action')).toHaveValue('permanent_ban');
    await user.selectOptions(within(drawer).getByLabelText(/^Rule broken/), 'hate');
    await user.click(within(drawer).getByRole('button', { name: 'Ban for good…' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Ban @baran for good?' });
    const go = within(ask).getByRole('button', { name: 'Ban for good' });
    expect(go).toBeDisabled();
    await user.type(within(ask).getByLabelText('Type baran to confirm'), 'baran');
    await user.click(go);
    await waitFor(() => expect(posts(calls, `/admin/users/${SUBJECT_ID}/sanctions`)).toHaveLength(1));
    const body = posts(calls, `/admin/users/${SUBJECT_ID}/sanctions`)[0]!.body as Record<string, unknown>;
    expect(body).toMatchObject({ kind: 'permanent_ban', policy: 'hate', confirmUsername: 'baran' });
    expect(body).not.toHaveProperty('durationHours');
    expect(await screen.findByText(/The ban waits for a second moderator/)).toBeInTheDocument();
  });

  it('asks what happens to their content, lists what each choice covers, and sums up before suspending', async () => {
    const user = userEvent.setup();
    const content = { posts: 23, pictures: 4, comments: 2, groupMessages: 0, directMessages: 5, lettersInFlight: 0, profile: true, groupPhotos: 0 };
    const { calls } = show(
      `${at}/standing`,
      MODERATOR,
      detailRoute(person()),
      on('GET', `/admin/users/${SUBJECT_ID}/content-summary`, json({ summary: content })),
      on('POST', `/admin/users/${SUBJECT_ID}/sanctions`, json({ sanctions: [], pendingApproval: false, takedown: null }, 201)),
    );
    await user.click(await screen.findByRole('button', { name: 'Sanction…' }));
    const drawer = await screen.findByRole('dialog', { name: 'Sanction @baran' });
    await user.selectOptions(within(drawer).getByLabelText('Action'), 'suspension');
    await user.selectOptions(within(drawer).getByLabelText(/^Rule broken/), 'harassment');
    const choice = within(drawer).getByRole('group', { name: 'What happens to what @baran shared' });
    expect(await within(choice).findByText(/Up now: 23 posts, 4 pictures, 2 comments, 5 private messages and their profile/)).toBeInTheDocument();
    expect(within(choice).getByText('Letters still on their way')).toBeInTheDocument();
    // the messages tick rides on Hide and Remove
    expect(within(choice).getByRole('checkbox', { name: /Also their private messages/ })).toBeDisabled();
    await user.click(within(choice).getByRole('radio', { name: /^Hide/ }));
    await user.click(within(choice).getByRole('checkbox', { name: /Also their private messages/ }));
    expect(within(drawer).getByText(/Their 23 posts, 4 pictures, 2 comments, 5 private messages and profile will be hidden from everyone until the suspension ends\./)).toBeInTheDocument();
    await user.click(within(drawer).getByRole('button', { name: 'Give the suspension' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Suspend @baran?' });
    expect(within(ask).getByText('They will get an email with the reason and how to appeal.')).toBeInTheDocument();
    await user.click(within(ask).getByRole('button', { name: 'Suspend' }));
    await waitFor(() => expect(posts(calls, `/admin/users/${SUBJECT_ID}/sanctions`)).toHaveLength(1));
    expect(posts(calls, `/admin/users/${SUBJECT_ID}/sanctions`)[0]!.body).toMatchObject({
      kind: 'suspension',
      policy: 'harassment',
      content: { choice: 'hide', includeMessages: true },
    });
  });

  it('lifts a sanction with a reason', async () => {
    const user = userEvent.setup();
    const { calls } = show(`${at}/standing`, MODERATOR, detailRoute(person()), on('POST', '/admin/sanctions/s-now/revoke', json({ sanction: sanction() })));
    await user.click(await screen.findByRole('button', { name: 'More for the posting mute' }));
    await user.click(screen.getByRole('menuitem', { name: 'Lift it…' }));
    const ask = await screen.findByRole('dialog', { name: 'Lift this posting mute?' });
    await user.type(within(ask).getByLabelText('Why (for the record)'), 'Overturned after a second look.');
    await user.click(within(ask).getByRole('button', { name: 'Lift it' }));
    await waitFor(() => expect(posts(calls, '/admin/sanctions/s-now/revoke')).toHaveLength(1));
    expect(posts(calls, '/admin/sanctions/s-now/revoke')[0]!.body).toEqual({ reason: 'Overturned after a second look.' });
  });

  it('lifts a ban, a mute and the automatic chat mute from the standing', async () => {
    const user = userEvent.setup();
    const { calls } = show(
      `${at}/standing`,
      MODERATOR,
      detailRoute(person({ ban: 'perm_banned', mutedUntil: ahead(5), chatOffenses: { count: 4, mutedUntil: null, permanent: true } })),
      on('POST', `/admin/users/${SUBJECT_ID}/unban`, json({ ok: true })),
      on('POST', `/admin/users/${SUBJECT_ID}/unmute`, json({ lifted: 1 })),
      on('POST', `/admin/users/${SUBJECT_ID}/chat-mute/lift`, json({ lifted: true })),
    );
    expect(await screen.findByText(/Banned for good/)).toBeInTheDocument();
    for (const [button, path] of [
      ['Lift the ban…', 'unban'],
      ['Lift the mute…', 'unmute'],
      ['Lift the automatic chat mute…', 'chat-mute/lift'],
    ] as const) {
      await user.click(screen.getByRole('button', { name: button }));
      const ask = await screen.findByRole('dialog');
      await user.type(within(ask).getByLabelText('Why (for the record)'), 'Reviewed.');
      await user.click(within(ask).getByRole('button', { name: 'Lift it' }));
      await waitFor(() => expect(posts(calls, `/admin/users/${SUBJECT_ID}/${path}`)).toHaveLength(1));
      expect(posts(calls, `/admin/users/${SUBJECT_ID}/${path}`)[0]!.body).toEqual({ reason: 'Reviewed.' });
    }
  });

  it('lists the reports about them and the ones they made, with how often theirs led to action', async () => {
    show(`${at}/reports`, MODERATOR, detailRoute(person()));
    expect(await screen.findByText('1 of 2 decided reports led to action.')).toBeInTheDocument();
    const against = screen.getByRole('table', { name: 'Reports about them' });
    expect(within(against).getByText('Bullying or harassment')).toBeInTheDocument();
    expect(within(against).getByRole('link', { name: 'Open the case' })).toHaveAttribute('href', '#/moderation/case-1');
    const filed = screen.getByRole('table', { name: 'Reports they made' });
    expect(within(filed).getByText('No rule broken')).toBeInTheDocument();
  });

  it('signs them out everywhere after a confirmation', async () => {
    const user = userEvent.setup();
    const { calls } = show(`${at}/sessions`, MODERATOR, detailRoute(person()), on('POST', `/admin/users/${SUBJECT_ID}/sessions/revoke`, json({ revoked: 1 })));
    expect(await screen.findByText('Pixel 8')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Sign out everywhere' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Sign out everywhere' }));
    await waitFor(() => expect(posts(calls, `/admin/users/${SUBJECT_ID}/sessions/revoke`)).toHaveLength(1));
    expect(await screen.findByText('Signed out of 1 session.')).toBeInTheDocument();
  });

  it('offers a superadmin a safety review of the account, and nobody else', async () => {
    show(at, OWNER, detailRoute(person()));
    expect(await screen.findByRole('link', { name: 'Open a safety review…' })).toHaveAttribute('href', `#/safety-reviews?user=${SUBJECT_ID}`);
    expect(screen.getByText(/@baran is not told/)).toBeInTheDocument();
  });

  it('offers no safety review to a moderator', async () => {
    show(at, MODERATOR, detailRoute(person()));
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open a safety review…' })).not.toBeInTheDocument();
  });

  it('offers no safety review of a child’s profile, which writes to nobody', async () => {
    show(at, OWNER, detailRoute(person({ kind: 'child' })));
    expect(await screen.findByRole('heading', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open a safety review…' })).not.toBeInTheDocument();
  });

  it('shows the wallet and ledger, and lets only a superadmin change a balance', async () => {
    const user = userEvent.setup();
    const { calls } = show(`${at}/wallet`, OWNER, detailRoute(person()), on('POST', `/admin/users/${SUBJECT_ID}/wallet`, json({ ok: true, balance: 700 })));
    expect(await screen.findByText('1,200')).toBeInTheDocument();
    expect(screen.getByText('Shop purchase')).toBeInTheDocument();
    expect(screen.getByText('Changed by an admin')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByText('Enter an amount.')).toBeInTheDocument();
    // More than the API takes at once: refused before anything is asked.
    await user.type(screen.getByLabelText(/^Amount/), '2000000');
    await user.type(screen.getByLabelText(/^Reason/), 'Refunded twice by mistake');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    expect(screen.getByText('At most 1,000,000 at a time.')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Amount/));
    await user.type(screen.getByLabelText(/^Amount/), '-500');
    // Said back, with the balance it leaves, before anything moves; Cancel sends nothing.
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Take 500 Zêr from @baran?' });
    expect(ask).toHaveTextContent('Their balance goes from 1,200 to 700 Zêr.');
    expect(ask).toHaveTextContent('Reason: Refunded twice by mistake');
    await user.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(posts(calls, `/admin/users/${SUBJECT_ID}/wallet`)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Take 500 Zêr' }));
    await waitFor(() => expect(posts(calls, `/admin/users/${SUBJECT_ID}/wallet`)).toHaveLength(1));
    expect(posts(calls, `/admin/users/${SUBJECT_ID}/wallet`)[0]!.body).toEqual({ currency: 'zer', amount: -500, reason: 'Refunded twice by mistake', idempotencyKey: expect.any(String) });
    expect(await screen.findByText('Took away 500 Zêr. New balance: 700.')).toBeInTheDocument();
  });

  it('makes a large credit typed again before it is sent', async () => {
    const user = userEvent.setup();
    const { calls } = show(`${at}/wallet`, OWNER, detailRoute(person()), on('POST', `/admin/users/${SUBJECT_ID}/wallet`, json({ ok: true, balance: 6200 })));
    await screen.findByText('1,200');
    await user.type(screen.getByLabelText(/^Amount/), '5000');
    await user.type(screen.getByLabelText(/^Reason/), 'Prize for the spring contest');
    await user.click(screen.getByRole('button', { name: 'Apply' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Add 5,000 Zêr to @baran?' });
    const yes = within(ask).getByRole('button', { name: 'Add 5,000 Zêr' });
    expect(yes).toBeDisabled();
    await user.type(within(ask).getByLabelText('Type 5000 to confirm'), '500');
    expect(yes).toBeDisabled();
    await user.type(within(ask).getByLabelText('Type 5000 to confirm'), '0');
    await user.click(yes);
    await waitFor(() => expect(posts(calls, `/admin/users/${SUBJECT_ID}/wallet`)).toHaveLength(1));
    expect(posts(calls, `/admin/users/${SUBJECT_ID}/wallet`)[0]!.body).toEqual({ currency: 'zer', amount: 5000, reason: 'Prize for the spring contest', idempotencyKey: expect.any(String) });
  });

  it('shows a moderator the balances without a way to change them', async () => {
    show(`${at}/wallet`, MODERATOR, detailRoute(person()));
    expect(await screen.findByText('1,200')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument();
  });

  it('gives Hevalo+ for a number of days, said back with its end before anything is sent', async () => {
    const user = userEvent.setup();
    const { calls } = show(
      `${at}/wallet`,
      OWNER,
      detailRoute(person({ premiumUntil: null })),
      on('POST', `/admin/users/${SUBJECT_ID}/plus`, json({ ok: true, premiumUntil: ahead(24 * 30) })),
    );
    expect(await screen.findByText('Not a member.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Give Hevalo+' }));
    expect(screen.getByText('Enter a number of days.')).toBeInTheDocument();
    // More than the API takes at once: refused before anything is asked.
    await user.type(screen.getByLabelText(/^Days of Hevalo\+/), '400');
    await user.type(screen.getByLabelText(/^Why/), 'Reviewer for the store listing');
    await user.click(screen.getByRole('button', { name: 'Give Hevalo+' }));
    expect(screen.getByText('At most 366 days at a time.')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    await user.clear(screen.getByLabelText(/^Days of Hevalo\+/));
    await user.type(screen.getByLabelText(/^Days of Hevalo\+/), '30');
    await user.click(screen.getByRole('button', { name: 'Give Hevalo+' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Give @baran Hevalo+ for 30 days?' });
    expect(ask).toHaveTextContent('They will be a member until');
    expect(ask).toHaveTextContent('Reason: Reviewer for the store listing');
    await user.click(within(ask).getByRole('button', { name: 'Cancel' }));
    expect(posts(calls, `/admin/users/${SUBJECT_ID}/plus`)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Give Hevalo+' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Give 30 days' }));
    await waitFor(() => expect(posts(calls, `/admin/users/${SUBJECT_ID}/plus`)).toHaveLength(1));
    expect(posts(calls, `/admin/users/${SUBJECT_ID}/plus`)[0]!.body).toEqual({ days: 30, reason: 'Reviewer for the store listing', idempotencyKey: expect.any(String) });
    expect(await screen.findByText(/^Hevalo\+ until /)).toBeInTheDocument();
  });

  it('sends Hevalo+ for an admin’s own account to Approvals, and says a second admin gives it', async () => {
    const user = userEvent.setup();
    show(
      `${at}/wallet`,
      OWNER,
      detailRoute(person({ premiumUntil: null })),
      on('POST', `/admin/users/${SUBJECT_ID}/plus`, json({ status: 'pending', id: 'c-plus' }, 202)),
    );
    expect(await screen.findByText('Not a member.')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Days of Hevalo\+/), '30');
    await user.type(screen.getByLabelText(/^Why/), 'To see what members see');
    await user.click(screen.getByRole('button', { name: 'Give Hevalo+' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Give 30 days' }));
    expect(await screen.findByText('Waiting in Approvals: another admin gives your own account Hevalo+.')).toBeInTheDocument();
  });

  it('says when a member’s Hevalo+ ends and adds days to it', async () => {
    const user = userEvent.setup();
    const { calls } = show(
      `${at}/wallet`,
      OWNER,
      detailRoute(person({ premiumUntil: ahead(24 * 10) })),
      on('POST', `/admin/users/${SUBJECT_ID}/plus`, json({ ok: true, premiumUntil: ahead(24 * 17) })),
    );
    expect(await screen.findByText('Member')).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Days of Hevalo\+/), '7');
    await user.type(screen.getByLabelText(/^Why/), 'One more week of testing');
    await user.click(screen.getByRole('button', { name: 'Add days' }));
    await user.click(within(await screen.findByRole('alertdialog', { name: 'Add 7 days of Hevalo+ for @baran?' })).getByRole('button', { name: 'Add 7 days' }));
    await waitFor(() => expect(posts(calls, `/admin/users/${SUBJECT_ID}/plus`)).toHaveLength(1));
    expect(posts(calls, `/admin/users/${SUBJECT_ID}/plus`)[0]!.body).toMatchObject({ days: 7, reason: 'One more week of testing' });
  });

  it('shows a moderator whether they are a member without a way to give it, and one whose membership ended as not one', async () => {
    show(`${at}/wallet`, MODERATOR, detailRoute(person({ premiumUntil: ago(24 * 3) })));
    expect(await screen.findByText(/Not a member\. Their membership ended/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/^Days of Hevalo\+/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Give Hevalo+' })).not.toBeInTheDocument();
  });

  it('lists what they own, and a superadmin takes an item back with a reason', async () => {
    const user = userEvent.setup();
    const { calls } = show(
      `${at}/items`,
      OWNER,
      detailRoute(person()),
      on('GET', `/admin/users/${SUBJECT_ID}/items`, json({ items: [{ sku: 'bg-sunrise', name: 'Sunrise', category: 'background', quantity: 1, source: 'purchase', equipped: true }] })),
      on('GET', '/admin/shop/items', json({ items: [{ sku: 'icon-deer', name: 'Deer', category: 'icon' }] })),
      on('DELETE', `/admin/users/${SUBJECT_ID}/items/bg-sunrise`, json({ ok: true })),
    );
    expect(await screen.findByText('Sunrise')).toBeInTheDocument();
    expect(screen.getByText('In use')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Take back' }));
    const ask = await screen.findByRole('dialog', { name: 'Take “Sunrise” back from @baran?' });
    await user.type(within(ask).getByLabelText('Why (for the audit log)'), 'Given by mistake');
    await user.click(within(ask).getByRole('button', { name: 'Take it back' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE')).toBe(true));
    expect(calls.find((c) => c.method === 'DELETE')!.body).toEqual({ reason: 'Given by mistake' });
  });

  it('gives an item with a reason, saying what is missing rather than greying the button out', async () => {
    const user = userEvent.setup();
    const { calls } = show(
      `${at}/items`,
      OWNER,
      detailRoute(person()),
      on('GET', `/admin/users/${SUBJECT_ID}/items`, json({ items: [] })),
      on('GET', '/admin/shop/items', json({ items: [{ sku: 'icon-deer', name: 'Deer', category: 'icon' }] })),
      on('POST', `/admin/users/${SUBJECT_ID}/items`, json({ ok: true })),
    );
    const give = await screen.findByRole('button', { name: 'Give the item' });
    expect(give).toBeEnabled();
    await user.click(give);
    expect(screen.getByText('Choose the item to give.')).toBeInTheDocument();
    expect(screen.getByText('Say why, for the audit log.')).toBeInTheDocument();
    expect(posts(calls, `/admin/users/${SUBJECT_ID}/items`)).toHaveLength(0);
    // Each goes as soon as it is put right.
    await user.selectOptions(await screen.findByRole('combobox', { name: /^Item/ }), 'icon-deer');
    expect(screen.queryByText('Choose the item to give.')).not.toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Reason/), 'Lost in the outage');
    expect(screen.queryByText('Say why, for the audit log.')).not.toBeInTheDocument();
    await user.click(give);
    await waitFor(() => expect(posts(calls, `/admin/users/${SUBJECT_ID}/items`)).toHaveLength(1));
    expect(posts(calls, `/admin/users/${SUBJECT_ID}/items`)[0]!.body).toEqual({ sku: 'icon-deer', reason: 'Lost in the outage' });
  });

  it('shows what admins did to the account, in words', async () => {
    show(`${at}/audit`, MODERATOR, detailRoute(person()));
    expect(await screen.findByText('Chat mute')).toBeInTheDocument();
    expect(screen.getByText('insults in the beginners group')).toBeInTheDocument();
    // The admin by name, not by eight characters of an id.
    expect(screen.getByRole('link', { name: '@rojda' })).toHaveAttribute('href', '#/users/a-1');
  });

  it('gives support the page without what moderation knows', async () => {
    // The API leaves the moderation fields out for support.
    const plain: Partial<UserDetail> = { ...person() };
    for (const key of ['reportsAgainst', 'reportsFiled', 'sanctions', 'appeals', 'cases', 'linkedAccounts', 'chatOffenses', 'mutedPermanently'] as const) delete plain[key];
    show(at, SUPPORT, detailRoute(plain as UserDetail));
    expect(await screen.findByRole('heading', { name: '@baran' })).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Standing/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /Reports/ })).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Wallet & ledger' })).toBeInTheDocument();
  });

  it('says a person who is not there is not found', async () => {
    show(at, MODERATOR, on('GET', `/admin/users/${SUBJECT_ID}`, failure(404, 'NOT_FOUND', 'no such user')));
    expect(await screen.findByText('Not found')).toBeInTheDocument();
  });
});

describe('the team that writes and records lessons', () => {
  it('lets a superadmin give someone the content editor role, with a reason, and nothing more', async () => {
    const user = userEvent.setup();
    let roles = ['user'];
    const api = show(
      `#/users/${SUBJECT_ID}`,
      OWNER,
      on('GET', `/admin/users/${SUBJECT_ID}`, () => json(person({ roles }))),
      on('PUT', `/admin/users/${SUBJECT_ID}/content-editor`, (c) => {
        roles = (c.body as { on: boolean }).on ? ['user', 'content_editor'] : ['user'];
        return json({ ok: true, roles });
      }),
    );
    const section = await screen.findByRole('region', { name: 'Lessons and recording' });
    await user.click(within(section).getByRole('button', { name: 'Let them record and write lessons' }));
    const dialog = await screen.findByRole('dialog', { name: 'Let baran write and record lessons?' });
    await user.type(within(dialog).getByLabelText('Why (kept in their history)'), 'Records Hamo’s part');
    await user.click(within(dialog).getByRole('button', { name: 'Give the role' }));
    await waitFor(() => expect(api.calls.some((c) => c.method === 'PUT')).toBe(true));
    expect(api.calls.find((c) => c.method === 'PUT')!.body).toEqual({ on: true, reason: 'Records Hamo’s part' });
    expect(await within(section).findByRole('button', { name: 'Take it away' })).toBeInTheDocument();
  });

  it('is not offered to a moderator', async () => {
    show(`#/users/${SUBJECT_ID}`, MODERATOR, detailRoute(person()));
    expect(await screen.findByRole('heading', { name: /baran/ })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Lessons and recording' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Voice recording' })).not.toBeInTheDocument();
  });

  it('lets a superadmin link someone to the voices they record, and give them the voice actor role, each with a reason', async () => {
    const user = userEvent.setup();
    let roles = ['user'];
    let voices: string[] = [];
    const voice = (id: string, name: string) => ({ id, name, kind: 'character', speaker: null, about: null, dialect: null, total: 1, done: 0, todo: 1, dialects: [], linked: [] });
    const api = show(
      `#/users/${SUBJECT_ID}`,
      OWNER,
      on('GET', `/admin/users/${SUBJECT_ID}`, () => json(person({ roles }))),
      on('GET', `/admin/users/${SUBJECT_ID}/voices`, () => json({ voices })),
      on('GET', '/admin/recording/people', json({ people: [voice('hamo', 'Hamo'), voice('xezo', 'Xezo'), voice('narrator-kmr', 'Narrator · Kurmancî')], mine: [], ownVoicesOnly: false })),
      on('PUT', `/admin/users/${SUBJECT_ID}/voices`, (c) => {
        voices = (c.body as { voices: string[] }).voices;
        return json({ voices, changed: true });
      }),
      on('PUT', `/admin/users/${SUBJECT_ID}/voice-actor`, (c) => {
        roles = (c.body as { on: boolean }).on ? ['user', 'voice_actor'] : ['user'];
        return json({ ok: true, roles });
      }),
    );
    const section = await screen.findByRole('region', { name: 'Voice recording' });
    expect(within(section).getByRole('button', { name: 'Save the voices' })).toBeDisabled();
    await user.click(await within(section).findByLabelText('Xezo'));
    await user.click(within(section).getByRole('button', { name: 'Save the voices' }));
    const linking = await screen.findByRole('dialog', { name: 'baran records Xezo?' });
    await user.type(within(linking).getByLabelText('Why (kept in the audit log)'), 'Records Xezo for the Road');
    await user.click(within(linking).getByRole('button', { name: 'Save the voices' }));
    await waitFor(() => expect(api.calls.some((c) => c.method === 'PUT' && c.path.endsWith('/voices'))).toBe(true));
    expect(api.calls.find((c) => c.method === 'PUT' && c.path.endsWith('/voices'))!.body).toEqual({ voices: ['xezo'], reason: 'Records Xezo for the Road' });

    await user.click(within(section).getByRole('button', { name: 'Let them record their voices' }));
    const granting = await screen.findByRole('dialog', { name: 'Let baran record their voices?' });
    await user.type(within(granting).getByLabelText('Why (kept in their history)'), 'Records Xezo');
    await user.click(within(granting).getByRole('button', { name: 'Give the role' }));
    await waitFor(() => expect(api.calls.some((c) => c.method === 'PUT' && c.path.endsWith('/voice-actor'))).toBe(true));
    expect(api.calls.find((c) => c.method === 'PUT' && c.path.endsWith('/voice-actor'))!.body).toEqual({ on: true, reason: 'Records Xezo' });
    expect(await within(section).findByRole('button', { name: 'Take recording away' })).toBeInTheDocument();
  });
});

describe('sending a free username change', () => {
  const at = `#/users/${SUBJECT_ID}`;
  const path = `/admin/users/${SUBJECT_ID}/username-ticket`;

  it('asks why, says what they get, and then shows the change that waits for them', async () => {
    const user = userEvent.setup();
    let held: unknown = null;
    const { calls } = show(
      at,
      SUPPORT,
      detailRoute(person()),
      on('GET', path, () => json({ nextFree: false, ticket: held })),
      on('POST', path, () => {
        held = { at: '2026-12-20T10:00:00.000Z', by: 'dilan', reason: 'Harassed' };
        return json({ nextFree: false, ticket: held }, 201);
      }),
    );
    const section = await screen.findByRole('region', { name: 'Free username change' });
    await user.click(await within(section).findByRole('button', { name: 'Send a free change' }));
    expect(within(section).getByText('Say why, for their history.')).toBeInTheDocument();
    await user.type(within(section).getByLabelText(/^Reason/), 'Harassed');
    await user.click(within(section).getByRole('button', { name: 'Send a free change' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Send @baran a free username change?' });
    await user.click(within(ask).getByRole('button', { name: 'Send it' }));
    expect(await within(section).findByText(/A free change is waiting for them/)).toHaveTextContent('by @dilan. Reason: Harassed');
    expect(calls.filter((c) => c.method === 'POST' && c.path === path).map((c) => c.body)).toEqual([{ reason: 'Harassed' }]);
    expect(within(section).queryByRole('button', { name: 'Send a free change' })).not.toBeInTheDocument();
  });

  it('says when their next change is free anyway', async () => {
    show(at, SUPPORT, detailRoute(person()), on('GET', path, json({ nextFree: true, ticket: null })));
    expect(await screen.findByText(/Their next change is free anyway/)).toBeInTheDocument();
  });
});

describe('correcting a name, a username or an email address', () => {
  const at = `#/users/${SUBJECT_ID}`;
  const path = `/admin/users/${SUBJECT_ID}/details`;
  const FIXER: AdminSession = { ...SUPPORT, permissions: [...rolePreset('support'), 'users.details'] };
  const puts = (calls: Call[]): Call[] => calls.filter((c) => c.method === 'PUT' && c.path === path);
  const form = () => screen.findByRole('region', { name: 'Name, username and email' });

  it('sends only what was changed, once what will happen is confirmed', async () => {
    const user = userEvent.setup();
    const { calls } = show(at, FIXER, detailRoute(person()), on('GET', path, json({ moving: null })), on('PUT', path, json({ moving: null })));
    const section = await form();
    await user.click(within(section).getByRole('button', { name: 'Correct the details' }));
    expect(within(section).getByText('Nothing above is changed yet.')).toBeInTheDocument();
    const username = within(section).getByLabelText(/^Username/);
    await user.clear(username);
    await user.type(username, 'baranazad');
    expect(within(section).getByText('Say why, for their history.')).toBeInTheDocument();
    await user.type(within(section).getByLabelText(/^Reason/), 'Their real name was in it');
    await user.click(within(section).getByRole('button', { name: 'Correct the details' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Correct @baran’s details?' });
    expect(ask).toHaveTextContent('Username: @baranazad.');
    expect(ask).not.toHaveTextContent('Email');
    await user.click(within(ask).getByRole('button', { name: 'Correct them' }));
    await waitFor(() => expect(puts(calls).map((c) => c.body)).toEqual([{ username: 'baranazad', reason: 'Their real name was in it' }]));
    expect(await screen.findByText('Corrected. They have been told.')).toBeInTheDocument();
  });

  it('says that another address has to confirm, shows it waiting, and takes the link back', async () => {
    const user = userEvent.setup();
    let moving: unknown = null;
    const { calls } = show(
      at,
      FIXER,
      detailRoute(person()),
      on('GET', path, () => json({ moving })),
      on('PUT', path, () => {
        moving = { email: 'new@example.org', at: ago(0), until: ahead(72) };
        return json({ moving });
      }),
      on('DELETE', `${path}/email`, () => {
        moving = null;
        return json({ moving });
      }),
    );
    const section = await form();
    const email = within(section).getByLabelText(/^Email/);
    await user.clear(email);
    await user.type(email, 'new@example.org');
    await user.type(within(section).getByLabelText(/^Reason/), 'Lost the old mailbox');
    await user.click(within(section).getByRole('button', { name: 'Correct the details' }));
    const ask = await screen.findByRole('alertdialog');
    expect(ask).toHaveTextContent('we send new@example.org a link');
    expect(ask).toHaveTextContent('Their old address is told now, and can stop it.');
    await user.click(within(ask).getByRole('button', { name: 'Correct them' }));
    await user.click(await within(section).findByRole('button', { name: 'Take the link back' }));
    // the account still has its own address until the link is used
    expect(within(section).getByLabelText(/^Email/)).toHaveValue('baran@example.org');
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Take it back' }));
    await waitFor(() => expect(within(section).queryByText(/to confirm: the link was sent/)).not.toBeInTheDocument());
    expect(calls.filter((c) => c.method === 'DELETE').map((c) => c.path)).toEqual([`${path}/email`]);
  });

  it('is offered to whoever the owner lets, and for somebody on the team only to the owner', async () => {
    const first = show(at, SUPPORT, detailRoute(person()));
    expect(await screen.findByRole('region', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Name, username and email' })).not.toBeInTheDocument();
    expect(first.calls.some((c) => c.path === path)).toBe(false);
  });

  it('keeps the details of somebody on the team for the owner', async () => {
    show(at, FIXER, detailRoute(person({ roles: ['moderator'] })));
    expect(await screen.findByRole('region', { name: 'Profile' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Name, username and email' })).not.toBeInTheDocument();
  });
});

describe('correcting a birth month', () => {
  const at = `#/users/${SUBJECT_ID}`;
  const puts = (calls: Call[]): Call[] => calls.filter((c) => c.method === 'PUT' && c.path === `/admin/users/${SUBJECT_ID}/birth-month`);
  const year = new Date().getUTCFullYear();

  it('says what a new month does to the account, and sends it with the reason', async () => {
    const user = userEvent.setup();
    const { calls } = show(at, OWNER, detailRoute(person()), on('PUT', `/admin/users/${SUBJECT_ID}/birth-month`, json({ birthMonth: { year: year - 15, month: 3 }, accountClosed: false })));
    const section = await screen.findByRole('region', { name: 'Birth month' });
    await user.click(within(section).getByRole('button', { name: 'Correct the birth month' }));
    expect(within(section).getByText('Enter the year and the month.')).toBeInTheDocument();
    expect(within(section).getByText('Say why, for the audit log.')).toBeInTheDocument();
    await user.type(within(section).getByLabelText(/^Year/), String(year - 15));
    await user.selectOptions(within(section).getByLabelText(/^Month/), '3');
    await user.type(within(section).getByLabelText(/^Reason/), 'Their school wrote to us');
    await user.click(within(section).getByRole('button', { name: 'Correct the birth month' }));
    const ask = await screen.findByRole('alertdialog', { name: `Set @baran’s birth month to March ${year - 15}?` });
    expect(ask).toHaveTextContent('the protections for minors apply');
    await user.click(within(ask).getByRole('button', { name: 'Correct it' }));
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(puts(calls)[0]!.body).toEqual({ birthYear: year - 15, birthMonth: 3, reason: 'Their school wrote to us' });
  });

  it('closes the account for a month under 13 only after the username is typed', async () => {
    const user = userEvent.setup();
    const { calls } = show(at, OWNER, detailRoute(person()), on('PUT', `/admin/users/${SUBJECT_ID}/birth-month`, json({ birthMonth: null, accountClosed: true })));
    const section = await screen.findByRole('region', { name: 'Birth month' });
    await user.type(within(section).getByLabelText(/^Year/), String(year - 10));
    await user.selectOptions(within(section).getByLabelText(/^Month/), '1');
    await user.type(within(section).getByLabelText(/^Reason/), 'A parent showed us the child is 10');
    await user.click(within(section).getByRole('button', { name: 'Correct the birth month' }));
    const ask = await screen.findByRole('alertdialog', { name: 'Close @baran’s account?' });
    const go = within(ask).getByRole('button', { name: 'Close the account' });
    expect(go).toBeDisabled();
    await user.type(within(ask).getByLabelText('Type baran to confirm'), 'baran');
    await user.click(go);
    await waitFor(() => expect(puts(calls)).toHaveLength(1));
    expect(await screen.findByText('The account is closed and its data erased.')).toBeInTheDocument();
  });

  it('is not offered to a moderator', async () => {
    show(at, MODERATOR, detailRoute(person()));
    expect(await screen.findByRole('heading', { name: /baran/ })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Birth month' })).not.toBeInTheDocument();
  });

  it('is not offered for a child’s profile', async () => {
    show(at, OWNER, detailRoute(person({ kind: 'child' })));
    expect(await screen.findByRole('heading', { name: /baran/ })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Birth month' })).not.toBeInTheDocument();
  });
});
