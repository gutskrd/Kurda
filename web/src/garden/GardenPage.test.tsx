import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  CIRCLE_WORKS,
  GARDEN_KINDS,
  GARDEN_MOST,
  GARDEN_PICTURES,
  GARDEN_THEME_KINDS,
  GARDEN_TILE_PRICES,
  GARDEN_VISITORS,
  LANDING_ORDER,
  POTION_GEWHER,
  TREE_CROP_DROPS,
  VISITOR_BEAUTY,
  WELL_HURRY,
  WELL_LEVELS,
  fetchWater,
  hurryPrice,
  isOpen,
  lookOf,
  moveThing,
  newGarden,
  nextLevel,
  noTileStock,
  pourGarden,
  raiseThing,
  squareMiddle,
  thingView,
  cropGewherOf,
  topLevelOf,
  wellOf,
  wellReadyIn,
  zerForGems,
  zerPriceOf,
  type GardenAnswer,
  type GardenState,
  type MyGarden,
} from '@kurda/shared';
import { GardenPage } from './GardenPage';
import { setCalmGarden } from './calm';
import { jsonResponse, renderApp } from '../test/utils';

/*
 * The garden page against a stand-in server built from the shared garden rules: the purse, the scene, fetching water
 * from the well or at once for gems, watering, picking a day’s gems and a tree’s crop, the seed shop and its potions,
 * moving a thing and opening more land, raising a thing a level, laying paths, the goals, the rain that welcomes a
 * learner back, the visitors, the places below the garden, paying in Zêr, the looks, the gift flower, the first week and the friends who came by.
 */

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
  setCalmGarden(false);
});

/** The stand-in server’s clock: answers count the well’s rest from here. */
const NOW = Date.now();
const MIN = 60_000;

/** jsdom has no PointerEvent: a mouse event that says which pointer it was, what kind, and that it is the main one. */
class TestPointerEvent extends MouseEvent {
  constructor(type: string, init: PointerEventInit = {}) {
    super(type, init);
    Object.defineProperty(this, 'pointerId', { value: init.pointerId ?? 1, configurable: true });
    Object.defineProperty(this, 'pointerType', { value: init.pointerType ?? 'mouse', configurable: true });
    Object.defineProperty(this, 'isPrimary', { value: true, configurable: true });
  }
}
beforeAll(() => {
  if (!('PointerEvent' in window)) Object.defineProperty(window, 'PointerEvent', { value: TestPointerEvent, configurable: true });
});

type Money = { gewher?: number; zer?: number; zerBuys?: boolean };
/** What a garden says beside its things: its floor, whether today’s lesson woke it, any rain, its looks and its gift. */
type Beside = Partial<Pick<MyGarden, 'tiles' | 'tileStock' | 'woke' | 'rain' | 'theme' | 'themes' | 'gift' | 'days' | 'visits' | 'today' | 'festival'>>;

/** A garden as GET /me/garden and every action answer it, with what the action did on top. */
function answer(state: GardenState, money: Money = {}, over: Partial<GardenAnswer> = {}, beside: Beside = {}): GardenAnswer {
  const well = wellOf(state);
  const readyIn = wellReadyIn(state, NOW);
  return {
    garden: {
      level: state.level,
      water: state.water,
      poured: state.poured,
      things: state.things.map((x) => thingView(state, x, NOW)),
      well: well ? { id: well.id, ...WELL_LEVELS[well.level - 1]!, readyIn, hurry: hurryPrice(readyIn) } : null,
      next: nextLevel(state),
      gewher: money.gewher ?? 120,
      zer: money.zer ?? 0,
      zerBuys: money.zerBuys ?? false,
      tiles: [],
      tileStock: noTileStock(),
      ...beside,
    },
    grew: [],
    ready: [],
    poured: 0,
    gewher: 0,
    zer: 0,
    placed: null,
    arrived: [],
    bagGift: null,
    water: 0,
    ...over,
  };
}

/**
 * A signed-in server answering "METHOD /path" with a JSON body, or a function of the request body; a function may
 * answer with a whole Response, for a refusal, or throw, for a request that never arrived.
 */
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
      if (key === 'GET /me' && !(key in routes)) return jsonResponse(200, { user: { id: 'u1', username: 'rojda', displayName: 'Rojda', locale: 'en' } });
      if (!(key in routes)) return jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });
      const route = routes[key];
      const out = typeof route === 'function' ? (route as (b: unknown) => unknown)(body) : route;
      return out instanceof Response ? out : jsonResponse(200, out);
    }),
  );
  return sent;
}

/** A first garden: the oak sapling in the middle, the tomato patch beside it, and the well beside that, full. */
const first = (): GardenState => newGarden('oak', 'patch', 'well');

/** A garden whose well was fetched `ago` minutes before the server’s now, its water still held. */
function fetched(state: GardenState = first(), ago = 0): GardenState {
  const done = fetchWater(state, NOW - ago * MIN);
  if (typeof done === 'string') throw new Error(done);
  return done.state;
}

describe('the garden page', () => {
  it('shows what is held and the garden, and waters everything with what the well gave', async () => {
    const start = fetched();
    const poured = pourGarden(start, start.water);
    const sent = serve({
      'GET /me/garden': answer(start),
      'POST /me/garden/water': answer(poured.state, {}, { poured: poured.poured, grew: [] }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByRole('heading', { name: 'Baxçeyê te' })).toBeInTheDocument();
    expect(screen.getByText('Your garden')).toBeInTheDocument();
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

  it('lets a grown tree lean in the wind, and holds it still in a calm garden', async () => {
    const grown = answer(first());
    grown.garden.things = grown.garden.things.map((x) => (x.kind === 'beru' ? { ...x, stage: 2 } : x));
    serve({ 'GET /me/garden': grown });
    const { unmount } = renderApp(<GardenPage />, ['/app/garden']);
    const oak = await screen.findByRole('button', { name: /Berû \(Oak\)/ });
    const picture = oak.querySelector('.garden-picture') as HTMLElement;
    expect(picture.className).toContain('is-swaying');
    expect(picture.style.getPropertyValue('--sway-a')).toMatch(/deg$/);
    // The well and the patch stand still.
    expect(document.querySelectorAll('.garden-picture.is-swaying')).toHaveLength(1);
    unmount();

    setCalmGarden(true);
    renderApp(<GardenPage />, ['/app/garden']);
    const still = await screen.findByRole('button', { name: /Berû \(Oak\)/ });
    expect(still.querySelector('.garden-picture')?.className).not.toContain('is-swaying');
  });

  it('says the one thing worth doing next: pour, wait for the well, or learn', async () => {
    const steps: Array<[GardenState, string, boolean]> = [
      [fetched(), 'You have water to pour. It helps everything grow.', false],
      [{ ...fetched(), water: 0 }, 'The well is filling. Lessons meanwhile earn gems.', true],
      [{ ...first(), things: first().things.filter((x) => x.kind === 'well') }, 'Finish a lesson to earn gems for your garden.', true],
    ];
    for (const [state, words, learn] of steps) {
      serve({ 'GET /me/garden': answer(state, { gewher: 0 }) });
      const { unmount } = renderApp(<GardenPage />, ['/app/garden']);
      expect(await screen.findByText(words)).toBeInTheDocument();
      if (learn) expect(screen.getByRole('link', { name: 'Start a lesson' })).toHaveAttribute('href', '/app/learn');
      else expect(screen.queryByRole('link', { name: 'Start a lesson' })).toBeNull();
      unmount();
    }
  });

  it('leaves a full well to say so on its own card, with the button to fetch it', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 0 }) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    const card = (await screen.findByRole('heading', { name: 'Bîr' })).closest('section')!;
    expect(within(card).getByText('Full: 4 buckets to fetch.')).toBeInTheDocument();
    expect(within(card).getByRole('button', { name: 'Fetch water' })).toBeInTheDocument();
    expect(container.querySelector('.garden-step:not(.garden-woke)')).toBeNull();
  });

  it('says once which keepsake came while the garden was away', async () => {
    const start = first();
    const kept: GardenState = { ...start, things: [...start.things, { id: 'k1', kind: 'flag', u: 3, v: 2, growth: 0, harvests: 0, held: 0, level: 1 }] };
    serve({ 'GET /me/garden': answer(kept, {}, { arrived: ['k1'] }) });
    renderApp(<GardenPage />, ['/app/garden']);
    // A keepsake makes the garden beautiful enough for its first visitor, greeted in the same line.
    expect(await screen.findByText('A keepsake came to your garden: Al. Butterflies came to visit!')).toBeInTheDocument();
  });

  it('picks what is ready with one tap, without opening its card, and opens it on the next to say what it gathers a day', async () => {
    const ripe = GARDEN_KINDS.tomatoes.drops * 2;
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'tom', kind: 'tomatoes', u: 3, v: 3, growth: ripe, harvests: 0, held: 3, level: 1 }] };
    const picked: GardenState = { ...ready, things: [{ ...ready.things[0]!, harvests: 1, held: 0 }] };
    const view = thingView(ready, ready.things[0]!, NOW);
    expect(view.ready).toBe(true);
    const sent = serve({
      'GET /me/garden': answer(ready),
      'POST /me/garden/harvest': answer(picked, { gewher: 120 + view.pays }, { gewher: view.pays }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Bacanê sor \(Tomatoes\)/ }));
    await waitFor(() => expect(screen.getAllByRole('status').some((s) => s.textContent?.includes(`+${view.pays} gems`))).toBe(true));
    expect(sent.find((s) => s.key === 'POST /me/garden/harvest')?.body).toEqual({ id: 'tom' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(screen.getByRole('group', { name: 'What you hold' })).getByText(`Gems: ${120 + view.pays}`)).toBeInTheDocument();
    // Picked, the bed opens on the next tap, and says when more will come.
    await userEvent.click(screen.getByRole('button', { name: /Bacanê sor \(Tomatoes\)/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByRole('heading', { name: 'Bacanê sor' })).toBeInTheDocument();
    expect(within(sheet).getByText('Harvest')).toBeInTheDocument();
    expect(within(sheet).getByText('More gems grow here on the next day you learn.')).toBeInTheDocument();
    expect(sent.filter((s) => s.key === 'POST /me/garden/harvest')).toHaveLength(1);
  });

  it('picks from its card a thing that came ready while the card was open', async () => {
    const start = fetched();
    const ripe: GardenState = {
      ...start,
      water: start.water - 1,
      things: start.things.map((x) => (x.id === 'patch' ? { ...x, growth: GARDEN_KINDS.tomatoes.drops * 2, held: 3 } : x)),
    };
    const view = thingView(ripe, ripe.things.find((x) => x.id === 'patch')!, NOW);
    expect(view.ready).toBe(true);
    const picked: GardenState = { ...ripe, things: ripe.things.map((x) => (x.id === 'patch' ? { ...x, held: 0, harvests: 1 } : x)) };
    const sent = serve({
      'GET /me/garden': answer(start),
      'POST /me/garden/water': answer(ripe, {}, { poured: 1, ready: ['patch'] }),
      'POST /me/garden/harvest': answer(picked, { gewher: 120 + view.pays }, { gewher: view.pays }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Bacanê sor \(Tomatoes\)/ }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(within(sheet).getByRole('button', { name: 'Water this' }));
    expect(await within(sheet).findByText(`It gathers gems on each day you learn: ${view.perDay} a day.`)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: `Pick: +${view.pays} gems` }));
    await waitFor(() => expect(sent.find((s) => s.key === 'POST /me/garden/harvest')?.body).toEqual({ id: 'patch' }));
    // What it bore bursts out of its picture in the sheet, where the eye is.
    expect(sheet.querySelector('.garden-detail-figure .garden-burst')).not.toBeNull();
  });

  it('picks a decoration tree’s crop with one tap, for its gems and a member’s Zêr, said on the garden', async () => {
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'oak', kind: 'beru', u: 3, v: 3, growth: 999, harvests: 0, held: 0, level: 1 }] };
    const view = thingView(ready, ready.things[0]!, NOW);
    expect(view.ready).toBe(true);
    expect(view.pays).toBe(cropGewherOf('beru'));
    serve({ 'GET /me/garden': answer(ready), 'POST /me/garden/harvest': answer(ready, {}, { gewher: view.pays, zer: 15 }) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Berû \(Oak\)/ }));
    await waitFor(() => expect(container.querySelector('.garden-stage > .garden-note')?.textContent).toContain(`+${view.pays} gems`));
    expect(container.querySelector('.garden-stage > .garden-note')?.textContent).toContain('+15 Zêr');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says a crop picked past the day’s few pays its gems again tomorrow', async () => {
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'oak', kind: 'beru', u: 3, v: 3, growth: 999, harvests: 0, held: 0, level: 1 }] };
    serve({ 'GET /me/garden': answer(ready), 'POST /me/garden/harvest': answer(ready, {}, { cropLater: true }) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Berû \(Oak\)/ }));
    expect(await screen.findByText('Your trees’ gems for today are picked. Crops pay gems again tomorrow.')).toBeInTheDocument();
  });

  it('opens the card of a tree still growing on a tap, sends nothing, and says how often it bears', async () => {
    const young: GardenState = { ...first(), water: 0, things: [{ id: 'oak', kind: 'beru', u: 3, v: 3, growth: 0, harvests: 0, held: 0, level: 1 }] };
    const sent = serve({ 'GET /me/garden': answer(young) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Berû \(Oak\)/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText('Decoration')).toBeInTheDocument();
    expect(within(sheet).getByText(/The oak of the Zagros/)).toBeInTheDocument();
    expect(within(sheet).getByText(new RegExp(`bears a crop every ${TREE_CROP_DROPS} buckets`))).toBeInTheDocument();
    expect(sent.some((s) => s.key.startsWith('POST /me/garden'))).toBe(false);
  });

  it('buys seeds with gems, says where they went, and says how many more gems a dearer kind needs', async () => {
    const start = first();
    const bought: GardenState = { ...start, things: [...start.things, { id: 'tul', kind: 'tulips', u: 3, v: 2, growth: 0, harvests: 0, held: 0, level: 1 }] };
    const sent = serve({
      'GET /me/garden': answer(start, { gewher: 40 }),
      'POST /me/garden/buy': answer(bought, { gewher: 10 }, { placed: 'tul' }),
    });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    // Asked for from the Shop or a chest, the seed shop is open at once.
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    // It opens on what gathers gems, each kind saying how many a day.
    expect(within(shop).getByRole('tab', { name: 'Harvest', selected: true })).toBeInTheDocument();
    expect(within(shop).getByRole('heading', { name: 'Harvest' })).toBeInTheDocument();
    expect(within(shop).getAllByText(`+${GARDEN_KINDS.pumpkin.yields} a day`).length).toBeGreaterThan(0);
    const apple = within(shop).getByRole('button', { name: /^Buy Dara sêvê/ });
    expect(apple).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(within(shop).getByRole('tab', { name: 'Flowers' }));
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
    await userEvent.click(within(shop).getByRole('tab', { name: 'Potions' }));
    expect(within(shop).getByRole('heading', { name: 'Potions' })).toBeInTheDocument();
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
    const squares = screen.getAllByRole('button', { name: /^Move here, row \d, column \d$/ });
    expect(squares.length).toBeGreaterThan(0);
    await userEvent.click(squares[0]!);
    await waitFor(() => expect(sent.some((s) => s.key === 'POST /me/garden/move')).toBe(true));
    expect(sent.find((s) => s.key === 'POST /me/garden/move')?.body).toEqual(expect.objectContaining({ id: 'oak' }));
    expect(await screen.findByRole('button', { name: 'Water everything' })).toBeInTheDocument();
  });

  it('carries a thing to another square with the mouse, shown there at once, without opening it', async () => {
    const start = first();
    const oak = start.things.find((x) => x.id === 'oak')!;
    const ring = [[2, 2], [2, 3], [2, 4], [3, 2], [3, 4], [4, 2], [4, 3], [4, 4]] as const;
    const free = ring.find(([u, v]) => isOpen(u, v, start.level) && !start.things.some((x) => x.u === u && x.v === v))!;
    const moved = moveThing(start, 'oak', [free[0], free[1]]) as GardenState;
    const sent = serve({ 'GET /me/garden': answer(start), 'POST /me/garden/move': answer(moved) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    const button = await screen.findByRole('button', { name: /Berû \(Oak\)/ });
    const camera = container.querySelector<HTMLElement>('.garden-camera')!;
    // The scene drawn at its painted size, so a point of the window is a point of the painting.
    vi.spyOn(camera, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 360, bottom: 460, width: 360, height: 460, x: 0, y: 0, toJSON: () => ({}) });
    const [x, y] = squareMiddle(oak.u!, oak.v!);
    const [tx, ty] = squareMiddle(free[0], free[1]);
    const from = button.style.left;
    fireEvent.pointerDown(camera, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 });
    fireEvent.pointerMove(camera, { clientX: x + 8, clientY: y, pointerId: 1, pointerType: 'mouse' });
    // Lifted, the open squares show, and the thing leaves its own.
    expect(container.querySelector('.garden-targets')).not.toBeNull();
    expect(button).toHaveClass('is-carried');
    fireEvent.pointerMove(camera, { clientX: tx, clientY: ty, pointerId: 1, pointerType: 'mouse' });
    expect(container.querySelector('.garden-target.is-over')).not.toBeNull();
    fireEvent.pointerUp(camera, { clientX: tx, clientY: ty, pointerId: 1, pointerType: 'mouse' });
    fireEvent.click(camera, { clientX: tx, clientY: ty });
    expect(container.querySelector('.garden-targets')).toBeNull();
    expect(screen.getByRole('button', { name: /Berû \(Oak\)/ }).style.left).not.toBe(from);
    await waitFor(() => expect(sent.find((s) => s.key === 'POST /me/garden/move')?.body).toEqual({ id: 'oak', u: free[0], v: free[1] }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('refuses a square something else stands on when moving by choosing, and stays ready for another', async () => {
    const start = first();
    const sent = serve({ 'GET /me/garden': answer(start) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Berû \(Oak\)/ }));
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Move' }));
    const taken = await screen.findByRole('button', { name: 'Bacanê sor stands here' });
    expect(taken).toHaveAttribute('aria-disabled', 'true');
    expect(taken).toHaveClass('is-taken');
    // The oak’s own square is free to it; the patch and the well stand on theirs.
    expect(screen.getAllByRole('button', { name: /stands here$/ })).toHaveLength(2);
    await userEvent.click(taken);
    expect(container.querySelector('.garden-refused')).not.toBeNull();
    expect(await screen.findByText(/already stands there\. Berû stays where it was\./)).toBeInTheDocument();
    expect(screen.getByText('Tap a square for Berû.')).toBeInTheDocument();
    expect(sent.some((s) => s.key === 'POST /me/garden/move')).toBe(false);
  });

  it('shows red over a square something else stands on, and sends a thing let go there straight home', async () => {
    const start = first();
    const oak = start.things.find((x) => x.id === 'oak')!;
    const patch = start.things[1]!;
    const sent = serve({ 'GET /me/garden': answer(start) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    const button = await screen.findByRole('button', { name: /Berû \(Oak\)/ });
    const camera = container.querySelector<HTMLElement>('.garden-camera')!;
    vi.spyOn(camera, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 360, bottom: 460, width: 360, height: 460, x: 0, y: 0, toJSON: () => ({}) });
    const [x, y] = squareMiddle(oak.u!, oak.v!);
    const [tx, ty] = squareMiddle(patch.u!, patch.v!);
    const from = button.style.left;
    fireEvent.pointerDown(camera, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 });
    fireEvent.pointerMove(camera, { clientX: x + 8, clientY: y, pointerId: 1, pointerType: 'mouse' });
    fireEvent.pointerMove(camera, { clientX: tx, clientY: ty, pointerId: 1, pointerType: 'mouse' });
    // Over it, the square is red and a sign by the thing says no, so the colour is never all there is.
    expect(container.querySelector('.garden-target.is-taken.is-over')).not.toBeNull();
    expect(container.querySelector('.garden-targets .garden-red')).not.toBeNull();
    expect(container.querySelector('.garden-carried.is-blocked .garden-blocked')).not.toBeNull();
    fireEvent.pointerUp(camera, { clientX: tx, clientY: ty, pointerId: 1, pointerType: 'mouse' });
    expect(container.querySelector('.garden-refused .garden-red')).not.toBeNull();
    expect(container.querySelector('.garden-thing.is-hopping')).not.toBeNull();
    expect(button).not.toHaveClass('is-carried');
    expect(button.style.left).toBe(from);
    expect(await screen.findByText(/already stands there\. Berû stays where it was\./)).toBeInTheDocument();
    expect(sent.some((s) => s.key === 'POST /me/garden/move')).toBe(false);
  });

  it('puts a carried thing back where it was when it is let go over the same square or off the land', async () => {
    const start = first();
    const oak = start.things.find((x) => x.id === 'oak')!;
    const sent = serve({ 'GET /me/garden': answer(start) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    const button = await screen.findByRole('button', { name: /Berû \(Oak\)/ });
    const camera = container.querySelector<HTMLElement>('.garden-camera')!;
    vi.spyOn(camera, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 360, bottom: 460, width: 360, height: 460, x: 0, y: 0, toJSON: () => ({}) });
    const [x, y] = squareMiddle(oak.u!, oak.v!);
    const from = button.style.left;
    for (const [ex, ey] of [[x + 2, y], [10, 10]] as const) {
      fireEvent.pointerDown(camera, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 });
      fireEvent.pointerMove(camera, { clientX: x + 8, clientY: y, pointerId: 1, pointerType: 'mouse' });
      fireEvent.pointerMove(camera, { clientX: ex, clientY: ey, pointerId: 1, pointerType: 'mouse' });
      fireEvent.pointerUp(camera, { clientX: ex, clientY: ey, pointerId: 1, pointerType: 'mouse' });
      expect(button).not.toHaveClass('is-carried');
      expect(button.style.left).toBe(from);
    }
    expect(sent.some((s) => s.key === 'POST /me/garden/move')).toBe(false);
  });

  it('sends a thing let go over land not yet open back home, flashing that square and saying why', async () => {
    const start = first();
    const oak = start.things.find((x) => x.id === 'oak')!;
    const sent = serve({ 'GET /me/garden': answer(start) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    const button = await screen.findByRole('button', { name: /Berû \(Oak\)/ });
    const camera = container.querySelector<HTMLElement>('.garden-camera')!;
    vi.spyOn(camera, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 360, bottom: 460, width: 360, height: 460, x: 0, y: 0, toJSON: () => ({}) });
    expect(isOpen(0, 0, start.level)).toBe(false);
    const [x, y] = squareMiddle(oak.u!, oak.v!);
    const [cx, cy] = squareMiddle(0, 0);
    const from = button.style.left;
    fireEvent.pointerDown(camera, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 });
    fireEvent.pointerMove(camera, { clientX: x + 8, clientY: y, pointerId: 1, pointerType: 'mouse' });
    fireEvent.pointerMove(camera, { clientX: cx, clientY: cy, pointerId: 1, pointerType: 'mouse' });
    fireEvent.pointerUp(camera, { clientX: cx, clientY: cy, pointerId: 1, pointerType: 'mouse' });
    expect(button.style.left).toBe(from);
    expect(container.querySelector('.garden-refusal')).not.toBeNull();
    expect(container.querySelector('.garden-stage > .garden-note')?.textContent).toBe(
      'Things stand only on your open land, the lit squares. Open more land to set them further out.',
    );
    expect(sent.some((s) => s.key === 'POST /me/garden/move')).toBe(false);
  });

  it('offers more land once enough water has been poured, for its price in gems', async () => {
    const early = first();
    serve({ 'GET /me/garden': answer(early) });
    const { unmount } = renderApp(<GardenPage />, ['/app/garden']);
    const land = await screen.findByRole('region', { name: 'More land' });
    expect(within(land).getAllByText(`Buckets still to pour: ${nextLevel(early)!.dropsLeft}`).length).toBeGreaterThan(0);
    expect(within(land).getByRole('button', { name: /Open:/ })).toHaveAttribute('aria-disabled', 'true');
    unmount();

    const ready: GardenState = { ...early, poured: 10_000 };
    const next = nextLevel(ready)!;
    const sent = serve({ 'GET /me/garden': answer(ready, { gewher: next.price }), 'POST /me/garden/open': answer({ ...ready, level: 2 }, { gewher: 0 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    const open = await screen.findByRole('region', { name: 'More land' });
    await userEvent.click(within(open).getByRole('button', { name: `Open: ${next.price}` }));
    // The wider garden may bring its first visitor, greeted in the same line, so the note is read where it stands now.
    await waitFor(() => expect(screen.getByText(/^New land is open\./)).toBeInTheDocument());
    expect(sent.some((s) => s.key === 'POST /me/garden/open')).toBe(true);
  });
});

describe('pointing the way', () => {
  it('points at the thing the next step is done on, and at no other, and steps aside while its card is open', async () => {
    const start = first();
    const oak = start.things.find((x) => x.id === 'oak')!;
    const ready: GardenState = { ...start, water: 0, things: [oak, { id: 'tom', kind: 'tomatoes', u: 4, v: 3, growth: GARDEN_KINDS.tomatoes.drops * 2, harvests: 0, held: 3, level: 1 }] };
    serve({ 'GET /me/garden': answer(ready) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByText('Something is ready. Tap its sign to pick it.')).toBeInTheDocument();
    const marks = container.querySelectorAll<HTMLElement>('.garden-point-mark');
    const rings = container.querySelectorAll<HTMLElement>('.garden-point-ring');
    expect(marks).toHaveLength(1);
    expect(rings).toHaveLength(1);
    // Over the tomato bed’s square, not the oak’s beside it, and never read out.
    const [x] = squareMiddle(4, 3);
    expect(x).not.toBe(squareMiddle(oak.u!, oak.v!)[0]);
    expect(marks[0]!.style.left).toBe(`${(x / 360) * 100}%`);
    expect(rings[0]!.style.left).toBe(`${((x - 23) / 360) * 100}%`);
    expect(marks[0]).toHaveAttribute('aria-hidden', 'true');
    expect(rings[0]).toHaveAttribute('aria-hidden', 'true');
    await userEvent.click(screen.getByRole('button', { name: /Berû \(Oak\)/ }));
    await screen.findByRole('dialog');
    expect(container.querySelector('.garden-point-mark')).toBeNull();
    expect(container.querySelector('.garden-point-ring')).toBeNull();
  });

  it('keeps the dock’s Water button named for watering everything, with the water held on it, glowing when pouring is next', async () => {
    const start = fetched();
    const kept: GardenState = { ...start, things: [...start.things, { id: 'k1', kind: 'flag', u: null, v: null, growth: 0, harvests: 0, held: 0, level: 1 }] };
    serve({ 'GET /me/garden': answer(kept) });
    renderApp(<GardenPage />, ['/app/garden']);
    const water = await screen.findByRole('button', { name: 'Water everything' });
    expect(water).toHaveClass('garden-dock-button', 'is-next');
    expect(within(water).getByText('Water')).toBeInTheDocument();
    expect(within(water).getByText(String(start.water))).toHaveClass('garden-dock-badge');
    // The shed keeps its count in its name, and shows it on its button.
    const shed = screen.getByRole('button', { name: 'Shed: 1' });
    expect(within(shed).getByText('1')).toHaveClass('garden-dock-badge');
    expect(screen.getByRole('button', { name: 'Seeds' })).not.toHaveClass('is-next');
  });

  it('keeps Water in reach with nothing to pour, and says why', async () => {
    serve({ 'GET /me/garden': answer({ ...fetched(), water: 0 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    const water = await screen.findByRole('button', { name: 'Water everything' });
    expect(water).toHaveAttribute('aria-disabled', 'true');
    expect(water).toHaveAccessibleDescription('Fetch water at the well first.');
    expect(within(water).getByText('0')).toHaveClass('garden-dock-badge');
  });

  it('lights up Seeds when planting is the next step, and points at nothing in the garden', async () => {
    const bare: GardenState = { ...first(), things: first().things.filter((x) => x.kind === 'well') };
    serve({ 'GET /me/garden': answer(bare, { gewher: 120 }) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByText('Your gems can buy something new. Look in Seeds.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Seeds' })).toHaveClass('is-next');
    expect(screen.getByRole('button', { name: 'Water everything' })).not.toHaveClass('is-next');
    expect(container.querySelector('.garden-point-mark')).toBeNull();
  });
});

describe('the well', () => {
  const rest = WELL_LEVELS[0]!.rest;

  it('fetches the full well’s water, then counts down to full again with the gems that would fetch it now', async () => {
    const start = first();
    const after = fetched(start);
    const sent = serve({ 'GET /me/garden': answer(start), 'POST /me/garden/fetch': answer(after, {}, { water: WELL_LEVELS[0]!.drops }) });
    renderApp(<GardenPage />, ['/app/garden']);
    const card = await screen.findByRole('region', { name: 'Bîr' });
    expect(within(card).getByText(`Full: ${WELL_LEVELS[0]!.drops} buckets to fetch.`)).toBeInTheDocument();
    // The full well carries a sign in the scene, and its words say so.
    expect(screen.getByRole('button', { name: 'Bîr (Well), Full' })).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: 'Fetch water' }));
    expect(await screen.findByText(`+${WELL_LEVELS[0]!.drops} buckets from the well.`)).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /me/garden/fetch')?.body).toEqual({ requestId: expect.any(String) });
    expect(within(screen.getByRole('group', { name: 'What you hold' })).getByText(`Water: ${WELL_LEVELS[0]!.drops}`)).toBeInTheDocument();
    expect(within(card).getByRole('timer')).toHaveTextContent(/^Fills again in \u2066\d:\d\d:\d\d\u2069$/);
    const price = WELL_HURRY.find((h) => h.within >= rest)!.gewher;
    expect(within(card).getByRole('button', { name: `Fetch now for ${price} gems` })).toBeInTheDocument();
  });

  it('lowers the price as the wait runs down, and reads the garden again once the well is full', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // Five minutes and two seconds still to rest: two gems now, one a few seconds on.
    const resting: GardenState = { ...fetched(), fetchedAt: NOW - rest * MIN + 5 * MIN + 2000 };
    const sent = serve({ 'GET /me/garden': answer(resting) });
    renderApp(<GardenPage />, ['/app/garden']);
    const card = await screen.findByRole('region', { name: 'Bîr' });
    expect(within(card).getByRole('button', { name: 'Fetch now for 2 gems' })).toBeInTheDocument();
    expect(within(card).getByRole('timer')).toHaveTextContent(/5:0[12]/);
    await act(() => vi.advanceTimersByTimeAsync(3500));
    expect(within(card).getByRole('button', { name: 'Fetch now for 1 gem' })).toBeInTheDocument();
    expect(within(card).getByRole('timer')).toHaveTextContent(/4:5\d/);
    expect(sent.filter((s) => s.key === 'GET /me/garden')).toHaveLength(1);
    await act(() => vi.advanceTimersByTimeAsync(5 * MIN));
    await waitFor(() => expect(sent.filter((s) => s.key === 'GET /me/garden')).toHaveLength(2));
  });

  it('fetches at once for the gems shown, and says calmly when the price has changed', async () => {
    const resting = fetched(first(), 30);
    const price = hurryPrice(wellReadyIn(resting, NOW));
    const sent = serve({
      'GET /me/garden': answer(resting, { gewher: 50 }),
      'POST /me/garden/fetch': () => jsonResponse(409, { code: 'GARDEN_HURRY_PRICE', message: 'price' }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    const card = await screen.findByRole('region', { name: 'Bîr' });
    await userEvent.click(within(card).getByRole('button', { name: `Fetch now for ${price} gems` }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The price has changed. Look again before you pay.');
    expect(sent.find((s) => s.key === 'POST /me/garden/fetch')?.body).toEqual({ requestId: expect.any(String), pay: price });
    expect(sent.filter((s) => s.key === 'GET /me/garden')).toHaveLength(2);
  });

  it('keeps fetching now in reach but says how many more gems are needed', async () => {
    const resting = fetched(first(), 0);
    const price = hurryPrice(wellReadyIn(resting, NOW));
    serve({ 'GET /me/garden': answer(resting, { gewher: price - 2 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    const card = await screen.findByRole('region', { name: 'Bîr' });
    const now = within(card).getByRole('button', { name: `Fetch now for ${price} gems` });
    expect(now).toHaveAttribute('aria-disabled', 'true');
    expect(now).toHaveAccessibleDescription('2 more gems needed. Lessons earn them.');
  });

  it('tries a fetch that never arrived again with the same request key, so it is paid once', async () => {
    const resting = fetched(first(), 60);
    const price = hurryPrice(wellReadyIn(resting, NOW));
    let tries = 0;
    const sent = serve({
      'GET /me/garden': answer(resting, { gewher: 50 }),
      'POST /me/garden/fetch': () => {
        tries += 1;
        if (tries === 1) throw new TypeError('offline');
        return answer({ ...resting, water: resting.water + WELL_LEVELS[0]!.drops, fetchedAt: NOW }, { gewher: 50 - price }, { water: WELL_LEVELS[0]!.drops });
      },
    });
    renderApp(<GardenPage />, ['/app/garden']);
    const card = await screen.findByRole('region', { name: 'Bîr' });
    await userEvent.click(within(card).getByRole('button', { name: `Fetch now for ${price} gems` }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    await userEvent.click(within(card).getByRole('button', { name: /^Fetch now for/ }));
    expect(await screen.findByText(`+${WELL_LEVELS[0]!.drops} buckets from the well.`)).toBeInTheDocument();
    const keys = sent.filter((s) => s.key === 'POST /me/garden/fetch').map((s) => (s.body as { requestId: string }).requestId);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('fetches the full well’s water with one tap on it, without opening its card', async () => {
    const start = first();
    const sent = serve({ 'GET /me/garden': answer(start), 'POST /me/garden/fetch': answer(fetched(start), {}, { water: WELL_LEVELS[0]!.drops }) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Bîr (Well), Full' }));
    expect(await screen.findByText(`+${WELL_LEVELS[0]!.drops} buckets from the well.`)).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /me/garden/fetch')?.body).toEqual({ requestId: expect.any(String) });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(screen.getByRole('group', { name: 'What you hold' })).getByText(`Water: ${WELL_LEVELS[0]!.drops}`)).toBeInTheDocument();
  });

  it('opens to say what a fetch brings and how long it rests, with the price of fetching early, and never goes to the shed', async () => {
    const resting = fetched(first(), 30);
    serve({ 'GET /me/garden': answer(resting, { gewher: 50 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Bîr (Well), Filling' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(`Each fetch brings ${WELL_LEVELS[0]!.drops} buckets, then the well rests for 4 h.`)).toBeInTheDocument();
    const ladder = within(sheet).getByRole('region', { name: 'Fetching early' });
    const rows = within(ladder).getAllByRole('listitem');
    expect(rows).toHaveLength(WELL_HURRY.filter((h) => h.within <= rest).length);
    expect(rows[0]).toHaveTextContent('Up to 5 min left');
    expect(rows[rows.length - 1]).toHaveTextContent('Up to 4 h left');
    // Three and a half hours still to rest sits in the last stretch.
    expect(rows[rows.length - 1]).toHaveAttribute('aria-current', 'true');
    expect(within(sheet).queryByRole('button', { name: 'Put in the shed' })).toBeNull();
    expect(within(sheet).queryByRole('button', { name: /^Pick/ })).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'Move' })).toBeInTheDocument();
  });

  it('says what raising the well adds to each fetch, and the shorter rest a new look brings', async () => {
    const start = first();
    const well = start.things.find((x) => x.kind === 'well')!;
    const at3: GardenState = { ...start, things: start.things.map((x) => (x.id === well.id ? { ...x, level: 3 } : x)) };
    // A full well is fetched by a tap, so its card is opened while it rests.
    serve({ 'GET /me/garden': answer(fetched(at3, 30), { gewher: 5000 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Bîr (Well), Filling' }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(/^Next level: \+1 bucket a fetch\. It brings a new look\. It rests only 3 h 30 min after each fetch\./)).toBeInTheDocument();
  });
});

/** A grown tomato bed in the middle at a level, with nothing waiting to be picked. */
function grownBed(level: number): GardenState {
  const ripe = GARDEN_KINDS.tomatoes.drops * 2;
  return { ...first(), water: 0, things: [{ id: 'tom', kind: 'tomatoes', u: 3, v: 3, growth: ripe, harvests: 0, held: 0, level }] };
}

/** The garden after a raise, by the shared rules. */
function raised(state: GardenState, id: string): GardenState {
  const done = raiseThing(state, id);
  if (typeof done === 'string') throw new Error(done);
  return done.state;
}

describe('raising a thing a level', () => {
  it('says the level and what the next step adds, and raises it for gems with a request key', async () => {
    const bed = grownBed(1);
    const step = thingView(bed, bed.things[0]!, NOW).raise!;
    expect(step.of).toBe('gewher');
    const sent = serve({ 'GET /me/garden': answer(bed, { gewher: step.gewher + 5 }), 'POST /me/garden/raise': answer(raised(bed, 'tom'), { gewher: 5 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Bacanê sor \(Tomatoes\)/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(`Level 1 of ${topLevelOf('tomatoes')}`)).toBeInTheDocument();
    expect(within(sheet).getByText(step.more === 1 ? 'Next level: +1 gem a day.' : `Next level: +${step.more} gems a day.`)).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: `Raise Bacanê sor a level for ${step.gewher.toLocaleString('en')} gems` }));
    expect(await within(sheet).findByText('Bacanê sor rose to level 2.')).toBeInTheDocument();
    expect(within(sheet).getByText(`Level 2 of ${topLevelOf('tomatoes')}`)).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /me/garden/raise')?.body).toEqual({ id: 'tom', requestId: expect.any(String) });
  });

  it('lifts a new look into place when a raise brings one, and names it', async () => {
    const bed = grownBed(4);
    const step = thingView(bed, bed.things[0]!, NOW).raise!;
    expect(step.looks).toBe(true);
    serve({ 'GET /me/garden': answer(bed, { gewher: step.gewher }), 'POST /me/garden/raise': answer(raised(bed, 'tom'), { gewher: 0 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Bacanê sor \(Tomatoes\)/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).getByText(/It brings a new look\./)).toBeInTheDocument();
    expect(sheet.querySelector('.garden-detail-picture.is-revealed')).toBeNull();
    await userEvent.click(within(sheet).getByRole('button', { name: /^Raise Bacanê sor a level/ }));
    const looks = lookOf('tomatoes', topLevelOf('tomatoes'));
    // The finer bed may bring the garden’s first visitor, said in the same line.
    expect(await within(sheet).findByText(new RegExp(`^Bacanê sor has a new look: look 2 of ${looks}\\.`))).toBeInTheDocument();
    expect(sheet.querySelector('.garden-detail-picture.is-revealed')).not.toBeNull();
  });

  it('says a refused raise calmly, reading the garden again', async () => {
    const bed = grownBed(1);
    const sent = serve({
      'GET /me/garden': answer(bed, { gewher: 5000 }),
      'POST /me/garden/raise': () => jsonResponse(409, { code: 'GARDEN_GROWING', message: 'not grown' }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Bacanê sor \(Tomatoes\)/ }));
    const sheet = await screen.findByRole('dialog');
    await userEvent.click(within(sheet).getByRole('button', { name: /^Raise Bacanê sor a level/ }));
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Once it has grown, it can rise a level.');
    expect(sent.filter((s) => s.key === 'GET /me/garden')).toHaveLength(2);
  });

  it('tries a raise that never arrived again with the same request key, so it is paid once', async () => {
    const bed = grownBed(1);
    let tries = 0;
    const sent = serve({
      'GET /me/garden': answer(bed, { gewher: 5000 }),
      'POST /me/garden/raise': () => {
        tries += 1;
        if (tries === 1) throw new TypeError('offline');
        return answer(raised(bed, 'tom'));
      },
    });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Bacanê sor \(Tomatoes\)/ }));
    const sheet = await screen.findByRole('dialog');
    const raise = within(sheet).getByRole('button', { name: /^Raise Bacanê sor a level/ });
    await userEvent.click(raise);
    expect(await within(sheet).findByRole('alert')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: /^Raise Bacanê sor a level/ }));
    expect(await within(sheet).findByText('Bacanê sor rose to level 2.')).toBeInTheDocument();
    const keys = sent.filter((s) => s.key === 'POST /me/garden/raise').map((s) => (s.body as { requestId: string }).requestId);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
  });

  it('keeps the raise in reach but says how many more gems lessons will bring when they fall short', async () => {
    const bed = grownBed(1);
    const step = thingView(bed, bed.things[0]!, NOW).raise!;
    serve({ 'GET /me/garden': answer(bed, { gewher: step.gewher - 3 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: /Bacanê sor \(Tomatoes\)/ }));
    const sheet = await screen.findByRole('dialog');
    const raise = within(sheet).getByRole('button', { name: /^Raise Bacanê sor a level/ });
    expect(raise).toHaveAttribute('aria-disabled', 'true');
    expect(raise).toHaveAccessibleDescription('3 more gems needed. Lessons earn them.');
  });
});

describe('laying paths', () => {
  it('stages a tile on a square, says its cost, and lays it for gems', async () => {
    const start = first();
    const sent = serve({
      'GET /me/garden': answer(start),
      'POST /me/garden/tiles': answer(start, { gewher: 120 - GARDEN_TILE_PRICES.gravel }, {}, { tiles: [{ u: 3, v: 2, kind: 'gravel' }] }),
    });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Paths' }));
    expect(screen.getByRole('radio', { name: /Gravel/ })).toBeChecked();
    // The garden’s other buttons step aside while paths are laid.
    expect(screen.queryByRole('button', { name: 'Water everything' })).toBeNull();
    const square = screen.getByRole('button', { name: 'Row 3, column 4: grass' });
    square.focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('Squares changed: 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Row 3, column 4: Gravel' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: `Lay for ${GARDEN_TILE_PRICES.gravel} gems` }));
    expect(await screen.findByText('Your paths are laid.')).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /me/garden/tiles')?.body).toEqual({ requestId: expect.any(String), lay: [{ u: 3, v: 2, kind: 'gravel' }], lift: [] });
    expect(container.querySelector('.garden-tile')).not.toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(await screen.findByRole('button', { name: 'Water everything' })).toBeInTheDocument();
  });

  it('forgets a square tapped twice, and takes a tile up into the stock for free', async () => {
    const start = first();
    const sent = serve({
      'GET /me/garden': answer(start, {}, {}, { tiles: [{ u: 3, v: 2, kind: 'bricks' }] }),
      'POST /me/garden/tiles': answer(start, {}, {}, { tileStock: { ...noTileStock(), bricks: 1 } }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Paths' }));
    const grass = screen.getByRole('button', { name: 'Row 3, column 3: grass' });
    grass.focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('Squares changed: 1')).toBeInTheDocument();
    await userEvent.keyboard('{Enter}');
    expect(screen.queryByText(/Squares changed/)).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: /Take up/ }));
    screen.getByRole('button', { name: 'Row 3, column 4: Bricks' }).focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(screen.getByRole('button', { name: 'Take them up' }));
    expect(await screen.findByText('Your paths are laid.')).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /me/garden/tiles')?.body).toEqual({ requestId: expect.any(String), lay: [], lift: [{ u: 3, v: 2 }] });
  });
});

describe('the seed shop’s limits', () => {
  it('says how many of each kind the garden has of the most, and refuses one more calmly', async () => {
    const start = first();
    const tulips = Array.from({ length: GARDEN_MOST.tulips }, (_, i) => ({ id: `tul${i}`, kind: 'tulips' as const, u: null, v: null, growth: 0, harvests: 0, held: 0, level: 1 }));
    const full: GardenState = { ...start, things: [...start.things, ...tulips] };
    serve({
      'GET /me/garden': answer(full, { gewher: 500 }),
      'POST /me/garden/buy': () => jsonResponse(409, { code: 'GARDEN_ENOUGH', message: 'enough' }),
    });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Flowers' }));
    const lale = within(shop).getByRole('button', { name: /^Buy Lale/ });
    expect(lale).toHaveAttribute('aria-disabled', 'true');
    expect(lale).toHaveAccessibleDescription('Your garden has as many of these as it can hold.');
    expect(within(shop).getAllByText(`In your garden: 0 of ${GARDEN_MOST.daisies}`).length).toBeGreaterThan(0);
    await userEvent.click(within(shop).getByRole('button', { name: /^Buy Beybûn/ }));
    expect(await within(shop).findByRole('alert')).toHaveTextContent('Your garden has as many of these as it can hold.');
  });
});

describe('the seed shop’s sections', () => {
  const SECTIONS = ['Harvest', 'Flowers', 'Trees', 'For the garden', 'Keepsakes', 'Potions'];

  it('shows its sections as tabs named in words, opening on the first with its name and what it holds', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500 }) });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    const tabs = within(within(shop).getByRole('tablist', { name: 'Seed shop sections' })).getAllByRole('tab');
    expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual(SECTIONS);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    // Only the chosen tab is in the tab order; the arrow keys reach the rest.
    expect(tabs.map((tab) => tab.tabIndex)).toEqual([0, -1, -1, -1, -1, -1]);
    const panel = within(shop).getByRole('tabpanel', { name: 'Harvest' });
    expect(within(panel).getByRole('heading', { name: 'Harvest' })).toBeInTheDocument();
    expect(within(panel).getByText(/^Once grown, these gather gems/)).toBeInTheDocument();
    expect(within(panel).getByRole('button', { name: /^Buy Bacanê sor/ })).toBeInTheDocument();
    expect(within(panel).queryByText('Lale')).toBeNull();
  });

  it('keeps potions off a child’s stall, whose lessons have no hearts, and says where a child’s gems come from', async () => {
    const sent = serve({
      'GET /me': { user: { id: 'u1', username: 'rojda', displayName: 'Rojda', locale: 'en', kind: 'child' } },
      'GET /me/garden': answer(first(), { gewher: 500 }),
    });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    const tabs = within(within(shop).getByRole('tablist', { name: 'Seed shop sections' })).getAllByRole('tab');
    expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual(SECTIONS.filter((name) => name !== 'Potions'));
    expect(within(shop).getByText('Bought with gems from your garden’s welcome gift and your harvests.')).toBeInTheDocument();
    expect(sent.some((s) => s.key === 'GET /me/potions')).toBe(false);
  });

  it('switches section on a press or with the arrow keys, Home and End', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500 }) });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Trees' }));
    expect(within(shop).getByRole('tabpanel', { name: 'Trees' })).toBeInTheDocument();
    expect(within(shop).getByRole('button', { name: /^Buy Berû/ })).toBeInTheDocument();
    await userEvent.keyboard('{ArrowRight}');
    expect(within(shop).getByRole('tab', { name: 'For the garden' })).toHaveFocus();
    expect(within(shop).getByRole('tab', { name: 'For the garden' })).toHaveAttribute('aria-selected', 'true');
    expect(within(shop).getByRole('heading', { name: 'For the garden' })).toBeInTheDocument();
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(within(shop).getByRole('tab', { name: 'Flowers', selected: true })).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(within(shop).getByRole('tab', { name: 'Potions', selected: true })).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(within(shop).getByRole('tab', { name: 'Harvest', selected: true })).toHaveFocus();
  });

  it('shows in the first week what opens after it, locked, with how many learning days are done', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500 }, {}, { days: 3 }) });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Flowers' }));
    expect(within(shop).getByRole('button', { name: /^Buy Lale/ })).toBeInTheDocument();
    const later = within(shop).getByRole('region', { name: 'After your first week' });
    expect(within(later).getByText('3 of 8 learning days')).toBeInTheDocument();
    for (const name of ['Gul', 'Nêrgiz']) expect(within(later).getByText(name)).toBeInTheDocument();
    expect(within(later).getAllByText('Opens after your first week')).toHaveLength(7);
    // Locked means nothing to press, not a price that cannot be paid.
    expect(within(later).queryAllByRole('button')).toHaveLength(0);
    // A section with nothing open yet shows only what is coming.
    await userEvent.click(within(shop).getByRole('tab', { name: 'Trees' }));
    expect(within(shop).queryAllByRole('button', { name: /^Buy / })).toHaveLength(0);
    expect(within(within(shop).getByRole('region', { name: 'After your first week' })).getByText('Berû')).toBeInTheDocument();
  });

  it('never locks a keepsake, even in the first week, and sells none', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500 }, {}, { days: 2 }) });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Keepsakes' }));
    expect(within(shop).getByText('Earned by finishing a lesson during Newroz.')).toBeInTheDocument();
    expect(within(shop).getAllByText('To earn')).toHaveLength(6 + CIRCLE_WORKS.length);
    expect(within(shop).queryByRole('region', { name: 'After your first week' })).toBeNull();
    expect(within(shop).queryAllByRole('button', { name: /^Buy / })).toHaveLength(0);
  });

  it('offers the rare trees only to an adult who can pay in Zêr, for Zêr alone', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500 }) });
    const child = renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    let shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Trees' }));
    expect(within(shop).getByText('Berû')).toBeInTheDocument();
    expect(within(shop).queryByText('Dara Payîzê')).toBeNull();
    child.unmount();
    serve({ 'GET /me/garden': answer(first(), { gewher: 500, zer: 5000, zerBuys: true }) });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    expect(within(shop).getByRole('tab', { name: 'Trees', selected: true })).toBeInTheDocument();
    for (const name of ['Dara Payîzê', 'Dara Mirazan', 'Dara Şevê']) {
      expect(within(shop).getByRole('button', { name: new RegExp(`^Buy ${name} for .* Zêr$`) })).toBeInTheDocument();
      expect(within(shop).queryByRole('button', { name: new RegExp(`^Buy ${name} for .* gems$`) })).toBeNull();
    }
  });

  it('heads the stall with Hamo’s one line and what you hold by the title', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500, zer: 5000, zerBuys: true }) });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    expect(within(shop).getByText('Bought with gems from quest chests, the daily reward, leagues and your harvests.')).toBeInTheDocument();
    expect(within(shop).queryByText(/A new thing lands on a free square/)).toBeNull();
    const row = within(shop).getByRole('heading', { name: 'Seeds and more' }).parentElement!;
    expect(within(row).getByText('Gems: 500')).toBeInTheDocument();
    expect(within(row).getByText('Zêr: 5,000')).toBeInTheDocument();
    expect(within(row).getByText('5K')).toHaveAttribute('aria-hidden', 'true');
  });

  it('gives a kind one short line of figures, each said in full, locked or not', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500 }, {}, { days: 3 }) });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Flowers' }));
    const faces = (card: HTMLElement): string[] => [...card.querySelectorAll('.garden-shop-stat-face')].map((el) => el.textContent ?? '');
    const daisies = within(shop).getByText('Beybûn').closest('li')!;
    expect(faces(daisies)).toEqual([`${GARDEN_KINDS.daisies.drops}`, `0/${GARDEN_MOST.daisies}`]);
    expect(within(daisies).getByText(`Needs ${GARDEN_KINDS.daisies.drops} buckets to grow`)).toBeInTheDocument();
    expect(within(daisies).getByText(`In your garden: 0 of ${GARDEN_MOST.daisies}`)).toBeInTheDocument();
    // A locked kind says what it will need, and nothing of a garden it cannot be in yet.
    const roses = within(within(shop).getByRole('region', { name: 'After your first week' })).getByText('Gul').closest('li')!;
    expect(faces(roses)).toEqual([`${GARDEN_KINDS.roses.drops}`]);
    expect(within(roses).getByText(`Needs ${GARDEN_KINDS.roses.drops} buckets to grow`)).toBeInTheDocument();
  });

  it('never stacks two prices: an adult sees the Zêr price on the picture and the gem price at the card’s foot', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500, zer: 5000, zerBuys: true }) });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Flowers' }));
    const daisies = within(shop).getByText('Beybûn').closest('li')!;
    const edge = daisies.querySelector<HTMLElement>('.price-edge')!;
    expect(within(edge).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([`Buy Beybûn for ${zerPriceOf('daisies')} Zêr`]);
    const foot = daisies.querySelector<HTMLElement>('.card-foot')!;
    expect(within(foot).getAllByRole('button').map((b) => b.getAttribute('aria-label'))).toEqual([`Buy Beybûn for ${GARDEN_KINDS.daisies.price} gems`]);
  });

  it('gives a child’s card its one gem price on the picture and no foot', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500 }) });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Flowers' }));
    const daisies = within(shop).getByText('Beybûn').closest('li')!;
    expect(within(daisies.querySelector<HTMLElement>('.price-edge')!).getByRole('button', { name: `Buy Beybûn for ${GARDEN_KINDS.daisies.price} gems` })).toBeInTheDocument();
    expect(daisies.querySelector('.card-foot')).toBeNull();
  });

  it('opens next time on the section last chosen on this device', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500 }) });
    const page = renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Keepsakes' }));
    expect(localStorage.getItem('hevalo_seed_section')).toBe('keepsakes');
    page.unmount();
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const again = await screen.findByRole('dialog', { name: 'Seeds and more' });
    expect(within(again).getByRole('tab', { name: 'Keepsakes', selected: true })).toBeInTheDocument();
    expect(within(again).getByRole('heading', { name: 'Keepsakes' })).toBeInTheDocument();
  });
});

describe('goals, waking and rain', () => {
  it('says a lesson wakes the garden until one has today, without saying it twice', async () => {
    const dry: GardenState = { ...first(), water: 0 };
    serve({ 'GET /me/garden': answer(dry, { gewher: 0 }, {}, { woke: false }) });
    renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByText(/^Finishing a lesson wakes your garden\./)).toBeInTheDocument();
    expect(screen.queryByText('Finish a lesson to earn gems for your garden.')).toBeNull();
    expect(screen.getByRole('link', { name: 'Start a lesson' })).toHaveAttribute('href', '/app/learn');
    const goals = screen.getByRole('region', { name: 'Goals' });
    expect(within(goals).getByRole('link', { name: 'A lesson wakes the garden' })).toHaveAttribute('href', '/app/learn');
    expect(within(goals).getByText('Pick what is ready')).toBeInTheDocument();
    expect(within(goals).getByText(/Open the next ring of land/)).toBeInTheDocument();
    expect(within(goals).getByText(`Buckets poured: 0 of ${nextLevel(dry)!.poured}`)).toBeInTheDocument();
    expect(within(goals).getByText(new RegExp(`^Beauty: \\d+ of ${VISITOR_BEAUTY.butterflies}$`))).toBeInTheDocument();
  });

  it('ticks today’s lesson once the garden is awake', async () => {
    serve({ 'GET /me/garden': answer(first(), {}, {}, { woke: true }) });
    renderApp(<GardenPage />, ['/app/garden']);
    const goals = await screen.findByRole('region', { name: 'Goals' });
    expect(screen.queryByText(/^Finishing a lesson wakes your garden\./)).toBeNull();
    expect(within(goals).queryByRole('link', { name: 'A lesson wakes the garden' })).toBeNull();
    expect(within(goals).getByText('A lesson wakes the garden').closest('li')).toHaveClass('is-done');
  });

  it('welcomes a learner back with the rain once a day in this browser', async () => {
    const start = first();
    serve({ 'GET /me/garden': answer(start, {}, {}, { rain: 6, woke: true }) });
    const { unmount } = renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByText('Welcome back — the rain filled 6 buckets for your garden.')).toBeInTheDocument();
    unmount();
    renderApp(<GardenPage />, ['/app/garden']);
    await screen.findByRole('group', { name: 'What you hold' });
    expect(screen.queryByText(/rain gave your garden/)).toBeNull();
  });
});

describe('visitors', () => {
  /** A garden with a keepsake beside the oak: beautiful enough for the first visitor and no more. */
  const visited = (): GardenState => {
    const start = first();
    return { ...start, things: [...start.things, { id: 'k1', kind: 'flag', u: 3, v: 2, growth: 0, harvests: 0, held: 0, level: 1 }] };
  };

  it('greets a newly met visitor once, stands it in the garden, and names it when tapped', async () => {
    expect('visitor-butterflies' in GARDEN_PICTURES).toBe(true);
    serve({ 'GET /me/garden': answer(visited()) });
    const { unmount } = renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByText('Butterflies came to visit!')).toBeInTheDocument();
    const guest = screen.getByRole('button', { name: 'Perperok (Butterflies) is visiting your garden today.' });
    expect(guest).toHaveClass('is-arriving');
    await userEvent.click(guest);
    expect(await screen.findByText('Perperok (Butterflies) is visiting your garden today.', { selector: '.garden-note' })).toBeInTheDocument();
    unmount();
    renderApp(<GardenPage />, ['/app/garden']);
    const again = await screen.findByRole('button', { name: 'Perperok (Butterflies) is visiting your garden today.' });
    expect(again).not.toHaveClass('is-arriving');
    expect(screen.queryByText('Butterflies came to visit!')).toBeNull();
  });

  it('keeps every visitor in an album, the ones still to come as outlines with the beauty they wait for', async () => {
    serve({ 'GET /me/garden': answer(visited()) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Visitors' }));
    const album = await screen.findByRole('dialog', { name: 'Your visitors' });
    expect(within(album).getByText(/^Your garden’s beauty: \d+$/)).toBeInTheDocument();
    expect(within(album).getByText('Perperok')).toBeInTheDocument();
    expect(within(album).getAllByText('Not met yet')).toHaveLength(GARDEN_VISITORS.length - 1);
    expect(within(album).getByText(`Comes at beauty ${VISITOR_BEAUTY.hedgehog}`)).toBeInTheDocument();
    expect(album.querySelectorAll('.garden-album-item.is-unmet')).toHaveLength(GARDEN_VISITORS.length - 1);
  });
});

describe('the places below the garden', () => {
  it('opens the shed from Xezo’s hut, saying so when nothing waits there', async () => {
    serve({ 'GET /me/garden': answer(first()) });
    renderApp(<GardenPage />, ['/app/garden']);
    // Nothing is stored, so the shed’s own button is not shown; the hut still opens it.
    await screen.findByRole('button', { name: 'Water everything' });
    expect(screen.queryByRole('button', { name: /^Shed/ })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Xezo’s hut: your shed' }));
    const shed = await screen.findByRole('dialog', { name: 'The shed' });
    expect(within(shed).getByText(/^Nothing is waiting here yet\./)).toBeInTheDocument();
    expect(within(shed).queryAllByRole('listitem')).toHaveLength(0);
  });

  it('says the garden is full in the shed, and keeps Set it down in reach with the reason, when no open square is free', async () => {
    const start = fetched();
    const filler = LANDING_ORDER.filter(([u, v]) => isOpen(u, v, start.level) && !start.things.some((x) => x.u === u && x.v === v));
    const full: GardenState = {
      ...start,
      things: [
        ...start.things,
        ...filler.map(([u, v]) => ({ id: `f${u}${v}`, kind: 'flag' as const, u, v, growth: 0, harvests: 0, held: 0, level: 1 })),
        { id: 'k1', kind: 'flag', u: null, v: null, growth: 0, harvests: 0, held: 0, level: 1 },
      ],
    };
    serve({ 'GET /me/garden': answer(full) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Shed: 1' }));
    const shed = await screen.findByRole('dialog', { name: 'The shed' });
    const why = 'Every open square is taken. Open more land, or put something in the shed, to make room.';
    expect(within(shed).getByText(why, { selector: '.garden-sheet-sub' })).toBeInTheDocument();
    const place = within(shed).getByRole('button', { name: 'Set it down' });
    expect(place).toHaveAttribute('aria-disabled', 'true');
    expect(place).toHaveAccessibleDescription(why);
    await userEvent.click(place);
    expect(screen.getByRole('dialog', { name: 'The shed' })).toBeInTheDocument();
    expect(screen.queryByText(/^Tap a square for/)).toBeNull();
  });

  it('opens the seed shop from Hamo’s stall', async () => {
    serve({ 'GET /me/garden': answer(first()) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Hamo’s stall: seeds and more' }));
    expect(await screen.findByRole('dialog', { name: 'Seeds and more' })).toBeInTheDocument();
  });

  it('opens Hevalo’s goals under the apple tree, with the one thing worth doing next', async () => {
    serve({ 'GET /me/garden': answer(fetched(), {}, {}, { woke: true }) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Hevalo under the apple tree: your goals' }));
    const tree = await screen.findByRole('dialog', { name: 'Under the apple tree' });
    expect(within(tree).getByText('You have water to pour. It helps everything grow.')).toBeInTheDocument();
    expect(within(tree).getByRole('heading', { name: 'Goals' })).toBeInTheDocument();
    expect(within(tree).getByRole('heading', { name: 'Today' })).toBeInTheDocument();
  });

  it('answers a tap on the hut where it is painted, in front of the garden', async () => {
    serve({ 'GET /me/garden': answer(first()) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await screen.findByRole('button', { name: 'Xezo’s hut: your shed' });
    const camera = container.querySelector<HTMLElement>('.garden-camera')!;
    vi.spyOn(camera, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 360, bottom: 460, width: 360, height: 460, x: 0, y: 0, toJSON: () => ({}) });
    fireEvent.click(camera, { clientX: 90, clientY: 318 });
    expect(await screen.findByRole('dialog', { name: 'The shed' })).toBeInTheDocument();
  });

  it('says why a press on land not yet open lays nothing while paths are laid', async () => {
    const start = first();
    const sent = serve({ 'GET /me/garden': answer(start) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Paths' }));
    const camera = container.querySelector<HTMLElement>('.garden-camera')!;
    vi.spyOn(camera, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 360, bottom: 460, width: 360, height: 460, x: 0, y: 0, toJSON: () => ({}) });
    expect(isOpen(0, 0, start.level)).toBe(false);
    const [x, y] = squareMiddle(0, 0);
    fireEvent.pointerDown(camera, { clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', button: 0 });
    expect(container.querySelector('.garden-stage > .garden-failed')?.textContent).toBe('Tiles go only on your open land, the lit squares. Open more land to lay paths further out.');
    expect(sent.some((s) => s.key === 'POST /me/garden/tiles')).toBe(false);
  });

  it('brings the picture up whole when paths open at any window width, so the land and the tray are seen together', async () => {
    serve({ 'GET /me/garden': answer(first()) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await screen.findByRole('button', { name: 'Paths' });
    const stage = container.querySelector<HTMLElement>('.garden-stage')!;
    const brought = vi.fn();
    stage.scrollIntoView = brought;
    await userEvent.click(screen.getByRole('button', { name: 'Paths' }));
    expect(brought).toHaveBeenCalledWith(expect.objectContaining({ block: 'start' }));
    expect(container.querySelector('.garden-page.is-paths > .garden-paths')).not.toBeNull();
  });

  it('keeps the places drawn while paths are laid, where they only stand there', async () => {
    serve({ 'GET /me/garden': answer(first()) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await screen.findByRole('button', { name: 'Xezo’s hut: your shed' });
    expect(container.querySelectorAll('.garden-place')).toHaveLength(3);
    // Laying paths, the places only stand there.
    await userEvent.click(screen.getByRole('button', { name: 'Paths' }));
    expect(screen.queryByRole('button', { name: 'Xezo’s hut: your shed' })).toBeNull();
    expect(container.querySelectorAll('.garden-place')).toHaveLength(3);
  });
});

describe('Newroz', () => {
  const festival = (stage: 0 | 1 | 2) => ({ today: '2027-03-21', festival: { key: 'newroz' as const, year: 2027, stage, gardens: 1204 } });

  it('lights the fire on the meadow while it lasts, and tells of the festival, the bowl and the gardens there', async () => {
    serve({ 'GET /me/garden': answer(first(), {}, {}, festival(1)) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'The Newroz fire: the spring festival' }));
    expect(container.querySelectorAll('.garden-place')).toHaveLength(4);
    expect(container.querySelector('.garden-place.is-fire.is-stage-1')).not.toBeNull();
    const sheet = await screen.findByRole('dialog', { name: 'Newroz pîroz be!' });
    expect(within(sheet).getByText('The Newroz fire is burning! Spring and the new year have come.')).toBeInTheDocument();
    expect(within(sheet).getByText('Finish a lesson during Newroz and a fire bowl comes to your garden, yours to keep.')).toBeInTheDocument();
    expect(within(sheet).getByText('Gardens at the fire this year: 1,204')).toBeInTheDocument();
    // No time is counted down: the fire comes back every spring.
    expect(within(sheet).queryByText(/left|ends/i)).toBeNull();
    // The new pieces are at the stall, one tap away.
    await userEvent.click(within(sheet).getByRole('button', { name: 'Go to the stall' }));
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    expect(within(shop).getByRole('tab', { name: 'For the garden', selected: true })).toBeInTheDocument();
    expect(within(shop).getByText('Kawa the blacksmith’s anvil on its stump, from the story of Newroz.')).toBeInTheDocument();
  });

  it('stands the gathered wood still, and says the bowl is kept once it is', async () => {
    const state = first();
    const withBowl = { ...state, things: [...state.things, { id: 'bowl', kind: 'fireBowl' as const, u: 4, v: 4, growth: 0, harvests: 0, held: 0, level: 1 }] };
    serve({ 'GET /me/garden': answer(withBowl, {}, {}, festival(0)) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'The Newroz fire: the spring festival' }));
    expect(container.querySelector('.garden-place.is-fire')).toBeNull();
    const sheet = await screen.findByRole('dialog', { name: 'Newroz pîroz be!' });
    expect(within(sheet).getByText(/^The village is gathering wood/)).toBeInTheDocument();
    expect(within(sheet).getByText('Your fire bowl keeps a spark of this fire all year.')).toBeInTheDocument();
  });

  it('shows no fire on other days, and keeps the Newroz pieces off the stall until their first Newroz', async () => {
    serve({ 'GET /me/garden': answer(first(), {}, {}, { today: '2026-12-14', festival: null }) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Hamo’s stall: seeds and more' }));
    expect(container.querySelectorAll('.garden-place')).toHaveLength(3);
    expect(screen.queryByRole('button', { name: 'The Newroz fire: the spring festival' })).toBeNull();
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'For the garden' }));
    expect(within(shop).getByText('Deviyê gulan')).toBeInTheDocument();
    expect(within(shop).queryByText('Anvil')).toBeNull();
    expect(within(shop).queryByText('Big drum')).toBeNull();
    // The bowl is shown with what earns it, all year.
    await userEvent.click(within(shop).getByRole('tab', { name: 'Keepsakes' }));
    expect(within(shop).getByText('Earned by finishing a lesson during Newroz.')).toBeInTheDocument();
  });
});

describe('paying in Zêr', () => {
  it('sells an adult a decoration for gems or a tenth as many Zêr, and a harvest kind for gems only', async () => {
    const start = first();
    const bought: GardenState = { ...start, things: [...start.things, { id: 'tul', kind: 'tulips', u: 3, v: 2, growth: 0, harvests: 0, held: 0, level: 1 }] };
    const zer = zerPriceOf('tulips')!;
    const sent = serve({
      'GET /me/garden': answer(start, { gewher: 0, zer: 50, zerBuys: true }),
      'POST /me/garden/buy': answer(bought, { gewher: 0, zer: 50 - zer, zerBuys: true }, { placed: 'tul' }),
    });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    // What gathers gems is sold for gems alone, and its section does not say otherwise.
    expect(within(shop).getByRole('button', { name: /^Buy Bacanê sor.* gems$/ })).toBeInTheDocument();
    expect(within(shop).queryByRole('button', { name: /^Buy Bacanê sor.* Zêr$/ })).toBeNull();
    expect(within(shop).queryByText('You can pay for these in gems or in Zêr.')).toBeNull();
    await userEvent.click(within(shop).getByRole('tab', { name: 'Flowers' }));
    expect(within(shop).getByText('You can pay for these in gems or in Zêr.')).toBeInTheDocument();
    expect(within(shop).getByRole('button', { name: `Buy Lale for ${GARDEN_KINDS.tulips.price} gems` })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(within(shop).getByRole('button', { name: `Buy Lale for ${zer} Zêr` }));
    expect(await screen.findByText('Lale is in your garden.')).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /me/garden/buy')?.body).toEqual({ kind: 'tulips', requestId: expect.any(String), pay: 'zer' });
  });

  it('offers no Zêr price to a child', async () => {
    serve({ 'GET /me/garden': answer(first(), { gewher: 500 }) });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    for (const name of ['Harvest', 'Flowers', 'Trees', 'For the garden']) {
      await userEvent.click(within(shop).getByRole('tab', { name }));
      expect(within(shop).queryByRole('button', { name: / Zêr$/ })).toBeNull();
      expect(within(shop).queryByText('You can pay for these in gems or in Zêr.')).toBeNull();
    }
  });

  it('says calmly when a kind is sold for gems only', async () => {
    serve({
      'GET /me/garden': answer(first(), { gewher: 0, zer: 50, zerBuys: true }),
      'POST /me/garden/buy': () => jsonResponse(409, { code: 'GARDEN_GEMS_ONLY', message: 'gems only' }),
    });
    renderApp(<GardenPage />, ['/app/garden?seeds=1']);
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Flowers' }));
    await userEvent.click(within(shop).getByRole('button', { name: `Buy Lale for ${zerPriceOf('tulips')} Zêr` }));
    expect(await within(shop).findByRole('alert')).toHaveTextContent('This one is sold for gems only.');
  });

  it('lays an adult’s paths for Zêr instead of gems', async () => {
    const start = first();
    const sent = serve({
      'GET /me/garden': answer(start, { gewher: 0, zer: 50, zerBuys: true }),
      'POST /me/garden/tiles': answer(start, { gewher: 0, zer: 45, zerBuys: true }, {}, { tiles: [{ u: 3, v: 2, kind: 'gravel' }] }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Paths' }));
    screen.getByRole('button', { name: 'Row 3, column 4: grass' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByRole('button', { name: `Lay for ${GARDEN_TILE_PRICES.gravel} gems` })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(screen.getByRole('button', { name: `Lay for ${zerForGems(GARDEN_TILE_PRICES.gravel)} Zêr` }));
    expect(await screen.findByText('Your paths are laid.')).toBeInTheDocument();
    expect(sent.find((s) => s.key === 'POST /me/garden/tiles')?.body).toEqual({ requestId: expect.any(String), lay: [{ u: 3, v: 2, kind: 'gravel' }], lift: [], pay: 'zer' });
  });
});

describe('looks', () => {
  it('tries a look on the learner’s own garden before it is bought, then buys it and wears it at once', async () => {
    const price = GARDEN_THEME_KINDS.spring.gewher;
    const sent = serve({
      'GET /me/garden': answer(first(), { gewher: price + 50 }),
      'POST /me/garden/theme/buy': answer(first(), { gewher: 50 }, {}, { theme: 'spring', themes: ['default', 'spring'] }),
    });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Looks' }));
    const sheet = await screen.findByRole('dialog', { name: 'Garden looks' });
    expect(within(sheet).getByText('Your garden wears this look')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: /^Spring/ }));
    expect(within(sheet).getByRole('group', { name: 'Your garden in Spring' })).toBeInTheDocument();
    expect(within(sheet).getByText('Season')).toBeInTheDocument();
    await userEvent.click(within(sheet).getByRole('button', { name: `Buy Spring for ${price.toLocaleString('en')} gems` }));
    expect(await screen.findByText('Spring is yours, and your garden wears it now.')).toBeInTheDocument();
    expect(sent.find((x) => x.key === 'POST /me/garden/theme/buy')?.body).toEqual({ theme: 'spring', requestId: expect.any(String), pay: 'gewher' });
    expect(container.querySelector('.garden-stage > .garden-scene .garden-hill')?.getAttribute('src')).toContain('spring');
    expect(container.querySelector('.garden-stage > .garden-scene .garden-drift.is-petals')).not.toBeNull();
  });

  it('puts on a look the learner already has with one tap, for free', async () => {
    const sent = serve({
      'GET /me/garden': answer(first(), {}, {}, { theme: 'spring', themes: ['default', 'spring', 'night'] }),
      'POST /me/garden/theme': answer(first(), {}, {}, { theme: 'night', themes: ['default', 'spring', 'night'] }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Looks' }));
    const sheet = await screen.findByRole('dialog', { name: 'Garden looks' });
    await userEvent.click(within(sheet).getByRole('button', { name: /^Starry night/ }));
    await userEvent.click(within(sheet).getByRole('button', { name: 'Put this look on' }));
    expect(await screen.findByText('Your garden wears Starry night now.')).toBeInTheDocument();
    expect(sent.find((x) => x.key === 'POST /me/garden/theme')?.body).toEqual({ theme: 'night' });
  });

  it('keeps a look in reach but says how many more gems it needs', async () => {
    const price = GARDEN_THEME_KINDS.volcano.gewher;
    serve({ 'GET /me/garden': answer(first(), { gewher: price - 200 }) });
    renderApp(<GardenPage />, ['/app/garden']);
    await userEvent.click(await screen.findByRole('button', { name: 'Looks' }));
    const sheet = await screen.findByRole('dialog', { name: 'Garden looks' });
    await userEvent.click(within(sheet).getByRole('button', { name: /^Volcano/ }));
    const buy = within(sheet).getByRole('button', { name: `Buy Volcano for ${price.toLocaleString('en')} gems` });
    expect(buy).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('the gift flower', () => {
  it('offers three flowers after the first lesson, without saying it twice, and plants the one chosen', async () => {
    const planted = first();
    planted.things.push({ id: 'g1', kind: 'poppies', u: 1, v: 1, growth: 0, harvests: 0, held: 0, level: 1 });
    const sent = serve({
      'GET /me/garden': answer(first(), {}, {}, { gift: true }),
      'POST /me/garden/gift': answer(planted, {}, { placed: 'g1' }, { gift: false }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    const card = await screen.findByRole('region', { name: 'A gift for your first lesson' });
    expect(within(card).getAllByRole('button')).toHaveLength(3);
    expect(screen.queryByText('A gift flower is waiting for you. Choose one to plant.')).toBeNull();
    await userEvent.click(within(card).getByRole('button', { name: 'Plant Gulala sor (Poppies)' }));
    expect(await screen.findByText('Your Gulala sor is planted. Water it and watch it grow.')).toBeInTheDocument();
    expect(sent.find((x) => x.key === 'POST /me/garden/gift')?.body).toEqual({ kind: 'poppies' });
    expect(screen.queryByRole('region', { name: 'A gift for your first lesson' })).toBeNull();
  });

  it('says calmly when the gift was already planted, and reads the garden again', async () => {
    let reads = 0;
    serve({
      'GET /me/garden': () => answer(first(), {}, {}, { gift: reads++ === 0 }),
      'POST /me/garden/gift': () => jsonResponse(409, { code: 'GARDEN_NO_GIFT', message: 'no gift flower waits now' }),
    });
    renderApp(<GardenPage />, ['/app/garden']);
    const card = await screen.findByRole('region', { name: 'A gift for your first lesson' });
    await userEvent.click(within(card).getByRole('button', { name: 'Plant Nêrgiz (Narcissus)' }));
    expect(await screen.findByText('Your gift flower is already planted.')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'A gift for your first lesson' })).toBeNull();
  });
});

describe('the first week', () => {
  it('keeps a new garden to its first few tools on its second learning day', async () => {
    serve({ 'GET /me/garden': answer(fetched(), { zer: 50, zerBuys: true }, {}, { days: 2, woke: true }) });
    renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByText('Tap a plant to water it.')).toBeInTheDocument();
    for (const name of ['Water everything', 'Paths', 'Visitors', 'Looks']) expect(screen.queryByRole('button', { name })).toBeNull();
    expect(screen.queryByText('Zêr: 50')).toBeNull();
    expect(screen.queryByRole('heading', { name: 'Next visitor' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: /Berû \(Oak\)/ }));
    const sheet = await screen.findByRole('dialog');
    expect(within(sheet).queryByRole('button', { name: 'Move' })).toBeNull();
    expect(within(sheet).queryByRole('button', { name: 'Put in the shed' })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Seeds' }));
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    // The week is said once, by the header over what it opens, not again in Hamo’s words.
    expect(within(shop).queryByText(/after your first week of learning/)).toBeNull();
    await userEvent.click(within(shop).getByRole('tab', { name: 'Flowers' }));
    expect(within(shop).getByRole('button', { name: /^Buy Beybûn/ })).toBeInTheDocument();
    // The roses come after the week: shown, locked, with nothing to buy them by.
    const later = within(shop).getByRole('region', { name: 'After your first week' });
    expect(within(later).getByText('Gul')).toBeInTheDocument();
    expect(within(shop).queryByRole('button', { name: /^Buy Gul for/ })).toBeNull();
  });

  it('tells once what a learning day brings, here the paths', async () => {
    serve({ 'GET /me/garden': answer(first(), {}, {}, { days: 5, woke: true }) });
    const page = renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByText('You can now lay paths. 6 stepping stones are waiting.')).toBeInTheDocument();
    for (const name of ['Water everything', 'Paths', 'Visitors']) expect(screen.getByRole('button', { name })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Looks' })).toBeNull();
    page.unmount();
    renderApp(<GardenPage />, ['/app/garden']);
    await screen.findByRole('button', { name: 'Paths' });
    expect(screen.queryByText('You can now lay paths. 6 stepping stones are waiting.')).toBeNull();
  });

  it('gives a garden past its first week everything, and tells nothing of the week’s last day', async () => {
    serve({ 'GET /me/garden': answer(first(), { zer: 50, zerBuys: true }, {}, { days: 8, woke: true }) });
    renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByRole('button', { name: 'Looks' })).toBeInTheDocument();
    expect(screen.getByText('Zêr: 50')).toBeInTheDocument();
    expect(screen.queryByText('Hamo’s stall now has every seed.')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Seeds' }));
    const shop = await screen.findByRole('dialog', { name: 'Seeds and more' });
    await userEvent.click(within(shop).getByRole('tab', { name: 'Flowers' }));
    expect(within(shop).getByRole('button', { name: /^Buy Gul for .* gems$/ })).toBeInTheDocument();
    expect(within(shop).queryByRole('heading', { name: 'After your first week' })).toBeNull();
  });
});

describe('friends who came by', () => {
  const visits = [
    { id: 'f1', username: 'berivan', name: 'Berîvan', reaction: 'lovely' as const, watered: true, at: new Date(NOW).toISOString() },
    { id: 'f2', username: 'zana', name: 'Zana', reaction: null, watered: true, at: new Date(NOW - MIN).toISOString() },
  ];

  it('lists who came and what they left, each with a way to visit back', async () => {
    serve({ 'GET /me/garden': answer(first(), {}, {}, { visits }) });
    renderApp(<GardenPage />, ['/app/garden']);
    const card = await screen.findByRole('region', { name: 'Friends came by' });
    expect(within(card).getByText('Berîvan')).toBeInTheDocument();
    expect(within(card).getByText('Watered one of your plants and said: “What a lovely garden!”')).toBeInTheDocument();
    expect(within(card).getByText('Watered one of your plants.')).toBeInTheDocument();
    expect(within(card).getAllByRole('link', { name: 'Visit back' }).map((a) => a.getAttribute('href'))).toEqual(['/app/gardens/f1', '/app/gardens/f2']);
  });

  it('puts the card away once read, and tells the server', async () => {
    const sent = serve({ 'GET /me/garden': answer(first(), {}, {}, { visits }), 'POST /me/garden/visits/seen': { seen: true } });
    renderApp(<GardenPage />, ['/app/garden']);
    const card = await screen.findByRole('region', { name: 'Friends came by' });
    await userEvent.click(within(card).getByRole('button', { name: 'Mark as read' }));
    expect(screen.queryByRole('region', { name: 'Friends came by' })).toBeNull();
    await waitFor(() => expect(sent.some((s) => s.key === 'POST /me/garden/visits/seen')).toBe(true));
  });

  it('shows no card when nobody came', async () => {
    serve({ 'GET /me/garden': answer(first(), {}, {}, { visits: [] }) });
    renderApp(<GardenPage />, ['/app/garden']);
    expect(await screen.findByRole('heading', { name: 'Baxçeyê te' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Friends came by' })).toBeNull();
  });
});

describe('the hour’s light', () => {
  const at = (hour: number, minute = 0) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 2, 21, hour, minute));
  };
  const festival = { today: '2027-03-21', festival: { key: 'newroz' as const, year: 2027, stage: 1 as const, gardens: 1204 } };

  it('lays the night over the painting under the signs, and lights the hut and the burning fire', async () => {
    at(22, 30);
    serve({ 'GET /me/garden': answer(first(), {}, {}, festival) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await screen.findByRole('button', { name: 'The Newroz fire: the spring festival' });
    const light = container.querySelector<HTMLElement>('.garden-light.is-night')!;
    expect(light).not.toBeNull();
    expect(Number(light.style.opacity)).toBeGreaterThan(0.5);
    // The hut’s window and lantern, and the fire.
    expect(container.querySelectorAll('.garden-lamps circle')).toHaveLength(3);
    expect(container.querySelector('.garden-light-filter filter')).not.toBeNull();
  });

  it('leaves the painting as it is by day, and lights nothing', async () => {
    at(12);
    serve({ 'GET /me/garden': answer(first(), {}, {}, festival) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await screen.findByRole('button', { name: 'The Newroz fire: the spring festival' });
    expect(container.querySelector('.garden-light')).toBeNull();
    expect(container.querySelector('.garden-lamps')).toBeNull();
  });

  it('turns golden in the evening and leaves a look with its own night as it is', async () => {
    at(18, 30);
    serve({ 'GET /me/garden': answer(first()) });
    const evening = renderApp(<GardenPage />, ['/app/garden']);
    await screen.findByRole('button', { name: 'Hamo’s stall: seeds and more' });
    expect(evening.container.querySelector('.garden-light.is-evening')).not.toBeNull();
    evening.unmount();
    serve({ 'GET /me/garden': answer(first(), {}, {}, { theme: 'night', themes: ['default', 'night'] }) });
    const { container } = renderApp(<GardenPage />, ['/app/garden']);
    await screen.findByRole('button', { name: 'Hamo’s stall: seeds and more' });
    expect(container.querySelector('.garden-light')).toBeNull();
  });
});
