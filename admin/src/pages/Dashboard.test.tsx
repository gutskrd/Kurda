// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import userEvent from '@testing-library/user-event';
import { screen, waitFor, within } from '@testing-library/dom';
import { rolePreset, PERMISSION_KEYS, LETTER_CLIPS, WORD_SET_CLIPS, type ModerationSummary } from '@kurda/shared';
import type { Listing } from '../lessonAudio';
import { AuthProvider } from '../auth';
import { daysBefore, ymd } from '../days';
import { SessionProvider, type AdminSession } from '../session';
import { failure, fakeApi, json, on } from '../test/fetch';
import { renderUi } from '../test/render';
import { Dashboard } from './Dashboard';

const EDITOR: AdminSession = {
  roles: ['content_editor'],
  staffRoles: ['content_editor'],
  permissions: rolePreset('content_editor'),
  needsEnrollment: false,
  needsVerification: false,
};

const usage = (courseId: string) => ({
  courseId,
  courseTitle: 'x',
  unitId: 'u',
  unitTitle: 'u',
  skillId: 's',
  skillTitle: 's',
  lessonPosition: 1,
  lessonId: 'l',
  lessonTitle: 'l',
  lessonStatus: 'draft' as const,
  lessonVersion: 1,
  live: false,
  exerciseTypes: [],
  listeningNeedsIt: false,
});

const LISTING: Listing = {
  items: [
    { key: 'a', text: 'A', recorded: false, url: null, durationMs: null, updatedAt: null, usedIn: [usage('c1')], unused: false },
    { key: 'b', text: 'B', recorded: true, url: 'u', durationMs: 1, updatedAt: 'x', usedIn: [usage('c1')], unused: false },
    { key: 'c', text: 'C', recorded: false, url: null, durationMs: null, updatedAt: null, usedIn: [usage('stories:kurmanci')], unused: false },
  ],
  summary: { needed: 3, recorded: 1, missing: 2, unused: 0 },
};

function show(session: AdminSession): void {
  renderUi(
    <AuthProvider>
      <SessionProvider value={session}>
        <Dashboard />
      </SessionProvider>
    </AuthProvider>,
  );
}

describe('the dashboard', () => {
  it('shows a content editor what still needs a recording, each line going straight to what is missing', async () => {
    fakeApi(
      on('GET', '/admin/lesson-audio', json(LISTING)),
      on('GET', '/admin/alphabet/audio', json({ recordings: [{ key: LETTER_CLIPS[0]!.key }, { key: WORD_SET_CLIPS[0]!.key }, { key: WORD_SET_CLIPS[1]!.key }] })),
      on('GET', '/admin/stories', json({ stories: [{ status: 'in_review' }, { status: 'draft' }] })),
      on('GET', '/admin/content/lessons?status=in_review&limit=1', json({ total: 2, lessons: [], skills: [] })),
    );
    show(EDITOR);
    const card = (await screen.findByRole('heading', { name: 'Recordings' })).closest('section')!;
    await waitFor(() => expect(within(card).getByText(`${LETTER_CLIPS.length - 1} of ${LETTER_CLIPS.length} still to record`)).toBeInTheDocument());
    expect(within(card).getByRole('link', { name: 'Record: Alphabet: letters and example words' })).toHaveAttribute('href', '#/audio/letters?show=missing');
    // The colours, numbers, days and months, counted on a line of their own and recorded on the same side.
    const words = within(card).getByText('Words to know: colours, numbers, days, months').closest('li')!;
    expect(within(words).getByText(`${WORD_SET_CLIPS.length - 2} of ${WORD_SET_CLIPS.length} still to record`)).toBeInTheDocument();
    expect(within(card).getByRole('link', { name: 'Record: Words to know: colours, numbers, days, months' })).toHaveAttribute('href', '#/audio/letters?show=missing');
    expect(within(card).getByRole('link', { name: 'Record: Lesson sentences and words' })).toHaveAttribute('href', '#/audio/lessons?show=missing');
    expect(within(card).getByRole('link', { name: 'Record: Story sentences' })).toHaveAttribute('href', '#/audio/stories?show=missing');
    expect(within(card).getByRole('link', { name: /record what’s missing/i })).toHaveAttribute('href', '#/audio/letters?show=missing');

    // And what is waiting for review, for the pages this role opens — nothing about people or money.
    expect(await screen.findByRole('link', { name: /^2 lessons in review/ })).toHaveAttribute('href', '#/lessons?status=in_review');
    expect(screen.getByRole('link', { name: /^1 story in review/ })).toHaveAttribute('href', '#/stories');
    expect(screen.queryByText('Moderation')).not.toBeInTheDocument();
    expect(screen.queryByText(/purchases on hold/i)).not.toBeInTheDocument();
  });

  it('keeps every other part when one cannot load', async () => {
    fakeApi(
      on('GET', '/admin/lesson-audio', failure(500, 'INTERNAL', 'boom')),
      on('GET', '/admin/alphabet/audio', json({ recordings: [] })),
      on('GET', '/admin/stories', json({ stories: [] })),
      on('GET', '/admin/content/lessons?status=in_review&limit=1', json({ total: 0, lessons: [], skills: [] })),
    );
    show(EDITOR);
    await waitFor(() => expect(screen.getAllByText('Could not count these.')).toHaveLength(2));
    expect(screen.getByText(`${LETTER_CLIPS.length} of ${LETTER_CLIPS.length} still to record`)).toBeInTheDocument();
    expect(screen.getByText(`${WORD_SET_CLIPS.length} of ${WORD_SET_CLIPS.length} still to record`)).toBeInTheDocument();
    // Pages with nothing waiting are only a check to tap.
    const clear = within(await screen.findByRole('list', { name: 'Nothing waiting' }));
    expect(clear.getAllByRole('link').map((l) => l.textContent)).toEqual(['Lessons', 'Stories']);
    expect(screen.getByText('Nothing is waiting on a person.')).toBeInTheDocument();
  });
});

describe('the dashboard’s leagues', () => {
  const ADMIN: AdminSession = { roles: [], staffRoles: ['admin'], permissions: rolePreset('admin'), needsEnrollment: false, needsVerification: false };
  const run = (over: object) => ({ kind: 'settle', weekKey: '2026-10-12', startedAt: new Date().toISOString(), finishedAt: new Date().toISOString(), attempts: 1, lastError: null, result: {}, ...over });

  it('says whether this week’s settle and merge went through, and asks nothing about rating pairs', async () => {
    const { calls } = fakeApi(
      on('GET', '/admin/leagues', json({ weekKey: '2026-10-12', goalXp: 150, settle: run({}), closedBy: null, merge: run({ kind: 'merge', finishedAt: null, lastError: 'boom' }), groups: [{ id: 'g', tier: 'cem', members: 9, active: 9, xpBand: 0, tzOffsetMin: 0, settled: false, mergedInto: null }], tiers: {} })),
    );
    show(ADMIN);
    const settle = await screen.findByRole('link', { name: /this week’s settle/i });
    await waitFor(() => expect(settle).toHaveTextContent('Done'));
    expect(settle).toHaveAttribute('href', '#/leagues');
    const merge = screen.getByRole('link', { name: /wednesday merge/i });
    expect(merge).toHaveTextContent('Failed');
    expect(merge).toHaveTextContent('1 group this week');
    expect(screen.queryByRole('link', { name: /rating pairs to check/i })).not.toBeInTheDocument();
    expect(calls.some((c) => c.path.startsWith('/admin/ranks'))).toBe(false);
  });

  it('puts a run that failed among what needs somebody', async () => {
    fakeApi(on('GET', '/admin/leagues', json({ weekKey: '2026-10-12', goalXp: 150, settle: run({ finishedAt: null, lastError: 'boom' }), closedBy: null, merge: null, groups: [] })));
    show(ADMIN);
    expect(await screen.findByRole('link', { name: /^1 league run failed/ })).toHaveClass('is-urgent');
  });

  it('leaves them out for a role that cannot open those pages', async () => {
    fakeApi(on('GET', '/admin/lesson-audio', json(LISTING)), on('GET', '/admin/alphabet/audio', json({ recordings: [] })));
    show(EDITOR);
    await screen.findByRole('heading', { name: 'Recordings' });
    expect(screen.queryByRole('heading', { name: 'Leagues' })).not.toBeInTheDocument();
  });
});

describe('the dashboard’s security line', () => {
  const OWNER: AdminSession = { roles: ['superadmin'], staffRoles: ['superadmin'], permissions: [...PERMISSION_KEYS], owner: true, needsEnrollment: false, needsVerification: false };

  it('puts what the security log wants looked at first, for a superadmin', async () => {
    fakeApi(
      on('GET', '/admin/security/summary', json({ open: { warning: 2, critical: 1 }, failedSignIns: { now: 40, before: 12 } })),
      on('GET', /^\/admin\/audit/, json({ entries: [] })),
    );
    show(OWNER);
    const alert = await screen.findByRole('link', { name: /^1 critical security alert/ });
    expect(alert).toHaveClass('is-urgent');
    expect(alert).toHaveAttribute('href', '#/security-log');
    expect(screen.getByRole('link', { name: /^2 security warnings/ })).not.toHaveClass('is-urgent');
  });

  it('is not there for a role that cannot open the security log', async () => {
    fakeApi(on('GET', '/admin/lesson-audio', json(LISTING)), on('GET', '/admin/alphabet/audio', json({ recordings: [] })));
    show(EDITOR);
    await screen.findByRole('heading', { name: 'Recordings' });
    expect(screen.queryByText(/security/i)).not.toBeInTheDocument();
  });
});

const MODERATOR: AdminSession = {
  roles: ['moderator'],
  staffRoles: ['moderator'],
  permissions: rolePreset('moderator'),
  needsEnrollment: false,
  needsVerification: false,
};

const QUIET: ModerationSummary = {
  open: 0,
  byPriority: { 0: 0, 1: 0, 2: 0, 3: 0 },
  byStatus: { open: 3 },
  oldestOpenAgeSeconds: 600,
  slaBreaches: 0,
  slaBreachesByPriority: { 0: 0, 1: 0, 2: 0, 3: 0 },
  appealsWaiting: 0,
  pendingApprovals: 0,
  openEscalations: 0,
  picturesWaiting: 0,
  picturesUrgent: 0,
};

describe('what needs a moderator first', () => {
  it('lists only the work waiting on a person, the urgent first, each opening its page', async () => {
    fakeApi(
      on('GET', '/admin/moderation/summary', json({ ...QUIET, byPriority: { ...QUIET.byPriority, 0: 2 }, slaBreaches: 1, appealsWaiting: 1, picturesWaiting: 3, picturesUrgent: 1 })),
      on('GET', '/admin/moderation/sla', json({ medianSeconds: null, resolved: 0 })),
    );
    show(MODERATOR);
    const rows = await screen.findAllByRole('link', { name: /urgent cases|child-safety|past its time|picture waiting|pictures waiting|appeal waiting/ });
    expect(rows.map((r) => r.querySelector('.row-title')?.textContent)).toEqual([
      '2 urgent cases',
      '1 picture held as a child-safety hit',
      '1 case past its time',
      '2 pictures waiting for a person',
      '1 appeal waiting',
    ]);
    expect(rows[0]).toHaveAttribute('href', '#/moderation?priority=0');
    expect(rows[0]).toHaveClass('is-urgent');
    expect(rows[3]).not.toHaveClass('is-urgent');
  });

  it('says so plainly when nothing is waiting', async () => {
    fakeApi(on('GET', '/admin/moderation/summary', json(QUIET)), on('GET', '/admin/moderation/sla', json({ medianSeconds: null, resolved: 0 })));
    show(MODERATOR);
    expect(await screen.findByText('Nothing is waiting on a person.')).toBeInTheDocument();
  });

  it('names an ordinary report too, so the queue is never ticked as clear while one waits', async () => {
    fakeApi(on('GET', '/admin/moderation/summary', json({ ...QUIET, open: 1 })), on('GET', '/admin/moderation/sla', json({ medianSeconds: null, resolved: 0 })));
    show(MODERATOR);
    expect(await screen.findByRole('link', { name: /^1 open report/ })).not.toHaveClass('is-urgent');
    expect(screen.queryByText('Nothing is waiting on a person.')).not.toBeInTheDocument();
  });

  it('refreshes every part in place, keeping what it showed until the answers are in', async () => {
    const user = userEvent.setup();
    const api = fakeApi(on('GET', '/admin/moderation/summary', json(QUIET)), on('GET', '/admin/moderation/sla', json({ medianSeconds: null, resolved: 0 })));
    show(MODERATOR);
    await screen.findByText('Nothing is waiting on a person.');
    const asked = (): number => api.calls.filter((c) => c.path === '/admin/moderation/summary').length;
    expect(asked()).toBe(1);
    api.use(on('GET', '/admin/moderation/summary', json({ ...QUIET, appealsWaiting: 4 })));
    await user.click(screen.getByRole('button', { name: 'Refresh' }));
    // The page stays as it was while the new answer comes in: no blank, no reload.
    expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: /^4 appeals waiting/ })).toHaveAttribute('href', '#/appeals');
    expect(asked()).toBe(2);
    expect(screen.getByText(/^Updated \d/)).toBeInTheDocument();
  });
});

describe('the dashboard’s week', () => {
  const ADMIN: AdminSession = { roles: [], staffRoles: ['admin'], permissions: rolePreset('admin'), needsEnrollment: false, needsVerification: false };

  it('shows today beside the same weekday a week before, and any of the last seven days at a tap', async () => {
    const user = userEvent.setup();
    const today = ymd(new Date());
    const point = (back: number, dau: number, signups: number) => ({ day: daysBefore(today, back), dau, signups, conversations: 0 });
    fakeApi(on('GET', /^\/admin\/analytics\/activity/, json({ points: [point(0, 9, 0), point(7, 5, 0), point(2, 4, 3), point(9, 6, 3)] })));
    show(ADMIN);
    const active = async (): Promise<HTMLElement> => (await screen.findByText('People active')).nextElementSibling as HTMLElement;
    expect(await active()).toHaveTextContent(/^94 more than the/);
    const days = within(screen.getByRole('group', { name: 'Day' })).getAllByRole('button');
    expect(days).toHaveLength(7);
    expect(days[6]).toHaveAttribute('aria-pressed', 'true');
    await user.click(days[4]!);
    expect(await active()).toHaveTextContent(/^42 fewer than the/);
    expect(screen.getByText('New sign-ups').nextElementSibling).toHaveTextContent(/^3Same as the/);
  });
});
