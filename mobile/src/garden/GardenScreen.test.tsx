// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-status-bar', () => ({ StatusBar: () => null }));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
  GARDEN_KINDS,
  CIRCLE_WORKS,
  GARDEN_MOST,
  GARDEN_PLACES_LAID,
  GARDEN_SIDE,
  GARDEN_THEME_KINDS,
  GARDEN_TILE_PRICES,
  LANDING_ORDER,
  POTION_CAP,
  POTION_GEWHER,
  WELL_LEVELS,
  cropGewherOf,
  fetchWater,
  gardenCamera,
  gardenGlimpse,
  hurryPrice,
  isOpen,
  landingSquare,
  squareNextTo,
  moveThing,
  newGarden,
  nextLevel,
  noTileStock,
  pourGarden,
  squareMiddle,
  thingView,
  topLevelOf,
  VISITOR_BEAUTY,
  wellOf,
  wellReadyIn,
  zerForGems,
  zerPriceOf,
  type GardenAnswer,
  type GardenState,
  type MyGarden,
} from '@kurda/shared';
import { navigation, refocus } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import type { HapticEvent } from '../feedback/hapticPacing';
import { onSound, resetSounds } from '../feedback/sounds';
import { GardenScreen } from './GardenScreen';
import { ProfileGarden } from './ProfileGarden';
import { SEED_SECTION_KEY } from './seedSection';

/*
 * The phone's garden against a stand-in server built from the shared garden rules: the purse, the next step, the well
 * fetched, waited for or hurried, watering, picking a day’s gems and a tree’s crop, the seed shop with its potions and
 * limits, moving a thing, opening more land, raising a thing, laying paths, the garden’s day with its goals and rain,
 * the animals that visit, the hut, stall and apple tree below the garden, paying in Zêr, the garden’s looks, the gift
 * flower, the first week and the friends who came by.
 */

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  navigation.navigate.mockReset();
  // What this phone remembers having shown (rain, the animals met) starts empty for each garden.
  localStorage.clear();
});
afterEach(cleanup);

/** What the purse holds, and the floor, the day, the looks, the gift and the friends who came by, besides its things. */
type Money = { gewher?: number; zer?: number; zerBuys?: boolean } & Partial<Pick<MyGarden, 'tiles' | 'tileStock' | 'woke' | 'rain' | 'theme' | 'themes' | 'gift' | 'days' | 'visits' | 'today' | 'festival'>>;

const MINUTE = 60_000;

/** A garden as GET /me/garden and every action answer it at `now`, with what the action did on top. */
function answer(state: GardenState, money: Money = {}, over: Partial<GardenAnswer> = {}, now = Date.now()): GardenAnswer {
  const well = wellOf(state);
  const readyIn = wellReadyIn(state, now);
  return {
    garden: {
      level: state.level,
      water: state.water,
      poured: state.poured,
      things: state.things.map((x) => thingView(state, x, now)),
      well: well ? { id: well.id, drops: WELL_LEVELS[well.level - 1]!.drops, rest: WELL_LEVELS[well.level - 1]!.rest, readyIn, hurry: hurryPrice(readyIn) } : null,
      next: nextLevel(state),
      gewher: money.gewher ?? 120,
      zer: money.zer ?? 0,
      zerBuys: money.zerBuys ?? false,
      tiles: money.tiles ?? [],
      tileStock: money.tileStock ?? noTileStock(),
      ...(money.woke === undefined ? {} : { woke: money.woke }),
      ...(money.rain === undefined ? {} : { rain: money.rain }),
      ...(money.theme === undefined ? {} : { theme: money.theme, themes: money.themes ?? ['default', money.theme] }),
      ...(money.gift === undefined ? {} : { gift: money.gift }),
      ...(money.days === undefined ? {} : { days: money.days }),
      ...(money.visits === undefined ? {} : { visits: money.visits }),
      ...(money.today === undefined ? {} : { today: money.today }),
      ...(money.festival === undefined ? {} : { festival: money.festival }),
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

/** A first garden: the oak sapling in the middle, the tomato patch beside it, its well full, and a fetch’s water held. */
const first = (): GardenState => ({ ...newGarden('oak', 'patch', 'well'), water: WELL_LEVELS[0]!.drops });

/** A garden whose well was fetched `ago` minutes before now, so it rests what is left of its four hours. */
const fetched = (state: GardenState, ago: number, now = Date.now()): GardenState => ({ ...state, fetchedAt: now - ago * MINUTE });

/** Opens the spade at the top and takes one of its ways, or presses the spade itself while it has only one. */
async function takeWay(id: string): Promise<void> {
  const button = await waitFor(() => screen.queryByTestId('garden-more') ?? screen.getByTestId(id));
  fireEvent.click(button);
  if (button.getAttribute('data-testid') === 'garden-more') fireEvent.click(await screen.findByTestId(id));
}

/** The ways the spade holds, in their order; it is folded away again. */
async function waysShown(): Promise<(string | null)[]> {
  fireEvent.click(await screen.findByTestId('garden-more'));
  const menu = await screen.findByTestId('garden-ways');
  const ids = within(menu)
    .getAllByRole('button')
    .map((b) => b.getAttribute('data-testid'));
  fireEvent.click(screen.getByTestId('garden-ways-close'));
  await waitFor(() => expect(screen.queryByTestId('garden-ways')).toBeNull());
  return ids.filter((id) => id !== null && id !== 'garden-ways-close');
}

/** The gesture system skips a move stamped with the same millisecond as the last, so a finger pauses between two. */
const pause = (): Promise<unknown> => act(() => new Promise((done) => setTimeout(done, 3)));

describe('the garden’s screen', () => {
  it('shows what is held and waters everything with what the well brought, heard as water', async () => {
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
      fireEvent.click(screen.getByTestId('garden-go'));
      expect(await screen.findByText(new RegExp(`^Poured: ${poured.poured}\\.`))).toBeTruthy();
      expect(client.calls.find((c) => c.path === '/me/garden/water')?.body).toEqual({ count: start.water });
      expect(heard[0]).toBe('tree-water');
    } finally {
      stop();
    }
  });

  it('says the one thing worth doing next: pour, fetch, wait for the well with a lesson meanwhile, or learn', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('You have water to pour. It helps everything grow.')).toBeTruthy();
    expect(screen.getByTestId('garden-go').getAttribute('aria-label')).toBe('Water everything');
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer({ ...first(), water: 0 }, { gewher: 0 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-step-fetch')).textContent).toBe(`Your well is full. Fetch its ${WELL_LEVELS[0]!.drops} buckets.`);
    expect(screen.getByTestId('garden-go').getAttribute('aria-label')).toBe('Fetch water');
    expect(screen.queryByRole('button', { name: 'Start a lesson' })).toBeNull();
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(fetched({ ...first(), water: 0 }, 60), { gewher: 0 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('The well fills again soon. Lessons meanwhile earn gems.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start a lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    cleanup();
    // Nothing drinks and nothing can be bought: a lesson is the way on.
    const still: GardenState = { ...first(), water: 0, things: first().things.filter((x) => x.kind === 'well') };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(still, { gewher: 0 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('Finish a lesson to earn gems for your garden.')).toBeTruthy();
  });

  /* A tab has no way back to offer, and stays open under the others, so a second ask for the seeds opens the shop again. */
  it('is a tab without a way back, and opens the seed shop once each time it is asked to', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    const shown = vi.fn();
    const { rerender } = renderWithProviders(<GardenScreen onSeedsShown={shown} />);
    await screen.findByTestId('garden-purse');
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull();
    expect(screen.queryByTestId('garden-seed-shop')).toBeNull();
    rerender(<GardenScreen seeds onSeedsShown={shown} />);
    expect(await screen.findByTestId('garden-seed-shop')).toBeTruthy();
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it('is shown to friends as it stands, from its own button', async () => {
    const start = first();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start)) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await takeWay('garden-share');
    fireEvent.click(await screen.findByRole('button', { name: 'My day' }));
    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('RojMake', { card: { card: { of: 'garden', unit: 0, title: null, garden: gardenGlimpse(start) } } }));
  });

  it('says once which keepsake came while the garden was away', async () => {
    const start = first();
    const kept: GardenState = { ...start, things: [...start.things, { id: 'k1', kind: 'flag', u: 3, v: 2, growth: 0, harvests: 0, held: 0, level: 1 }] };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(kept, {}, { arrived: ['k1'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText(/^A keepsake came to your garden: Al\./)).toBeTruthy();
  });

  it('picks a ready harvest kind with one tap and no sheet, heard and felt, then opens it to say when more will come', async () => {
    const ripe = GARDEN_KINDS.tomatoes.drops * 2;
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'tom', kind: 'tomatoes', u: 3, v: 3, growth: ripe, harvests: 0, held: 3, level: 1 }] };
    const picked: GardenState = { ...ready, things: [{ ...ready.things[0]!, harvests: 1, held: 0 }] };
    const view = thingView(ready, ready.things[0]!, Date.now());
    expect(view.ready).toBe(true);
    expect(thingView(picked, picked.things[0]!, Date.now()).ready).toBe(false);
    const client = fakeClient({ 'GET /me/garden': ok(answer(ready)), 'POST /me/garden/harvest': ok(answer(picked, { gewher: 120 + view.pays }, { gewher: view.pays })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    // Ready to pick, it carries its sign.
    expect(await screen.findByTestId('garden-ready-sign')).toBeTruthy();
    await sensed(async (heard, felt) => {
      fireEvent.click(screen.getByRole('button', { name: /^Bacansor \(Tomatoes\)/ }));
      expect((await screen.findByTestId('garden-note')).textContent).toMatch(new RegExp(`\\+${view.pays} gems`));
      expect(heard).toContain('reward');
      expect(felt).toContain('correct');
    });
    expect(client.calls.find((c) => c.path === '/me/garden/harvest')?.body).toEqual({ id: 'tom' });
    expect(screen.queryByTestId('garden-detail')).toBeNull();
    expect(within(screen.getByTestId('garden-purse')).getByLabelText(`Gems: ${120 + view.pays}`)).toBeTruthy();
    // Picked, the bed stays: a tap now opens it, to say what it is and when more will come.
    fireEvent.click(screen.getByRole('button', { name: /^Bacansor \(Tomatoes\)/ }));
    const detail = await screen.findByTestId('garden-detail');
    expect(within(detail).getByText('Harvest')).toBeTruthy();
    expect(within(detail).getByText('More gems grow here on the next day you learn.')).toBeTruthy();
    expect(client.calls.filter((c) => c.path === '/me/garden/harvest')).toHaveLength(1);
  });

  it('picks a decoration tree’s crop with one tap, for its gems and a member’s Zêr, said on the garden', async () => {
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'oak', kind: 'beru', u: 3, v: 3, growth: 999, harvests: 0, held: 0, level: 1 }] };
    const picked: GardenState = { ...ready, things: [{ ...ready.things[0]!, harvests: 999 }] };
    const crop = cropGewherOf('beru');
    const view = thingView(ready, ready.things[0]!, Date.now());
    expect(view.ready).toBe(true);
    expect(view.pays).toBe(crop);
    expect(thingView(picked, picked.things[0]!, Date.now()).ready).toBe(false);
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(ready)), 'POST /me/garden/harvest': ok(answer(picked, {}, { gewher: crop, zer: 15 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Berû \(Oak\)/ }));
    const note = (await screen.findByTestId('garden-note')).textContent;
    expect(note).toMatch(new RegExp(`\\+${crop} gems`));
    expect(note).toMatch(/\+15 Zêr/);
    expect(screen.queryByTestId('garden-detail')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Berû \(Oak\)/ }));
    const detail = await screen.findByTestId('garden-detail');
    expect(within(detail).getByText('Decoration')).toBeTruthy();
    expect(within(detail).getByText(`Each crop brings ${crop} gems.`)).toBeTruthy();
  });

  it('says a crop picked past the day’s few pays its gems again tomorrow', async () => {
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'oak', kind: 'beru', u: 3, v: 3, growth: 999, harvests: 0, held: 0, level: 1 }] };
    const picked: GardenState = { ...ready, things: [{ ...ready.things[0]!, harvests: 999 }] };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(ready)), 'POST /me/garden/harvest': ok(answer(picked, {}, { cropLater: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Berû \(Oak\)/ }));
    expect((await screen.findByTestId('garden-note')).textContent).toMatch(/Crops pay gems again tomorrow\./);
  });

  it('opens a growing thing’s card with one tap, asking the server nothing', async () => {
    const client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await sensed(async (heard, felt) => {
      fireEvent.click(await screen.findByRole('button', { name: /^Berû \(Oak\)/ }));
      expect(within(await screen.findByTestId('garden-detail')).getByTestId('garden-water-this')).toBeTruthy();
      expect(heard).toContain('tree-touch');
      expect(felt).toContain('select');
    });
    expect(client.calls.filter((c) => c.method === 'POST')).toHaveLength(0);
  });

  it('points at the thing the next step is done on, and at nothing else, until a sheet covers it', async () => {
    const ripe = GARDEN_KINDS.tomatoes.drops * 2;
    const start: GardenState = { ...first(), water: 0, things: [...first().things.filter((x) => x.kind !== 'tomatoes'), { id: 'tom', kind: 'tomatoes', u: 2, v: 2, growth: ripe, harvests: 0, held: 3, level: 1 }] };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(fetched(start, 60))) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-pointer-tom')).toBeTruthy();
    expect(screen.getByTestId('garden-pointer-ring-tom')).toBeTruthy();
    for (const id of ['oak', 'well']) {
      expect(screen.queryByTestId(`garden-pointer-${id}`)).toBeNull();
      expect(screen.queryByTestId(`garden-pointer-ring-${id}`)).toBeNull();
    }
    // Only to be seen: the step line already says it.
    expect(screen.getByTestId('garden-pointer-tom').getAttribute('aria-label')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Berû \(Oak\)/ }));
    await screen.findByTestId('garden-detail');
    expect(screen.queryByTestId('garden-pointer-tom')).toBeNull();
    cleanup();

    // Before everything can be watered at once, it points at a plant to water.
    const dry = first();
    const thirsty = dry.things.map((x) => thingView(dry, x, Date.now())).find((x) => x.toward !== null && !x.ready)!;
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(dry, { days: 2, woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId(`garden-pointer-${thirsty.id}`)).toBeTruthy();
    for (const x of dry.things.filter((y) => y.id !== thirsty.id)) expect(screen.queryByTestId(`garden-pointer-${x.id}`)).toBeNull();
  });

  it('opens on the seed shop when asked, buys seeds with gems, and says how many more gems a dearer kind needs', async () => {
    const start = first();
    const bought: GardenState = { ...start, things: [...start.things, { id: 'tul', kind: 'tulips', u: 3, v: 2, growth: 0, harvests: 0, held: 0, level: 1 }] };
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 40 })), 'POST /me/garden/buy': ok(answer(bought, { gewher: 10 }, { placed: 'tul' })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    // It opens on what gathers gems.
    expect(await within(shop).findByRole('heading', { name: 'Harvest' })).toBeTruthy();
    // One short line of what matters: the gems a crop brings and how many the garden has, said in full to a screen reader.
    const pumpkin = within(within(shop).getByTestId('garden-shop-pumpkin')).getByTestId('garden-meta-pumpkin');
    expect(within(pumpkin).getByText(`+${GARDEN_KINDS.pumpkin.yields}`)).toBeTruthy();
    expect(pumpkin.getAttribute('aria-label')).toMatch(new RegExp(`^\\+${GARDEN_KINDS.pumpkin.yields} a day, \\d+ of ${GARDEN_MOST.pumpkin} in your garden$`));
    // Too dear for now: a press says why rather than buying.
    fireEvent.click(within(shop).getByTestId('garden-buy-apple'));
    expect(client.calls.some((c) => c.path === '/me/garden/buy')).toBe(false);
    expect(await within(shop).findByText(`You need ${GARDEN_KINDS.apple.price - 40} more gems. Learning earns them.`)).toBeTruthy();
    const flowers = await shelf(shop, 'flowers');
    expect(within(flowers).getByRole('heading', { name: 'Flowers' })).toBeTruthy();
    fireEvent.click(within(flowers).getByRole('button', { name: /^Buy Lale/ }));
    // It looks for its square first: the shop makes way for the hill, and nothing is paid yet.
    const tray = await screen.findByTestId('garden-placing');
    expect(within(tray).getByText('Tap a square for Lale.')).toBeTruthy();
    expect(within(tray).getByTestId('garden-placing-price').textContent).toBe(String(GARDEN_KINDS.tulips.price));
    expect(client.calls.some((c) => c.path === '/me/garden/buy')).toBe(false);
    fireEvent.click(within(tray).getByRole('button', { name: 'Set it down' }));
    expect(await screen.findByText('Lale is in your garden.')).toBeTruthy();
    const [u, v] = landingSquare(start, 'tulips')!;
    expect(client.calls.find((c) => c.path === '/me/garden/buy')?.body).toEqual({ kind: 'tulips', requestId: expect.any(String), u, v });
    expect(screen.queryByTestId('garden-placing')).toBeNull();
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
    const potions = await shelf(shop, 'potions');
    expect(within(potions).getByRole('heading', { name: 'Potions' })).toBeTruthy();
    // The card has no room to say what a potion does, so the section says it first.
    expect(within(potions).getByText('Fills your hearts again. Found in brass and gold quest chests, and bought with gems.')).toBeTruthy();
    expect((await within(shop).findByTestId('garden-potion-held')).getAttribute('aria-label')).toBe(`You have 1 of ${POTION_CAP}`);
    fireEvent.click(within(shop).getByRole('button', { name: `Buy a potion for ${POTION_GEWHER} gems` }));
    expect(await within(shop).findByText('Bought. It waits for your next lesson.')).toBeTruthy();
    expect(within(shop).getByTestId('garden-potion-held').getAttribute('aria-label')).toBe(`You have 2 of ${POTION_CAP}`);
    expect(within(shop).getByTestId('garden-potion-held').textContent).toBe(`2/${POTION_CAP}`);
    // The gems left, by the sheet's title: short to see, whole to hear.
    const left = within(screen.getByTestId('garden-shop-purse')).getByLabelText(`Gems: ${100 - POTION_GEWHER}`);
    expect(left.textContent).toBe(String(100 - POTION_GEWHER));
    expect(client.calls.find((c) => c.path === '/me/potions/buy')?.body).toEqual({ requestId: expect.any(String) });
  });

  it('moves a thing to the square chosen, and can be let go of', async () => {
    const start = first();
    const moved: GardenState = { ...start, things: [{ ...start.things[0]!, u: 2, v: 3 }, ...start.things.slice(1)] };
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/move': ok(answer(moved)) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Berû \(Oak\)/ }));
    fireEvent.click(within(await screen.findByTestId('garden-detail')).getByRole('button', { name: 'Move' }));
    expect(await screen.findByText('Tap a square for Berû.')).toBeTruthy();
    // While moving, the garden’s own buttons step aside for its squares.
    expect(screen.queryByTestId('garden-more')).toBeNull();
    expect(screen.queryByTestId('garden-says')).toBeNull();
    fireEvent.click(screen.getByTestId('garden-square-2-3'));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/me/garden/move')?.body).toEqual({ id: 'oak', u: 2, v: 3 }));
    expect(await screen.findByTestId('garden-more')).toBeTruthy();
  });

  it('refuses a square something else stands on when moving by choosing, heard and said, and stays ready for another', async () => {
    const start = first();
    const patch = start.things[1]!;
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)) });
    testAuth.client = client;
    resetSounds();
    const heard: string[] = [];
    const stop = onSound((f) => heard.push(f));
    try {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      fireEvent.click(await screen.findByRole('button', { name: /^Berû \(Oak\)/ }));
      fireEvent.click(within(await screen.findByTestId('garden-detail')).getByRole('button', { name: 'Move' }));
      const taken = await screen.findByTestId(`garden-square-${patch.u}-${patch.v}`);
      expect(taken.getAttribute('aria-label')).toMatch(/stands here$/);
      // The oak’s own square is free to it.
      expect(screen.getByTestId('garden-square-3-3').getAttribute('aria-label')).toBe('Move here, row 4, column 4');
      fireEvent.click(taken);
      expect(await screen.findByTestId('garden-refused')).toBeTruthy();
      expect(screen.getByTestId('garden-placing-says').textContent).toMatch(/already stands there\. Berû stays where it was\.$/);
      expect(screen.getByTestId('garden-square-3-3')).toBeTruthy();
      expect(heard).toContain('tree-refuse');
      expect(client.calls.some((c) => c.path === '/me/garden/move')).toBe(false);
    } finally {
      stop();
    }
  });

  it('sends a held thing let go over land not yet open back home, flashing that square and saying why', async () => {
    const start = first();
    const oak = start.things.find((x) => x.id === 'oak')!;
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)) });
    testAuth.client = client;
    resetSounds();
    const heard: string[] = [];
    const stop = onSound((f) => heard.push(f));
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 390, configurable: true });
    Object.defineProperty(document.documentElement, 'clientHeight', { value: 844, configurable: true });
    window.dispatchEvent(new Event('resize'));
    try {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      await screen.findByRole('button', { name: /^Berû \(Oak\)/ });
      const layer = screen.getByTestId('garden-touch');
      const width = parseFloat(screen.getByTestId('garden-scene').style.width);
      const view = gardenCamera(start.level);
      const k = width / view.width;
      vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: width, bottom: view.height * k, width, height: view.height * k, x: 0, y: 0, toJSON: () => ({}) });
      const at = (u: number, v: number): { clientX: number; clientY: number } => {
        const [x, y] = squareMiddle(u, v);
        return { clientX: (x - view.left) * k, clientY: (y - view.top) * k };
      };
      // A square not yet open that the picture still shows, beside the open land.
      const shown = (u: number, v: number): boolean => {
        const [x, y] = squareMiddle(u, v);
        return x > view.left && x < view.left + view.width && y > view.top && y < view.top + view.height;
      };
      const squares = Array.from({ length: GARDEN_SIDE * GARDEN_SIDE }, (_, i) => [i % GARDEN_SIDE, Math.floor(i / GARDEN_SIDE)] as const);
      const closed = squares.find(([u, v]) => !isOpen(u, v, start.level) && shown(u, v))!;
      const from = at(oak.u!, oak.v!);
      const to = at(closed[0], closed[1]);
      const was = screen.getByTestId('garden-thing-oak').style.left;
      fireEvent.mouseDown(layer, { ...from, button: 0 });
      expect(await screen.findByTestId('garden-carried', {}, { timeout: 1000 })).toBeTruthy();
      fireEvent.mouseMove(layer, to);
      fireEvent.mouseUp(layer, to);
      expect(await screen.findByTestId('garden-refused')).toBeTruthy();
      expect(screen.getByTestId('garden-note').textContent).toBe('Things stand only on your open land, the lit squares. Open more land to set them further out.');
      expect(heard).toContain('tree-refuse');
      await waitFor(() => expect(screen.getByTestId('garden-thing-oak').style.left).toBe(was));
      expect(client.calls.some((c) => c.path === '/me/garden/move')).toBe(false);
    } finally {
      stop();
      for (const side of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(document.documentElement, side);
      window.dispatchEvent(new Event('resize'));
    }
  });

  it('carries a held thing to another square under the finger, shown there at once, without opening it', async () => {
    const start = first();
    const oak = start.things.find((x) => x.id === 'oak')!;
    const ring = [[2, 2], [2, 3], [2, 4], [3, 2], [3, 4], [4, 2], [4, 3], [4, 4]] as const;
    const free = ring.find(([u, v]) => isOpen(u, v, start.level) && !start.things.some((x) => x.u === u && x.v === v))!;
    const moved = moveThing(start, 'oak', [free[0], free[1]]) as GardenState;
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/move': ok(answer(moved)) });
    testAuth.client = client;
    // A phone-wide window, so the garden is drawn at a size a finger can point into.
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 390, configurable: true });
    Object.defineProperty(document.documentElement, 'clientHeight', { value: 844, configurable: true });
    window.dispatchEvent(new Event('resize'));
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await screen.findByRole('button', { name: /^Berû \(Oak\)/ });
    const layer = screen.getByTestId('garden-touch');
    // The scene's own size, so a point of the garden is a point on the screen.
    const width = parseFloat(screen.getByTestId('garden-scene').style.width);
    const view = gardenCamera(start.level);
    const k = width / view.width;
    vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: width, bottom: view.height * k, width, height: view.height * k, x: 0, y: 0, toJSON: () => ({}) });
    const at = (u: number, v: number): { clientX: number; clientY: number } => {
      const [x, y] = squareMiddle(u, v);
      return { clientX: (x - view.left) * k, clientY: (y - view.top) * k };
    };
    const from = at(oak.u!, oak.v!);
    const to = at(free[0], free[1]);
    const was = screen.getByTestId('garden-thing-oak').style.left;
    fireEvent.mouseDown(layer, { ...from, button: 0 });
    // Held a moment, it lifts: a picture of it follows the finger.
    expect(await screen.findByTestId('garden-carried', {}, { timeout: 1000 })).toBeTruthy();
    fireEvent.mouseMove(layer, { clientX: (from.clientX + to.clientX) / 2, clientY: (from.clientY + to.clientY) / 2 });
    await pause();
    fireEvent.mouseMove(layer, to);
    fireEvent.mouseUp(layer, to);
    expect(screen.getByTestId('garden-thing-oak').style.left).not.toBe(was);
    await waitFor(() => expect(client.calls.find((c) => c.path === '/me/garden/move')?.body).toEqual({ id: 'oak', u: free[0], v: free[1] }));
    expect(screen.queryByTestId('garden-carried')).toBeNull();
    expect(screen.queryByTestId('garden-detail')).toBeNull();
    for (const side of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(document.documentElement, side);
    window.dispatchEvent(new Event('resize'));
  });

  it('shows red over a square something else stands on, and sends a held thing let go there straight home', async () => {
    const start = first();
    const oak = start.things.find((x) => x.id === 'oak')!;
    const patch = start.things[1]!;
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)) });
    testAuth.client = client;
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 390, configurable: true });
    Object.defineProperty(document.documentElement, 'clientHeight', { value: 844, configurable: true });
    window.dispatchEvent(new Event('resize'));
    try {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      await screen.findByRole('button', { name: /^Berû \(Oak\)/ });
      const layer = screen.getByTestId('garden-touch');
      const width = parseFloat(screen.getByTestId('garden-scene').style.width);
      const view = gardenCamera(start.level);
      const k = width / view.width;
      vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: width, bottom: view.height * k, width, height: view.height * k, x: 0, y: 0, toJSON: () => ({}) });
      const at = (u: number, v: number): { clientX: number; clientY: number } => {
        const [x, y] = squareMiddle(u, v);
        return { clientX: (x - view.left) * k, clientY: (y - view.top) * k };
      };
      const from = at(oak.u!, oak.v!);
      const to = at(patch.u!, patch.v!);
      const was = screen.getByTestId('garden-thing-oak').style.left;
      fireEvent.mouseDown(layer, { ...from, button: 0 });
      expect(await screen.findByTestId('garden-carried', {}, { timeout: 1000 })).toBeTruthy();
      expect(screen.getByTestId('garden-blocked').style.opacity).toBe('0');
      fireEvent.mouseMove(layer, { clientX: (from.clientX + to.clientX) / 2, clientY: (from.clientY + to.clientY) / 2 });
      await pause();
      fireEvent.mouseMove(layer, to);
      // Over it, a sign by the thing says no, beside the red square.
      expect(screen.getByTestId('garden-blocked').style.opacity).toBe('1');
      expect(screen.getByTestId('garden-square-taken').style.opacity).toBe('1');
      expect(screen.getByTestId('garden-square-free').style.opacity).toBe('0');
      fireEvent.mouseUp(layer, to);
      expect(screen.getByTestId('garden-refused')).toBeTruthy();
      expect(screen.queryByTestId('garden-carried')).toBeNull();
      expect(screen.getByTestId('garden-thing-oak').style.left).toBe(was);
      expect((await screen.findByTestId('garden-note')).textContent).toMatch(/already stands there\. Berû stays where it was\.$/);
      expect(client.calls.some((c) => c.path === '/me/garden/move')).toBe(false);
    } finally {
      for (const side of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(document.documentElement, side);
      window.dispatchEvent(new Event('resize'));
    }
  });

  it('offers more land once enough buckets are poured, for its price in gems', async () => {
    const early = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    testAuth.client = early;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    // Beside Hevalo's goals, opened from his head before the line.
    fireEvent.click(await screen.findByTestId('garden-hevalo'));
    const land = await screen.findByTestId('garden-land');
    expect(within(land).getAllByText(`Buckets still to pour before it opens: ${nextLevel(first())!.poured}`).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByTestId('garden-open-land'));
    expect(early.calls.some((c) => c.path === '/me/garden/open')).toBe(false);
    cleanup();

    const ready: GardenState = { ...first(), water: 0, poured: 10_000, fetchedAt: Date.now() };
    const next = nextLevel(ready)!;
    const client = fakeClient({ 'GET /me/garden': ok(answer(ready, { gewher: next.price })), 'POST /me/garden/open': ok(answer({ ...ready, level: 2 }, { gewher: 0 })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    // Next to do now, the green button leads to it, and the hill shows what opened.
    expect(await screen.findByTestId('garden-step-land')).toBeTruthy();
    fireEvent.click(screen.getByTestId('garden-go'));
    fireEvent.click(await screen.findByRole('button', { name: `Open: ${next.price}` }));
    expect((await screen.findByTestId('garden-note')).textContent).toMatch(/^New land is open\./);
    expect(screen.queryByTestId('garden-orchard')).toBeNull();
    expect(client.calls.some((c) => c.path === '/me/garden/open')).toBe(true);
  });

  it('says plainly when the server has no gardens yet', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': fail({ kind: 'client', status: 404, code: 'NOT_FOUND', message: 'no route' }) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('Gardens are on their way. Come back soon.')).toBeTruthy();
  });

  it('keeps a garden already shown when a later read answers 404, as from a server mid-deploy', async () => {
    let reads = 0;
    const gone = fail({ kind: 'client', status: 404, code: 'NOT_FOUND', message: 'no route' });
    testAuth.client = fakeClient({ 'GET /me/garden': () => (reads++ === 0 ? ok(answer(first())) : gone) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-purse')).toBeTruthy();
    act(() => refocus());
    await waitFor(() => expect(testAuth.client.get).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId('garden-purse')).toBeTruthy();
    expect(screen.queryByText('Gardens are on their way. Come back soon.')).toBeNull();
  });
});

/** Listens for what is heard and felt while `run` runs. */
/** Opens a section of the seed shop by its tab, once the shop has read which one it showed last, and returns it. */
async function shelf(shop: HTMLElement, section: string): Promise<HTMLElement> {
  fireEvent.click(await within(shop).findByTestId(`garden-seed-sections-${section}`));
  return within(shop).getByTestId(`garden-seed-${section}`);
}

async function sensed(run: (heard: string[], felt: HapticEvent[]) => Promise<void>): Promise<void> {
  resetSounds();
  resetHaptics();
  const heard: string[] = [];
  const felt: HapticEvent[] = [];
  const stopSound = onSound((f) => heard.push(f));
  const stopHaptic = onHaptic((e) => felt.push(e));
  try {
    await run(heard, felt);
  } finally {
    stopSound();
    stopHaptic();
  }
}

/** A garden whose tomato bed has grown, at this level. */
const grown = (level = 1): GardenState => ({
  ...first(),
  water: 0,
  things: [{ id: 'tom', kind: 'tomatoes', u: 3, v: 3, growth: GARDEN_KINDS.tomatoes.drops * 2, harvests: 0, held: 0, level }],
});

async function openTomatoes(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole('button', { name: /^Bacansor \(Tomatoes\)/ }));
  return screen.findByTestId('garden-detail');
}

describe('the spade at the top', () => {
  it('holds what is wanted now and then in its order, with what waits in the shed told over the hut', async () => {
    const start = first();
    const kept: GardenState = { ...start, water: 0, things: [...start.things.filter((x) => x.kind === 'well'), { id: 's1', kind: 'tulips', u: null, v: null, growth: 0, harvests: 0, held: 0, level: 1 }] };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(kept, { gewher: 120, woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await waysShown()).toEqual(['garden-open-shop', 'garden-open-paths', 'garden-open-looks', 'garden-open-album', 'garden-share']);
    expect(screen.getByTestId('garden-hut-sign').textContent).toBe('1');
    expect(screen.getByTestId('garden-open-hut').getAttribute('aria-label')).toBe('Xezo’s hut: your shed. Shed: 1');
  });

  it('leaves the page to the hill and one green button, with nothing to point at while everything drinks', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-go')).getAttribute('aria-label')).toBe('Water everything');
    for (const id of ['garden-open-shop', 'garden-open-paths', 'garden-open-looks', 'garden-share']) expect(screen.queryByTestId(id)).toBeNull();
    expect(screen.queryByTestId(/^garden-pointer-/)).toBeNull();
  });
});

describe('raising a thing', () => {
  it('shows its level, what the next one adds and its price, and raises it for gems, heard and felt', async () => {
    const start = grown();
    const price = thingView(start, start.things[0]!, Date.now()).raise!.gewher;
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 200 })), 'POST /me/garden/raise': ok(answer(grown(2), { gewher: 200 - price })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    expect(within(detail).getByTestId('garden-level').textContent).toBe(`Level 1 of ${topLevelOf('tomatoes')}`);
    expect(within(detail).getByText('Next level: +1 gem a day')).toBeTruthy();
    await sensed(async (heard, felt) => {
      fireEvent.click(within(detail).getByRole('button', { name: `Raise for ${price} gems` }));
      expect(await within(detail).findByText('Bacansor is now level 2.')).toBeTruthy();
      expect(heard).toContain('garden-raise');
      expect(felt).toContain('correct');
    });
    expect(within(detail).getByTestId('garden-level').textContent).toBe(`Level 2 of ${topLevelOf('tomatoes')}`);
    expect(client.calls.find((c) => c.path === '/me/garden/raise')?.body).toEqual({ id: 'tom', requestId: expect.any(String) });
  });

  it('shows off a new look with its own sound and a stronger feel', async () => {
    const start = grown(4);
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 500 })), 'POST /me/garden/raise': ok(answer(grown(5), { gewher: 300 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    expect(within(detail).getByTestId('garden-raise-looks')).toBeTruthy();
    await sensed(async (heard, felt) => {
      fireEvent.click(within(detail).getByTestId('garden-raise'));
      expect(await within(detail).findByText('Bacansor has a new look: 2 of 5.')).toBeTruthy();
      expect(heard).toContain('garden-look');
      expect(felt).toContain('celebrate');
    });
  });

  it('says calmly when the server will not raise it, with no buzz', async () => {
    const start = grown();
    testAuth.client = fakeClient({
      'GET /me/garden': ok(answer(start, { gewher: 200 })),
      'POST /me/garden/raise': fail({ status: 409, code: 'GARDEN_AT_TOP', message: 'at the top' }),
    });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    await sensed(async (heard, felt) => {
      fireEvent.click(within(detail).getByTestId('garden-raise'));
      expect((await within(detail).findByTestId('garden-detail-failed')).textContent).toBe('It is as high as it goes.');
      expect(heard).toContain('tree-refuse');
      expect(felt).not.toContain('error');
    });
  });

  it('asks again with the same request after the network dropped it, and with a new one for the next level', async () => {
    const start = grown();
    let n = 0;
    const answers = [fail({ kind: 'network', status: undefined, message: 'network request failed' }), ok(answer(grown(2), { gewher: 140 })), ok(answer(grown(3), { gewher: 80 }))];
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 200 })), 'POST /me/garden/raise': () => answers[n++]! });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    fireEvent.click(within(detail).getByTestId('garden-raise'));
    expect(await within(detail).findByTestId('garden-detail-failed')).toBeTruthy();
    fireEvent.click(within(detail).getByTestId('garden-raise'));
    expect(await within(detail).findByText('Bacansor is now level 2.')).toBeTruthy();
    fireEvent.click(within(detail).getByTestId('garden-raise'));
    expect(await within(detail).findByText('Bacansor is now level 3.')).toBeTruthy();
    const keys = client.calls.filter((c) => c.path === '/me/garden/raise').map((c) => (c.body as { requestId: string }).requestId);
    expect(keys).toHaveLength(3);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('says how many more gems a raise needs, and that learning earns them, rather than asking', async () => {
    const start = grown();
    const price = thingView(start, start.things[0]!, Date.now()).raise!.gewher;
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: price - 10 })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    fireEvent.click(within(detail).getByTestId('garden-raise'));
    expect(await within(detail).findByText('You need 10 more gems. Learning earns them.')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/me/garden/raise')).toBe(false);
  });
});

describe('the green button', () => {
  it('does the next step itself: picks what is ready, or opens the seeds once planting is next', async () => {
    const ripe: GardenState = { ...grown(), things: grown().things.map((x) => ({ ...x, held: 3 })) };
    const picked: GardenState = { ...ripe, things: ripe.things.map((x) => ({ ...x, harvests: 1, held: 0 })) };
    const client = fakeClient({ 'GET /me/garden': ok(answer(ripe)), 'POST /me/garden/harvest': ok(answer(picked, {}, { gewher: 4 })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-step-pick')).toBeTruthy();
    const pick = screen.getByTestId('garden-go');
    expect(pick.getAttribute('aria-label')).toBe('Pick everything');
    expect(within(pick).getByTestId('garden-next-glow')).toBeTruthy();
    fireEvent.click(pick);
    await waitFor(() => expect(client.calls.find((c) => c.path === '/me/garden/harvest')?.body).toEqual({}));
    cleanup();

    // Nothing drinks, and gems are held: the seeds.
    const bare: GardenState = { ...first(), water: 0, things: [] };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(bare, { gewher: 120, woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-step-plant')).toBeTruthy();
    fireEvent.click(screen.getByTestId('garden-go'));
    expect(await screen.findByTestId('garden-seed-shop')).toBeTruthy();
  });

  /** Three things ready to pick, and the garden with all of them picked. */
  const threeRipe = (): { ripe: GardenState; picked: GardenState } => {
    const ripe: GardenState = {
      ...first(),
      water: 0,
      things: [
        { id: 'tom', kind: 'tomatoes', u: 3, v: 3, growth: GARDEN_KINDS.tomatoes.drops * 2, harvests: 0, held: 3, level: 1 },
        { id: 'pum', kind: 'pumpkin', u: 2, v: 2, growth: GARDEN_KINDS.pumpkin.drops * 2, harvests: 0, held: 5, level: 1 },
        { id: 'oak', kind: 'beru', u: 4, v: 4, growth: 999, harvests: 0, held: 0, level: 1 },
      ],
    };
    return { ripe, picked: { ...ripe, things: ripe.things.map((x) => ({ ...x, held: 0, harvests: 999 })) } };
  };

  it('picks everything with one press: the signs go at once, and the gems and gifts are said together', async () => {
    const { ripe, picked } = threeRipe();
    let answerIt = (): void => undefined;
    const paid = {
      gewher: 11,
      picked: [
        { id: 'tom', gewher: 3, zer: 0, gift: null },
        { id: 'pum', gewher: 5, zer: 0, gift: null },
        { id: 'oak', gewher: 3, zer: 0, gift: { sku: 'gift_tea', name: 'Tea' } },
      ],
    };
    const client = fakeClient({ 'GET /me/garden': ok(answer(ripe)) });
    const post = vi.fn(() => new Promise((done) => (answerIt = () => done(ok(answer(picked, { gewher: 131 }, paid))))));
    testAuth.client = Object.assign(client, { post });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findAllByTestId('garden-ready-sign')).toHaveLength(3);
    await sensed(async (heard, felt) => {
      fireEvent.click(screen.getByTestId('garden-go'));
      // Nothing has been answered yet, and the signs are gone already, heard and felt once.
      await waitFor(() => expect(screen.queryAllByTestId('garden-ready-sign')).toHaveLength(0));
      expect(heard.filter((x) => x === 'reward')).toHaveLength(1);
      expect(felt.filter((x) => x === 'correct')).toHaveLength(1);
    });
    // How many gems it paid is only said once the server has.
    expect(screen.queryByText(/gems\./)).toBeNull();
    await act(async () => answerIt());
    await waitFor(() => expect(screen.getByTestId('garden-note').textContent).toMatch(/^\+11 gems\. And a gift in your bag: Tea\./));
    expect(post).toHaveBeenCalledTimes(1);
  });

  it('puts the signs back when picking did not reach the server', async () => {
    const { ripe } = threeRipe();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(ripe)), 'POST /me/garden/harvest': fail({ kind: 'network', message: 'offline' }) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await screen.findAllByTestId('garden-ready-sign');
    fireEvent.click(screen.getByTestId('garden-go'));
    expect(await screen.findByTestId('garden-failed')).toBeTruthy();
    expect(screen.getAllByTestId('garden-ready-sign')).toHaveLength(3);
  });

  it('says how many grew and are ready, not a sentence for each', async () => {
    const { ripe } = threeRipe();
    const start = first();
    const grew = ripe.things.map((x) => ({ id: x.id, stage: 1 as const }));
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/water': ok(answer(ripe, {}, { poured: 4, grew, ready: ['tom', 'pum'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-go'));
    expect((await screen.findByTestId('garden-note')).textContent).toMatch(/^Poured: 4\. 3 plants grew! 2 are ready to pick\./);
  });

  it('waters the one plant pointed at while a garden is too new to be watered all at once', async () => {
    const start = first();
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { days: 2, woke: true })), 'POST /me/garden/water': ok(answer(start, { days: 2, woke: true }, { poured: 1 })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const pointer = (await screen.findByTestId(/^garden-pointer-ring-/)).getAttribute('data-testid')!.replace('garden-pointer-ring-', '');
    fireEvent.click(screen.getByTestId('garden-go'));
    await waitFor(() => expect(client.calls.find((c) => c.path === '/me/garden/water')?.body).toMatchObject({ id: pointer }));
  });

  it('says what happened for a while, and then the next step again', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const start: GardenState = { ...first(), water: 0 };
      const got = fetchWater(start, Date.now());
      if (typeof got === 'string') throw new Error(got);
      testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/fetch': ok(answer(got.state, {}, { water: got.drops })) });
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      await screen.findByTestId('garden-step-fetch');
      fireEvent.click(screen.getByTestId('garden-go'));
      expect((await screen.findByTestId('garden-note')).textContent).toBe(`+${got.drops} buckets from the well.`);
      act(() => vi.advanceTimersByTime(12_000));
      expect(screen.queryByTestId('garden-note')).toBeNull();
      expect(screen.getByTestId('garden-step-pour')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the well', () => {
  /** The sheet of a well at rest, opened by a tap on it. */
  const openWell = async (): Promise<HTMLElement> => {
    fireEvent.click(await screen.findByRole('button', { name: /^Bîr \(Well\), Filling/ }));
    return screen.findByTestId('garden-detail');
  };

  /** A fetch as the shared rules make it, which a full well always allows. */
  const fetchAt = (state: GardenState, now: number, pay?: number): { state: GardenState; drops: number; gewher: number } => {
    const got = fetchWater(state, now, pay);
    if (typeof got === 'string') throw new Error(got);
    return got;
  };

  it('fetches a full well for free, heard and felt, and then counts down to when it is full again', async () => {
    const now = Date.now();
    const start: GardenState = { ...first(), water: 0 };
    const got = fetchAt(start, now);
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/fetch': ok(answer(got.state, {}, { water: got.drops }, now)) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByRole('button', { name: /^Bîr \(Well\), Full/ })).toBeTruthy();
    await sensed(async (heard, felt) => {
      fireEvent.click(screen.getByRole('button', { name: 'Fetch water' }));
      expect(await screen.findByText(`+${got.drops} buckets from the well.`)).toBeTruthy();
      expect(heard).toContain('tree-water');
      expect(felt).toContain('correct');
    });
    expect(client.calls.find((c) => c.path === '/me/garden/fetch')?.body).toEqual({ requestId: expect.any(String) });
    expect(within(screen.getByTestId('garden-purse')).getByLabelText(`Water: ${got.drops}`)).toBeTruthy();
    // Resting, a tap shows when it fills again, in words for a screen reader, and what fetching now would cost.
    const well = await openWell();
    const status = within(well).getByTestId('garden-well-status');
    expect(status.textContent).toBe('Fills again in 4:00:00');
    expect(status.getAttribute('aria-label')).toBe('Fills again in 4 h');
    expect(within(well).getByRole('button', { name: 'Fetch now for 10 gems' })).toBeTruthy();
  });

  it('counts down each second, and the price of fetching at once falls as the time left crosses into a cheaper stretch', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const now = Date.now();
      // Sixteen minutes to go costs three gems; at fifteen it costs two.
      const start = fetched({ ...first(), water: 0 }, 240 - 16, now);
      const later = now + 61_000;
      const got = fetchAt(start, later, 2);
      const client = fakeClient({ 'GET /me/garden': ok(answer(start, {}, {}, now)), 'POST /me/garden/fetch': ok(answer(got.state, { gewher: 118 }, { water: got.drops }, later)) });
      testAuth.client = client;
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      const well = await openWell();
      expect(within(well).getByRole('button', { name: 'Fetch now for 3 gems' })).toBeTruthy();
      act(() => vi.advanceTimersByTime(61_000));
      const status = within(well).getByTestId('garden-well-status');
      expect(status.textContent).toMatch(/^Fills again in 14:5\d$/);
      expect(status.getAttribute('aria-label')).toBe('Fills again in 15 min');
      fireEvent.click(within(well).getByRole('button', { name: 'Fetch now for 2 gems' }));
      expect((await screen.findByTestId('garden-note')).textContent).toBe(`+${got.drops} buckets from the well.`);
      // The price shown is the most the server may take.
      expect(client.calls.find((c) => c.path === '/me/garden/fetch')?.body).toEqual({ requestId: expect.any(String), pay: 2 });
      expect(within(screen.getByTestId('garden-purse')).getByLabelText('Gems: 118')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('shows itself full the moment its wait runs out, without asking the server', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const now = Date.now();
      const start = fetched({ ...first(), water: 0 }, 240 - 1, now);
      const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 0 }, {}, now)) });
      testAuth.client = client;
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      expect(await screen.findByText('The well fills again soon. Lessons meanwhile earn gems.')).toBeTruthy();
      act(() => vi.advanceTimersByTime(61_000));
      expect(screen.getByTestId('garden-step-fetch')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Fetch water' })).toBeTruthy();
      expect(screen.queryByTestId('garden-step-wait')).toBeNull();
      expect(client.calls.filter((c) => c.path === '/me/garden')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('says calmly when the price has changed, with no buzz, and shows the well again as it stands', async () => {
    const start = fetched({ ...first(), water: 0 }, 60);
    const client = fakeClient({
      'GET /me/garden': ok(answer(start)),
      'POST /me/garden/fetch': fail({ status: 409, code: 'GARDEN_HURRY_PRICE', message: 'the price went up' }),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const well = await openWell();
    await sensed(async (heard, felt) => {
      fireEvent.click(within(well).getByTestId('garden-fetch-now'));
      expect((await within(well).findByTestId('garden-detail-failed')).textContent).toBe('The price just changed. Look again before you fetch.');
      expect(heard).toContain('tree-refuse');
      expect(felt).not.toContain('error');
    });
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/me/garden')).toHaveLength(2));
  });

  it('asks again under the same key after the network lost the answer, so a fetch is never paid twice', async () => {
    const now = Date.now();
    const start: GardenState = { ...first(), water: 0 };
    const got = fetchAt(start, now);
    let n = 0;
    const answers = [fail({ kind: 'network', status: undefined, message: 'network request failed' }), ok(answer(got.state, {}, { water: got.drops }, now)), ok(answer(got.state, {}, { water: got.drops }, now))];
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/fetch': () => answers[n++]! });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-go'));
    expect(await screen.findByTestId('garden-failed')).toBeTruthy();
    fireEvent.click(screen.getByTestId('garden-go'));
    expect(await screen.findByText(`+${got.drops} buckets from the well.`)).toBeTruthy();
    // The next fetch, paid for at once, is a new one.
    const well = await openWell();
    fireEvent.click(within(well).getByTestId('garden-fetch-now'));
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/me/garden/fetch')).toHaveLength(3));
    const keys = client.calls.filter((c) => c.path === '/me/garden/fetch').map((c) => (c.body as { requestId: string }).requestId);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('says how many more gems fetching at once needs, rather than asking', async () => {
    const client = fakeClient({ 'GET /me/garden': ok(answer(fetched({ ...first(), water: 0 }, 60), { gewher: 2 })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const well = await openWell();
    // Three hours to go cost eight gems.
    fireEvent.click(within(well).getByRole('button', { name: 'Fetch now for 8 gems' }));
    expect(await screen.findByText('You need 6 more gems. Learning earns them.')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/me/garden/fetch')).toBe(false);
  });

  it('fetches a full well with one tap on it, without a sheet', async () => {
    const now = Date.now();
    const start: GardenState = { ...first(), water: 0 };
    const got = fetchAt(start, now);
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/fetch': ok(answer(got.state, {}, { water: got.drops }, now)) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    // The thing the next step is done on: the full well.
    expect(await screen.findByTestId('garden-pointer-well')).toBeTruthy();
    await sensed(async (heard, felt) => {
      fireEvent.click(screen.getByRole('button', { name: /^Bîr \(Well\), Full/ }));
      expect(await screen.findByText(`+${got.drops} buckets from the well.`)).toBeTruthy();
      expect(heard).toContain('tree-water');
      expect(felt).toContain('correct');
    });
    // Free, as with the green button: no gems are offered.
    expect(client.calls.find((c) => c.path === '/me/garden/fetch')?.body).toEqual({ requestId: expect.any(String) });
    expect(screen.queryByTestId('garden-detail')).toBeNull();
    expect(within(screen.getByTestId('garden-purse')).getByLabelText(`Water: ${got.drops}`)).toBeTruthy();
  });

  it('opens to say what a fetch brings and how long it rests, with the price of fetching early, and never goes to the shed', async () => {
    const start = fetched({ ...first(), water: 0 }, 240 - 10);
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start)) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Bîr \(Well\)/ }));
    const detail = await screen.findByTestId('garden-detail');
    expect(within(detail).getByTestId('garden-well-each').textContent).toBe('Each fetch brings 4 buckets, then the well rests for 4 h.');
    expect(within(detail).getByTestId('garden-fetch-now')).toBeTruthy();
    const ladder = within(detail).getByTestId('garden-well-ladder');
    expect(within(ladder).getAllByText(/^Up to .* left$/)).toHaveLength(7);
    expect(within(ladder).getByTestId('garden-well-rung-now').getAttribute('aria-label')).toBe('Up to 15 min left, Gems: 2');
    expect(within(detail).getByText('Next level: +1 bucket a fetch')).toBeTruthy();
    expect(within(detail).getByRole('button', { name: 'Move' })).toBeTruthy();
    expect(within(detail).queryByTestId('garden-to-shed')).toBeNull();
    // Nothing to pick: the well is fetched, never picked.
    expect(within(detail).queryByTestId('garden-pick')).toBeNull();
  });

  it('says when raising it shortens its rest', async () => {
    const base = first();
    // Resting, so a tap opens it rather than fetching.
    const start: GardenState = fetched({ ...base, things: base.things.map((x) => (x.kind === 'well' ? { ...x, level: 3 } : x)) }, 60);
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 5000 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Bîr \(Well\)/ }));
    const detail = await screen.findByTestId('garden-detail');
    // Its fourth level is its second look, which rests half an hour less.
    expect(within(detail).getByTestId('garden-raise-rest').textContent).toBe('After each fetch it rests only 3 h 30 min.');
    expect(within(detail).getByTestId('garden-raise-looks')).toBeTruthy();
  });
});

describe('laying paths', () => {
  it('tries a path out on the hill, says what it costs, and lays it in one request', async () => {
    const start = first();
    const laid = [{ u: 2, v: 3, kind: 'bricks' as const }];
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/tiles': ok(answer(start, { gewher: 120 - GARDEN_TILE_PRICES.bricks, tiles: laid })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await takeWay('garden-open-paths');
    const tray = await screen.findByTestId('garden-paths');
    // The thing sheet and the page's own buttons step aside while paths are drawn.
    expect(screen.queryByTestId('garden-more')).toBeNull();
    fireEvent.click(within(tray).getByTestId('garden-tool-bricks'));
    await sensed(async (heard, felt) => {
      fireEvent.click(screen.getByTestId('garden-paint-2-3'));
      expect(heard).toContain('garden-lay');
      expect(felt).toContain('tap');
    });
    expect(within(tray).getByTestId('garden-paths-changed').textContent).toBe('Squares changed: 1');
    expect(screen.getAllByTestId('garden-tile')).toHaveLength(1);
    expect(screen.getByTestId('garden-paint-2-3').getAttribute('aria-label')).toBe('Row 4, column 3: Bricks');
    fireEvent.click(within(tray).getByRole('button', { name: `Lay for ${GARDEN_TILE_PRICES.bricks} gems` }));
    expect(await screen.findByText('Your path is laid.')).toBeTruthy();
    expect(screen.queryByTestId('garden-paths')).toBeNull();
    expect(screen.getAllByTestId('garden-tile')).toHaveLength(1);
    expect(client.calls.find((c) => c.path === '/me/garden/tiles')?.body).toEqual({ requestId: expect.any(String), lay: laid, lift: [] });
  });

  it('puts a change back on Cancel, and says how many more gems a dearer path needs', async () => {
    const start = first();
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 0, tiles: [{ u: 3, v: 4, kind: 'gravel' }] })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await takeWay('garden-open-paths');
    const tray = await screen.findByTestId('garden-paths');
    fireEvent.click(within(tray).getByTestId('garden-tool-take-up'));
    fireEvent.click(screen.getByTestId('garden-paint-3-4'));
    expect(screen.queryAllByTestId('garden-tile')).toHaveLength(0);
    // Taking tiles up is free, and they are kept.
    expect(within(tray).getByRole('button', { name: 'Take them up' })).toBeTruthy();
    fireEvent.click(within(tray).getByTestId('garden-paths-cancel'));
    expect(screen.getAllByTestId('garden-tile')).toHaveLength(1);
    expect(within(tray).queryByTestId('garden-paths-changed')).toBeNull();
    fireEvent.click(within(tray).getByTestId('garden-tool-mosaic'));
    fireEvent.click(screen.getByTestId('garden-paint-2-3'));
    fireEvent.click(within(tray).getByTestId('garden-paths-lay'));
    expect(await within(tray).findByText(`You need ${GARDEN_TILE_PRICES.mosaic} more gems. Learning earns them.`)).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/me/garden/tiles')).toBe(false);
    fireEvent.click(within(tray).getByTestId('garden-paths-cancel'));
    fireEvent.click(within(tray).getByTestId('garden-paths-done'));
    expect(screen.queryByTestId('garden-paths')).toBeNull();
    expect(screen.getByTestId('garden-more')).toBeTruthy();
  });
  it('says why a press on land not yet open lays nothing while paths are laid, and clears it when a square changes', async () => {
    const start = first();
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)) });
    testAuth.client = client;
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 390, configurable: true });
    Object.defineProperty(document.documentElement, 'clientHeight', { value: 844, configurable: true });
    window.dispatchEvent(new Event('resize'));
    try {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      await takeWay('garden-open-paths');
      const tray = await screen.findByTestId('garden-paths');
      fireEvent.click(within(tray).getByTestId('garden-tool-bricks'));
      const layer = screen.getByTestId('garden-touch');
      const width = parseFloat(screen.getByTestId('garden-scene').style.width);
      const view = gardenCamera(start.level);
      const k = width / view.width;
      vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: width, bottom: view.height * k, width, height: view.height * k, x: 0, y: 0, toJSON: () => ({}) });
      expect(isOpen(0, 0, start.level)).toBe(false);
      const [x, y] = squareMiddle(0, 0);
      const point = { clientX: (x - view.left) * k, clientY: (y - view.top) * k };
      await sensed(async (_heard, felt) => {
        fireEvent.mouseDown(layer, { ...point, button: 0 });
        fireEvent.mouseUp(layer, point);
        expect(felt).toContain('wrong');
      });
      expect((await screen.findByTestId('garden-failed')).textContent).toBe('Tiles go only on your open land, the lit squares. Open more land to lay paths further out.');
      expect(within(tray).queryByTestId('garden-paths-changed')).toBeNull();
      fireEvent.click(screen.getByTestId('garden-paint-2-3'));
      expect(screen.queryByTestId('garden-failed')).toBeNull();
      expect(client.calls.some((c) => c.path === '/me/garden/tiles')).toBe(false);
    } finally {
      for (const side of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(document.documentElement, side);
      window.dispatchEvent(new Event('resize'));
    }
  });
});

describe('choosing a square', () => {
  /** A garden with a tulip bed bought at a square. */
  const withTulips = (start: GardenState, u: number | null, v: number | null): GardenState => ({
    ...start,
    things: [...start.things, { id: 'tul', kind: 'tulips', u, v, growth: 0, harvests: 0, held: 0, level: 1 }],
  });
  const bodies = (client: ReturnType<typeof fakeClient>, path: string): unknown[] => client.calls.filter((c) => c.path === path).map((c) => c.body);
  /** Opens the shop on its flowers and chooses a tulip bed. */
  const chooseTulips = async (): Promise<void> => {
    const shop = await screen.findByTestId('garden-seed-shop');
    fireEvent.click(within(await shelf(shop, 'flowers')).getByTestId('garden-buy-tulips'));
  };
  const freeSquare = (s: GardenState): readonly [number, number] => {
    const [a, b] = landingSquare(s, 'tulips')!;
    return LANDING_ORDER.find(([u, v]) => isOpen(u, v, s.level) && !(u === a && v === b) && !s.things.some((x) => x.u === u && x.v === v))!;
  };

  it('shows what was chosen on a good square, pointed at, and sets it down on another with one tap', async () => {
    const start = first();
    const [u, v] = freeSquare(start);
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/buy': ok(answer(withTulips(start, u, v), { gewher: 0 }, { placed: 'tul' })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    await chooseTulips();
    expect(await screen.findByTestId('garden-pointer-coming')).toBeTruthy();
    // The garden's own buttons and the places below it step aside meanwhile.
    expect(screen.queryByRole('button', { name: 'Water everything' })).toBeNull();
    expect(screen.queryByTestId('garden-open-hut')).toBeNull();
    fireEvent.click(screen.getByTestId(`garden-square-${u}-${v}`));
    expect(await screen.findByTestId('garden-thing-tul')).toBeTruthy();
    expect(screen.queryByTestId('garden-pointer-coming')).toBeNull();
    expect(bodies(client, '/me/garden/buy')).toEqual([{ kind: 'tulips', requestId: expect.any(String), u, v }]);
  });

  it('offers another beside one just set down, paid only if it is, until the learner is done', async () => {
    const start = first();
    const [u, v] = landingSquare(start, 'tulips')!;
    const bed = withTulips(start, u, v);
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/buy': ok(answer(bed, { gewher: 90 }, { placed: 'tul' })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    await chooseTulips();
    fireEvent.click(await screen.findByTestId('garden-set-down'));
    expect((await screen.findByText('Another one?')).getAttribute('data-testid')).toBe('garden-placing-says');
    expect(screen.getByTestId('garden-placing-price').textContent).toBe(String(GARDEN_KINDS.tulips.price));
    fireEvent.click(screen.getByTestId('garden-set-down'));
    await waitFor(() => expect(bodies(client, '/me/garden/buy')).toHaveLength(2));
    const [a, b] = squareNextTo(bed, u, v)!;
    expect(bodies(client, '/me/garden/buy')[1]).toMatchObject({ kind: 'tulips', u: a, v: b });
    fireEvent.click(await screen.findByRole('button', { name: 'Done' }));
    expect(screen.queryByTestId('garden-placing')).toBeNull();
    expect(bodies(client, '/me/garden/buy')).toHaveLength(2);
  });

  it('shows what is alike in the shed once with its count, and brings the next of them after the first', async () => {
    const start = withTulips(first(), null, null);
    const two: GardenState = { ...start, things: [...start.things, { ...start.things.at(-1)!, id: 'tul2' }] };
    const [u, v] = landingSquare(two, 'tulips')!;
    const client = fakeClient({
      'GET /me/garden': ok(answer(two)),
      'POST /me/garden/move': ok(answer({ ...two, things: two.things.map((x) => (x.id === 'tul' ? { ...x, u, v } : x)) })),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-hut'));
    const row = await screen.findByTestId('garden-shed-tul');
    expect(within(row).getByText('Lale (Tulips) × 2')).toBeTruthy();
    expect(screen.queryByTestId('garden-shed-tul2')).toBeNull();
    fireEvent.click(within(row).getByRole('button', { name: 'Set it down' }));
    fireEvent.click(await screen.findByTestId('garden-set-down'));
    expect(await screen.findByText('Another one?')).toBeTruthy();
    expect(screen.queryByTestId('garden-placing-price')).toBeNull();
    fireEvent.click(screen.getByTestId('garden-set-down'));
    await waitFor(() => expect(bodies(client, '/me/garden/move').map((b) => (b as { id: string }).id)).toEqual(['tul', 'tul2']));
  });

  it('costs nothing when let go of', async () => {
    const client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    await chooseTulips();
    fireEvent.click(within(await screen.findByTestId('garden-placing')).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByTestId('garden-placing')).toBeNull();
    expect(screen.queryByTestId('garden-pointer-coming')).toBeNull();
    expect(screen.getByTestId('garden-more')).toBeTruthy();
    expect(bodies(client, '/me/garden/buy')).toEqual([]);
  });

  it('keeps it on its square when the answer is lost, and is paid once on the next tap', async () => {
    const start = first();
    const [u, v] = landingSquare(start, 'tulips')!;
    let tries = 0;
    const client = fakeClient({
      'GET /me/garden': ok(answer(start)),
      'POST /me/garden/buy': () => {
        tries += 1;
        return tries === 1 ? fail({ kind: 'network', message: 'offline' }) : ok(answer(withTulips(start, u, v), { gewher: 0 }, { placed: 'tul' }));
      },
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    await chooseTulips();
    fireEvent.click(await screen.findByTestId('garden-set-down'));
    expect(await screen.findByTestId('garden-failed')).toBeTruthy();
    expect(screen.getByTestId('garden-pointer-coming')).toBeTruthy();
    fireEvent.click(screen.getByTestId('garden-set-down'));
    expect(await screen.findByTestId('garden-thing-tul')).toBeTruthy();
    const [one, two] = bodies(client, '/me/garden/buy') as Array<{ requestId: string }>;
    expect(two!.requestId).toBe(one!.requestId);
  });

  it('buys straight into the shed when no open square is free', async () => {
    const start = first();
    const filler = LANDING_ORDER.filter(([u, v]) => isOpen(u, v, start.level) && !start.things.some((x) => x.u === u && x.v === v));
    const full: GardenState = { ...start, things: [...start.things, ...filler.map(([u, v]) => ({ id: `f${u}${v}`, kind: 'flag' as const, u, v, growth: 0, harvests: 0, held: 0, level: 1 }))] };
    const client = fakeClient({ 'GET /me/garden': ok(answer(full)), 'POST /me/garden/buy': ok(answer(withTulips(full, null, null), {}, { placed: 'tul' })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    await chooseTulips();
    expect(await screen.findByText('No free square, so Lale waits in the shed.')).toBeTruthy();
    expect(bodies(client, '/me/garden/buy')).toEqual([{ kind: 'tulips', requestId: expect.any(String) }]);
  });

  it('stands a thing out of the shed on a good square, set down there with one button', async () => {
    const start = withTulips(first(), null, null);
    const [u, v] = landingSquare(start, 'tulips')!;
    const client = fakeClient({ 'GET /me/garden': ok(answer(start)), 'POST /me/garden/move': ok(answer(withTulips(first(), u, v))) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-hut'));
    fireEvent.click(within(await screen.findByTestId('garden-shed-tul')).getByRole('button', { name: 'Set it down' }));
    const tray = await screen.findByTestId('garden-placing');
    // Already the learner's, so no price stands by it.
    expect(within(tray).queryByTestId('garden-placing-price')).toBeNull();
    expect(screen.getByTestId('garden-pointer-tul')).toBeTruthy();
    fireEvent.click(within(tray).getByRole('button', { name: 'Set it down' }));
    await waitFor(() => expect(bodies(client, '/me/garden/move')).toEqual([{ id: 'tul', u, v }]));
    expect(screen.queryByTestId('garden-placing')).toBeNull();
  });

  it('takes back a change of place, one at a time, until the page is left', async () => {
    const start = first();
    const oak = start.things[0]!;
    const moved: GardenState = { ...start, things: [{ ...oak, u: 2, v: 3 }, ...start.things.slice(1)] };
    const client = fakeClient({
      'GET /me/garden': ok(answer(start)),
      'POST /me/garden/move': (body) => ok(answer((body as { u: number }).u === 2 ? moved : start)),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const move = async (): Promise<void> => {
      fireEvent.click(await screen.findByRole('button', { name: /^Berû \(Oak\)/ }));
      fireEvent.click(within(await screen.findByTestId('garden-detail')).getByRole('button', { name: 'Move' }));
      fireEvent.click(await screen.findByTestId('garden-square-2-3'));
    };
    expect(await screen.findByTestId('garden-purse')).toBeTruthy();
    expect(screen.queryByTestId('garden-undo')).toBeNull();
    await move();
    fireEvent.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(() => expect(bodies(client, '/me/garden/move')).toEqual([{ id: 'oak', u: 2, v: 3 }, { id: 'oak', u: oak.u, v: oak.v }]));
    await waitFor(() => expect(screen.queryByTestId('garden-undo')).toBeNull());
    await move();
    expect(await screen.findByTestId('garden-undo')).toBeTruthy();
    act(() => refocus());
    await waitFor(() => expect(screen.queryByTestId('garden-undo')).toBeNull());
  });
});

describe('the seed shop’s limits', () => {
  it('shows how many of a kind the garden has of the most it holds, and sells no more past it', async () => {
    const client = fakeClient({
      'GET /me/garden': ok(answer(first(), { gewher: 1000 })),
      'POST /me/garden/buy': fail({ status: 409, code: 'GARDEN_ENOUGH', message: 'enough' }),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    expect((await within(shop).findByTestId('garden-owned-tomatoes')).textContent).toBe('1/2');
    expect(within(shop).getByTestId('garden-meta-tomatoes').getAttribute('aria-label')).toMatch(/, 1 of 2 in your garden$/);
    // On a narrow card the numbers stay whole: the line wraps rather than cutting "1/2" to "1…".
    expect(getComputedStyle(within(shop).getByTestId('garden-owned-tomatoes')).flexShrink).not.toBe('1');
    expect(getComputedStyle(within(shop).getByTestId('garden-meta-tomatoes')).flexWrap).toBe('wrap');
    await shelf(shop, 'trees');
    expect(within(shop).getByTestId('garden-owned-beru').textContent).toBe(`${GARDEN_MOST.beru}/${GARDEN_MOST.beru}`);
    expect(within(shop).getByTestId('garden-meta-beru').getAttribute('aria-label')).toBe(
      `Needs ${GARDEN_KINDS.beru.drops} buckets to grow, ${GARDEN_MOST.beru} of ${GARDEN_MOST.beru} in your garden`,
    );
    fireEvent.click(within(shop).getByTestId('garden-buy-beru'));
    expect(client.calls.some((c) => c.path === '/me/garden/buy')).toBe(false);
    expect(await within(shop).findByText('Your garden has as many of these as it can hold.')).toBeTruthy();
    // Where the server counts more than the phone knew, its refusal is said in the same calm words.
    await shelf(shop, 'flowers');
    await sensed(async (heard, felt) => {
      fireEvent.click(within(shop).getByTestId('garden-buy-tulips'));
      fireEvent.click(await screen.findByTestId('garden-set-down'));
      expect((await screen.findByTestId('garden-failed')).textContent).toBe('Your garden has as many of these as it can hold.');
      expect(screen.queryByTestId('garden-placing')).toBeNull();
      expect(heard).toContain('tree-refuse');
      expect(felt).not.toContain('error');
    });
  });
});

describe('the seed shop’s sections', () => {
  /** The tabs' names, as a screen reader hears them. */
  const tabs = async (shop: HTMLElement): Promise<string[]> =>
    within(await within(shop).findByRole('tablist', { name: 'Seed shop sections' }))
      .getAllByRole('tab')
      .map((tab) => tab.getAttribute('aria-label') ?? '');
  const KEEPSAKES = ['flag', 'sunStone', 'awardCup', 'kilim', 'appleCup', 'fireBowl', ...CIRCLE_WORKS];

  it('shows its sections as tabs, the first open with its name and what it holds', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    expect(await tabs(shop)).toEqual(['Harvest', 'Flowers', 'Trees', 'For the garden', 'Keepsakes', 'Potions']);
    expect(within(shop).getByTestId('garden-seed-sections-crops').getAttribute('aria-selected')).toBe('true');
    const crops = within(shop).getByTestId('garden-seed-crops');
    expect(within(crops).getByRole('heading', { name: 'Harvest' })).toBeTruthy();
    expect(within(crops).getByText('Once grown, these gather gems on each day you finish a lesson. Only the days you learn count.')).toBeTruthy();
    for (const key of ['tomatoes', 'cabbage', 'pumpkin', 'apple', 'beehive']) expect(within(crops).getByTestId(`garden-shop-${key}`)).toBeTruthy();
    expect(within(crops).queryByTestId('garden-shop-daisies')).toBeNull();
  });

  it('keeps potions off a child’s stall, whose lessons have no hearts, and says where a child’s gems come from', async () => {
    const who = testAuth.user;
    testAuth.user = { ...who, kind: 'child' };
    try {
      const client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
      testAuth.client = client;
      renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
      const shop = await screen.findByTestId('garden-seed-shop');
      expect(await tabs(shop)).toEqual(['Harvest', 'Flowers', 'Trees', 'For the garden', 'Keepsakes']);
      expect(within(shop).getByText('Bought with gems from your garden’s welcome gift and your harvests.')).toBeTruthy();
      expect(client.calls.some((c) => c.path === '/me/potions')).toBe(false);
    } finally {
      testAuth.user = who;
    }
  });

  it('changes section on a tab, felt as a choice, under the same keeper and purse', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    const trees = await within(shop).findByTestId('garden-seed-sections-trees');
    await sensed(async (_heard, felt) => {
      fireEvent.click(trees);
      expect(felt).toContain('select');
    });
    expect(trees.getAttribute('aria-selected')).toBe('true');
    expect(within(shop).getByTestId('garden-seed-sections-crops').getAttribute('aria-selected')).toBe('false');
    expect(within(within(shop).getByTestId('garden-seed-trees')).getByTestId('garden-shop-beru')).toBeTruthy();
    expect(within(shop).queryByTestId('garden-seed-crops')).toBeNull();
    expect(within(shop).getByTestId('garden-keeper-hamo')).toBeTruthy();
    // The tab already open is not felt as a choice again.
    await sensed(async (_heard, felt) => {
      fireEvent.click(trees);
      expect(felt).not.toContain('select');
    });
  });

  it('shows what opens after the first week under a header of its own, with the learning days so far', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { days: 3, woke: true })) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    const crops = await within(shop).findByTestId('garden-seed-crops');
    expect(within(crops).getByTestId('garden-buy-tomatoes')).toBeTruthy();
    const locked = within(crops).getByTestId('garden-shop-locked');
    expect(within(locked).getByRole('heading', { name: 'After your first week' })).toBeTruthy();
    expect(within(locked).getByRole('progressbar').getAttribute('aria-label')).toBe('3 of 8 learning days');
    // A closed kind is one thing to a screen reader, and has nothing to press.
    expect(within(locked).getByTestId('garden-locked-pumpkin').getAttribute('aria-label')).toMatch(/, Opens after your first week$/);
    expect(within(locked).queryByTestId('garden-buy-pumpkin')).toBeNull();
    // A section with nothing open yet shows only what waits.
    const trees = await shelf(shop, 'trees');
    expect(within(trees).getByTestId('garden-locked-beru')).toBeTruthy();
    expect(within(trees).queryAllByRole('button')).toHaveLength(0);
  });

  it('never closes the keepsakes, which are earned rather than bought', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { days: 3, woke: true })) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const keepsakes = await shelf(await screen.findByTestId('garden-seed-shop'), 'keepsakes');
    expect(within(keepsakes).getByText('Earned, never bought. Each one marks something you did.')).toBeTruthy();
    expect(within(keepsakes).queryByTestId('garden-shop-locked')).toBeNull();
    for (const key of KEEPSAKES) expect(within(keepsakes).getByTestId(`garden-shop-${key}`)).toBeTruthy();
    // Nothing is sold there: each medal only says what earns it.
    expect(within(keepsakes).queryAllByTestId(/^garden-buy-/)).toHaveLength(0);
    const medals = within(keepsakes)
      .queryAllByRole('button')
      .map((b) => b.getAttribute('data-testid'))
      .sort();
    expect(medals).toEqual(KEEPSAKES.map((key) => `garden-keepsake-${key}`).sort());
  });

  it('offers the rare trees only to somebody who may pay in Zêr', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { zer: 2000, zerBuys: true })) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const trees = await shelf(await screen.findByTestId('garden-seed-shop'), 'trees');
    for (const key of ['payiz', 'miraz', 'sev']) expect(within(trees).getByTestId(`garden-buy-${key}`).getAttribute('aria-label')).toMatch(/ Zêr$/);
    cleanup();
    localStorage.clear();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { zer: 2000, zerBuys: false })) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const theirs = await shelf(await screen.findByTestId('garden-seed-shop'), 'trees');
    expect(within(theirs).getByTestId('garden-shop-beru')).toBeTruthy();
    for (const key of ['payiz', 'miraz', 'sev']) expect(within(theirs).queryByTestId(`garden-shop-${key}`)).toBeNull();
  });

  it('opens on the section chosen last on this phone, or on the first when that one is not there', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    await shelf(await screen.findByTestId('garden-seed-shop'), 'keepsakes');
    await waitFor(() => expect(localStorage.getItem(SEED_SECTION_KEY)).toBe('keepsakes'));
    cleanup();
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    expect(await within(shop).findByTestId('garden-seed-keepsakes')).toBeTruthy();
    expect(within(shop).getByTestId('garden-seed-sections-keepsakes').getAttribute('aria-selected')).toBe('true');
    cleanup();
    localStorage.setItem(SEED_SECTION_KEY, 'lessons');
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    expect(await within(await screen.findByTestId('garden-seed-shop')).findByTestId('garden-seed-crops')).toBeTruthy();
  });
});

describe('the garden’s day', () => {
  it('says until a lesson wakes it that one will, and leads to a lesson from there and from the goals', async () => {
    // The well rests, so a lesson is the way on meanwhile.
    const resting = fetched({ ...first(), water: 0 }, 60);
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(resting, { gewher: 0, woke: false })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-woke')).textContent).toBe('Finishing a lesson wakes your garden.');
    fireEvent.click(screen.getByRole('button', { name: 'Start a lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    navigation.navigate.mockReset();
    fireEvent.click(screen.getByTestId('garden-hevalo'));
    const goals = await screen.findByTestId('garden-goals');
    fireEvent.click(within(goals).getByTestId('garden-goal-learned'));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    cleanup();

    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(resting, { gewher: 0, woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-step-wait')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start a lesson' })).toBeTruthy();
    expect(screen.queryByTestId('garden-woke')).toBeNull();
    fireEvent.click(screen.getByTestId('garden-hevalo'));
    expect((await screen.findByTestId('garden-goals')) && screen.getByTestId('garden-goal-learned').getAttribute('role')).not.toBe('button');
  });

  it('greets a learner back with rain once on their day, heard, and not again', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { rain: 30, woke: true })) });
    await sensed(async (heard) => {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      expect((await screen.findByTestId('garden-note')).textContent).toBe('Welcome back — the rain filled 30 buckets for your garden.');
      expect(heard).toContain('garden-rain');
    });
    cleanup();
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await screen.findByTestId('garden-purse');
    expect(await screen.findByTestId('garden-step-pour')).toBeTruthy();
    expect(screen.queryByTestId('garden-note')).toBeNull();
  });

  it('shows what the goals point to, and never asks for more than learning', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { gewher: 100, woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-hevalo'));
    const goals = await screen.findByTestId('garden-goals');
    expect(within(goals).getByTestId('garden-goal-visitor').textContent).toBe('Next visitor: Perperok (Butterflies)');
    expect(within(goals).getByRole('progressbar', { name: `Beauty: 17 of ${VISITOR_BEAUTY.butterflies}` })).toBeTruthy();
    expect(within(goals).getByTestId('garden-goal-season-land')).toBeTruthy();
    expect(within(goals).getByText('Goals only show the way. Nothing is lost if one waits.')).toBeTruthy();
  });
});

describe('visitors', () => {
  /** A first garden with a bench beside it: beautiful enough for the butterflies, the first to come. */
  const withBench = (): GardenState => ({ ...first(), things: [...first().things, { id: 'b', kind: 'bench', u: 2, v: 2, growth: 0, harvests: 0, held: 0, level: 1 }] });

  it('greets the animal that has just come once, heard but never felt, and names it when tapped', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(withBench(), { woke: true })) });
    await sensed(async (heard, felt) => {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      expect(await screen.findByText('Butterflies came to visit!')).toBeTruthy();
      expect(heard).toContain('garden-visitor');
      expect(felt).toEqual([]);
    });
    fireEvent.click(screen.getByTestId('garden-visitor'));
    expect(screen.getByTestId('garden-note').textContent).toBe('Perperok (Butterflies) is visiting your garden.');
    cleanup();
    // Met once, it comes again without the greeting.
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-visitor')).toBeTruthy();
    expect(screen.queryByText('Butterflies came to visit!')).toBeNull();
  });

  it('keeps an album of the animals met and the beauty the others wait for', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(withBench(), { woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await takeWay('garden-open-album');
    const album = await screen.findByTestId('garden-album');
    expect(within(album).getByTestId('garden-album-beauty').textContent).toBe('Beauty: 22');
    expect(within(album).getByTestId('garden-album-butterflies').getAttribute('aria-label')).toBe('Perperok (Butterflies)');
    expect(within(album).getByTestId('garden-album-hedgehog').getAttribute('aria-label')).toBe(`Not met yet. Comes at ${VISITOR_BEAUTY.hedgehog} beauty`);
  });
});

describe('the places below the garden', () => {
  it('opens the shed from Xezo’s hut, heard and felt, with a line for when it holds nothing', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const hut = await screen.findByTestId('garden-open-hut');
    expect(hut.getAttribute('aria-label')).toBe('Xezo’s hut: your shed');
    await sensed(async (heard, felt) => {
      fireEvent.click(hut);
      expect(heard).toContain('tree-touch');
      expect(felt).toContain('select');
    });
    expect(await screen.findByTestId('garden-keeper-xezo')).toBeTruthy();
    expect(screen.getByTestId('garden-shed-says').textContent).toBe(
      'Nothing is waiting here yet. What you put away, and what you buy with no free square for it, waits here until you set it down.',
    );
  });

  it('says the garden is full in the shed, and keeps Set it down in reach with the reason, when no open square is free', async () => {
    const start = first();
    const filler = LANDING_ORDER.filter(([u, v]) => isOpen(u, v, start.level) && !start.things.some((x) => x.u === u && x.v === v));
    const full: GardenState = {
      ...start,
      things: [
        ...start.things,
        ...filler.map(([u, v]) => ({ id: `f${u}${v}`, kind: 'flag' as const, u, v, growth: 0, harvests: 0, held: 0, level: 1 })),
        { id: 'k1', kind: 'flag', u: null, v: null, growth: 0, harvests: 0, held: 0, level: 1 },
      ],
    };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(full)) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-hut'));
    const why = 'Every open square is taken. Open more land, or put something in the shed, to make room.';
    expect((await screen.findByTestId('garden-shed-says')).textContent).toBe(why);
    const place = within(screen.getByTestId('garden-shed-k1')).getByRole('button', { name: 'Set it down' });
    fireEvent.click(place);
    expect(await within(screen.getByTestId('garden-shed-k1')).findByText(why)).toBeTruthy();
    expect(screen.queryByText(/^Tap a square for/)).toBeNull();
  });

  it('opens the seed shop from Hamo’s stall', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-market'));
    const shop = await screen.findByTestId('garden-seed-shop');
    expect(within(shop).getByTestId('garden-keeper-hamo')).toBeTruthy();
  });

  it('has Hevalo say the next step under the apple tree, beside the goals, and leads from there to a lesson', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-orchard'));
    const orchard = await screen.findByTestId('garden-orchard');
    expect(within(orchard).getByTestId('garden-hevalo-says').textContent).toBe('You have water to pour. It helps everything grow.');
    expect(within(orchard).getByTestId('garden-goals')).toBeTruthy();
    cleanup();

    // A full well is what Hevalo points to; with nothing else to do, a garden asleep says what wakes it.
    const dry = { ...first(), water: 0 };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(dry, { gewher: 0, woke: false })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-orchard'));
    const full = await screen.findByTestId('garden-orchard');
    expect(within(full).getByTestId('garden-hevalo-says').textContent).toBe(`Your well is full. Fetch its ${WELL_LEVELS[0]!.drops} buckets.`);
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(fetched(dry, 60), { gewher: 0, woke: false })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-orchard'));
    const asleep = await screen.findByTestId('garden-orchard');
    expect(within(asleep).getByTestId('garden-hevalo-says').textContent).toBe('Finishing a lesson wakes your garden.');
    fireEvent.click(within(asleep).getByTestId('garden-goal-learned'));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    expect(screen.queryByTestId('garden-orchard')).toBeNull();
  });

  it('answers a touch on the hut where it is painted', async () => {
    const start = first();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start)) });
    Object.defineProperty(document.documentElement, 'clientWidth', { value: 390, configurable: true });
    Object.defineProperty(document.documentElement, 'clientHeight', { value: 844, configurable: true });
    window.dispatchEvent(new Event('resize'));
    try {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      await screen.findByTestId('garden-open-hut');
      const layer = screen.getByTestId('garden-touch');
      const width = parseFloat(screen.getByTestId('garden-scene').style.width);
      const view = gardenCamera(start.level);
      const k = width / view.width;
      vi.spyOn(layer, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: width, bottom: view.height * k, width, height: view.height * k, x: 0, y: 0, toJSON: () => ({}) });
      // A point inside the hut's own painting, not merely inside its box.
      const point = { clientX: (90 - view.left) * k, clientY: (318 - view.top) * k };
      fireEvent.mouseDown(layer, { ...point, button: 0 });
      fireEvent.mouseUp(layer, point);
      expect(await screen.findByTestId('garden-keeper-xezo')).toBeTruthy();
    } finally {
      for (const side of ['clientWidth', 'clientHeight']) Reflect.deleteProperty(document.documentElement, side);
      window.dispatchEvent(new Event('resize'));
    }
  });

  it('keeps the places drawn while paths are laid, where they only stand there', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await takeWay('garden-open-paths');
    await screen.findByTestId('garden-paths');
    for (const { place } of GARDEN_PLACES_LAID) {
      expect(screen.getByTestId(`garden-place-${place}`)).toBeTruthy();
      expect(screen.queryByTestId(`garden-open-${place}`)).toBeNull();
    }
  });
});

describe('Newroz', () => {
  const festival = (stage: 0 | 1 | 2) => ({ today: '2027-03-21', festival: { key: 'newroz' as const, year: 2027, stage, gardens: 1204 } });

  it('lights the fire on the meadow while it lasts, and tells of the festival, the bowl and the gardens there', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), festival(1))) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const fire = await screen.findByTestId('garden-open-fire');
    expect(fire.getAttribute('aria-label')).toBe('The Newroz fire: the spring festival');
    expect(screen.getByTestId('garden-place-fire-1')).toBeTruthy();
    await sensed(async (heard, felt) => {
      fireEvent.click(fire);
      expect(heard).toContain('tree-touch');
      expect(felt).toContain('select');
    });
    const sheet = await screen.findByTestId('garden-newroz');
    expect(within(sheet).getByText('The Newroz fire is burning! Spring and the new year have come.')).toBeTruthy();
    expect(within(sheet).getByText('Finish a lesson during Newroz and a fire bowl comes to your garden, yours to keep.')).toBeTruthy();
    expect(within(sheet).getByText('Gardens at the fire this year: 1,204')).toBeTruthy();
    // The new pieces are at the stall, one tap away.
    fireEvent.click(within(sheet).getByTestId('garden-newroz-stall'));
    const decor = await shelf(await screen.findByTestId('garden-seed-shop'), 'decor');
    expect(within(decor).getByTestId('garden-shop-anvil')).toBeTruthy();
    expect(within(decor).getByTestId('garden-shop-dahol')).toBeTruthy();
    expect(screen.queryByTestId('garden-newroz')).toBeNull();
  });

  it('stands the gathered wood still, and says the bowl is kept once it is', async () => {
    const state = first();
    const withBowl = { ...state, things: [...state.things, { id: 'bowl', kind: 'fireBowl' as const, u: 4, v: 4, growth: 0, harvests: 0, held: 0, level: 1 }] };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(withBowl, festival(0))) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-fire'));
    expect(screen.getByTestId('garden-place-fire')).toBeTruthy();
    const sheet = await screen.findByTestId('garden-newroz');
    expect(within(sheet).getByText(/^The village is gathering wood/)).toBeTruthy();
    expect(within(sheet).getByText('Your fire bowl keeps a spark of this fire all year.')).toBeTruthy();
  });

  it('shows no fire on other days, and keeps the Newroz pieces off the stall until their first Newroz', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { today: '2026-12-14', festival: null })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-market'));
    expect(screen.queryByTestId('garden-open-fire')).toBeNull();
    const shop = await screen.findByTestId('garden-seed-shop');
    const decor = await shelf(shop, 'decor');
    expect(within(decor).queryByTestId('garden-shop-anvil')).toBeNull();
    expect(within(decor).queryByTestId('garden-shop-dahol')).toBeNull();
    // The bowl is shown with what earns it, all year.
    const keepsakes = await shelf(shop, 'keepsakes');
    const bowl = within(keepsakes).getByTestId('garden-keepsake-fireBowl');
    expect(bowl.getAttribute('aria-label')).toBe('To earn');
    fireEvent.click(bowl);
    expect(await within(keepsakes).findByText('Earned by finishing a lesson during Newroz.')).toBeTruthy();
  });
});

describe('paying in Zêr', () => {
  it('lets an adult buy a decoration for Zêr instead of gems', async () => {
    const start = first();
    const price = zerPriceOf('tulips')!;
    expect(price).toBe(zerForGems(GARDEN_KINDS.tulips.price));
    const bought: GardenState = { ...start, things: [...start.things, { id: 'tul', kind: 'tulips', u: 3, v: 2, growth: 0, harvests: 0, held: 0, level: 1 }] };
    const client = fakeClient({
      'GET /me/garden': ok(answer(start, { gewher: 0, zer: 50, zerBuys: true })),
      'POST /me/garden/buy': ok(answer(bought, { gewher: 0, zer: 50 - price, zerBuys: true }, { placed: 'tul' })),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    // Gems only for what gathers gems.
    expect(await within(shop).findByTestId('garden-buy-pumpkin')).toBeTruthy();
    expect(within(shop).queryByTestId('garden-buy-pumpkin-zer')).toBeNull();
    const flowers = await shelf(shop, 'flowers');
    expect(within(flowers).getByText(/You can pay for these in gems or in Zêr\./)).toBeTruthy();
    const inZer = within(flowers).getByTestId('garden-buy-tulips-zer');
    expect(inZer.getAttribute('aria-label')).toBe(`Buy Lale for ${price} Zêr`);
    // One pill fits a card: the Zêr is on the picture's edge, the gems a line at the card's foot, said in full.
    const card = within(flowers).getByTestId('garden-shop-tulips');
    expect(within(card).getAllByRole('button').map((b) => b.getAttribute('data-testid'))).toEqual(['garden-buy-tulips-zer', 'garden-buy-tulips']);
    expect(within(card).getByTestId('garden-buy-tulips').getAttribute('aria-label')).toBe(`Buy Lale for ${GARDEN_KINDS.tulips.price} gems`);
    fireEvent.click(inZer);
    expect((await screen.findByTestId('garden-placing-price')).textContent).toBe(String(price));
    fireEvent.click(screen.getByTestId('garden-set-down'));
    expect(await screen.findByText('Lale is in your garden.')).toBeTruthy();
    const [u, v] = landingSquare(start, 'tulips')!;
    expect(client.calls.find((c) => c.path === '/me/garden/buy')?.body).toEqual({ kind: 'tulips', requestId: expect.any(String), pay: 'zer', u, v });
  });

  it('shows no Zêr prices to somebody who may not spend Zêr', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { zer: 50, zerBuys: false })) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await shelf(await screen.findByTestId('garden-seed-shop'), 'flowers');
    expect(within(shop).queryByTestId('garden-buy-tulips-zer')).toBeNull();
    expect(within(shop).queryByText(/You can pay for these in gems or in Zêr/)).toBeNull();
    expect(within(shop).getByTestId('garden-buy-tulips').getAttribute('aria-label')).toBe(`Buy Lale for ${GARDEN_KINDS.tulips.price} gems`);
  });

  it('says calmly when the server sells a kind for gems only', async () => {
    const client = fakeClient({
      'GET /me/garden': ok(answer(first(), { gewher: 0, zer: 50, zerBuys: true })),
      'POST /me/garden/buy': fail({ status: 409, code: 'GARDEN_GEMS_ONLY', message: 'gems only' }),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    await shelf(shop, 'flowers');
    await sensed(async (heard, felt) => {
      fireEvent.click(within(shop).getByTestId('garden-buy-tulips-zer'));
      fireEvent.click(await screen.findByTestId('garden-set-down'));
      expect((await screen.findByTestId('garden-failed')).textContent).toBe('This one is sold for gems only.');
      expect(felt).not.toContain('error');
      expect(heard).toContain('tree-refuse');
    });
  });

  it('lets an adult lay paths for Zêr', async () => {
    const start = first();
    const laid = [{ u: 2, v: 3, kind: 'bricks' as const }];
    const client = fakeClient({
      'GET /me/garden': ok(answer(start, { gewher: 0, zer: 50, zerBuys: true })),
      'POST /me/garden/tiles': ok(answer(start, { gewher: 0, zer: 50 - zerForGems(GARDEN_TILE_PRICES.bricks), zerBuys: true, tiles: laid })),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await takeWay('garden-open-paths');
    const tray = await screen.findByTestId('garden-paths');
    fireEvent.click(within(tray).getByTestId('garden-tool-bricks'));
    fireEvent.click(screen.getByTestId('garden-paint-2-3'));
    fireEvent.click(within(tray).getByRole('button', { name: `Lay for ${zerForGems(GARDEN_TILE_PRICES.bricks)} Zêr` }));
    expect(await screen.findByText('Your path is laid.')).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/me/garden/tiles')?.body).toEqual({ requestId: expect.any(String), lay: laid, lift: [], pay: 'zer' });
  });
});

describe('looks', () => {
  it('tries a look on the learner’s own garden before it is bought, then buys it and wears it at once', async () => {
    const price = GARDEN_THEME_KINDS.spring.gewher;
    const client = fakeClient({
      'GET /me/garden': ok(answer(first(), { gewher: price + 50 })),
      'POST /me/garden/theme/buy': ok(answer(first(), { gewher: 50, theme: 'spring' })),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await takeWay('garden-open-looks');
    const sheet = await screen.findByTestId('garden-looks');
    expect(within(sheet).getByTestId('garden-looks-wearing')).toBeTruthy();
    fireEvent.click(within(sheet).getByTestId('garden-look-spring'));
    expect(within(sheet).getByTestId('garden-hill-spring')).toBeTruthy();
    expect(within(sheet).getByText('Season')).toBeTruthy();
    const buy = within(sheet).getByTestId('garden-looks-buy');
    expect(buy.getAttribute('aria-label')).toBe(`Buy Spring for ${price.toLocaleString('en')} gems`);
    await sensed(async (heard, felt) => {
      fireEvent.click(buy);
      expect(await screen.findByText('Spring is yours, and your garden wears it now.')).toBeTruthy();
      expect(heard).toContain('reward');
      expect(felt).toContain('celebrate');
    });
    expect(client.calls.find((c) => c.path === '/me/garden/theme/buy')?.body).toEqual({ theme: 'spring', requestId: expect.any(String), pay: 'gewher' });
    expect(screen.queryByTestId('garden-looks')).toBeNull();
    expect(screen.getByTestId('garden-hill-spring')).toBeTruthy();
  });

  it('puts on a look the learner already has with one tap, for free', async () => {
    const client = fakeClient({
      'GET /me/garden': ok(answer(first(), { theme: 'spring', themes: ['default', 'spring', 'night'] })),
      'POST /me/garden/theme': ok(answer(first(), { theme: 'night', themes: ['default', 'spring', 'night'] })),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await takeWay('garden-open-looks');
    const sheet = await screen.findByTestId('garden-looks');
    fireEvent.click(within(sheet).getByTestId('garden-look-night'));
    fireEvent.click(within(sheet).getByTestId('garden-looks-use'));
    expect(await screen.findByText('Your garden wears Starry night now.')).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/me/garden/theme')?.body).toEqual({ theme: 'night' });
  });

  it('shows Zêr prices for looks to an adult only, and keeps a look in reach that needs more gems', async () => {
    const price = GARDEN_THEME_KINDS.volcano.gewher;
    const client = fakeClient({ 'GET /me/garden': ok(answer(first(), { gewher: price - 200, zer: 500, zerBuys: true })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await takeWay('garden-open-looks');
    const sheet = await screen.findByTestId('garden-looks');
    fireEvent.click(within(sheet).getByTestId('garden-look-volcano'));
    // A press on the gem price says how many more gems it needs, and asks the server nothing.
    fireEvent.click(within(sheet).getByTestId('garden-looks-buy'));
    expect(await within(sheet).findByText('200 more gems needed')).toBeTruthy();
    expect(within(sheet).getByTestId('garden-looks-buy-zer')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/me/garden/theme/buy')).toBe(false);
  });
});

describe('the gift flower', () => {
  it('offers three flowers after the first lesson, a green button away, and plants the one chosen', async () => {
    const planted = first();
    planted.things.push({ id: 'g1', kind: 'poppies', u: 1, v: 1, growth: 0, harvests: 0, held: 0, level: 1 });
    const client = fakeClient({
      'GET /me/garden': ok(answer(first(), { gift: true, woke: true })),
      'POST /me/garden/gift': ok(answer(planted, { gift: false, woke: true }, { placed: 'g1' })),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-step-gift')).toBeTruthy();
    const gift = screen.getByTestId('garden-go');
    expect(gift.getAttribute('aria-label')).toBe('A gift for your first lesson');
    fireEvent.click(gift);
    const card = await screen.findByTestId('garden-gift');
    const poppies = within(card).getByTestId('garden-gift-poppies');
    expect(poppies.getAttribute('aria-label')).toBe('Plant Gulala sor (Poppies)');
    fireEvent.click(poppies);
    expect(await screen.findByText('Your Gulala sor is planted. Water it and watch it grow.')).toBeTruthy();
    expect(client.calls.find((c) => c.path === '/me/garden/gift')?.body).toEqual({ kind: 'poppies' });
    expect(screen.queryByTestId('garden-gift')).toBeNull();
  });

  it('says calmly when the gift was already planted, and reads the garden again', async () => {
    let reads = 0;
    const client = fakeClient({
      'GET /me/garden': () => ok(answer(first(), { gift: reads++ === 0 })),
      'POST /me/garden/gift': fail({ status: 409, code: 'GARDEN_NO_GIFT', message: 'no gift flower waits now' }),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await screen.findByTestId('garden-step-gift');
    fireEvent.click(screen.getByTestId('garden-go'));
    fireEvent.click(within(await screen.findByTestId('garden-gift')).getByTestId('garden-gift-narcissus'));
    expect(await screen.findByText('Your gift flower is already planted.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('garden-gift')).toBeNull());
  });
});

describe('the first week', () => {
  it('keeps a new garden to its first few tools on its second learning day', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { days: 2, woke: true, zer: 50, zerBuys: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-step-pour')).textContent).toBe('Tap a plant to water it.');
    expect(await waysShown()).toEqual(['garden-open-shop', 'garden-share']);
    expect(within(screen.getByTestId('garden-purse')).queryByLabelText(/Zêr/)).toBeNull();
    await takeWay('garden-open-shop');
    const shop = await screen.findByTestId('garden-seed-shop');
    // Hamo says how things are paid for; what opens after the week is said over those kinds. No Zêr by the title yet.
    expect(within(shop).getByText('Bought with gems from quest chests, the daily reward, leagues and your harvests.')).toBeTruthy();
    expect(within(screen.getByTestId('garden-shop-purse')).queryByLabelText(/Zêr/)).toBeNull();
    const flowers = await shelf(shop, 'flowers');
    expect(within(flowers).getByTestId('garden-buy-daisies')).toBeTruthy();
    // Roses wait for the week to end, shown but not sold.
    expect(within(flowers).queryByTestId('garden-buy-roses')).toBeNull();
    expect(within(flowers).getByTestId('garden-locked-roses')).toBeTruthy();
    expect(within(flowers).queryByTestId('garden-buy-daisies-zer')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Berû \(Oak\)/ }));
    await screen.findByTestId('garden-water-this');
    expect(screen.queryByTestId('garden-move')).toBeNull();
    expect(screen.queryByTestId('garden-to-shed')).toBeNull();
  });

  it('tells once what a learning day brings, here the paths', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { days: 5, woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-note')).textContent).toBe('You can now lay paths. 6 stepping stones are waiting.');
    expect(await waysShown()).toEqual(['garden-open-shop', 'garden-open-paths', 'garden-open-album', 'garden-share']);
    cleanup();
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await screen.findByTestId('garden-purse');
    expect(await screen.findByTestId('garden-step-pour')).toBeTruthy();
    expect(screen.queryByTestId('garden-note')).toBeNull();
  });

  it('gives a garden past its first week everything, and tells nothing of the week’s last day', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { days: 8, woke: true, zer: 50, zerBuys: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await waysShown()).toContain('garden-open-looks');
    expect(within(screen.getByTestId('garden-purse')).getByLabelText('Zêr: 50')).toBeTruthy();
    expect(await screen.findByTestId('garden-step-pour')).toBeTruthy();
    expect(screen.queryByTestId('garden-note')).toBeNull();
    await takeWay('garden-open-shop');
    const shop = await screen.findByTestId('garden-seed-shop');
    expect(within(await shelf(shop, 'flowers')).getByTestId('garden-buy-roses')).toBeTruthy();
    expect(within(screen.getByTestId('garden-shop-purse')).getByLabelText('Zêr: 50')).toBeTruthy();
    expect(within(shop).queryByTestId('garden-shop-locked')).toBeNull();
  });
});

describe('friends who came by', () => {
  const visits = [{ id: 'f1', username: 'berivan', name: 'Berîvan', avatarUrl: null, reaction: 'lovely' as const, watered: true, at: '2026-12-10T09:00:00.000Z' }];

  it('tells how many came on a button in the sky, opens a garden to visit back, and has read the others once closed', async () => {
    const also = { ...visits[0]!, id: 'f2', username: 'azad', name: 'Azad', watered: false, at: '2026-12-10T08:00:00.000Z' };
    const client = fakeClient({ 'GET /me/garden': ok(answer(first(), { visits: [...visits, also] })), 'POST /me/garden/visits/seen': ok({ seen: true }) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const callers = await screen.findByTestId('garden-callers');
    expect(callers.textContent).toBe('2');
    fireEvent.click(callers);
    expect(await screen.findByText('Watered one of your plants and said: “What a lovely garden!”')).toBeTruthy();
    fireEvent.click(screen.getByTestId('garden-came-back-f1'));
    expect(navigation.navigate).toHaveBeenCalledWith('FriendGarden', { userId: 'f1' });
    // Azad's visit still waits to be read.
    await waitFor(() => expect(screen.getByTestId('garden-callers').textContent).toBe('1'));
    fireEvent.click(screen.getByTestId('garden-callers'));
    expect(await screen.findByTestId('garden-came-back-f2')).toBeTruthy();
    expect(screen.queryByTestId('garden-came-back-f1')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    await waitFor(() => expect(screen.queryByTestId('garden-callers')).toBeNull());
    expect(client.calls.filter((c) => c.path === '/me/garden/visits/seen').map((c) => c.body)).toEqual([{ from: 'f1' }, undefined]);
  });

  it('shows no button when nobody came', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { visits: [] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await screen.findByTestId('garden-purse');
    expect(screen.queryByTestId('garden-callers')).toBeNull();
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

  it('draws the paths laid under what grows', () => {
    const glimpse = { level: 1 as const, things: [{ kind: 'beru' as const, u: 3, v: 3, stage: 1 as const, ready: false }], tiles: [{ u: 2, v: 3, kind: 'cobbles' as const }] };
    renderWithProviders(<ProfileGarden garden={glimpse} />);
    expect(screen.getAllByTestId('garden-tile')).toHaveLength(1);
  });
});

describe('the hour’s light', () => {
  const festival = { today: '2027-03-21', festival: { key: 'newroz' as const, year: 2027, stage: 1 as const, gardens: 1204 } };
  const showAt = async (hour: number, extra: Parameters<typeof answer>[1] = festival) => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2027, 2, 21, hour, 30));
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), extra)) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await screen.findByTestId('garden-open-market');
  };
  afterEach(() => vi.useRealTimers());

  it('lays the night over the ground under what stands, keeps the signs as they are, and lights the hut and the fire', async () => {
    await showAt(22);
    expect(screen.getByTestId('garden-light-night')).toBeTruthy();
    expect(screen.getByTestId('garden-lamps')).toBeTruthy();
    expect(screen.getAllByTestId('garden-ready-sign').length).toBeGreaterThan(0);
  });

  it('turns golden in the evening and leaves the painting as it is by day', async () => {
    await showAt(18);
    expect(screen.getByTestId('garden-light-evening')).toBeTruthy();
    cleanup();
    await showAt(12);
    expect(screen.queryByTestId(/^garden-light-/)).toBeNull();
    expect(screen.queryByTestId('garden-lamps')).toBeNull();
  });

  it('leaves a look with its own night as it is', async () => {
    await showAt(22, { theme: 'night', themes: ['default', 'night'] });
    expect(screen.queryByTestId(/^garden-light-/)).toBeNull();
  });
});
