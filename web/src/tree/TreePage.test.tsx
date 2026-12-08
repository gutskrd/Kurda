import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { TREE_KINDS, TREE_SPECIES, treeView, type TreeRecord, type TreeView } from '@kurda/shared';
import { onLessonSound, resetLessonSounds } from '../lib/sounds';
import { jsonResponse, renderApp } from '../test/utils';
import { ProfileTree } from './ProfileTree';
import { TreePage } from './TreePage';
import type { MyTree, Watered } from './useTree';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const TODAY = '2026-11-13';
const view = (over: Partial<TreeRecord> = {}, today = TODAY): TreeView =>
  treeView({ species: 'beru', plantedOn: '2026-11-01', lastWateredOn: TODAY, waterings: 10, water: 2, harvests: 0, ...over }, today);

/** GET /me/tree: this tree or none, every kind, these bought, and this much Zêr. */
const mine = (tree: TreeView | null, over: { owned?: string[]; zer?: number } = {}): MyTree => ({
  tree,
  planted: tree ? 1 : 0,
  kinds: TREE_SPECIES.map((species) => ({ ...TREE_KINDS[species], owned: TREE_KINDS[species].starter || (over.owned ?? []).includes(species) })),
  zer: over.zer ?? 0,
});

/** A server answering each path with what it is given; a function is called with the request body. */
function server(routes: Record<string, unknown | ((body: unknown) => unknown)>, status: Record<string, number> = {}) {
  const calls: Array<{ method: string; path: string; body: unknown }> = [];
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    const path = new URL(url, 'http://x').pathname;
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    const key = `${method} ${path}`;
    if (key === 'GET /me') return jsonResponse(200, { user: { id: 'u1', username: 'ana', displayName: 'Ana', locale: 'en' } });
    if (!(key in routes)) return jsonResponse(404, { code: 'NOT_FOUND', message: 'not found' });
    const answer = routes[key];
    return jsonResponse(status[key] ?? 200, typeof answer === 'function' ? (answer as (b: unknown) => unknown)(body) : answer);
  });
  vi.stubGlobal('fetch', fetchMock);
  return calls;
}

/** Somebody is signed in, since the tree is fetched only then. */
beforeEach(() => {
  localStorage.setItem('hevalo_tokens', JSON.stringify({ accessToken: 'a', refreshToken: 'r' }));
});

describe('TreePage', () => {
  it('offers the free oak before a tree is planted, shows the tree it will be, and plants it', async () => {
    const planted = mine(view({ species: 'beru', waterings: 0, water: 1, plantedOn: TODAY }));
    const calls = server({ 'GET /me/tree': mine(null), 'POST /me/tree/plant': planted });
    renderApp(<TreePage />);
    expect(await screen.findByRole('heading', { name: 'Plant your tree' })).toBeInTheDocument();
    // The oak alone is free, so there is nothing to choose between and no kind that has to be bought.
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    expect(screen.queryByText('Hinar')).toBeNull();
    expect(screen.getByRole('region', { name: 'Berû (Oak)' })).toBeInTheDocument();
    expect(screen.getByText('The oak of the Zagros: slow to grow, and it outlasts everything.')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/me/tree/plant')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Plant: Berû (Oak)' }));
    expect(calls.find((c) => c.path === '/me/tree/plant')?.body).toEqual({ species: 'beru' });
    // The seed, with the water to grow it.
    expect(await screen.findByRole('heading', { name: 'Berû' })).toBeInTheDocument();
    expect(screen.getByText('Oak · Seed · Day 1')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Give it its first water' })).toBeEnabled();
  });

  it('offers a kind already bought beside the oak, and plants the one picked', async () => {
    const planted = mine(view({ species: 'hinar', waterings: 0, water: 1, plantedOn: TODAY }), { owned: ['hinar'] });
    const calls = server({ 'GET /me/tree': mine(null, { owned: ['hinar'] }), 'POST /me/tree/plant': planted });
    renderApp(<TreePage />);
    expect(await screen.findByRole('heading', { name: 'Plant your tree' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(2);
    expect(screen.getByRole('radio', { name: /Berû/ })).toBeChecked();
    expect(screen.queryByText('Behîv')).toBeNull();
    // Picking the other changes the tree shown and plants nothing.
    await userEvent.click(screen.getByRole('radio', { name: /Hinar/ }));
    expect(screen.getByRole('region', { name: 'Hinar (Pomegranate)' })).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/me/tree/plant')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Plant: Hinar (Pomegranate)' }));
    expect(calls.find((c) => c.path === '/me/tree/plant')?.body).toEqual({ species: 'hinar' });
    expect(await screen.findByRole('heading', { name: 'Hinar' })).toBeInTheDocument();
  });

  it('shows the tree with how far it is to its next stage and the water held', async () => {
    server({ 'GET /me/tree': mine(view({ waterings: 24, water: 3 })) });
    renderApp(<TreePage />);
    expect(await screen.findByRole('heading', { name: 'Berû' })).toBeInTheDocument();
    expect(screen.getByText('Oak · Sapling · Day 13')).toBeInTheDocument();
    const bar = screen.getByRole('progressbar', { name: 'Next: Young tree' });
    expect(bar).toHaveAttribute('aria-valuenow', '6');
    expect(bar).toHaveAttribute('aria-valuemax', '22');
    expect(screen.getByText('Water: 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Water the tree' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Pour all 3' })).toBeInTheDocument();
    // It is well, so nothing is said about its health.
    expect(screen.queryByText('Thirsty')).toBeNull();
    // Its seven stages, with the current one marked.
    const steps = within(screen.getByRole('list', { name: 'Stages' })).getAllByRole('listitem');
    expect(steps).toHaveLength(7);
    expect(steps[3]).toHaveAttribute('aria-current', 'step');
  });

  it('pours one water, and says so when that grew the tree', async () => {
    const before = view({ waterings: 17, water: 2 });
    const after = view({ waterings: 18, water: 1 });
    const watered: Watered = { tree: after, poured: 1, grew: 3, harvests: 0, zer: 0, revived: false };
    const calls = server({ 'GET /me/tree': mine(before), 'POST /me/tree/water': watered });
    // Straight to the result, as under Reduce Motion.
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /reduce/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }));
    renderApp(<TreePage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Water the tree' }));
    expect(calls.find((c) => c.path === '/me/tree/water')?.body).toEqual({ count: 1 });
    const moment = await screen.findByRole('dialog', { name: 'It grew!' });
    expect(within(moment).getByText('Now it is: Sapling.')).toBeInTheDocument();
    await userEvent.click(within(moment).getByRole('button', { name: 'Continue' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'It grew!' })).toBeNull());
    expect(screen.getByText('Water: 1')).toBeInTheDocument();
    expect(screen.getByText('Oak · Sapling · Day 13')).toBeInTheDocument();
  });

  it('plays the pour in the scene, lets the tree be seen to grow where it stands, and only then says that it grew', async () => {
    const before = view({ waterings: 17, water: 2 });
    const after = view({ waterings: 18, water: 1 });
    server({ 'GET /me/tree': mine(before), 'POST /me/tree/water': { tree: after, poured: 1, grew: 3, harvests: 0, zer: 0, revived: false } satisfies Watered });
    const { container } = renderApp(<TreePage />);
    const water = await screen.findByRole('button', { name: 'Water the tree' });
    await userEvent.click(water);
    // The can is over the tree, and there is no pouring twice.
    await waitFor(() => expect(container.querySelector('.tree-pour-can')).not.toBeNull());
    expect(container.querySelectorAll('.tree-pour-drop').length).toBeGreaterThan(8);
    expect(water).toBeDisabled();
    expect(screen.queryByRole('dialog', { name: 'It grew!' })).toBeNull();
    // It still shows the tree as it was until the water lands.
    expect(screen.getByText('Oak · Seedling · Day 13')).toBeInTheDocument();
    // Then it grows in the scene out of a burst of light, before anything is said.
    await waitFor(() => expect(container.querySelector('.tree-burst')).not.toBeNull(), { timeout: 3000 });
    expect(container.querySelector('.tree-stage-art.is-grown')).not.toBeNull();
    expect(container.querySelector('.tree-stage-art.is-leaving.is-grow')).not.toBeNull();
    expect(screen.getByText('Oak · Sapling · Day 13')).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'It grew!' })).toBeNull();
    expect(await screen.findByRole('dialog', { name: 'It grew!' }, { timeout: 3000 })).toBeInTheDocument();
    expect(container.querySelector('.tree-burst')).toBeNull();
    expect(container.querySelector('.tree-stage-art.is-leaving')).toBeNull();
  });

  describe('its sounds', () => {
    let heard: string[] = [];
    let stop = (): void => undefined;
    beforeEach(() => {
      resetLessonSounds();
      heard = [];
      stop = onLessonSound((s) => heard.push(s));
    });
    afterEach(() => stop());

    it('is heard planted, as a seed settling into soil', async () => {
      server({ 'GET /me/tree': mine(null), 'POST /me/tree/plant': mine(view({ species: 'beru', waterings: 0, water: 1, plantedOn: TODAY })) });
      renderApp(<TreePage />);
      await userEvent.click(await screen.findByRole('button', { name: 'Plant: Berû (Oak)' }));
      expect(await screen.findByRole('heading', { name: 'Berû' })).toBeInTheDocument();
      expect(heard).toEqual(['tree-plant']);
    });

    it('is heard watered and growing, and the celebration after adds no chime over it', async () => {
      server({
        'GET /me/tree': mine(view({ waterings: 17, water: 2 })),
        'POST /me/tree/water': { tree: view({ waterings: 18, water: 1 }), poured: 1, grew: 3, harvests: 0, zer: 0, revived: false } satisfies Watered,
      });
      renderApp(<TreePage />);
      await userEvent.click(await screen.findByRole('button', { name: 'Water the tree' }));
      expect(heard).toEqual(['tree-water']);
      expect(await screen.findByRole('dialog', { name: 'It grew!' }, { timeout: 4000 })).toBeInTheDocument();
      expect(heard).toEqual(['tree-water', 'tree-grow']);
    });

    it('rustles when touched, though not with every touch of a quick hand', async () => {
      Object.defineProperty(Element.prototype, 'animate', { value: vi.fn(), configurable: true, writable: true });
      try {
        server({ 'GET /me/tree': mine(view()) });
        const { container } = renderApp(<TreePage />);
        expect(await screen.findByRole('heading', { name: 'Berû' })).toBeInTheDocument();
        const plot = container.querySelector('.tree-stage-plot')!;
        fireEvent.pointerDown(plot);
        fireEvent.pointerDown(plot);
        expect(heard).toEqual(['tree-touch']);
      } finally {
        delete (Element.prototype as { animate?: unknown }).animate;
      }
    });
  });

  it('hangs a swing from a great tree that is well, in the breeze with it, and none from one left to wilt', async () => {
    server({ 'GET /me/tree': mine(view({ waterings: 130 })) });
    const { container, unmount } = renderApp(<TreePage />);
    await screen.findByRole('heading', { name: 'Berû' });
    const plant = container.querySelector('.tree-stage-art .tree-art-plant');
    // The swing hangs from the swaying plant, its crown stirs on it under the swing, and the front stays still with the ground.
    expect(plant?.querySelector('.tree-art-sway.is-swaying > .tree-art-swing')).not.toBeNull();
    expect(plant?.querySelector('.tree-art-sway.is-swaying > .tree-art-crown + .tree-art-swing')).not.toBeNull();
    expect(container.querySelector('.tree-stage-art .tree-art > .tree-art-front')).not.toBeNull();
    unmount();
    server({ 'GET /me/tree': mine(view({ waterings: 130, lastWateredOn: '2026-11-08' })) });
    const dry = renderApp(<TreePage />);
    expect(await screen.findByText('Wilting')).toBeInTheDocument();
    expect(dry.container.querySelector('.tree-art-swing')).toBeNull();
  });

  it('stands in the scene of the learner’s own season, with the season blowing past it', async () => {
    const month = vi.spyOn(Date.prototype, 'getMonth').mockReturnValue(3);
    server({ 'GET /me/tree': mine(view({ species: 'behiv', waterings: 80 })) });
    const { container, unmount } = renderApp(<TreePage />);
    await screen.findByRole('heading', { name: 'Behîv' });
    // April is spring, and an almond in blossom sheds petals on the wind.
    expect(container.querySelector('.tree-stage')).toHaveClass('is-spring');
    expect(container.querySelector('.tree-ambient')).toHaveClass('is-petals');
    expect(container.querySelectorAll('.tree-ambient i').length).toBeGreaterThan(8);
    // It is all decoration, hidden from screen readers.
    expect(container.querySelector('.tree-scene')).toHaveAttribute('aria-hidden', 'true');
    expect(container.querySelector('.tree-ambient')).toHaveAttribute('aria-hidden', 'true');
    unmount();
    // January: the same page under snow.
    month.mockReturnValue(0);
    server({ 'GET /me/tree': mine(view({ waterings: 2 })) });
    const winter = renderApp(<TreePage />);
    await screen.findByRole('heading', { name: 'Berû' });
    expect(winter.container.querySelector('.tree-stage')).toHaveClass('is-winter');
    expect(winter.container.querySelector('.tree-ambient')).toHaveClass('is-snow');
  });

  it('floats a thought of water by a tree that wants some, and stills the air round one left to wilt', async () => {
    vi.spyOn(Date.prototype, 'getMonth').mockReturnValue(10);
    server({ 'GET /me/tree': mine(view({ waterings: 45, water: 1, lastWateredOn: '2026-11-08' })) });
    const { container, unmount } = renderApp(<TreePage />);
    expect(await screen.findByText('Wilting')).toBeInTheDocument();
    expect(container.querySelector('.tree-thought')).not.toBeNull();
    // In November a wilting tree sheds no leaves.
    expect(container.querySelector('.tree-ambient')).toBeNull();
    unmount();
    server({ 'GET /me/tree': mine(view()) });
    const well = renderApp(<TreePage />);
    await screen.findByRole('heading', { name: 'Berû' });
    expect(well.container.querySelector('.tree-thought')).toBeNull();
  });

  it('shows what is being grown toward: the next stage in its ring, or what a full-grown tree bears', async () => {
    server({ 'GET /me/tree': mine(view({ waterings: 24, water: 3 })) });
    const { container, unmount } = renderApp(<TreePage />);
    const ring = await screen.findByRole('progressbar', { name: 'Next: Young tree' });
    // Six of the twenty-two drops to the next stage close that share of the ring.
    const fill = ring.querySelector<SVGCircleElement>('.tree-goal-fill');
    const round = Number(fill?.style.strokeDasharray);
    expect(Number(fill?.style.strokeDashoffset) / round).toBeCloseTo(1 - 6 / 22, 4);
    // The picture in it is the next stage, not this one.
    expect(ring.querySelector('.tree-goal-art .tree-art')).not.toBeNull();
    expect(container.querySelectorAll('.tree-art')).toHaveLength(2);
    unmount();
    server({ 'GET /me/tree': mine(view({ waterings: 142, water: 0 })) });
    renderApp(<TreePage />);
    const harvest = await screen.findByRole('progressbar', { name: 'Next harvest' });
    expect(harvest.querySelector('.tree-goal-art .tree-art')).toBeNull();
  });

  it('pours all that is held at once, and celebrates a harvest with what it paid', async () => {
    const before = view({ waterings: 144, water: 4 });
    const after = view({ waterings: 148, water: 0, harvests: 1 });
    const calls = server({ 'GET /me/tree': mine(before, { zer: 10 }), 'POST /me/tree/water': { tree: after, poured: 4, grew: null, harvests: 1, zer: 25, revived: false } satisfies Watered });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /reduce/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }));
    renderApp(<TreePage />);
    expect(await screen.findByRole('progressbar', { name: 'Next harvest' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Pour all 4' }));
    expect(calls.find((c) => c.path === '/me/tree/water')?.body).toEqual({ count: 4 });
    const moment = await screen.findByRole('dialog', { name: 'Harvest!' });
    expect(moment).toHaveTextContent('+25');
    expect(screen.getByText('Harvests: 1')).toBeInTheDocument();
  });

  it('says plainly how a tree left dry is faring, and that water brought it back', async () => {
    const dry = view({ waterings: 45, water: 1, lastWateredOn: '2026-11-08' });
    expect(dry.health).toBe('wilting');
    server({ 'GET /me/tree': mine(dry), 'POST /me/tree/water': { tree: view({ waterings: 46, water: 0 }), poured: 1, grew: null, harvests: 0, zer: 0, revived: true } satisfies Watered });
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: /reduce/.test(q), media: q, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined }));
    renderApp(<TreePage />);
    expect(await screen.findByText('Wilting')).toBeInTheDocument();
    expect(screen.getByText('No water for 5 days.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Water the tree' }));
    expect(await screen.findByText('It is drinking again. Welcome back.')).toBeInTheDocument();
    expect(screen.queryByText('Wilting')).toBeNull();
  });

  it('leads to a lesson when no water is held', async () => {
    server({ 'GET /me/tree': mine(view({ water: 0 })) });
    renderApp(<TreePage />);
    expect(await screen.findByText('No water left. A finished lesson earns some.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start a lesson' })).toHaveAttribute('href', '/app/learn/next');
    expect(screen.queryByRole('button', { name: 'Water the tree' })).toBeNull();
  });

  it('says why when the server refuses a pour', async () => {
    server({ 'GET /me/tree': mine(view()), 'POST /me/tree/water': { code: 'TREE_NO_WATER', message: 'there is no water to pour: a lesson earns some' } }, { 'POST /me/tree/water': 409 });
    renderApp(<TreePage />);
    await userEvent.click(await screen.findByRole('button', { name: 'Water the tree' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  describe('the nursery', () => {
    it('lists every kind: the one that stands, and every other at its price', async () => {
      server({ 'GET /me/tree': mine(view(), { zer: 900 }) });
      renderApp(<TreePage />);
      await userEvent.click(await screen.findByRole('button', { name: 'Other trees' }));
      const sheet = await screen.findByRole('dialog', { name: 'The nursery' });
      expect(within(sheet).getAllByRole('listitem')).toHaveLength(TREE_SPECIES.length);
      expect(within(sheet).getByText('Growing now')).toBeInTheDocument();
      // The oak is planted, so it cannot be planted over itself.
      expect(within(sheet).queryByRole('button', { name: 'Plant: Berû (Oak)' })).toBeNull();
      // Only the oak is free: the pomegranate is bought like any other kind.
      expect(within(sheet).getByRole('button', { name: 'Buy: Hinar (Pomegranate)' })).toBeInTheDocument();
      expect(within(sheet).queryByText('Free')).toBeNull();
      expect(within(sheet).getByRole('button', { name: 'Buy: Tû (Mulberry)' })).toBeInTheDocument();
      expect(within(sheet).getByText('1,100')).toBeInTheDocument();
    });

    it('asks before planting another, saying what is lost and what stays, and keeps the tree when told to', async () => {
      const calls = server({ 'GET /me/tree': mine(view(), { owned: ['bi'] }), 'POST /me/tree/plant': mine(view({ species: 'bi', waterings: 0, plantedOn: TODAY }), { owned: ['bi'] }) });
      renderApp(<TreePage />);
      await userEvent.click(await screen.findByRole('button', { name: 'Other trees' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Plant: Bî (Willow)' }));
      const ask = await screen.findByRole('dialog', { name: 'Plant Bî?' });
      expect(within(ask).getByText('Your Berû will be gone, with everything it has grown. The water you hold stays with you.')).toBeInTheDocument();
      await userEvent.click(within(ask).getByRole('button', { name: 'Keep my tree' }));
      expect(calls.some((c) => c.path === '/me/tree/plant')).toBe(false);
      // Back at the kinds; this time it is planted.
      await userEvent.click(await screen.findByRole('button', { name: 'Plant: Bî (Willow)' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Plant it' }));
      expect(calls.find((c) => c.path === '/me/tree/plant')?.body).toEqual({ species: 'bi' });
      expect(await screen.findByRole('heading', { name: 'Bî' })).toBeInTheDocument();
      expect(screen.getByText('Willow · Seed · Day 1')).toBeInTheDocument();
    });

    it('buys a kind with Zêr, which plants nothing, and says how much is missing when it cannot be afforded', async () => {
      const calls = server({ 'GET /me/tree': mine(view(), { zer: 900 }), 'POST /me/tree/kinds/tu/buy': mine(view(), { zer: 500, owned: ['tu'] }) });
      renderApp(<TreePage />);
      await userEvent.click(await screen.findByRole('button', { name: 'Other trees' }));
      // Too expensive: the purchase is refused before it is sent.
      await userEvent.click(await screen.findByRole('button', { name: 'Buy: Dara Şevê (Night tree)' }));
      const dear = await screen.findByRole('dialog', { name: 'Buy Dara Şevê?' });
      expect(within(dear).getByText('You need 200 more Zêr.')).toBeInTheDocument();
      expect(within(dear).getByRole('button', { name: 'Buy' })).toBeDisabled();
      await userEvent.click(within(dear).getByRole('button', { name: 'Cancel' }));
      // Affordable.
      await userEvent.click(await screen.findByRole('button', { name: 'Buy: Tû (Mulberry)' }));
      const ask = await screen.findByRole('dialog', { name: 'Buy Tû?' });
      expect(within(ask).getByText('It costs 400 Zêr, once. After that you can plant it whenever you like.')).toBeInTheDocument();
      await userEvent.click(within(ask).getByRole('button', { name: 'Buy' }));
      expect(calls.some((c) => c.method === 'POST' && c.path === '/me/tree/kinds/tu/buy')).toBe(true);
      // Theirs to plant now; the oak is still planted.
      const sheet = await screen.findByRole('dialog', { name: 'The nursery' });
      expect(await within(sheet).findByRole('button', { name: 'Plant: Tû (Mulberry)' })).toBeInTheDocument();
      expect(within(sheet).getByText('Yours')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Berû' })).toBeInTheDocument();
    });
  });

  it('says trees are on their way on a server that has none yet', async () => {
    server({});
    renderApp(<TreePage />);
    expect(await screen.findByText('Trees are on their way. Come back soon.')).toBeInTheDocument();
  });
});

describe('ProfileTree', () => {
  it('shows somebody’s tree: its kind, its stage, how long it has stood and what it has borne', () => {
    renderApp(<ProfileTree tree={{ species: 'hinar', stage: 6, health: 'fresh', age: 60, harvests: 2 }} />);
    expect(screen.getByRole('img', { name: 'Hinar, Great tree' })).toBeInTheDocument();
    expect(screen.getByText('Pomegranate')).toBeInTheDocument();
    expect(screen.getByText('Great tree · Day 61 · Harvests: 2')).toBeInTheDocument();
    // Somebody else's tree has no link.
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('says how it fares only when that is not well', () => {
    renderApp(<ProfileTree tree={{ species: 'beru', stage: 4, health: 'withered', age: 30, harvests: 0 }} />);
    expect(screen.getByText('Withered')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Berû, Young tree, Withered' })).toBeInTheDocument();
  });

  it('leads to one’s own tree, and invites planting before there is one', () => {
    const { unmount } = renderApp(<ProfileTree tree={{ species: 'beru', stage: 2, health: 'fresh', age: 3, harvests: 0 }} own />);
    expect(screen.getByRole('link', { name: 'My tree' })).toHaveAttribute('href', '/app/tree');
    unmount();
    renderApp(<ProfileTree tree={null} own />);
    expect(screen.getByRole('link', { name: /Plant your tree/ })).toHaveAttribute('href', '/app/tree');
  });

  it('shows nothing of a tree nobody has planted, a kind this page cannot draw, or on a server without trees', () => {
    const { container, rerender } = renderApp(<ProfileTree tree={null} />);
    expect(container.querySelector('.profile-tree')).toBeNull();
    rerender(<ProfileTree tree={undefined} own />);
    expect(container.querySelector('.profile-tree')).toBeNull();
    rerender(<ProfileTree tree={{ species: 'cactus' as never, stage: 3, health: 'fresh', age: 1, harvests: 0 }} />);
    expect(container.querySelector('.profile-tree')).toBeNull();
  });
});
