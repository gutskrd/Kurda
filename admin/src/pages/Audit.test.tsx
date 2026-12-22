// @vitest-environment jsdom
/** The audit log, against a fake API: the check of the whole trail in words, and where each entry came from. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/dom';
import userEvent from '@testing-library/user-event';
import { setToken } from '../api';
import { failure, fakeApi, json, on, type Reply } from '../test/fetch';
import { renderUi } from '../test/render';
import { Audit, describeAction } from './Audit';
import type { TrailCheck } from './AuditCheck';

const entry = {
  id: 'a-1',
  adminId: '5b0c9c0e-2f6e-4f0a-9d0b-0a1b2c3d4e5f',
  adminUsername: 'rojin',
  action: 'POST /admin/users/:id/warn',
  targetType: 'user',
  targetId: 'u-9',
  before: null,
  after: null,
  reason: 'rude in chat',
  requestId: 'req-7',
  sessionId: '7f3e2d1c-0000-4000-8000-000000000000',
  network: 'a1b2c3d4e5f6',
  country: 'NL',
  device: 'Safari on iPhone',
  createdAt: new Date(Date.now() - 60_000).toISOString(),
};

const whole: TrailCheck = {
  intact: true,
  entries: 1234,
  lastSeal: { seq: 1230, sealedAt: new Date(Date.now() - 3_600_000).toISOString() },
  problem: null,
  checkedAt: new Date().toISOString(),
};

function show(check: Reply = json(whole)): ReturnType<typeof fakeApi> {
  const api = fakeApi(
    on('GET', /^\/admin\/audit\/integrity$/, () => check),
    on('GET', /^\/admin\/audit\?/, () => json({ entries: [entry] })),
  );
  renderUi(<Audit />);
  return api;
}

beforeEach(() => setToken('tok'));
afterEach(() => {
  setToken(null);
  vi.unstubAllGlobals();
});

describe('the audit log', () => {
  it('checks the trail only when asked, and says it is whole', async () => {
    const api = show();
    await screen.findByText('rude in chat');
    expect(api.calls.filter((c) => c.path.includes('integrity'))).toEqual([]);
    await userEvent.click(screen.getByRole('button', { name: 'Check the trail' }));
    expect(await screen.findByText('The trail is whole')).toBeTruthy();
    expect(screen.getByText(/All 1,234 entries are as written\./)).toBeTruthy();
    expect(screen.getByText(/Last sealed/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Check again' })).toBeTruthy();
  });

  it('says so when no seal has been made yet', async () => {
    show(json({ ...whole, entries: 1, lastSeal: null }));
    await userEvent.click(screen.getByRole('button', { name: 'Check the trail' }));
    expect(await screen.findByText(/The one entry is as written\..*first nightly seal is still to come/)).toBeTruthy();
  });

  it.each([
    ['changed', /something in it was changed afterwards/],
    ['missing', /Entry 1,002 is gone/],
    ['relinked', /no longer follows the one before it/],
    ['seal', /not the one the nightly seal noted/],
  ] as const)('raises an altered trail as an alert in plain words: %s', async (kind, words) => {
    show(json({ ...whole, intact: false, problem: { kind, seq: 1002, at: null } }));
    await userEvent.click(screen.getByRole('button', { name: 'Check the trail' }));
    const alert = (await screen.findByText('Someone altered this trail')).closest('[role=alert]')!;
    expect(alert.textContent).toMatch(words);
    expect(alert.textContent).toContain('change the database password');
  });

  it('keeps the offer to check when the check cannot be made', async () => {
    show(failure(500, 'INTERNAL_ERROR', 'internal server error'));
    await userEvent.click(screen.getByRole('button', { name: 'Check the trail' }));
    expect(await screen.findByRole('button', { name: 'Check the trail' })).toBeTruthy();
    expect(screen.queryByText('The trail is whole')).toBeNull();
  });

  it.each([
    ['POST /admin/users/:id/warn', 'Warn', 'users'],
    ['PUT /admin/earn-rules/:key', 'Change', 'earn rules'],
    ['story.category.create', 'Create', 'story › category'],
    ['lesson.audio.set', 'Change', 'lesson › audio'],
    ['user.birth_month.correct', 'Correct', 'user › birth month'],
    ['admin.bootstrap_grant', 'Made an owner', 'server settings'],
  ])('says what %s was in words', (action, verb, where) => {
    expect(describeAction(action)).toEqual({ verb, where });
  });

  it('shows where an entry came from: device, country, network and session', async () => {
    show();
    await screen.findByText('rude in chat');
    await userEvent.click(screen.getByRole('button', { name: /Details/ }));
    const drawer = within(await screen.findByRole('dialog'));
    expect(drawer.getByText('Safari on iPhone · NL')).toBeTruthy();
    expect(drawer.getByText('a1b2c3d4')).toBeTruthy();
    expect(drawer.getByText('7f3e2d1c')).toBeTruthy();
  });
});
