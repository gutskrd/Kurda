import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PostPollView } from '@kurda/shared';
import { useAuth } from '../auth/AuthProvider';
import { onNotice } from '../lib/notice';
import { jsonResponse, renderApp } from '../test/utils';
import { PollBlock } from './PollBlock';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const HOUR = 60 * 60 * 1000;
const ME = { id: 'me', username: 'baran' };

const poll = (over: Partial<PostPollView> = {}): PostPollView => ({
  choices: [
    { text: 'Çay', votes: null },
    { text: 'Qehwe', votes: null },
  ],
  voters: 3,
  // Half an hour past two days, so it reads as two days left however long the test takes.
  endsAt: new Date(Date.now() + 48 * HOUR + HOUR / 2).toISOString(),
  ended: false,
  mine: null,
  canVote: true,
  ...over,
});

/** Signs a reader in, and answers the vote and the post with what each test gives; every request is logged. */
function serve(answers: { vote?: () => Response | Promise<Response>; post?: () => Response } = {}): { calls: string[] } {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'b' }));
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      if (url.endsWith('/me')) return jsonResponse(200, { user: ME });
      const path = url.slice(url.indexOf('/', 8));
      calls.push(`${method} ${path}${init?.body ? ` ${String(init.body)}` : ''}`);
      if (path.endsWith('/poll/vote') && answers.vote) return answers.vote();
      if (path === '/library/posts/p1' && answers.post) return answers.post();
      return jsonResponse(200, {});
    }),
  );
  return { calls };
}

/** Says when the reader is signed in, so a press is a signed-in reader’s. */
function Ready(): React.JSX.Element | null {
  return useAuth().status === 'signedIn' ? <span>signed in</span> : null;
}

const row = (name: RegExp) => screen.getByText(name, { selector: '.sr-only' }).closest('li')!;

describe('a post’s poll', () => {
  it('keeps the counts back until the reader has voted, and says how many voted and how long is left', () => {
    renderApp(<PollBlock postId="p1" poll={poll()} />);
    const group = screen.getByRole('group', { name: 'Poll' });
    expect(within(group).getByRole('button', { name: 'Vote for Çay' })).toBeInTheDocument();
    expect(within(group).getByRole('button', { name: 'Vote for Qehwe' })).toBeInTheDocument();
    expect(group.querySelector('.poll-results, .poll-percent')).toBeNull();
    expect(group.querySelector('.poll-foot')).toHaveTextContent('3 votes · 2 days left');
  });

  it('shows a vote at once, then the percents with a check on the reader’s own', async () => {
    let answer!: (res: Response) => void;
    const { calls } = serve({ vote: () => new Promise<Response>((r) => (answer = r)) });
    const onChange = vi.fn();
    renderApp(
      <>
        <Ready />
        <PollBlock postId="p1" poll={poll()} onChange={onChange} />
      </>,
    );
    await screen.findByText('signed in');
    await userEvent.click(screen.getByRole('button', { name: 'Vote for Çay' }));

    // At once: no buttons, the reader counted, and the rows marked busy until the counts arrive.
    expect(screen.queryByRole('button', { name: /Vote for/ })).toBeNull();
    expect(document.querySelector('.poll-results')).toHaveAttribute('aria-busy', 'true');
    expect(document.querySelector('.poll-foot')).toHaveTextContent('4 votes');
    expect(calls).toContain('POST /library/posts/p1/poll/vote {"choice":0}');

    const counted = poll({ choices: [{ text: 'Çay', votes: 3 }, { text: 'Qehwe', votes: 1 }], voters: 4, mine: 0, canVote: false });
    answer(jsonResponse(200, { poll: counted }));
    await waitFor(() => expect(document.querySelector('.poll-results')).not.toHaveAttribute('aria-busy'));
    const mine = row(/^Çay, 75 percent, your vote$/);
    expect(mine).toHaveClass('poll-row', 'is-mine', 'is-leader');
    expect(mine.querySelector('.poll-mine')).not.toBeNull();
    expect(mine.querySelector('.poll-percent')).toHaveTextContent('75%');
    const other = row(/^Qehwe, 25 percent$/);
    expect(other).not.toHaveClass('is-mine');
    expect(other.querySelector('.poll-mine')).toBeNull();
    expect(onChange).toHaveBeenCalledWith(counted);
  });

  it('takes a refused vote back, and says so', async () => {
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    serve({ vote: () => jsonResponse(500, { code: 'INTERNAL', message: 'boom' }) });
    renderApp(
      <>
        <Ready />
        <PollBlock postId="p1" poll={poll()} />
      </>,
    );
    await screen.findByText('signed in');
    await userEvent.click(screen.getByRole('button', { name: 'Vote for Qehwe' }));
    expect(await screen.findByRole('button', { name: 'Vote for Qehwe' })).toBeInTheDocument();
    expect(document.querySelector('.poll-foot')).toHaveTextContent('3 votes');
    expect(notices).toHaveLength(1);
    stop();
  });

  it('says a poll closed meanwhile, and shows its final results', async () => {
    const notices: string[] = [];
    const stop = onNotice((text) => notices.push(text));
    const closed = poll({ choices: [{ text: 'Çay', votes: 2 }, { text: 'Qehwe', votes: 5 }], voters: 7, ended: true, canVote: false });
    serve({
      vote: () => jsonResponse(409, { code: 'POLL_ENDED', message: 'closed' }),
      post: () => jsonResponse(200, { id: 'p1', poll: closed }),
    });
    renderApp(
      <>
        <Ready />
        <PollBlock postId="p1" poll={poll()} />
      </>,
    );
    await screen.findByText('signed in');
    await userEvent.click(screen.getByRole('button', { name: 'Vote for Çay' }));
    await waitFor(() => expect(notices).toEqual(['This poll has closed.']));
    await screen.findByText(/^Qehwe, 71 percent$/, { selector: '.sr-only' });
    expect(row(/^Qehwe, 71 percent$/)).toHaveClass('is-leader');
    expect(document.querySelector('.poll-foot')).toHaveTextContent('7 votes · Final results');
    stop();
  });

  it('shows a closed poll’s final results to everyone, with every leader marked', () => {
    renderApp(
      <PollBlock
        postId="p1"
        poll={poll({ choices: [{ text: 'Erê', votes: 1 }, { text: 'Na', votes: 1 }], voters: 2, ended: true, canVote: false, endsAt: '2026-01-01T00:00:00Z' })}
      />,
    );
    expect(screen.queryByRole('button', { name: /Vote for/ })).toBeNull();
    expect(row(/^Erê, 50 percent$/)).toHaveClass('is-leader');
    expect(row(/^Na, 50 percent$/)).toHaveClass('is-leader');
    expect(document.querySelector('.poll-foot')).toHaveTextContent('2 votes · Final results');
  });

  it('counts one vote as one', () => {
    renderApp(<PollBlock postId="p1" poll={poll({ voters: 1 })} />);
    expect(document.querySelector('.poll-foot')).toHaveTextContent('1 vote · 2 days left');
  });

  it('asks a visitor to join before voting, and sends nothing', async () => {
    const calls: string[] = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push(`${init?.method ?? 'GET'} ${url}`);
        return jsonResponse(401, { code: 'UNAUTHORIZED', message: 'no' });
      }),
    );
    renderApp(<PollBlock postId="p1" poll={poll({ canVote: false })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Vote for Çay' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('You need an account for this');
    expect(calls.filter((c) => c.includes('/poll/vote'))).toEqual([]);
  });
});
