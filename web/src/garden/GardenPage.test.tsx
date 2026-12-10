import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { GARDEN_KINDS, POTION_GEWHER, TREE_CROP_DROPS, newGarden, nextLevel, pourGarden, thingView, type GardenAnswer, type GardenState } from '@kurda/shared';
import { GardenPage } from './GardenPage';
import { jsonResponse, renderApp } from '../test/utils';

/*
 * The garden page against a stand-in server built from the shared garden rules: the purse, the scene, watering,
 * picking a day’s gems and a tree’s crop, the seed shop and its potions, moving a thing and opening more land.
 */

afterEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

type Money = { gewher?: number; zer?: number; zerBuys?: boolean };

/** A garden as GET /me/garden and every action answer it, with what the action did on top. */
function answer(state: GardenState, money: Money = {}, over: Partial<GardenAnswer> = {}): GardenAnswer {
  return {
    garden: {
      level: state.level,
      water: state.water,
      earned: state.earned,
      poured: state.poured,
      things: state.things.map((x) => thingView(state, x)),
      next: nextLevel(state),
      gewher: money.gewher ?? 120,
      zer: money.zer ?? 0,
      zerBuys: money.zerBuys ?? false,
    },
    grew: [],
    ready: [],
    poured: 0,
    gewher: 0,
    zer: 0,
    placed: null,
    arrived: [],
    bagGift: null,
    ...over,
  };
}

/** A signed-in server answering "METHOD /path" with a JSON body, or a function of the request body. */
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
      return jsonResponse(200, typeof route === 'function' ? (route as (b: unknown) => unknown)(body) : route);
    }),
  );
  return sent;
}

/** A first garden: the oak sapling in the middle, the tomato patch beside it, and a lesson’s water held. */
const first = (): GardenState => newGarden('oak', 'patch');

describe('the garden page', () => {
  it('shows what is held and the garden, and waters everything with what lessons brought', async () => {
    const start = first();
    const poured = pourGarden(start, start.water);
    const sent = serve({
      'GET /me/garden': answer(start),
      'POST /me/garden/water': answer(poured.state, {}, { poured: poured.poured, grew: [] }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByRole('heading', { name: 'Baxçeyê Sêvanê' })).toBeInTheDocument();
    expect(screen.getByText('Sêvan’s garden')).toBeInTheDocument();
    const purse = await screen.findByRole('group', { name: 'What you hold' });
    expect(within(purse).getByText(`Water: ${start.water}`)).toBeInTheDocument();
    expect(within(purse).getByText('Gems: 120')).toBeInTheDocument();
    // A child or anyone the server does not let buy with Zêr sees no Zêr here.
    expect(within(purse).queryByText(/Zêr/)).toBeNull();
    expect(screen.getByRole('button', { name: /Berû \(Oak\)/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Water everything' }));
    expect(await screen.findByText(`Poured: ${poured.poured}.`)).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /me/garden/water')?.body).toEqual({ count: start.water });
  });

  it('says the one thing worth doing next, and points to a lesson when only water will do', async () => {
    const start = first();
    serve({ 'GET /me/garden': answer(start) });
    const { unmount } = renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByText('You have water to pour. It helps everything grow.')).toBeInTheDocument();
    unmount();
    const dry: GardenState = { ...start, water: 0 };
    serve({ 'GET /me/garden': answer(dry, { gewher: 0 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByText('Finish a lesson to bring more water.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start a lesson' })).toHaveAttribute('href', '/app/learn');
  });

  it('says once which keepsake came while the garden was away', async () => {
    const start = first();
    const kept: GardenState = { ...start, things: [...start.things, { id: 'k1', kind: 'flag', u: 3, v: 2, growth: 0, harvests: 0, held: 0 }] };
    serve({ 'GET /me/garden': answer(kept, {}, { arrived: ['k1'] }) });
    renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByText('A keepsake came to your garden: Al.')).toBeInTheDocument();
  });

  it('opens a harvest kind to say what it gathers a day, and picks the gems it has gathered', async () => {
    const ripe = GARDEN_KINDS.tomatoes.drops * 2;
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'tom', kind: 'tomatoes', u: 3, v: 3, growth: ripe, harvests: 0, held: 3 }] };
    const picked: GardenState = { ...ready, things: [{ ...ready.things[0]!, harvests: 1, held: 0 }] };
    const view = thingView(ready, ready.things[0]!);
    expect(view.ready).toBe(true);
    const sent = serve({
      'GET /me/garden': answer(ready),
      'POST /me/garden/harvest': answer(picked, { gewher: 120 + view.pays }, { gewher: view.pays }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Bacanê sor \(Tomatoes\)/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('heading', { name: 'Bacanê sor' })).toBeInTheDocument();
    expect(within(sheet).getByText('Harvest')).toBeInTheDocument();
    expect(within(sheet).getByText(`It gathers gems on each day you come: ${view.perDay} a day.`)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: `Pick: +${view.pays} gems` }));
    await waitFor(() => expect(screen.getAllByRole('status').some((s) => s.textContent?.includes(`+${view.pays} gems`))).toBe(true));
    expect(sent.find((s) => s.key === 'POST /me/garden/harvest')?.body).toEqual({ id: 'tom' });
    // Picked, the bed stays and says when more will come.
    expect(await within(sheet).findByText('More gems grow here on the next day you come.')).toBeInTheDocument();
  });

  it('picks a decoration tree’s crop, which brings no gems', async () => {
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'oak', kind: 'beru', u: 3, v: 3, growth: 999, harvests: 0, held: 0 }] };
    const view = thingView(ready, ready.things[0]!);
    expect(view.ready).toBe(true);
    expect(view.pays).toBe(0);
    serve({ 'GET /me/garden': answer(ready), 'POST /me/garden/harvest': answer(ready, {}, { zer: 15 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Berû \(Oak\)/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Decoration')).toBeInTheDocument();
    expect(within(sheet).getByText(/The oak of the Zagros/)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: 'Pick the crop' }));
    await waitFor(() => expect(screen.getAllByRole('status').some((s) => s.textContent?.includes('+15 Zêr'))).toBe(true));
    expect(screen.getAllByRole('status').some((s) => s.textContent?.includes('gems'))).toBe(false);
  });

  it('says how often a growing tree bears', async () => {
    const young: GardenState = { ...first(), water: 0, things: [{ id: 'oak', kind: 'beru', u: 3, v: 3, growth: 0, harvests: 0, held: 0 }] };
    serve({ 'GET /me/garden': answer(young) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Berû \(Oak\)/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(new RegExp(`bears a crop every ${TREE_CROP_DROPS} drops`))).toBeInTheDocument();
  });

  it('buys seeds with gems, says where they went, and says how many more gems a dearer kind needs', async () => {
    const start = first();
    const bought: GardenState = { ...start, things: [...start.things, { id: 'tul', kind: 'tulips', u: 3, v: 2, growth: 0, harvests: 0, held: 0 }] };
    const sent = serve({
      'GET /me/garden': answer(start, { gewher: 40 }),
      'POST /me/garden/buy': answer(bought, { gewher: 10 }, { placed: 'tul' }),
    });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    // Asked for from the Shop or a chest, the seed shop is open at once.
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    expect(within(shop).getByRole('heading', { name: 'Harvest' })).toBeInTheDocument();
    expect(within(shop).getByRole('heading', { name: 'Decoration' })).toBeInTheDocument();
    expect(within(shop).getByRole('heading', { name: 'Flowers' })).toBeInTheDocument();
    expect(within(shop).getAllByText(`+${GARDEN_KINDS.pumpkin.yields} a day`).length).toBeGreaterThan(0);
    const apple = within(shop).getByRole('button', { name: /^Buy Dara sêvê/ });
    expect(apple).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(within(shop).getByRole('button', { name: /^Buy Lale/ }));
    expect(await screen.findByText('Lale is in your garden.')).toBeInTheDocument();
    const buy = sent.find((s) => s.key === 'POST /me/garden/buy')?.body as { kind: string; requestId: string };
    expect(buy.kind).toBe('tulips');
    expect(buy.requestId).toEqual(expect.any(String));
  });

  it('sells a potion for gems from the seed shop, and shows the gems left', async () => {
    const start = first();
    const sent = serve({
      'GET /me/garden': answer(start, { gewher: 100 }),
      'GET /me/potions': { potions: 1 },
      'POST /me/potions/buy': { potions: 2, gewher: 100 - POTION_GEWHER },
    });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    expect(await within(shop).findByText('You have 1 of 3')).toBeInTheDocument();
    await userEvent.click(within(shop).getByRole('button', { name: `Buy a potion for ${POTION_GEWHER} gems` }));
    expect(await within(shop).findByText('Bought. It waits for your next lesson.')).toBeInTheDocument();
    expect(within(shop).getByText('You have 2 of 3')).toBeInTheDocument();
    expect(within(shop).getByText(`Gems: ${100 - POTION_GEWHER}`)).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /me/potions/buy')?.body).toEqual({ requestId: expect.any(String) });
  });

  it('moves a thing to the square chosen, and can be let go of', async () => {
    const start = first();
    const moved: GardenState = { ...start, things: [{ ...start.things[0]!, u: 2, v: 3 }] };
    const sent = serve({ 'GET /me/garden': answer(start), 'POST /me/garden/move': answer(moved) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Berû \(Oak\)/ }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Move' }));
    expect(await screen.findByText('Tap a square for Berû.')).toBeInTheDocument();
    // While moving, the garden’s own buttons step aside for its squares.
    expect(screen.queryByRole('button', { name: 'Water everything' })).toBeNull();
    const squares = screen.getAllByRole('button', { name: 'Move here' });
    expect(squares.length).toBeGreaterThan(0);
    await userEvent.click(squares[0]!);
    await waitFor(() => expect(sent.some((s) => s.key === 'POST /me/garden/move')).toBe(true));
    expect(sent.find((s) => s.key === 'POST /me/garden/move')?.body).toEqual(expect.objectContaining({ id: 'oak' }));
    expect(await screen.findByRole('button', { name: 'Water everything' })).toBeInTheDocument();
  });

  it('offers more land once enough lessons are done, for its price in gems', async () => {
    const early = first();
    serve({ 'GET /me/garden': answer(early) });
    const { unmount } = renderApp(<GardenPage />, ['/app/garden']);
    const land = await screen.findByRole('region', { name: 'More land' });
    expect(within(land).getAllByText(/Lessons still to go:/).length).toBeGreaterThan(0);
    expect(within(land).getByRole('button', { name: /Open:/ })).toHaveAttribute('aria-disabled', 'true');
    unmount();

    const ready: GardenState = { ...early, earned: 10_000 };
    const next = nextLevel(ready)!;
    const sent = serve({ 'GET /me/garden': answer(ready, { gewher: next.price }), 'POST /me/garden/open': answer({ ...ready, level: 2 }, { gewher: 0 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    const open = await screen.findByRole('region', { name: 'More land' });
    await userEvent.click(within(open).getByRole('button', { name: `Open: ${next.price}` }));
    expect(await screen.findByText('New land is open.')).toBeInTheDocument();
    expect(sent.some((s) => s.key === 'POST /me/garden/open')).toBe(true);
  });
});
