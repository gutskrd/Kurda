// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { GARDEN_KINDS, POTION_CAP, POTION_GEWHER, newGarden, nextLevel, pourGarden, thingView, type GardenAnswer, type GardenState } from '@kurda/shared';
import { navigation } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { onSound, resetSounds } from '../feedback/sounds';
import { GardenScreen } from './GardenScreen';
import { ProfileGarden } from './ProfileGarden';

/*
 * The phone's garden against a stand-in server built from the shared garden rules: the purse, the next step,
 * watering, picking a day’s gems and a tree’s crop, the seed shop and its potions, moving a thing and opening more land.
 */

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => navigation.navigate.mockReset());
afterEach(cleanup);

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

/** A first garden: the oak sapling in the middle, the tomato patch beside it, and a lesson’s water held. */
const first = (): GardenState => newGarden('oak', 'patch');

describe('the garden’s screen', () => {
  it('shows what is held and waters everything with what lessons brought, heard as water', async () => {
    const start = first();
    const poured = pourGarden(start, start.water);
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/water': ok(answer(poured.state, {}, { poured: poured.poured })) });
    testAuth.client = client;
    resetSounds();
    const heard: string[] = [];
    const stop = onSound((f) => heard.push(f));
    try {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      const purse = await screen.findByTestId('garden-purse');
      expect(within(purse).getByLabelText(`Water: ${start.water}`)).toBeTruthy();
      expect(within(purse).getByLabelText('Gems: 120')).toBeTruthy();
      // Somebody the server does not let buy with Zêr sees no Zêr here.
      expect(within(purse).queryByLabelText(/Zêr/)).toBeNull();
      expect(screen.getByRole('button', { name: /^Berû \(Oak\)/ })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Water everything' }));
      expect(await screen.findByText(new RegExp(`^Poured: ${poured.poured}\\.`))).toBeTruthy();
      expect(client.calls.find((c) => c.path === '/me/garden/water')?.body).toEqual({ count: start.water });
      expect(heard[0]).toBe('tree-water');
    } finally {
      stop();
    }
  });

  it('says the one thing worth doing next, and leads to a lesson when only water will do', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('You have water to pour. It helps everything grow.')).toBeTruthy();
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer({ ...first(), water: 0 }, { gewher: 0 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('Finish a lesson to bring more water.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start a lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
  });

  it('says once which keepsake came while the garden was away', async () => {
    const start = first();
    const kept: GardenState = { ...start, things: [...start.things, { id: 'k1', kind: 'flag', u: 3, v: 2, growth: 0, harvests: 0, held: 0 }] };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(kept, {}, { arrived: ['k1'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('A keepsake came to your garden: Al.')).toBeTruthy();
  });

  it('opens a harvest kind to say what it gathers a day, and picks the gems it has gathered', async () => {
    const ripe = GARDEN_KINDS.tomatoes.drops * 2;
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'tom', kind: 'tomatoes', u: 3, v: 3, growth: ripe, harvests: 0, held: 3 }] };
    const picked: GardenState = { ...ready, things: [{ ...ready.things[0]!, harvests: 1, held: 0 }] };
    const view = thingView(ready, ready.things[0]!);
    expect(view.ready).toBe(true);
    const client = fakeClient({ 'GET /me/garden': ok(answer(ready)), 'POST /me/garden/harvest': ok(answer(picked, { gewher: 120 + view.pays }, { gewher: view.pays })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    // Ready to pick, it carries its sign.
    expect(await screen.findByTestId('garden-ready-sign')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^Bacanê sor \(Tomatoes\)/ }));
    const detail = await screen.findByTestId('garden-detail');
    expect(within(detail).getByText('Harvest')).toBeTruthy();
    expect(within(detail).getByText(`It gathers gems on each day you come: ${view.perDay} a day.`)).toBeTruthy();
    fireEvent.click(within(detail).getByRole('button', { name: `Pick: +${view.pays} gems` }));
    expect(await screen.findByText(new RegExp(`\\+${view.pays} gems`))).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/me/garden/harvest')?.body).toEqual({ id: 'tom' });
    // Picked, the bed stays and says when more will come.
    expect(await within(await screen.findByTestId('garden-detail')).findByText('More gems grow here on the next day you come.')).toBeTruthy();
  });

  it('picks a decoration tree’s crop, which brings no gems', async () => {
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'oak', kind: 'beru', u: 3, v: 3, growth: 999, harvests: 0, held: 0 }] };
    const view = thingView(ready, ready.things[0]!);
    expect(view.ready).toBe(true);
    expect(view.pays).toBe(0);
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(ready)), 'POST /me/garden/harvest': ok(answer(ready, {}, { zer: 15 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Berû \(Oak\)/ }));
    const detail = await screen.findByTestId('garden-detail');
    expect(within(detail).getByText('Decoration')).toBeTruthy();
    expect(within(detail).getByText(/The oak of the Zagros/)).toBeTruthy();
    fireEvent.click(within(detail).getByRole('button', { name: 'Pick the crop' }));
    expect(await screen.findByText(/\+15 Zêr/)).toBeTruthy();
    expect(screen.queryByText(/gems\./)).toBeNull();
  });

  it('opens on the seed shop when asked, buys seeds with gems, and says how many more gems a dearer kind needs', async () => {
    const start = first();
    const bought: GardenState = { ...start, things: [...start.things, { id: 'tul', kind: 'tulips', u: 3, v: 2, growth: 0, harvests: 0, held: 0 }] };
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 40 })), 'POST /me/garden/buy': ok(answer(bought, { gewher: 10 }, { placed: 'tul' })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    expect(within(shop).getByRole('heading', { name: 'Harvest' })).toBeTruthy();
    expect(within(shop).getByRole('heading', { name: 'Decoration' })).toBeTruthy();
    expect(within(shop).getByRole('heading', { name: 'Flowers' })).toBeTruthy();
    expect(within(within(shop).getByTestId('garden-shop-pumpkin')).getByText(`+${GARDEN_KINDS.pumpkin.yields} a day`)).toBeTruthy();
    // Too dear for now: a press says why rather than buying.
    fireEvent.click(within(shop).getByTestId('garden-buy-apple'));
    expect(client.calls.some((c) => c.path === '/me/garden/buy')).toBe(false);
    fireEvent.click(within(shop).getByRole('button', { name: /^Buy Lale/ }));
    expect(await screen.findByText('Lale is in your garden.')).toBeTruthy();
    const buy = client.calls.find((c) => c.path === '/me/garden/buy')?.body as { kind: string; requestId: string };
    expect(buy.kind).toBe('tulips');
    expect(buy.requestId).toEqual(expect.any(String));
  });

  it('sells a potion for gems from the seed shop, and shows the gems left', async () => {
    const client = fakeClient({
      'GET /me/garden': ok(answer(first(), { gewher: 100 })),
      'GET /me/potions': ok({ potions: 1 }),
      'POST /me/potions/buy': ok({ potions: 2, gewher: 100 - POTION_GEWHER }),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    expect(await within(shop).findByText(`You have 1 of ${POTION_CAP}`)).toBeTruthy();
    fireEvent.click(within(shop).getByRole('button', { name: `Buy a potion for ${POTION_GEWHER} gems` }));
    expect(await within(shop).findByText('Bought. It waits for your next lesson.')).toBeTruthy();
    expect(within(shop).getByText(`You have 2 of ${POTION_CAP}`)).toBeTruthy();
    expect(within(shop).getByText(`Gems: ${100 - POTION_GEWHER}`)).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/me/potions/buy')?.body).toEqual({ requestId: expect.any(String) });
  });

  it('moves a thing to the square chosen, and can be let go of', async () => {
    const start = first();
    const moved: GardenState = { ...start, things: [{ ...start.things[0]!, u: 2, v: 3 }, start.things[1]!] };
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/move': ok(answer(moved)) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Berû \(Oak\)/ }));
    fireEvent.click(within(await screen.findByTestId('garden-detail')).getByRole('button', { name: 'Move' }));
    expect(await screen.findByText('Tap a square for Berû.')).toBeTruthy();
    // While moving, the garden’s own buttons step aside for its squares.
    expect(screen.queryByRole('button', { name: 'Water everything' })).toBeNull();
    fireEvent.click(screen.getByTestId('garden-square-2-3'));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/me/garden/move')?.body).toEqual({ id: 'oak', u: 2, v: 3 }));
    expect(await screen.findByRole('button', { name: 'Water everything' })).toBeTruthy();
  });

  it('offers more land once enough lessons are done, for its price in gems', async () => {
    const early = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    testAuth.client = early;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const land = await screen.findByTestId('garden-land');
    expect(within(land).getAllByText(/Lessons still to go:/).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId('garden-open-land'));
    expect(early.calls.some((c) => c.path === '/me/garden/open')).toBe(false);
    cleanup();

    const ready: GardenState = { ...first(), earned: 10_000 };
    const next = nextLevel(ready)!;
    const client = fakeClient({ 'GET /me/garden': ok(answer(ready, { gewher: next.price })), 'POST /me/garden/open': ok(answer({ ...ready, level: 2 }, { gewher: 0 })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: `Open: ${next.price}` }));
    expect(await screen.findByText('New land is open.')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/me/garden/open')).toBe(true);
  });

  it('says plainly when the server has no gardens yet', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': fail({ kind: 'client', status: 404, code: 'NOT_FOUND', message: 'no route' }) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('Gardens are on their way. Come back soon.')).toBeTruthy();
  });
});

describe('a garden on a profile', () => {
  it('is one picture with what grows in it, and nothing for somebody else before anything stands', () => {
    const glimpse = { level: 1 as const, things: [{ kind: 'beru' as const, u: 3, v: 3, stage: 1 as const, ready: false }] };
    renderWithProviders(<ProfileGarden garden={glimpse} />);
    expect(screen.getByRole('img', { name: 'One thing growing' })).toBeTruthy();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    cleanup();
    renderWithProviders(<ProfileGarden garden={{ level: 1, things: [] }} />);
    expect(screen.queryByTestId('profile-garden')).toBeNull();
  });
});
