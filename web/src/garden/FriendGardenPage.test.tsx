import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { GARDEN_FIRST_PATCH, VISIT_HELPS_GIVEN, VISIT_WATER_GEWHER, gardenGlimpse, newGarden, type FriendGardenAnswer } from '@kurda/shared';
import { FriendGardenPage } from './FriendGardenPage';
import { jsonResponse, renderApp } from '../test/utils';

/*
 * A friend’s garden against a stand-in server: the garden as it stands under its owner’s name, the drop on what is
 * thirsty, watering it for gems, leaving a kind word, the server’s refusals in the garden’s own words, and a garden
 * that may not be visited.
 */

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

const patch = { u: GARDEN_FIRST_PATCH.u, v: GARDEN_FIRST_PATCH.v };

/** Berîvan’s first garden as GET /gardens/:id answers it, with what the visitor has done there today on top. */
function visit(over: Partial<FriendGardenAnswer> = {}): FriendGardenAnswer {
  return {
    name: 'Berîvan',
    username: 'berivan',
    garden: gardenGlimpse(newGarden('oak', 'patch', 'well')),
    thirsty: [patch],
    reaction: null,
    watered: false,
    helpsLeft: VISIT_HELPS_GIVEN,
    gewher: 0,
    ...over,
  };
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
      const route = routes[key];
      const out = typeof route === 'function' ? (route as () => unknown)() : route;
      return out instanceof Response ? out : jsonResponse(200, out);
    }),
  );
  return sent;
}

const open = (): void => {
  renderApp(
    <Routes>
      <Route path="/app/gardens/:id" element={<FriendGardenPage />} />
    </Routes>,
    ['/app/gardens/f1'],
  );
};

describe('a friend’s garden', () => {
  it('shows the garden under its owner’s name and waters what is thirsty for gems', async () => {
    const sent = serve({
      'GET /gardens/f1': visit(),
      'POST /gardens/f1/water': visit({ thirsty: [], watered: true, helpsLeft: VISIT_HELPS_GIVEN - 1, gewher: VISIT_WATER_GEWHER }),
    });
    open();
    expect(await screen.findByRole('heading', { name: 'Baxçeyê Berîvan' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to Berîvan’s profile' })).toHaveAttribute('href', '/app/users/f1');
    expect(screen.getByText(`Tap a plant with a drop to water it. Gems for helping: ${VISIT_WATER_GEWHER}.`)).toBeInTheDocument();
    // Only what is thirsty carries the drop, and nothing here can be moved or bought.
    expect(document.querySelectorAll('.garden-ready.is-thirsty')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Seeds|Water everything/ })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Water Bacanê sor (Tomatoes)' }));
    expect(await screen.findByText(`Thank you for helping! Gems: +${VISIT_WATER_GEWHER}.`)).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /gardens/f1/water')?.body).toEqual(patch);
    // Watered once today, nothing is a button any more and no drop asks for more.
    expect(screen.queryByRole('button', { name: /Bacanê sor/ })).toBeNull();
    expect(document.querySelectorAll('.garden-ready.is-thirsty')).toHaveLength(0);
  });

  it('says a plant that is not thirsty is fine, without asking the server', async () => {
    const sent = serve({ 'GET /gardens/f1': visit() });
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Berû (Oak)' }));
    expect(screen.getByText('This one isn’t thirsty right now.')).toBeInTheDocument();
    expect(sent.some((s) => s.key === 'POST /gardens/f1/water')).toBe(false);
  });

  it('leaves one kind word, which shows as chosen', async () => {
    const sent = serve({ 'GET /gardens/f1': visit(), 'POST /gardens/f1/react': visit({ reaction: 'cozy' }) });
    open();
    const words = await screen.findByRole('group', { name: 'Leave a kind word' });
    expect(within(words).getAllByRole('button')).toHaveLength(4);
    await userEvent.click(within(words).getByRole('button', { name: 'So cozy here!' }));
    expect(await screen.findByText('Berîvan will see your kind word.')).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /gardens/f1/react')?.body).toEqual({ reaction: 'cozy' });
    expect(within(words).getByRole('button', { name: 'So cozy here!' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('says why a watering was refused in the garden’s words, and reads the garden again', async () => {
    let reads = 0;
    serve({
      'GET /gardens/f1': () => (++reads === 1 ? visit() : visit({ helpsLeft: 0 })),
      'POST /gardens/f1/water': jsonResponse(409, { code: 'GARDEN_HELPS_USED', message: 'no' }),
    });
    open();
    await userEvent.click(await screen.findByRole('button', { name: 'Water Bacanê sor (Tomatoes)' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You’ve helped all you can for today. Come back tomorrow.');
    await vi.waitFor(() => expect(reads).toBe(2));
    expect(screen.queryByRole('button', { name: /Bacanê sor/ })).toBeNull();
  });

  it('says plainly when a garden may not be visited', async () => {
    serve({ 'GET /gardens/f1': jsonResponse(404, { code: 'GARDEN_NOT_FOUND', message: 'no garden to visit there' }) });
    open();
    expect(await screen.findByText('You can’t visit this garden')).toBeInTheDocument();
    expect(screen.getByText('Only friends can visit each other’s gardens.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See your friends' })).toHaveAttribute('href', '/app/friends');
  });
});
