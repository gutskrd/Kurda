// @vitest-environment jsdom
/** Videos, against a fake API: the numbers of each, their order and days, watching one, hiding it, and who may share one at all. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/dom';
import { fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AdminVideo, AdminVideos } from '@kurda/shared';
import { setToken } from '../api';
import { AuthProvider } from '../auth';
import { failure, fakeApi, json, on, type Call } from '../test/fetch';
import { renderUi } from '../test/render';
import { Videos } from './Videos';

const video = (id: string, more: Partial<AdminVideo> = {}): AdminVideo => ({
  id,
  by: { id: `u-${id}`, username: id, displayName: null },
  standing: 'live',
  at: '2027-02-10T08:00:00Z',
  ms: 14_200,
  audience: 'everyone',
  words: null,
  picture: `https://media.test/${id}.jpg`,
  video: `https://media.test/${id}.mp4`,
  seen: 200,
  ended: 150,
  reactions: 40,
  each: [
    { reaction: '😍', count: 30 },
    { reaction: 'now', count: 10 },
  ],
  likes: 30,
  shares: 7,
  fromNew: 0,
  reports: 0,
  teamSaw: { at: '2027-02-10T09:00:00Z', by: 'serhat' },
  reactedTo: 12,
  ...more,
});
const page = (...videos: AdminVideo[]): AdminVideos => ({ videos, total: videos.length, posters: 'plus' });
const lists = (calls: Call[]) => calls.filter((c) => c.path.startsWith('/admin/videos?')).map((c) => Object.fromEntries(new URL(c.path, 'http://x').searchParams));

function show(current: AdminVideos, ...more: Parameters<typeof fakeApi>): ReturnType<typeof fakeApi> {
  setToken('tok');
  const api = fakeApi(on('GET', /^\/admin\/videos\?/, json(current)), ...more);
  renderUi(
    <AuthProvider>
      <Videos />
    </AuthProvider>,
  );
  return api;
}
const row = async (name: string): Promise<HTMLElement> => (await screen.findByText(`@${name}`)).closest('li')!;
const numbers = (within_: HTMLElement): string[] => [...within_.querySelectorAll('.video-numbers > div')].map((d) => d.textContent!.replace(/\s+/g, ' ').trim());

beforeEach(() => {
  location.hash = '#/videos';
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-02-10T10:00:00Z') });
});
afterEach(() => {
  setToken(null);
  location.hash = '';
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('videos', () => {
  it('says of each how many saw it, saw its end, reacted, loved it and passed it on', async () => {
    show(page(video('baran'), video('zelal', { seen: 0, ended: 0, reactions: 0, each: [], likes: 0, shares: 0 })));
    expect(numbers(await row('baran'))).toEqual(['Seen by200', 'To the end150 75%', 'Reactions40 20%', '😍30', 'Shared7']);
    expect(numbers(await row('zelal'))).toEqual(['Seen by0', 'To the end0', 'Reactions0', '😍0', 'Shared0']);
    expect(await row('baran')).toHaveTextContent('0:14');
  });

  it('marks what makes a number doubtful, what waits, and who takes part themselves', async () => {
    show(
      page(
        video('baran', { fromNew: 30, reports: 2, teamSaw: null, audience: 'friends' }),
        video('zelal', { standing: 'waiting', video: null, picture: null, teamSaw: null, reactedTo: 1 }),
      ),
    );
    const doubtful = await row('baran');
    for (const mark of ['Up now', 'Not watched yet', 'Friends only', '2 reports', '30 from new accounts']) expect(within(doubtful).getByText(mark)).toBeInTheDocument();
    expect(doubtful).toHaveTextContent('Reacted to videos by 12 others');
    expect(doubtful.querySelector('.video-marks .icon')).not.toBeNull();
    const waiting = await row('zelal');
    expect(within(waiting).getByText('Waits for a decision')).toBeInTheDocument();
    expect(within(waiting).queryByText('Not watched yet')).toBeNull();
    expect(waiting).toHaveTextContent('Reacted to videos by 1 other');
    expect(waiting.querySelector('.video-marks .icon')).toBeNull();
  });

  it('asks for them in the chosen order and days, and keeps both in its address', async () => {
    const api = show(page(video('baran')));
    await row('baran');
    expect(lists(api.calls)).toEqual([{ view: 'all', sort: 'newest', page: '0' }]);
    await userEvent.selectOptions(screen.getByLabelText('Order'), 'reactions');
    await userEvent.selectOptions(await screen.findByLabelText('Days'), 'week');
    await waitFor(() => expect(lists(api.calls).at(-1)).toEqual({ view: 'all', sort: 'reactions', page: '0', from: '2027-02-04' }));
    expect(location.hash).toBe('#/videos?view=all&sort=reactions&days=week');
    expect(await row('baran')).toHaveTextContent('1.');
    await userEvent.selectOptions(screen.getByLabelText('Days'), 'own');
    fireEvent.change(await screen.findByLabelText('First day'), { target: { value: '2027-02-01' } });
    fireEvent.change(await screen.findByLabelText('Last day'), { target: { value: '2027-02-08' } });
    await waitFor(() => expect(lists(api.calls).at(-1)).toMatchObject({ from: '2027-02-01', to: '2027-02-08' }));
  });

  it('plays one here, which counts as watched by the team once its end was seen', async () => {
    const api = show(page(video('baran', { teamSaw: null, words: 'Newroz pîroz be', fromNew: 3 })), on('PUT', '/admin/videos/baran/watched', { status: 204 }));
    await userEvent.click(await screen.findByRole('button', { name: 'Open the video by @baran' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByText('Newroz pîroz be')).toBeInTheDocument();
    expect(within(drawer).getByText('Own photo 10')).toBeInTheDocument();
    expect(within(drawer).getByText(/3 of 40 reactions came from accounts under 7 days old/)).toBeInTheDocument();
    const player = within(drawer).getByLabelText('Video by @baran');
    expect(player).toHaveAttribute('src', 'https://media.test/baran.mp4');
    fireEvent.ended(player);
    expect(await within(drawer).findByRole('button', { name: 'Mark as not watched' })).toBeInTheDocument();
    fireEvent.ended(player);
    await userEvent.click(within(drawer).getByRole('button', { name: 'Mark as not watched' }));
    await within(drawer).findByRole('button', { name: 'Mark as watched' });
    expect(api.calls.filter((c) => c.method === 'PUT').map((c) => c.body)).toEqual([{ watched: true }, { watched: false }]);
  });

  it('hides one after a yes, and leads to Picture checks for one that waits', async () => {
    const api = show(
      page(video('baran'), video('zelal', { standing: 'waiting', video: null, picture: null })),
      on('POST', '/admin/videos/baran/hide', json({ caseId: 'c1' })),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Open the video by @baran' }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Hide it' }));
    expect(api.calls.some((c) => c.method === 'POST')).toBe(false);
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Hide it' }));
    expect(await screen.findByText('Hidden. Decide it on Picture checks.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(lists(api.calls)).toHaveLength(2);
    await userEvent.click(screen.getByRole('button', { name: 'Open the video by @zelal' }));
    expect(within(await screen.findByRole('dialog')).getByRole('link', { name: 'Decide it on Picture checks' })).toHaveAttribute('href', '#/picture-checks');
  });

  it('changes who may share one after a yes, and leaves it as it was after a no or a failure', async () => {
    let answer = json({ posters: 'everyone' });
    const api = show(page(), on('PUT', '/admin/videos/posters', () => answer));
    const choice = (name: string) => screen.findByRole('radio', { name });
    expect(await choice('Hevalo+')).toBeChecked();
    await userEvent.click(await choice('Everyone'));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel' }));
    expect(await choice('Hevalo+')).toBeChecked();
    await userEvent.click(await choice('Everyone'));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Change it' }));
    expect(await screen.findByText('Every adult can share videos now.')).toBeInTheDocument();
    expect(await choice('Everyone')).toBeChecked();
    answer = failure(500, 'INTERNAL_ERROR', 'no');
    await userEvent.click(await choice('Nobody'));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Turn off' }));
    await waitFor(() => expect(api.calls.filter((c) => c.method === 'PUT').map((c) => c.body)).toEqual([{ posters: 'everyone' }, { posters: 'nobody' }]));
    expect(await choice('Everyone')).toBeChecked();
  });

  it('says what an empty list means', async () => {
    location.hash = '#/videos?view=unwatched';
    show(page());
    expect(await screen.findByText('The team has watched them all')).toBeInTheDocument();
  });
});
