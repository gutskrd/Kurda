// @vitest-environment jsdom
/**
 * The pages moved onto the kit: what each asks before it acts, what it sends,
 * and what it says back. One file for the smaller pages; Lessons, Stories,
 * the audio studio and the dashboard have their own.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { setToken } from '../api';
import { AuthProvider } from '../auth';
import { failure, fakeApi, json, on, type Call } from '../test/fetch';
import { renderUi } from '../test/render';
import { AiModeration } from './AiModeration';
import { Antibot } from './Antibot';
import { Approvals } from './Approvals';
import { Audit, describeAction } from './Audit';
import { Events, lifecycle } from './Events';
import { Experiments, shares, standing, type VariantResult } from './Experiments';
import { Fraud } from './Fraud';
import { System } from './System';
import { Tags } from './Tags';

afterEach(() => {
  setToken(null);
});

const posts = (calls: Call[], path: string | RegExp): Call[] =>
  calls.filter((c) => c.method !== 'GET' && (typeof path === 'string' ? c.path === path : path.test(c.path)));

describe('Approvals', () => {
  const pending = [
    { id: 'c-mine', target: 'shop_item', payload: { sku: 'crown', name: 'Crown', price: 1500, currency: 'gems' }, sensitive: true, proposerId: 'me-1', createdAt: '2026-10-12T10:00:00.000Z' },
    { id: 'c-theirs', target: 'event', payload: { key: 'newroz', name: 'Newroz', startsAt: '2027-03-20T00:00:00.000Z', endsAt: '2027-03-27T00:00:00.000Z', rewards: { gems: 50 } }, sensitive: true, proposerId: 'other-2', createdAt: '2026-10-12T11:00:00.000Z' },
  ];

  function show(): ReturnType<typeof fakeApi> {
    setToken('tok');
    const api = fakeApi(
      on('GET', '/me', json({ user: { id: 'me-1', username: 'rojda', roles: ['admin'] } })),
      on('GET', '/admin/config/changes', json({ pending })),
      on('POST', /\/approve$/, json({ ok: true, status: 'applied' })),
      on('POST', /\/reject$/, json({ ok: true, status: 'rejected' })),
    );
    renderUi(
      <AuthProvider>
        <Approvals />
      </AuthProvider>,
    );
    return api;
  }

  it('says what an earn rule’s raise and an admin’s own Hevalo+ would do', async () => {
    setToken('tok');
    fakeApi(
      on('GET', '/me', json({ user: { id: 'me-1', username: 'rojda', roles: ['admin'] } })),
      on(
        'GET',
        '/admin/config/changes',
        json({
          pending: [
            { id: 'c-rule', target: 'earn_rule', payload: { key: 'league_promotion', amount: 80, dailyCap: null, cooldownSeconds: 0, active: true }, sensitive: true, proposerId: 'other-2', createdAt: '2026-10-12T10:00:00.000Z' },
            { id: 'c-plus', target: 'plus_grant', payload: { userId: 'other-2', days: 30, reason: 'To see what members see' }, sensitive: true, proposerId: 'other-2', createdAt: '2026-10-12T11:00:00.000Z' },
          ],
        }),
      ),
    );
    renderUi(
      <AuthProvider>
        <Approvals />
      </AuthProvider>,
    );
    const rule = (await screen.findByText('league_promotion')).closest('tr') as HTMLElement;
    expect(rule).toHaveTextContent('80 Zêr each time, no daily limit, no wait');
    expect(within(rule).getByText('Earn rule')).toBeInTheDocument();
    const plus = screen.getByText('Hevalo+ for 30 days, for their own account').closest('tr') as HTMLElement;
    expect(plus).toHaveTextContent('To see what members see');
    expect(within(plus).getByText('Own Hevalo+')).toBeInTheDocument();
  });


  it('says what a bundle’s new price would be, as a bundle', async () => {
    setToken('tok');
    fakeApi(
      on('GET', '/me', json({ user: { id: 'me-1', username: 'rojda', roles: ['admin'] } })),
      on(
        'GET',
        '/admin/config/changes',
        json({ pending: [{ id: 'c-bundle', target: 'shop_bundle', payload: { id: 'cayxane', price: 600 }, sensitive: true, proposerId: 'other-2', createdAt: '2026-10-12T10:00:00.000Z' }] }),
      ),
    );
    renderUi(
      <AuthProvider>
        <Approvals />
      </AuthProvider>,
    );
    const row = (await screen.findByText('cayxane')).closest('tr') as HTMLElement;
    expect(row).toHaveTextContent('600 Zêr for the bundle');
    expect(within(row).getByText('Bundle')).toBeInTheDocument();
  });

  it('will not offer to approve your own change, and asks before approving another admin’s', async () => {
    const user = userEvent.setup();
    const { calls } = show();
    const mine = (await screen.findByText('Crown')).closest('tr') as HTMLElement;
    expect(within(mine).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    expect(within(mine).getByText('Another admin approves it')).toBeInTheDocument();

    const theirs = screen.getAllByRole('button', { name: 'Approve' });
    expect(theirs).toHaveLength(1);
    await user.click(theirs[0]!);
    const dialog = screen.getByRole('alertdialog', { name: 'Schedule “Newroz”?' });
    await user.click(within(dialog).getByRole('button', { name: 'Approve' }));
    await waitFor(() => expect(posts(calls, '/admin/config/changes/c-theirs/approve')).toHaveLength(1));
    expect(await screen.findByText('Approved and applied.')).toBeInTheDocument();
  });

  it('sends the reason a change is rejected with', async () => {
    const user = userEvent.setup();
    const { calls } = show();
    await screen.findByText('Newroz');
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    await user.type(screen.getByLabelText(/^why/i), 'Rewards are too high');
    await user.click(within(screen.getByRole('dialog', { name: 'Reject this change?' })).getByRole('button', { name: 'Reject' }));
    await waitFor(() => expect(posts(calls, '/admin/config/changes/c-theirs/reject')[0]?.body).toEqual({ reason: 'Rewards are too high' }));
  });
  it('says plainly when the server refuses an approval as your own', async () => {
    const user = userEvent.setup();
    const { use } = show();
    use(on('POST', /\/approve$/, failure(403, 'SELF_APPROVE', 'cannot approve')));
    await user.click(await screen.findByRole('button', { name: 'Approve' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Approve' }));
    expect(await screen.findByText('You proposed this change: another admin approves it.')).toBeInTheDocument();
  });

  it('withdraws your own change after asking, keeping why on record', async () => {
    const user = userEvent.setup();
    const { calls } = show();
    await user.click(await screen.findByRole('button', { name: 'Withdraw' }));
    await user.click(within(screen.getByRole('alertdialog', { name: 'Withdraw your change to “Crown”?' })).getByRole('button', { name: 'Withdraw' }));
    await waitFor(() => expect(posts(calls, '/admin/config/changes/c-mine/reject')[0]?.body).toEqual({ reason: 'Withdrawn by the admin who proposed it' }));
    expect(await screen.findByText('Withdrawn. Nothing was changed.')).toBeInTheDocument();
  });
});

describe('Live events', () => {
  const soon = new Date(Date.now() + 5 * 86_400_000).toISOString();
  const later = new Date(Date.now() + 12 * 86_400_000).toISOString();
  const event = {
    key: 'newroz',
    name: 'Newroz',
    type: 'holiday',
    startsAt: soon,
    endsAt: later,
    priority: 2,
    theme: 'spring',
    quests: [{ key: 'q1', goal: 3 }],
    rewards: { gems: 50 },
    enabled: true,
  };

  it('saves an edit with its quests and without touching its rewards', async () => {
    const user = userEvent.setup();
    const { calls } = fakeApi(on('GET', '/admin/events', json({ events: [event] })), on('POST', '/admin/events', json({ ok: true })));
    renderUi(<Events />);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const name = screen.getByLabelText(/^name/i);
    await user.clear(name);
    await user.type(name, 'Newroz 2027');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posts(calls, '/admin/events')).toHaveLength(1));
    const body = posts(calls, '/admin/events')[0]!.body as Record<string, unknown>;
    expect(body.name).toBe('Newroz 2027');
    expect(body.quests).toEqual(event.quests);
    expect(body).not.toHaveProperty('rewards');
  });

  it('sends a change of rewards to Approvals, and says it is waiting there', async () => {
    const user = userEvent.setup();
    const { calls } = fakeApi(
      on('GET', '/admin/events', json({ events: [event] })),
      on('POST', '/admin/config/changes', json({ id: 'c-1', status: 'pending' })),
    );
    renderUi(<Events />);
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    fireEvent.change(screen.getByLabelText(/^rewards/i), { target: { value: '{ "gems": 80 }' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(posts(calls, '/admin/config/changes')).toHaveLength(1));
    const sent = posts(calls, '/admin/config/changes')[0]!.body as { target: string; payload: Record<string, unknown> };
    expect(sent.target).toBe('event');
    expect(sent.payload.rewards).toEqual({ gems: 80 });
    expect(sent.payload.quests).toEqual(event.quests);
    expect(posts(calls, '/admin/events')).toHaveLength(0);
    expect(await screen.findByText(/waiting in Approvals/)).toBeInTheDocument();
  });

  it('says when an event with rewards is waiting in Approvals, and not yet on the list', async () => {
    fakeApi(
      on('GET', '/admin/events', json({ events: [event] })),
      on('GET', '/admin/config/changes', json({ pending: [{ id: 'c1', target: 'event' }, { id: 'c2', target: 'shop_item' }] })),
    );
    renderUi(<Events />);
    const banner = (await screen.findByText('1 event change waits for a second admin')).closest('.banner') as HTMLElement;
    expect(within(banner).getByRole('link', { name: 'Open Approvals' })).toHaveAttribute('href', '#/approvals');
  });

  it('asks before turning a live event off', async () => {
    const user = userEvent.setup();
    const live = { ...event, startsAt: new Date(Date.now() - 86_400_000).toISOString() };
    const { calls } = fakeApi(on('GET', '/admin/events', json({ events: [live] })), on('POST', '/admin/events/newroz/enabled', json({ ok: true })));
    renderUi(<Events />);
    await user.click(await screen.findByRole('switch', { name: 'Newroz' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Turn “Newroz” off?' });
    expect(dialog).toHaveTextContent(/it is live/i);
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(posts(calls, /enabled$/)).toHaveLength(0);
  });

  it('names where an event is in its life', () => {
    const now = Date.parse('2026-10-13T12:00:00Z');
    expect(lifecycle({ enabled: false, startsAt: '2026-10-01T00:00:00Z', endsAt: '2026-11-01T00:00:00Z' }, now).text).toBe('Off');
    expect(lifecycle({ enabled: true, startsAt: '2026-10-20T00:00:00Z', endsAt: '2026-11-01T00:00:00Z' }, now).text).toBe('Upcoming');
    expect(lifecycle({ enabled: true, startsAt: '2026-10-01T00:00:00Z', endsAt: '2026-11-01T00:00:00Z' }, now).text).toBe('Live');
    expect(lifecycle({ enabled: true, startsAt: '2026-09-01T00:00:00Z', endsAt: '2026-10-01T00:00:00Z' }, now).text).toBe('Ended');
  });
});

describe('Tags', () => {
  it('deactivates a tag only once its key is typed', async () => {
    const user = userEvent.setup();
    const tags = [{ id: 't1', key: 'poet', label: 'Poet', kind: 'claimable', category: 'custom', acquisition: 'self_claim', sensitive: false }];
    const { calls } = fakeApi(on('GET', '/tags', json({ tags })), on('DELETE', '/admin/tags/poet', json({ ok: true })));
    renderUi(<Tags />);
    await user.click(await screen.findByRole('button', { name: 'Deactivate' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Deactivate “Poet”?' });
    const go = within(dialog).getByRole('button', { name: 'Deactivate' });
    expect(go).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/type the key/i), 'poet');
    expect(go).toBeEnabled();
    await user.click(go);
    await waitFor(() => expect(posts(calls, '/admin/tags/poet')).toHaveLength(1));
  });
});

describe('the audit log', () => {
  const entry = (i: number) => ({
    id: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
    adminId: '11111111-1111-4111-8111-111111111111',
    adminUsername: 'rojda',
    action: i % 2 ? 'POST /admin/users/:id/ban' : 'POST /admin/auth/verify',
    targetType: 'user',
    targetId: '22222222-2222-4222-8222-222222222222',
    before: null,
    after: null,
    reason: null,
    requestId: `req-${i}`,
    createdAt: new Date(Date.parse('2026-10-13T12:00:00Z') - i * 1000).toISOString(),
  });

  it('searches when asked rather than on every keystroke, and refuses half an id', async () => {
    const user = userEvent.setup();
    const { calls } = fakeApi(on('GET', /^\/admin\/audit\?/, json({ entries: [entry(1)] })));
    renderUi(<Audit />);
    await screen.findByText('Ban');
    expect(calls.filter((c) => c.path.startsWith('/admin/audit'))).toHaveLength(1);

    await user.type(screen.getByLabelText(/action starts with/i), 'POST /admin/users');
    expect(calls.filter((c) => c.path.startsWith('/admin/audit'))).toHaveLength(1);

    const admin = screen.getByLabelText(/admin’s account id/i);
    await user.type(admin, '1111');
    expect(screen.getByText('A whole account id, or nothing.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Search' })).toBeDisabled();
    await user.clear(admin);

    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(calls.filter((c) => c.path.startsWith('/admin/audit'))).toHaveLength(2));
    expect(calls.at(-1)!.path).toBe('/admin/audit?limit=100&action=POST+%2Fadmin%2Fusers');
  });

  it('hides sign-ins by default and pages back from the last entry it has', async () => {
    const user = userEvent.setup();
    const page = Array.from({ length: 100 }, (_, i) => entry(i + 1));
    const { calls } = fakeApi(
      on('GET', '/admin/audit?limit=100', json({ entries: page })),
      on('GET', /beforeId=/, json({ entries: [entry(101)] })),
    );
    renderUi(<Audit />);
    expect(await screen.findByText('50+ entries')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /hide sign-ins/i }));
    expect(screen.getByText('100+ entries')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Older entries' }));
    await waitFor(() => expect(calls.at(-1)!.path).toBe(`/admin/audit?limit=100&beforeId=${page[99]!.id}`));
    expect(await screen.findByText('101 entries')).toBeInTheDocument();
  });

  it('pages back with the filters it searched with, not with what is typed since', async () => {
    const user = userEvent.setup();
    const page = Array.from({ length: 100 }, (_, i) => entry(i * 2 + 1));
    const { calls } = fakeApi(on('GET', /^\/admin\/audit\?/, json({ entries: page })));
    renderUi(<Audit />);
    const action = screen.getByLabelText(/action starts with/i);
    await user.type(action, 'POST /admin/users');
    await user.click(screen.getByRole('button', { name: 'Search' }));
    await waitFor(() => expect(calls.at(-1)!.path).toBe('/admin/audit?limit=100&action=POST+%2Fadmin%2Fusers'));
    await user.clear(action);
    await user.type(action, 'POST /admin/events');
    await user.click(await screen.findByRole('button', { name: 'Older entries' }));
    await waitFor(() => expect(calls.at(-1)!.path).toBe(`/admin/audit?limit=100&action=POST+%2Fadmin%2Fusers&beforeId=${page[99]!.id}`));
    // Typing two filters key by key over a page of 100 rows takes a few seconds on a busy machine.
  }, 20_000);

  it('reads an action as a verb and a place', () => {
    expect(describeAction('POST /admin/users/:id/ban')).toEqual({ verb: 'Ban', where: 'users' });
    expect(describeAction('DELETE /admin/tags/:key')).toEqual({ verb: 'Delete', where: 'tags' });
    expect(describeAction('POST /admin/events/:key/enabled')).toEqual({ verb: 'Switch on/off', where: 'events' });
    expect(describeAction('POST /admin/earn-rules (dry run)').verb).toBe('Create (dry run)');
    expect(describeAction('POST /admin/ranks/games/:game/:ref/void')).toEqual({ verb: 'Void', where: 'ranks › games' });
    expect(describeAction('POST /admin/ranks/players/:userId/:game/reset')).toEqual({ verb: 'Reset', where: 'ranks › players' });
    expect(describeAction('POST /admin/seasons/end')).toEqual({ verb: 'End', where: 'seasons' });
  });
});

describe('Fraud', () => {
  const review = { id: 'r1', userId: 'u1', username: 'rojin', receiptId: 'rcpt-1', flags: ['VELOCITY'], evidence: { purchasesLastHour: 9 }, status: 'open', createdAt: '2026-10-13T10:00:00.000Z' };

  it('gives the held Zêr only after asking', async () => {
    const user = userEvent.setup();
    const { calls } = fakeApi(
      on('GET', '/admin/fraud/reviews', json({ reviews: [review] })),
      on('POST', '/admin/fraud/reviews/r1/resolve', json({ status: 'cleared', grantedZer: 400 })),
    );
    renderUi(<Fraud />);
    expect(await screen.findByText('Many purchases fast')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '@rojin' })).toHaveAttribute('href', '#/users/u1');

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    expect(posts(calls, /resolve$/)).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Clear and give the Zêr' }));
    await waitFor(() => expect(posts(calls, /resolve$/)[0]?.body).toEqual({ decision: 'clear' }));
    expect(await screen.findByText('Cleared: 400 Zêr given.')).toBeInTheDocument();
  });

  it('says what each flag means and what the check saw', async () => {
    const user = userEvent.setup();
    fakeApi(on('GET', '/admin/fraud/reviews', json({ reviews: [review] })));
    renderUi(<Fraud />);
    await user.click(await screen.findByRole('button', { name: 'Look' }));
    const drawer = screen.getByRole('dialog', { name: 'Why it was held' });
    expect(drawer).toHaveTextContent('More than 6 purchases on this account in the last hour.');
    expect(drawer).toHaveTextContent('Purchases last hour');
    expect(drawer).toHaveTextContent('9');
  });
});

describe('System', () => {
  const usage = { storedBytes: 9 * 1024 ** 3, storageLimitBytes: 10 * 1024 ** 3, objectCount: 1200, period: '2026-10', classAOps: 10, classALimit: 1_000_000, classBOps: 20, classBLimit: 10_000_000, note: '' };

  // The league settle and merge are on the Leagues page (progressTools.test.tsx), and the only board a rebuild reports is
  // the weekly XP one.
  it('runs the board rebuild straight away and points to where the league runs are', async () => {
    const user = userEvent.setup();
    const { calls } = fakeApi(on('GET', '/admin/media/usage', json(usage)), on('POST', '/admin/leaderboards/rebuild', json({ weekly_xp: 4 })));
    renderUi(<System />);
    const buttons = screen.getAllByRole('button', { name: 'Run now' });
    expect(buttons).toHaveLength(1);
    await user.click(buttons[0]!);
    await waitFor(() => expect(posts(calls, '/admin/leaderboards/rebuild')).toHaveLength(1));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(await screen.findAllByText('Rebuilt the weekly XP board: 4 learners.')).not.toHaveLength(0);
    expect(screen.queryByText(/by rating/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Leagues' })).toHaveAttribute('href', '#/leagues');
    expect(screen.queryByRole('link', { name: 'Seasons' })).not.toBeInTheDocument();
  });

  it('marks storage that is nearly full', async () => {
    fakeApi(on('GET', '/admin/media/usage', json(usage)));
    renderUi(<System />);
    const bar = await screen.findByRole('progressbar', { name: /stored/i });
    expect(bar).toHaveAttribute('aria-valuenow', '90');
    expect(bar.firstElementChild).toHaveClass('is-high');
  });
});

describe('Feature flags', () => {
  it('reads a split as shares', () => {
    expect(shares([{ key: 'control', weight: 1 }, { key: 'new', weight: 3 }])).toBe('control 25% · new 75%');
    expect(shares([{ key: 'control', weight: 0 }])).toBe('control 0%');
  });

  it('refuses two variants with one name before sending anything', async () => {
    const user = userEvent.setup();
    const { calls } = fakeApi(on('GET', '/admin/experiments', json({ experiments: [] })));
    renderUi(<Experiments />);
    await user.click(await screen.findByRole('button', { name: 'New flag' }));
    await user.type(screen.getByLabelText(/^key/i), 'new_home');
    const second = screen.getByLabelText('Variant 2 name');
    await user.clear(second);
    await user.type(second, 'control');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Two variants have the same name.')).toHaveAttribute('role', 'alert');
    expect(posts(calls, '/admin/experiments')).toHaveLength(0);
  });

  it('asks before turning a flag off, and says what that does', async () => {
    const user = userEvent.setup();
    fakeApi(on('GET', '/admin/experiments', json({ experiments: [{ key: 'new_home', description: null, enabled: true, variants: [{ key: 'control', weight: 1 }, { key: 'new', weight: 1 }] }] })));
    renderUi(<Experiments />);
    const flag = await screen.findByRole('switch', { name: 'new_home' });
    expect(flag).toHaveAttribute('aria-checked', 'true');
    // On, it lies open with how the people are shared out.
    expect(screen.getByText('control').nextElementSibling).toHaveTextContent('50%');
    await user.click(flag);
    expect(screen.getByRole('alertdialog')).toHaveTextContent('Everyone gets “control” straight away.');
  });

  it('reads each variant’s week one against control in plain words', () => {
    const variant = (vsControl: VariantResult['vsControl']): VariantResult => ({ variant: 'new', exposed: 500, settled: 400, reached: 160, rate: 0.4, vsControl });
    expect(standing(variant({ difference: 0.042, z: 3, verdict: 'better' }))).toBe('+4.2 points: clearly better');
    expect(standing(variant({ difference: -0.05, z: -2.5, verdict: 'worse' }))).toBe('−5.0 points: clearly worse');
    expect(standing(variant({ difference: 0.01, z: 0.4, verdict: 'unclear' }))).toBe('+1.0 points: not clear yet');
    expect(standing(variant({ difference: 0.1, z: 1, verdict: 'too_few' }))).toBe('+10.0 points so far: too few to tell (200 a week in on each side)');
    expect(standing({ ...variant(null), variant: 'control' })).toBe('The baseline');
    expect(standing(variant(null))).toBe('No control to compare with');
  });

  it('opens a flag’s results, with week one per variant once that week is over', async () => {
    const user = userEvent.setup();
    fakeApi(
      on('GET', '/admin/experiments', json({ experiments: [{ key: 'new_home', description: null, enabled: true, variants: [{ key: 'control', weight: 1 }, { key: 'new', weight: 1 }] }] })),
      on(
        'GET',
        '/admin/experiments/new_home/results',
        json({
          variants: [
            { variant: 'control', exposed: 260, settled: 200, reached: 68, rate: 0.34, vsControl: null },
            { variant: 'new', exposed: 255, settled: 0, reached: 0, rate: null, vsControl: { difference: 0, z: 0, verdict: 'too_few' } },
          ],
        }),
      ),
    );
    renderUi(<Experiments />);
    await user.click(await screen.findByRole('button', { name: 'Results' }));
    const table = await screen.findByRole('table', { name: 'Week one by variant for new_home' });
    const control = (await within(table).findByText('control')).closest('tr')!;
    expect(control).toHaveTextContent('34% (68 of 200)');
    expect(control).toHaveTextContent('The baseline');
    const fresh = within(table).getByText('new').closest('tr')!;
    expect(fresh).toHaveTextContent('—');
    expect(fresh).toHaveTextContent('too few to tell');
  });
});

describe('Bot flags', () => {
  const flag = { userId: '7d1c2c1e-0000-4000-8000-0000000000aa', score: 0.92, tier: 'flagged', signals: { burstMessages: 40 }, computedAt: '2026-10-13T10:00:00.000Z' };

  it('lists a flag with its account, and asks in the admin’s own dialog before confirming a bot', async () => {
    const user = userEvent.setup();
    const { calls } = fakeApi(
      on('GET', '/admin/antibot/flagged', json({ flagged: [flag] })),
      on('POST', `/admin/antibot/${flag.userId}/reverse`, json({ reversedXp: 340 })),
    );
    renderUi(<Antibot />);
    const row = (await screen.findByRole('link', { name: 'User 7d1c2c1e' })).closest('tr')!;
    expect(row).toHaveTextContent('92%');
    await user.click(within(row).getByRole('button', { name: 'Confirm bot' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Confirm 7d1c2c1e as a bot?' });
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(posts(calls, /reverse$/)).toHaveLength(0);

    await user.click(within(row).getByRole('button', { name: 'Confirm bot' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirm bot' }));
    await waitFor(() => expect(posts(calls, /reverse$/)).toHaveLength(1));
    expect(await screen.findByText('Confirmed 7d1c2c1e as a bot: 340 XP reversed.')).toBeInTheDocument();
  });
});

describe('Automated flags', () => {
  it('says on the row why a flag with its evidence kept cannot be overturned', async () => {
    const image = {
      id: 'i-1', mediaKey: 'posts/2026/10/a.webp', surface: 'post', action: 'block', reasons: ['csam'], nsfwScore: 0.9, violenceScore: 0,
      csamMatch: true, preserveEvidence: true, modelVersion: 'img', createdAt: '2026-10-13T10:00:00.000Z',
    };
    fakeApi(on('GET', '/admin/moderation/flags', json({ flags: [] })), on('GET', '/admin/moderation/image-flags', json({ flags: [image] })));
    renderUi(<AiModeration />);
    const row = (await screen.findByText('Evidence is kept: it can be upheld, not overturned.')).closest('tr')!;
    expect(within(row).getByRole('button', { name: 'Overturn' })).toBeDisabled();
    expect(within(row).getByRole('button', { name: 'Uphold' })).toBeEnabled();
    expect(screen.getByText('No text flags are waiting.')).toBeInTheDocument();
  });

  it('links each picture flag to where the picture can be seen, rather than showing its storage key', async () => {
    const base = {
      mediaKey: 'posts/2026/10/a.webp', surface: 'post', action: 'flag', reasons: ['nudity'], nsfwScore: 0.7, violenceScore: 0,
      csamMatch: false, preserveEvidence: false, modelVersion: 'img', createdAt: '2026-10-13T10:00:00.000Z',
    };
    fakeApi(
      on('GET', '/admin/moderation/flags', json({ flags: [] })),
      on('GET', '/admin/moderation/image-flags', json({ flags: [{ ...base, id: 'i-1', caseId: 'c-9' }, { ...base, id: 'i-2', surface: 'profile_photo' }] })),
    );
    renderUi(<AiModeration />);
    expect(await screen.findByRole('link', { name: 'See it on its case' })).toHaveAttribute('href', '#/moderation/c-9');
    expect(screen.getByRole('link', { name: 'See it in Picture checks' })).toHaveAttribute('href', '#/picture-checks');
    expect(screen.getByText('Profile photo')).toBeInTheDocument();
    expect(screen.queryByText('posts/20')).not.toBeInTheDocument();
  });
});
