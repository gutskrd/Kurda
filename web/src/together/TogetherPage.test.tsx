import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { TOGETHER_GEWHER, type FriendMilestone, type TogetherCircle, type TogetherGoal, type TogetherView } from '@kurda/shared';
import { TogetherCard } from './TogetherCard';
import { TogetherPage } from './TogetherPage';
import { jsonResponse, renderApp } from '../test/utils';

const snack = vi.hoisted(() => vi.fn());
vi.mock('../lib/snack', () => ({ showSnack: snack }));

/*
 * Learning together against a stand-in server: a circle’s weekly goal and collecting its gems, starting a circle from
 * the people picker, cheering a friend’s milestone, an ask waiting for an answer, and a refusal in the page’s own words.
 */

afterEach(() => {
  vi.unstubAllGlobals();
  snack.mockReset();
  localStorage.clear();
});

const person = (id: string, name: string, over: Partial<TogetherCircle['people'][number]> = {}) => ({
  id,
  username: name.toLowerCase(),
  name,
  avatarUrl: null,
  you: false,
  joined: true,
  helped: true,
  ...over,
});

function goal(over: Partial<TogetherGoal> = {}): TogetherGoal {
  return { week: '2026-12-14', kind: 'lessons', target: 8, progress: 3, yourShare: 4, done: false, claimable: false, claimed: false, gems: TOGETHER_GEWHER, ...over };
}

function circle(over: Partial<TogetherCircle> = {}): TogetherCircle {
  return {
    id: 'c1',
    people: [person('u1', 'Rojda', { you: true }), person('u2', 'Berîvan', { helped: false })],
    goal: goal(),
    last: null,
    asked: false,
    askedBy: null,
    ...over,
  };
}

const milestone: FriendMilestone = {
  id: 'm1',
  who: { id: 'u2', username: 'berivan', name: 'Berîvan', avatarUrl: null },
  kind: 'days',
  value: 30,
  at: '2026-12-13T10:00:00Z',
  mine: null,
};

function view(over: Partial<TogetherView> = {}): TogetherView {
  return { circles: [], canStart: true, milestones: [], received: [], ...over };
}

/** A signed-in server answering "METHOD /path" with a JSON body, or a Response for a refusal. */
function serve(routes: Record<string, unknown>): Array<{ key: string; body: unknown }> {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
  const sent: Array<{ key: string; body: unknown }> = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const { pathname } = new URL(url, 'http://x');
      const key = `${init?.method ?? 'GET'} ${pathname}`;
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      sent.push({ key, body });
      if (key === 'GET /me') return jsonResponse(200, { user: { id: 'u1', username: 'rojda', displayName: 'Rojda', locale: 'en' } });
      if (!(key in routes)) return jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });
      const out = routes[key];
      return out instanceof Response ? out : jsonResponse(200, out);
    }),
  );
  return sent;
}

const open = (): void => {
  renderApp(
    <Routes>
      <Route path="/app/together" element={<TogetherPage />} />
    </Routes>,
    ['/app/together'],
  );
};

describe('learning together', () => {
  it('shows a circle’s goal and who learned, without ranking anyone', async () => {
    serve({ 'GET /me/together': view({ circles: [circle()] }) });
    open();
    expect(await screen.findByRole('heading', { name: 'Learn with your people' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: '3 of 8 lessons this week' })).toBeInTheDocument();
    expect(screen.getByText('Your part: about 4 lessons')).toBeInTheDocument();
    expect(screen.getByText(`Share one small goal each week. Reach it together and everyone who learned collects ${TOGETHER_GEWHER} gems. Miss it and nobody loses a thing.`)).toBeInTheDocument();
    expect(screen.getByText(/Berîvan/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Collect/ })).toBeNull();
  });

  it('collects the gems for a goal reached together', async () => {
    const reached = circle({ goal: goal({ progress: 8, done: true, claimable: true }) });
    const sent = serve({
      'GET /me/together': view({ circles: [reached] }),
      'POST /me/together/circles/c1/claim': { ...view({ circles: [circle({ goal: goal({ progress: 8, done: true, claimed: true }) })] }), granted: TOGETHER_GEWHER },
    });
    open();
    await userEvent.click(await screen.findByRole('button', { name: `Collect ${TOGETHER_GEWHER} gems` }));
    expect(sent.find((s) => s.key === 'POST /me/together/circles/c1/claim')?.body).toEqual({ week: '2026-12-14' });
    expect(await screen.findByText('Gems collected')).toBeInTheDocument();
    expect(snack).toHaveBeenCalledWith({ text: `Gems collected: ${TOGETHER_GEWHER}` });
  });

  it('starts a circle with the people picked, family first', async () => {
    const sent = serve({
      'GET /me/together': view(),
      'GET /me/together/people': {
        people: [
          { id: 'u3', username: 'diyar', name: 'Diyar', avatarUrl: null, family: false, full: false },
          { id: 'u2', username: 'berivan', name: 'Berîvan', avatarUrl: null, family: true, full: false },
          { id: 'u4', username: 'sara', name: 'Sara', avatarUrl: null, family: false, full: true },
        ],
      },
      'POST /me/together/circles': view({ circles: [circle({ people: [person('u1', 'Rojda', { you: true }), person('u2', 'Berîvan', { joined: false })] })], canStart: true }),
    });
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Start a circle' }));
    const family = await screen.findByRole('region', { name: 'Family' });
    expect(within(screen.getByRole('region', { name: 'Friends' })).getByRole('button', { name: /Sara/ })).toBeDisabled();
    await userEvent.click(within(family).getByRole('button', { name: /Berîvan/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Start the circle' }));
    expect(sent.find((s) => s.key === 'POST /me/together/circles')?.body).toEqual({ friends: ['u2'] });
    expect(await screen.findByRole('progressbar', { name: '3 of 8 lessons this week' })).toBeInTheDocument();
    // someone asked and not yet in is said in words under their name, not only by a fainter picture
    expect(screen.getByText('Asked')).toBeVisible();
  });

  it('cheers a friend’s milestone with a Kurdish word', async () => {
    const sent = serve({
      'GET /me/together': view({ milestones: [milestone] }),
      'POST /me/together/milestones/m1/cheer': { mine: 'piroz' },
    });
    open();
    expect(await screen.findByText('Berîvan has learned on 30 days')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Pîroz be!' }));
    expect(sent.find((s) => s.key === 'POST /me/together/milestones/m1/cheer')?.body).toEqual({ cheer: 'piroz' });
    expect(await screen.findByText('You said Pîroz be!')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pîroz be!' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('answers an ask to join', async () => {
    const asked = circle({ asked: true, askedBy: 'Berîvan', people: [person('u2', 'Berîvan'), person('u1', 'Rojda', { you: true, joined: false })] });
    const sent = serve({
      'GET /me/together': view({ circles: [asked] }),
      'POST /me/together/circles/c1/join': view({ circles: [circle()] }),
    });
    open();
    expect(await screen.findByText('Berîvan asked you to learn together')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(sent.find((s) => s.key === 'POST /me/together/circles/c1/join')?.body).toEqual({});
    expect(await screen.findByRole('progressbar', { name: '3 of 8 lessons this week' })).toBeInTheDocument();
  });

  it('says a refusal in the page’s own words', async () => {
    serve({
      'GET /me/together': view({ circles: [circle({ goal: goal({ progress: 8, done: true, claimable: true }) })] }),
      'POST /me/together/circles/c1/claim': jsonResponse(409, { code: 'TOGETHER_NOTHING_TO_CLAIM', message: 'nothing' }),
    });
    open();
    await userEvent.click(await screen.findByRole('button', { name: `Collect ${TOGETHER_GEWHER} gems` }));
    expect(await screen.findByRole('alert')).toHaveTextContent('There’s nothing to collect for that week.');
    expect(snack).not.toHaveBeenCalled();
  });

  it('offers a way to start and to find friends when there is no circle yet', async () => {
    serve({ 'GET /me/together': view() });
    open();
    expect(await screen.findByRole('heading', { name: 'Learn alongside someone' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Find friends' })).toHaveAttribute('href', '/app/friends');
    expect(screen.getByText('When friends or family reach a milestone, you can cheer them here.')).toBeInTheDocument();
  });
});

describe('the Learn page’s learning together card', () => {
  const card = (): void => {
    renderApp(
      <Routes>
        <Route path="/app" element={<TogetherCard />} />
      </Routes>,
      ['/app'],
    );
  };

  it('shows a circle’s week and leads to Learn together', async () => {
    serve({ 'GET /me/together': view({ circles: [circle()] }) });
    card();
    const link = await screen.findByRole('link', { name: /3 of 8 lessons this week/ });
    expect(link).toHaveAttribute('href', '/app/together');
  });

  it('stays away when there is nothing to see, or nothing it understands', async () => {
    const sent = serve({ 'GET /me/together': {} });
    card();
    await vi.waitFor(() => expect(sent.some((s) => s.key === 'GET /me/together')).toBe(true));
    expect(screen.queryByRole('link')).toBeNull();
  });
});
