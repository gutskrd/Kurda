// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { PostPollView } from '@kurda/shared';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { AccountGateProvider } from '../auth/AccountGate';
import { onHaptic, setHapticDriver } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { TRANSLATIONS, type TranslationKey } from '../i18n/translations';
import { interpolate } from '../i18n/format';
import { watchNotices } from '../testing/notices';
import { inked } from '../theme/inked';
import { PollBlock, pollFoot, pollTall } from './PollBlock';
import { forgetPostAnswers } from './postAnswers';

patchReactNativeWeb({ reduceMotion: true });

const FULL = { ...testAuth.user };
const DAY = 24 * 60 * 60_000;
/** The edge drawn round a choice. */
const EDGE = 1.5;
const VOTE = 'POST /library/posts/p1/poll/vote';
const READ = 'GET /library/posts/p1';

/** A poll three days from closing, its counts hidden from a reader who has not voted. */
const open = (over: Partial<PostPollView> = {}): PostPollView => ({
  choices: [
    { text: 'Çay', votes: null },
    { text: 'Qehwe', votes: null },
  ],
  voters: 4,
  endsAt: new Date(Date.now() + 3 * DAY + 30 * 60_000).toISOString(),
  ended: false,
  mine: null,
  canVote: true,
  ...over,
});

/** The poll as the server answers a vote for tea: five voters, four for tea. */
const counted = (over: Partial<PostPollView> = {}): PostPollView =>
  open({ choices: [{ text: 'Çay', votes: 4 }, { text: 'Qehwe', votes: 1 }], voters: 5, mine: 0, canVote: false, ...over });

/** A vote the test answers when it chooses. */
function held() {
  let answer: (r: unknown) => void = () => undefined;
  const route = () => new Promise((resolve) => (answer = resolve));
  return { route, answer: (r: unknown) => act(async () => answer(r)) };
}

const felt: HapticEvent[] = [];
let stopFelt: () => void = () => undefined;
let restoreDriver: () => void = () => undefined;
beforeEach(() => {
  felt.length = 0;
  restoreDriver = setHapticDriver(() => undefined);
  stopFelt = onHaptic((e) => felt.push(e));
});
afterEach(() => {
  cleanup();
  stopFelt();
  restoreDriver();
  forgetPostAnswers();
  testAuth.user = FULL;
});

const results = () => screen.getAllByTestId('post-poll-result').map((r) => r.getAttribute('aria-label'));
const foot = () => screen.getByTestId('post-poll-foot');

describe('a poll before voting', () => {
  it('asks with a full-width button per choice, and keeps the counts back', () => {
    testAuth.client = fakeClient({});
    renderWithProviders(<PollBlock postId="p1" poll={open()} />);
    const tea = screen.getByRole('button', { name: 'Vote for Çay' });
    expect(screen.getByRole('button', { name: 'Vote for Qehwe' })).toBeTruthy();
    // A fingertip’s height at least: its line, the room over and under it, and its edge.
    const words = tea.firstElementChild as HTMLElement;
    const room = getComputedStyle(words);
    expect([words.style.lineHeight, room.marginTop, room.marginBottom].reduce((sum, v) => sum + parseFloat(v), 2 * EDGE)).toBeGreaterThanOrEqual(44);
    expect(screen.queryByTestId('post-poll-result')).toBeNull();
    expect(screen.queryByText(/%/)).toBeNull();
    expect(foot().textContent).toBe('4 votes · 3 days left');
  });

  it('asks a signed-out reader to make an account instead of voting', () => {
    testAuth.user = { ...FULL, guest: true };
    const client = fakeClient({ [VOTE]: ok({ poll: counted() }) });
    testAuth.client = client;
    renderWithProviders(
      <AccountGateProvider>
        <PollBlock postId="p1" poll={open({ canVote: false })} />
      </AccountGateProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Vote for Çay' }));
    expect(screen.getByRole('heading', { name: 'Create an account to react to posts' })).toBeTruthy();
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
  });
});

describe('voting', () => {
  it('shows the vote at once with its row ticked, then the shares as the server counts them, felt as a choice made', async () => {
    const vote = held();
    const client = fakeClient({ [VOTE]: vote.route } as never);
    testAuth.client = client;
    renderWithProviders(<PollBlock postId="p1" poll={open()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vote for Çay' }));

    // Results straight away, the reader counted among the voters, before any share is known.
    expect(screen.queryByRole('button', { name: 'Vote for Qehwe' })).toBeNull();
    expect(results()).toEqual(['Çay', 'Qehwe']);
    expect(foot().textContent).toBe('5 votes · 3 days left');
    expect(client.calls.find((c) => c.method === 'POST')).toMatchObject({ path: '/library/posts/p1/poll/vote', body: { choice: 0 } });

    await vote.answer(ok({ poll: counted() }));
    expect(results()).toEqual(['Çay, 80 percent, your vote', 'Qehwe, 20 percent']);
    expect(screen.getByText('80%')).toBeTruthy();
    expect(screen.getByText('20%')).toBeTruthy();
    // The bars stand at their shares (at once, with Reduce Motion on), from the reading side’s start.
    expect(screen.getAllByTestId('post-poll-bar').map((b) => b.style.width)).toEqual(['80%', '20%']);
    // Nobody answers a poll right or wrong.
    expect(felt).toContain('select');
    expect(felt).not.toContain('correct');
  });

  it('keeps every choice’s words where they were, as large as they were', async () => {
    testAuth.client = fakeClient({ [VOTE]: ok({ poll: counted() }) });
    renderWithProviders(<PollBlock postId="p1" poll={open()} />);
    const set = (el: HTMLElement) => {
      const { marginTop, marginBottom } = getComputedStyle(el);
      return [el.style.fontSize, el.style.lineHeight, marginTop, marginBottom];
    };
    const before = set(screen.getByText('Çay'));
    const share = getComputedStyle(screen.getByRole('button', { name: 'Vote for Çay' }).lastElementChild!).width;
    fireEvent.click(screen.getByRole('button', { name: 'Vote for Çay' }));
    await screen.findByText('80%');
    expect(set(screen.getByText('Çay'))).toEqual(before);
    expect(getComputedStyle(screen.getByText('80%').parentElement!).width).toBe(share);
  });

  it('keeps the vote by post, so another card of the same post shows it too', async () => {
    testAuth.client = fakeClient({ [VOTE]: ok({ poll: counted() }) });
    renderWithProviders(
      <>
        <PollBlock postId="p1" poll={open()} />
        <PollBlock postId="p1" poll={open()} />
      </>,
    );
    fireEvent.click(screen.getAllByRole('button', { name: 'Vote for Çay' })[0]!);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Vote for Çay' })).toBeNull());
    expect(results()).toEqual(['Çay, 80 percent, your vote', 'Qehwe, 20 percent', 'Çay, 80 percent, your vote', 'Qehwe, 20 percent']);
  });

  it('goes back to the choices when refused, and says a poll has closed, then shows it closed', async () => {
    const said = watchNotices();
    const closed = counted({ mine: null, ended: true, endsAt: new Date(Date.now() - 1000).toISOString() });
    testAuth.client = fakeClient({ [VOTE]: fail({ status: 409, code: 'POLL_ENDED' }), [READ]: ok({ id: 'p1', poll: closed }) });
    renderWithProviders(<PollBlock postId="p1" poll={open()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vote for Qehwe' }));
    await waitFor(() => expect(said).toHaveBeenCalledWith('This poll has closed.'));
    expect(felt).toContain('error');
    expect(screen.queryByRole('button', { name: 'Vote for Çay' })).toBeNull();
    await waitFor(() => expect(results()).toEqual(['Çay, 80 percent', 'Qehwe, 20 percent']));
    expect(foot().textContent).toBe('5 votes · Final results');
  });

  it('says a poll is gone, and puts its choices back', async () => {
    const said = watchNotices();
    testAuth.client = fakeClient({ [VOTE]: fail({ status: 404, code: 'NOT_FOUND' }) });
    renderWithProviders(<PollBlock postId="p1" poll={open()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vote for Çay' }));
    await waitFor(() => expect(said).toHaveBeenCalledWith('This poll is no longer there.'));
    expect(screen.getByRole('button', { name: 'Vote for Çay' })).toBeTruthy();
    expect(foot().textContent).toBe('4 votes · 3 days left');
  });

  it('reads the post again when the vote was already counted elsewhere', async () => {
    const client = fakeClient({ [VOTE]: fail({ status: 409, code: 'ALREADY_VOTED' }), [READ]: ok({ id: 'p1', poll: counted({ mine: 1 }) }) });
    testAuth.client = client;
    renderWithProviders(<PollBlock postId="p1" poll={open()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Vote for Çay' }));
    await waitFor(() => expect(results()).toEqual(['Çay, 80 percent', 'Qehwe, 20 percent, your vote']));
    expect(client.calls.some((c) => c.method === 'GET' && c.path === '/library/posts/p1')).toBe(true);
  });
});

describe('a poll’s results', () => {
  it('reads a closed poll as final, the leaders in a stronger fill', () => {
    testAuth.client = fakeClient({});
    const poll = counted({ mine: null, ended: true, choices: [{ text: 'Çay', votes: 2 }, { text: 'Qehwe', votes: 2 }, { text: 'Av', votes: 1 }] });
    renderWithProviders(<PollBlock postId="p1" poll={poll} />);
    expect(results()).toEqual(['Çay, 40 percent', 'Qehwe, 40 percent', 'Av, 20 percent']);
    expect(foot().textContent).toBe('5 votes · Final results');
    // The two tied for first both have the stronger fill.
    const [first, second, third] = screen.getAllByTestId('post-poll-bar').map((b) => b.style.backgroundColor);
    expect(first).toBeTruthy();
    expect(second).toBe(first);
    expect(third).not.toBe(first);
  });

  it('shows the counts without asking whenever the server sends them, with no vote left to cast', () => {
    testAuth.client = fakeClient({});
    renderWithProviders(<PollBlock postId="p1" poll={counted({ mine: null })} />);
    expect(screen.queryByRole('button', { name: /Vote for/ })).toBeNull();
    expect(results()).toEqual(['Çay, 80 percent', 'Qehwe, 20 percent']);
  });

  it('counts its voters in short, saying the whole number, and one vote as one', () => {
    testAuth.client = fakeClient({});
    renderWithProviders(<PollBlock postId="p1" poll={open({ voters: 12_400 })} />);
    expect(foot().textContent).toBe('12.4K votes · 3 days left');
    expect(foot().getAttribute('aria-label')).toBe('12,400 votes · 3 days left');
    cleanup();
    renderWithProviders(<PollBlock postId="p1" poll={open({ voters: 1 })} />);
    expect(foot().textContent).toBe('1 vote · 3 days left');
  });
});

describe('the time a poll has left', () => {
  const en = (key: TranslationKey, vars?: Record<string, string | number>) => interpolate(TRANSLATIONS.en[key], vars);
  const at = (ms: number) => ({ voters: 2, endsAt: new Date(1_000_000 + ms).toISOString(), ended: false });
  const said = (ms: number) => pollFoot(at(ms), en, 'en', String, 1_000_000);

  it('says it in the largest whole unit, one of each in the singular', () => {
    expect(said(DAY + 1000)).toBe('2 votes · 1 day left');
    expect(said(2 * 60 * 60_000)).toBe('2 votes · 2 hours left');
    expect(said(60 * 60_000 + 1000)).toBe('2 votes · 1 hour left');
    expect(said(30 * 1000)).toBe('2 votes · 1 minute left');
    expect(said(5 * 60_000)).toBe('2 votes · 5 minutes left');
    expect(said(-1)).toBe('2 votes · Final results');
  });
});

describe('a poll on a page’s paper', () => {
  it('is written and drawn in the ink of that paper', () => {
    const ink = '#fbf3e4';
    testAuth.client = fakeClient({});
    renderWithProviders(<PollBlock postId="p1" poll={counted()} ink={ink} />);
    const [mine, other] = screen.getAllByTestId('post-poll-result');
    expect(getComputedStyle(screen.getByText('Çay')).color).toBe('rgb(251, 243, 228)');
    expect(getComputedStyle(screen.getByText('80%')).color).toBe('rgb(251, 243, 228)');
    expect(getComputedStyle(mine!).borderTopColor).toBe('rgb(251, 243, 228)');
    expect(getComputedStyle(other!).borderTopColor.replace(/ /g, '')).toBe(inked(ink, 0.22).replace(/ /g, ''));
  });

  it('knows how tall it stands before it is drawn, less where the phone is small', () => {
    const tall = (size: 'roomy' | 'tight' | 'short', choices = ['Çay', 'Qehwe']): number => pollTall(choices, '4 votes · 3 days left', { width: 300, letters: 1, size });
    expect(tall('tight')).toBeLessThan(tall('roomy'));
    const long = ['Bi dayik û bavê xwe re li gund, li ber êgir', 'Qehwe'];
    expect(tall('roomy', long)).toBeGreaterThan(tall('roomy'));
    expect(tall('short', long)).toBe(tall('short'));
    expect(tall('roomy', ['Çay', 'Qehwe', 'Dew'])).toBeGreaterThan(tall('roomy'));
  });
});

describe('a poll whose time ran out after it was read', () => {
  it('is read once more, and shows how it ended', async () => {
    const past = new Date(Date.now() - 1000).toISOString();
    const client = fakeClient({ [READ]: ok({ id: 'p1', poll: counted({ mine: null, ended: true, endsAt: past }) }) });
    testAuth.client = client;
    renderWithProviders(<PollBlock postId="p1" poll={open({ endsAt: past })} />);
    await waitFor(() => expect(results()).toEqual(['Çay, 80 percent', 'Qehwe, 20 percent']));
    expect(client.calls.filter((c) => c.path === '/library/posts/p1')).toHaveLength(1);
  });
});
