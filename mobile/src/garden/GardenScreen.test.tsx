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
  GARDEN_PLACES_LAID,
  GARDEN_SIDE,
  GARDEN_THEME_KINDS,
  GARDEN_TILE_PRICES,
  LANDING_ORDER,
  WELL_LOOKS,
  cropGewherOf,
  fetchWater,
  gardenCamera,
  gardenGlimpse,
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
  wearLook,
  wellAt,
  wellOf,
  wellReadyIn,
  zerForGems,
  zerPriceOf,
  type GardenAnswer,
  type GardenAsk,
  type GardenAsking,
  type GardenCart,
  type GardenKey,
  type GardenState,
  type GardenThing,
  type GardenThingLevel,
  type GardenWant,
  type MyGarden,
} from '@kurda/shared';
import { navigation, refocus } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { goOffline, goOnline } from '../reports/testing/netinfo';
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
 * fetched and waited for, watering, picking a day’s gems and a tree’s crop, the seed shop with its potions and
 * limits, moving a thing, opening more land, giving a thing a finer look and choosing which it wears, laying paths, the garden’s day with its goals and rain,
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
type Money = { gewher?: number; zer?: number; zerBuys?: boolean } & Partial<Pick<MyGarden, 'tiles' | 'tileStock' | 'woke' | 'rain' | 'theme' | 'themes' | 'gift' | 'days' | 'visits' | 'today' | 'festival' | 'asking' | 'visitors' | 'cards'>>;

const MINUTE = 60_000;

/** What is asked for in a garden: nothing, but for what a test puts there. */
const asks = (over: Partial<GardenAsking> = {}): GardenAsking => ({ waiting: [], stones: 0, making: {}, goods: {}, ...over });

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
      well: well ? { id: well.id, drops: wellAt(well.level).drops, rest: wellAt(well.level).rest, readyIn } : null,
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
      ...(money.asking === undefined ? {} : { asking: money.asking }),
      ...(money.visitors === undefined ? {} : { visitors: money.visitors }),
      ...(money.cards === undefined ? {} : { cards: money.cards }),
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
const first = (): GardenState => ({ ...newGarden('oak', 'patch', 'well'), water: WELL_LOOKS[0]!.drops });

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

  it('says the one thing worth doing next: pour, fetch, or that all is done for now, with a lesson beside it', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('Time to water.')).toBeTruthy();
    expect(screen.getByTestId('garden-go').getAttribute('aria-label')).toBe('Water everything');
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer({ ...first(), water: 0 }, { gewher: 0 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-step-fetch')).textContent).toBe('The well is full.');
    expect(screen.getByTestId('garden-go').getAttribute('aria-label')).toBe('Fetch water');
    expect(screen.queryByRole('button', { name: 'Start a lesson' })).toBeNull();
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(fetched({ ...first(), water: 0 }, 60), { gewher: 0 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-step-wait')).textContent).toBe('All done for now.');
    fireEvent.click(screen.getByRole('button', { name: 'Start a lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    cleanup();
    // The same when nothing drinks and nothing can be bought.
    const still: GardenState = { ...first(), water: 0, things: first().things.filter((x) => x.kind === 'well') };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(still, { gewher: 0 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-step-learn')).textContent).toBe('All done for now.');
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
    const kept: GardenState = { ...start, things: [...start.things, { id: 'k1', kind: 'flag', u: 3, v: 2, growth: 0, harvests: 0, held: 0, level: 1, worn: null }] };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(kept, {}, { arrived: ['k1'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText(/^A keepsake came to your garden: Al\./)).toBeTruthy();
  });

  it('picks a ready harvest kind with one tap and no sheet, heard and felt, then opens it to say when more will come', async () => {
    const ripe = GARDEN_KINDS.tomatoes.drops * 2;
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'tom', kind: 'tomatoes', u: 3, v: 3, growth: ripe, harvests: 0, held: 3, level: 1, worn: null }] };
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
      expect(heard).toContain('garden-pick-1');
      expect(felt).toContain('correct');
    });
    expect(client.calls.find((c) => c.path === '/me/garden/harvest')?.body).toEqual({ id: 'tom' });
    expect(screen.queryByTestId('garden-detail')).toBeNull();
    expect(within(screen.getByTestId('garden-purse')).getByLabelText(`Gems: ${120 + view.pays}`)).toBeTruthy();
    // Picked, the bed stays: a tap now opens it, to say what it is and when more will come.
    fireEvent.click(screen.getByRole('button', { name: /^Bacansor \(Tomatoes\)/ }));
    const detail = await screen.findByTestId('garden-detail');
    expect(within(detail).getByText('More gems grow here on the next day you learn.')).toBeTruthy();
    expect(client.calls.filter((c) => c.path === '/me/garden/harvest')).toHaveLength(1);
  });

  it('plucks a note higher with each thing picked soon after another', async () => {
    const bed = (id: string, u: number, held: number) => ({ id, kind: 'tomatoes' as const, u, v: 3, growth: GARDEN_KINDS.tomatoes.drops * 2, harvests: 0, held, level: 1, worn: null });
    const beds = (a: number, b: number): GardenState => ({ ...first(), water: 0, things: [bed('a', 2, a), bed('b', 4, b)] });
    const answers = [ok(answer(beds(0, 3), {}, { gewher: 3 })), ok(answer(beds(0, 0), {}, { gewher: 3 }))];
    let n = 0;
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(beds(3, 3))), 'POST /me/garden/harvest': () => answers[n++]! });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const ripe = await screen.findAllByRole('button', { name: /^Bacansor \(Tomatoes\)/ });
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      await sensed(async (heard) => {
        fireEvent.click(ripe[0]!);
        await waitFor(() => expect(heard).toContain('garden-pick-1'));
        await waitFor(() => expect(n).toBe(1));
        // As far apart as a finger's taps: two at one instant would be heard as one.
        vi.setSystemTime(Date.now() + 400);
        fireEvent.click(screen.getAllByRole('button', { name: /^Bacansor \(Tomatoes\)/ })[1]!);
        await waitFor(() => expect(heard).toContain('garden-pick-2'));
      });
    } finally {
      vi.useRealTimers();
    }
  });

  it('picks a decoration tree’s crop with one tap, for its gems and a member’s Zêr, said on the garden', async () => {
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'oak', kind: 'beru', u: 3, v: 3, growth: 999, harvests: 0, held: 0, level: 1, worn: null }] };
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
    fireEvent.click(within(detail).getByTestId('garden-ask'));
    expect(within(detail).getByText(`Each crop brings ${crop} gems.`)).toBeTruthy();
  });

  it('says a crop picked past the day’s few pays its gems again tomorrow', async () => {
    const ready: GardenState = { ...first(), water: 0, things: [{ id: 'oak', kind: 'beru', u: 3, v: 3, growth: 999, harvests: 0, held: 0, level: 1, worn: null }] };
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
    const start: GardenState = { ...first(), water: 0, things: [...first().things.filter((x) => x.kind !== 'tomatoes'), { id: 'tom', kind: 'tomatoes', u: 2, v: 2, growth: ripe, harvests: 0, held: 3, level: 1, worn: null }] };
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
    const bought: GardenState = { ...start, things: [...start.things, { id: 'tul', kind: 'tulips', u: 3, v: 2, growth: 0, harvests: 0, held: 0, level: 1, worn: null }] };
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 40 })), 'POST /me/garden/buy': ok(answer(bought, { gewher: 10 }, { placed: 'tul' })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    const food = await shelf(shop, 'food');
    // One number a card, its price: what a plant drinks and brings is told once it stands in the garden.
    expect(within(food).getByTestId('garden-buy-pumpkin').textContent).toBe(`KundirPumpkin${GARDEN_KINDS.pumpkin.price}`);
    // Too dear for now: a press says why rather than buying.
    fireEvent.click(within(food).getByTestId('garden-buy-apple'));
    expect(client.calls.some((c) => c.path === '/me/garden/buy')).toBe(false);
    expect(await within(shop).findByText(`You need ${GARDEN_KINDS.apple.price - 40} more gems. Learning earns them.`)).toBeTruthy();
    const flowers = await shelf(shop, 'flowers');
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

  it('stands there as it last looked while it is read again, with nothing to pick yet, and never for another account', async () => {
    const slow = () => {
      cleanup();
      testAuth.client = fakeClient({ 'GET /me/garden': () => new Promise(() => undefined) });
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      return screen.findByTestId('garden-scene');
    };
    const drawn = (scene: HTMLElement): number => scene.querySelectorAll('img').length;
    const bare = drawn(await slow());

    cleanup();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-purse')).toBeTruthy();
    const whole = drawn(screen.getByTestId('garden-scene'));
    expect(whole).toBeGreaterThan(bare);

    expect(drawn(await slow())).toBeGreaterThan(bare);
    expect(screen.queryByTestId('garden-purse')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Berû/ })).toBeNull();

    const me = testAuth.user;
    testAuth.user = { ...me, id: 'somebody-else' };
    expect(drawn(await slow())).toBe(bare);
    testAuth.user = me;
  });

  it('stands there as it last looked without a connection, and is read by itself once there is one', async () => {
    const open = (reads: Parameters<typeof fakeClient>[0]) => {
      cleanup();
      testAuth.client = fakeClient(reads);
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
    };
    let away = true;
    const read = () => (away ? fail({ kind: 'network', message: 'offline' }) : ok(answer(first())));
    goOffline();
    open({ 'GET /me/garden': read });
    // One never seen on this phone has nothing to stand there.
    expect(await screen.findByText('You’re offline')).toBeTruthy();
    away = false;
    act(() => goOnline());
    expect(await screen.findByTestId('garden-purse')).toBeTruthy();

    away = true;
    goOffline();
    open({ 'GET /me/garden': read });
    expect(await screen.findByTestId('garden-scene')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('You’re offline')).toBeNull());
    expect(screen.getByTestId('garden-scene')).toBeTruthy();
    expect(screen.queryByTestId('garden-purse')).toBeNull();
    away = false;
    act(() => goOnline());
    expect(await screen.findByTestId('garden-purse')).toBeTruthy();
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
/** Opens one of the seed shop's stalls by its picture, and returns it. */
async function shelf(shop: HTMLElement, stall: 'flowers' | 'food' | 'things'): Promise<HTMLElement> {
  fireEvent.click(await within(shop).findByTestId(`garden-seed-sections-${stall}`));
  return within(shop).findByTestId(`garden-seed-${stall}`);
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

/** A garden whose tomato bed has grown, its finest look the one that begins at this level. */
const grown = (level: GardenThingLevel = 1): GardenState => ({
  ...first(),
  water: 0,
  things: [{ id: 'tom', kind: 'tomatoes', u: 3, v: 3, growth: GARDEN_KINDS.tomatoes.drops * 2, harvests: 0, held: 0, level, worn: null }],
});

/** The garden with its tomato bed showing the look that begins at this level. */
const wearing = (state: GardenState, level: GardenThingLevel): GardenState => {
  const worn = wearLook(state, 'tom', level);
  if (typeof worn === 'string') throw new Error(worn);
  return worn;
};

async function openTomatoes(): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole('button', { name: /^Bacansor \(Tomatoes\)/ }));
  return screen.findByTestId('garden-detail');
}

describe('the spade at the top', () => {
  it('holds what is wanted now and then in its order, with what waits in the shed told over the hut', async () => {
    const start = first();
    const kept: GardenState = { ...start, water: 0, things: [...start.things.filter((x) => x.kind === 'well'), { id: 's1', kind: 'tulips', u: null, v: null, growth: 0, harvests: 0, held: 0, level: 1, worn: null }] };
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

describe('a finer look', () => {
  it('shows how it looks now and next with one price, and gives it the next one, heard and felt', async () => {
    const start = grown();
    const raise = thingView(start, start.things[0]!, Date.now()).raise!;
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 200 })), 'POST /me/garden/raise': ok(answer(grown(raise.to), { gewher: 200 - raise.gewher })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    expect(within(detail).queryByTestId('garden-looks-reached')).toBeNull();
    expect(within(detail).getByTestId('garden-raise-adds').getAttribute('aria-label')).toBe(`The next look brings +${raise.more} gems a day.`);
    await sensed(async (heard, felt) => {
      fireEvent.click(within(detail).getByRole('button', { name: `A finer look for Bacansor, ${raise.gewher} gems` }));
      expect(await within(detail).findByText('Bacansor has a new look: 2 of 5.')).toBeTruthy();
      expect(heard).toContain('garden-look');
      expect(felt).toContain('celebrate');
    });
    expect(client.calls.find((c) => c.path === '/me/garden/raise')?.body).toEqual({ id: 'tom', requestId: expect.any(String) });
    expect(within(detail).getByRole('radio', { name: 'Look 2 of 5' }).getAttribute('aria-checked')).toBe('true');
  });

  it('wears any look it has reached at a tap, and takes the old one back when that could not be kept', async () => {
    const start = grown(9);
    let refused = false;
    const client = fakeClient({
      'GET /me/garden': ok(answer(start)),
      'POST /me/garden/wear': () => (refused ? fail({ kind: 'server', status: 500, message: 'down' }) : ok(answer(wearing(start, 5)))),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    const worn = (): string | null => within(detail).getAllByRole('radio').find((x) => x.getAttribute('aria-checked') === 'true')?.getAttribute('aria-label') ?? null;
    expect(within(detail).getAllByRole('radio')).toHaveLength(3);
    expect(worn()).toBe('Look 3 of 5');
    // The one it wears already asks nothing.
    fireEvent.click(within(detail).getByTestId('garden-look-3'));
    expect(client.calls.some((c) => c.path === '/me/garden/wear')).toBe(false);
    fireEvent.click(within(detail).getByTestId('garden-look-2'));
    expect(worn()).toBe('Look 2 of 5');
    await waitFor(() => expect(client.calls.find((c) => c.path === '/me/garden/wear')?.body).toEqual({ id: 'tom', level: 5 }));
    refused = true;
    fireEvent.click(within(detail).getByTestId('garden-look-1'));
    expect(await within(detail).findByTestId('garden-detail-failed')).toBeTruthy();
    expect(worn()).toBe('Look 2 of 5');
  });

  it('says calmly when the server will not give it, with no buzz', async () => {
    const start = grown();
    testAuth.client = fakeClient({
      'GET /me/garden': ok(answer(start, { gewher: 200 })),
      'POST /me/garden/raise': fail({ status: 409, code: 'GARDEN_AT_TOP', message: 'at the top' }),
    });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    await sensed(async (heard, felt) => {
      fireEvent.click(within(detail).getByTestId('garden-raise'));
      expect((await within(detail).findByTestId('garden-detail-failed')).textContent).toBe('It has its finest look.');
      expect(heard).toContain('tree-refuse');
      expect(felt).not.toContain('error');
    });
  });

  it('asks again with the same request after the network dropped it, and with a new one for the next look', async () => {
    const start = grown();
    let n = 0;
    const answers = [fail({ kind: 'network', status: undefined, message: 'network request failed' }), ok(answer(grown(5), { gewher: 420 })), ok(answer(grown(9), { gewher: 220 }))];
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 500 })), 'POST /me/garden/raise': () => answers[n++]! });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    fireEvent.click(within(detail).getByTestId('garden-raise'));
    expect(await within(detail).findByTestId('garden-detail-failed')).toBeTruthy();
    fireEvent.click(within(detail).getByTestId('garden-raise'));
    expect(await within(detail).findByText('Bacansor has a new look: 2 of 5.')).toBeTruthy();
    fireEvent.click(within(detail).getByTestId('garden-raise'));
    expect(await within(detail).findByText('Bacansor has a new look: 3 of 5.')).toBeTruthy();
    const keys = client.calls.filter((c) => c.path === '/me/garden/raise').map((c) => (c.body as { requestId: string }).requestId);
    expect(keys).toHaveLength(3);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
  });

  it('says how many more gems a finer look needs, and that learning earns them, rather than asking', async () => {
    const start = grown();
    const price = thingView(start, start.things[0]!, Date.now()).raise!.gewher;
    const client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: price - 10 })) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    fireEvent.click(within(detail).getByTestId('garden-raise'));
    expect(await screen.findByText('You need 10 more gems. Learning earns them.')).toBeTruthy();
    expect(client.calls.some((c) => c.path === '/me/garden/raise')).toBe(false);
  });

  it('offers nothing finer once it has its finest look, and keeps the rest there is to know behind the question mark', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(grown(17), { gewher: 5000 })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const detail = await openTomatoes();
    expect(within(detail).queryByTestId('garden-raise-box')).toBeNull();
    expect(within(detail).getAllByRole('radio')).toHaveLength(5);
    expect(within(detail).queryByTestId('garden-facts')).toBeNull();
    fireEvent.click(within(detail).getByRole('button', { name: 'More information' }));
    expect(within(detail).getByTestId('garden-facts').textContent).not.toBe('');
  });
});

describe('when nothing is left to do', () => {
  it('says so and lets Hevalo rest, with a lesson as the quiet way on, once today’s lesson is done', async () => {
    const start: GardenState = { ...fetched({ ...first(), water: 0 }, 10) };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 0, woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('All done for now.')).toBeTruthy();
    expect(screen.queryByTestId('garden-go')).toBeNull();
    expect(screen.queryByTestId('garden-next-glow')).toBeNull();
    fireEvent.click(screen.getByTestId('garden-learn'));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
  });

  it('leads to the day’s first lesson while the garden still sleeps', async () => {
    const start: GardenState = { ...fetched({ ...first(), water: 0 }, 10) };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start, { gewher: 0, woke: false })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-woke')).textContent).toBe('A lesson wakes your garden.');
    expect(within(screen.getByTestId('garden-learn')).getByTestId('garden-next-glow')).toBeTruthy();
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
        { id: 'tom', kind: 'tomatoes', u: 3, v: 3, growth: GARDEN_KINDS.tomatoes.drops * 2, harvests: 0, held: 3, level: 1, worn: null },
        { id: 'pum', kind: 'pumpkin', u: 2, v: 2, growth: GARDEN_KINDS.pumpkin.drops * 2, harvests: 0, held: 5, level: 1, worn: null },
        { id: 'oak', kind: 'beru', u: 4, v: 4, growth: 999, harvests: 0, held: 0, level: 1, worn: null },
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
  const fetchAt = (state: GardenState, now: number): { state: GardenState; drops: number } => {
    const got = fetchWater(state, now);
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
    // Resting, a tap shows when it fills again, in words for a screen reader, and nothing sells the wait.
    const well = await openWell();
    const status = within(well).getByTestId('garden-well-status');
    expect(status.textContent).toBe('Fills again in 4:00:00');
    expect(status.getAttribute('aria-label')).toBe('Fills again in 4 h');
    expect(within(well).queryByTestId('garden-fetch')).toBeNull();
  });

  it('counts down each second', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const now = Date.now();
      const start = fetched({ ...first(), water: 0 }, 240 - 16, now);
      testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start, {}, {}, now)) });
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      const well = await openWell();
      act(() => vi.advanceTimersByTime(61_000));
      const status = within(well).getByTestId('garden-well-status');
      expect(status.textContent).toMatch(/^Fills again in 14:5\d$/);
      expect(status.getAttribute('aria-label')).toBe('Fills again in 15 min');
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
      expect(await screen.findByTestId('garden-step-wait')).toBeTruthy();
      act(() => vi.advanceTimersByTime(61_000));
      expect(screen.getByTestId('garden-step-fetch')).toBeTruthy();
      expect(screen.getByRole('button', { name: 'Fetch water' })).toBeTruthy();
      expect(screen.queryByTestId('garden-step-wait')).toBeNull();
      expect(client.calls.filter((c) => c.path === '/me/garden')).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('says calmly when the well is not full after all, with no buzz, and shows it again as it stands', async () => {
    const client = fakeClient({
      'GET /me/garden': ok(answer({ ...first(), water: 0 })),
      'POST /me/garden/fetch': fail({ status: 409, code: 'GARDEN_WELL_RESTING', message: 'still filling' }),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-go'));
    expect((await screen.findByTestId('garden-failed')).textContent).toBe('The well is not quite full yet. Try again in a moment.');
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/me/garden')).toHaveLength(2));
  });

  it('asks again under the same key after the network lost the answer, so a fetch is never counted twice', async () => {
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
    const keys = client.calls.filter((c) => c.path === '/me/garden/fetch').map((c) => (c.body as { requestId: string }).requestId);
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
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
    expect(client.calls.find((c) => c.path === '/me/garden/fetch')?.body).toEqual({ requestId: expect.any(String) });
    expect(screen.queryByTestId('garden-detail')).toBeNull();
    expect(within(screen.getByTestId('garden-purse')).getByLabelText(`Water: ${got.drops}`)).toBeTruthy();
  });

  it('opens to the time left, with what a fetch brings behind the question mark, and never goes to the shed', async () => {
    const start = fetched({ ...first(), water: 0 }, 240 - 10);
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(start)) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: /^Bîr \(Well\)/ }));
    const detail = await screen.findByTestId('garden-detail');
    expect(within(detail).getByTestId('garden-raise-adds').getAttribute('aria-label')).toBe('The next look brings +6 buckets a fetch.');
    expect(within(detail).getByRole('button', { name: 'Move' })).toBeTruthy();
    expect(within(detail).queryByTestId('garden-to-shed')).toBeNull();
    // Nothing to pick: the well is fetched, never picked.
    expect(within(detail).queryByTestId('garden-pick')).toBeNull();
    fireEvent.click(within(detail).getByTestId('garden-ask'));
    const facts = within(detail).getByTestId('garden-facts');
    expect(within(facts).getByText('Each fetch brings 4 buckets, then the well rests for 4 h.')).toBeTruthy();
    // Its next look rests an hour less, and waters the squares at its corners too.
    expect(within(facts).getByText('With its next look: After each fetch it rests only 3 h.')).toBeTruthy();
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
    things: [...start.things, { id: 'tul', kind: 'tulips', u, v, growth: 0, harvests: 0, held: 0, level: 1, worn: null }],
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

  it('sells nothing while no open square is free, and says how to make room', async () => {
    const start = first();
    const filler = LANDING_ORDER.filter(([u, v]) => isOpen(u, v, start.level) && !start.things.some((x) => x.u === u && x.v === v));
    const full: GardenState = { ...start, things: [...start.things, ...filler.map(([u, v]) => ({ id: `f${u}${v}`, kind: 'flag' as const, u, v, growth: 0, harvests: 0, held: 0, level: 1, worn: null }))] };
    const client = fakeClient({ 'GET /me/garden': ok(answer(full)) });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    await chooseTulips();
    expect(await screen.findByText('Every open square is taken. Open more land, or put something in the shed, to make room.')).toBeTruthy();
    expect(screen.queryByTestId('garden-placing')).toBeNull();
    expect(bodies(client, '/me/garden/buy')).toEqual([]);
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
  it('ticks what the garden has, and sells no more of a kind it is full of', async () => {
    const client = fakeClient({
      'GET /me/garden': ok(answer(first(), { gewher: 1000 })),
      'POST /me/garden/buy': fail({ status: 409, code: 'GARDEN_ENOUGH', message: 'enough' }),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    const food = await shelf(shop, 'food');
    expect(within(food).getByTestId('garden-owned-tomatoes')).toBeTruthy();
    expect(within(food).queryByTestId('garden-owned-cabbage')).toBeNull();
    expect(within(food).getByTestId('garden-price-tomatoes')).toBeTruthy();
    // Full of oaks: no price any more, last on the shelf, and a press says why.
    expect(within(food).queryByTestId('garden-price-beru')).toBeNull();
    expect(within(food).getAllByTestId(/^garden-shop-/).at(-1)?.getAttribute('data-testid')).toBe('garden-shop-beru');
    fireEvent.click(within(food).getByTestId('garden-buy-beru'));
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

describe('the seed shop’s stalls', () => {
  it('shows three stalls, each a picture with its word, the first open', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    await within(shop).findByTestId('garden-seed-flowers');
    const tabs = within(within(shop).getByRole('tablist', { name: 'Seed shop sections' })).getAllByRole('tab');
    expect(tabs.map((tab) => tab.textContent)).toEqual(['Flowers', 'Food and trees', 'Things']);
    expect(tabs.map((tab) => tab.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    // Keepsakes are earned and potions are for lessons, so neither is sold here.
    expect(within(shop).queryByTestId('garden-seed-sections-keepsakes')).toBeNull();
    expect(within(shop).queryByTestId('garden-seed-sections-potions')).toBeNull();
  });

  it('changes stall on its picture, felt as a choice, with food and trees together', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    const food = await within(shop).findByTestId('garden-seed-sections-food');
    await within(shop).findByTestId('garden-seed-flowers');
    await sensed(async (_heard, felt) => {
      fireEvent.click(food);
      expect(felt).toContain('select');
    });
    expect(food.getAttribute('aria-selected')).toBe('true');
    const shown = within(within(shop).getByTestId('garden-seed-food'));
    for (const key of ['tomatoes', 'cabbage', 'pumpkin', 'apple', 'beehive', 'beru']) expect(shown.getByTestId(`garden-shop-${key}`)).toBeTruthy();
    expect(shown.queryByTestId('garden-shop-daisies')).toBeNull();
    expect(within(shop).queryByTestId('garden-seed-flowers')).toBeNull();
    // The stall already open is not felt as a choice again.
    await sensed(async (_heard, felt) => {
      fireEvent.click(food);
      expect(felt).not.toContain('select');
    });
  });

  it('puts what the gems cover first, then rings the one they reach next', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { gewher: 40 })) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const flowers = await shelf(await screen.findByTestId('garden-seed-shop'), 'flowers');
    const prices = within(flowers)
      .getAllByTestId(/^garden-price-/)
      .map((p) => Number(p.textContent));
    const covered = prices.filter((p) => p <= 40);
    const dear = prices.filter((p) => p > 40);
    expect(covered.length).toBeGreaterThan(0);
    expect(prices).toEqual([...covered, ...[...dear].sort((a, b) => a - b)]);
    // One ring only, on the nearest of what is still too dear.
    const ring = within(flowers).getAllByTestId(/^garden-near-/);
    expect(ring).toHaveLength(1);
    const key = ring[0]!.getAttribute('data-testid')!.replace('garden-near-', '') as 'roses';
    expect(GARDEN_KINDS[key].price).toBe(dear[0]);
  });

  it('shows only the next kinds that open after the first week, as shapes that say when', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { days: 3, woke: true })) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    const food = await shelf(shop, 'food');
    expect(within(food).getByTestId('garden-price-tomatoes')).toBeTruthy();
    const soon = within(food).getAllByTestId(/^garden-soon-/);
    expect(soon).toHaveLength(2);
    const button = within(soon[0]!).getByRole('button');
    expect(button.getAttribute('aria-label')).toMatch(/, Opens after your first week$/);
    expect(within(food).queryByText('Opens after your first week')).toBeNull();
    fireEvent.click(button);
    expect(await within(food).findByText('Opens after your first week')).toBeTruthy();
    expect(screen.getByTestId('garden-seed-shop')).toBeTruthy();
  });

  it('offers the rare trees only to somebody who may pay in Zêr', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { zer: 2000, zerBuys: true })) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const trees = await shelf(await screen.findByTestId('garden-seed-shop'), 'food');
    for (const key of ['payiz', 'miraz', 'sev']) expect(within(trees).getByTestId(`garden-buy-${key}`).getAttribute('aria-label')).toMatch(/ Zêr$/);
    cleanup();
    localStorage.clear();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { zer: 2000, zerBuys: false })) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const theirs = await shelf(await screen.findByTestId('garden-seed-shop'), 'food');
    expect(within(theirs).getByTestId('garden-shop-beru')).toBeTruthy();
    for (const key of ['payiz', 'miraz', 'sev']) expect(within(theirs).queryByTestId(`garden-shop-${key}`)).toBeNull();
  });

  it('opens on the stall chosen last on this phone, or on the first when that one is not there', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    await shelf(await screen.findByTestId('garden-seed-shop'), 'things');
    await waitFor(() => expect(localStorage.getItem(SEED_SECTION_KEY)).toBe('things'));
    cleanup();
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    expect(await within(shop).findByTestId('garden-seed-things')).toBeTruthy();
    expect(within(shop).getByTestId('garden-seed-sections-things').getAttribute('aria-selected')).toBe('true');
    cleanup();
    localStorage.setItem(SEED_SECTION_KEY, 'keepsakes');
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    expect(await within(await screen.findByTestId('garden-seed-shop')).findByTestId('garden-seed-flowers')).toBeTruthy();
  });
});

describe('the garden’s day', () => {
  it('says until a lesson wakes it that one will, and leads to a lesson from there and from Hevalo', async () => {
    // The well rests, so a lesson is the way on meanwhile.
    const resting = fetched({ ...first(), water: 0 }, 60);
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(resting, { gewher: 0, woke: false })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-woke')).textContent).toBe('A lesson wakes your garden.');
    fireEvent.click(screen.getByRole('button', { name: 'Start a lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    navigation.navigate.mockReset();
    fireEvent.click(screen.getByTestId('garden-hevalo'));
    fireEvent.click(await screen.findByTestId('garden-ask-go'));
    expect(screen.queryByTestId('garden-orchard')).toBeNull();
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
    cleanup();

    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(resting, { gewher: 0, woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-step-wait')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start a lesson' })).toBeTruthy();
    expect(screen.queryByTestId('garden-woke')).toBeNull();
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

  it('opens the games from a stamp in its sky, on the game the stamp shows', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen />);
    const door = await screen.findByTestId('garden-games');
    expect(door.textContent).toContain('Games');
    // People and posts are looked for from the other tabs.
    expect(screen.queryByTestId('top-search')).toBeNull();
    fireEvent.click(door);
    expect(navigation.navigate).toHaveBeenLastCalledWith('Games', { game: expect.any(String) });
  });

  it('has no way to the games in a child’s garden', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first())) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await screen.findByTestId('garden-purse');
    expect(screen.queryByTestId('garden-games')).toBeNull();
  });

  it('shows the next animal to come, and leaves the next land to its own card', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { gewher: 100, woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-hevalo'));
    const goals = await screen.findByTestId('garden-goals');
    const next = within(goals).getByTestId('garden-goal-visitor');
    expect(next.textContent).toBe('Next visitor: Perperok');
    expect(next.getAttribute('aria-label')).toBe('Next visitor: Perperok (Butterflies). Likes: Any flower');
    expect(screen.queryAllByRole('progressbar', { name: /buckets/i }).length).toBeLessThan(2);
  });
});

describe('the animals', () => {
  /** A first garden with these beside its oak, grown unless told otherwise. */
  const withThese = (...its: Array<[GardenKey, number, number, number?]>): GardenState => ({
    ...first(),
    things: [...first().things, ...its.map(([kind, u, v, growth = GARDEN_KINDS[kind].drops * 2], i) => ({ id: `x${i}`, kind, u, v, growth, harvests: 0, held: 0, level: 1, worn: null }))],
  });
  /** Opens the sheet of the one still to come, from where it stands on the hill. */
  const openAwaited = async (): Promise<HTMLElement> => {
    fireEvent.click(await screen.findByTestId('garden-awaited'));
    return screen.findByTestId('garden-animal');
  };

  it('greets the animal that has just come once, heard but never felt, and has it say its name when touched', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { woke: true, visitors: ['butterflies'] })) });
    await sensed(async (heard, felt) => {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      expect(await screen.findByText('Butterflies came to visit!')).toBeTruthy();
      expect(heard).toContain('garden-visitor');
      expect(felt).toEqual([]);
    });
    await sensed(async (heard, felt) => {
      fireEvent.click(screen.getByTestId('garden-visitor-butterflies'));
      expect(screen.getByTestId('garden-note').textContent).toBe('Perperok\nButterflies');
      expect(heard).toContain('tree-touch');
      expect(felt).toContain('select');
    });
    cleanup();
    // Greeted once, it is simply there from then on.
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-visitor-butterflies')).toBeTruthy();
    expect(screen.queryByText('Butterflies came to visit!')).toBeNull();
  });

  it('greets a second one that came since the next time the garden is looked at, without closing the app', async () => {
    let visitors: MyGarden['visitors'] = ['butterflies'];
    testAuth.client = fakeClient({ 'GET /me/garden': () => ok(answer(first(), { woke: true, visitors })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByText('Butterflies came to visit!')).toBeTruthy();
    visitors = ['butterflies', 'tortoise'];
    act(() => refocus());
    expect(await screen.findByText(/A tortoise came to visit!$/)).toBeTruthy();
  });

  it('shows no more than three at once', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { woke: true, visitors: ['butterflies', 'hedgehog', 'hoopoe', 'tortoise', 'cat'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await screen.findByTestId('garden-visitor-cat');
    expect(screen.getAllByTestId(/^garden-visitor-/)).toHaveLength(3);
  });

  it('shows the one still to come under what it would come for, and what it likes when either is touched', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(withThese(['tulips', 2, 2]), { woke: true, visitors: ['butterflies'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-awaited')).getAttribute('aria-label')).toBe('Next visitor: Kûsî (Tortoise)');
    const wish = screen.getByTestId('garden-wish');
    expect(within(wish).getByTestId('garden-bubble-cabbage')).toBeTruthy();
    expect(within(wish).queryByTestId('garden-wish-lesson')).toBeNull();
    fireEvent.click(wish);
    expect(await screen.findByTestId('garden-animal')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    const card = await openAwaited();
    expect(within(card).getByTestId('garden-like-cabbage').getAttribute('aria-checked')).toBe('false');
    // The way to it: the cabbage looks for its square at once, and is paid for only as it is set down.
    fireEvent.click(within(card).getByRole('button', { name: `Buy Kelem for ${GARDEN_KINDS.cabbage.price} gems` }));
    expect(await screen.findByTestId('garden-placing')).toBeTruthy();
  });

  it('leads to the shop when the gems are short, to the shed when it waits there, and to its water when it grows', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { woke: true, gewher: 0, visitors: ['butterflies'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(within(await openAwaited()).getByTestId('garden-ask-go'));
    expect(await screen.findByTestId('garden-seed-food')).toBeTruthy();
    cleanup();
    const stored = withThese(['cabbage', 2, 2]);
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer({ ...stored, things: stored.things.map((x) => (x.kind === 'cabbage' ? { ...x, u: null, v: null } : x)) }, { woke: true, visitors: ['butterflies'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(within(await openAwaited()).getByTestId('garden-ask-go').textContent).toBe('The shed');
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(withThese(['cabbage', 2, 2, 0]), { woke: true, visitors: ['butterflies'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const card = await openAwaited();
    expect(within(card).getByTestId('garden-like-cabbage').textContent).toContain('It grows with water.');
    expect(within(card).getByTestId('garden-ask-go').textContent).toBe('Water this: Kelem');
  });

  it('says a lesson brings it once all it likes is there', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(withThese(['cabbage', 2, 2]), { woke: true, visitors: ['butterflies'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-wish-lesson')).toBeTruthy();
    const card = await openAwaited();
    expect(within(card).getByTestId('garden-like-cabbage').getAttribute('aria-checked')).toBe('true');
    expect(within(card).getByTestId('garden-animal-next').textContent).toBe('Comes with your next lesson.');
    fireEvent.click(within(card).getByRole('button', { name: 'Start a lesson' }));
    expect(navigation.navigate).toHaveBeenCalledWith('NextLesson');
  });

  it('has an animal ask for itself: its bubble, its card, and it moves when it is handed something', async () => {
    const waiting = [{ n: 6, wants: ['poppies' as const], given: [], who: 'hare' as const }];
    const came: MyGarden['visitors'] = ['butterflies', 'hedgehog', 'hoopoe', 'tortoise', 'hare'];
    const garden = withThese(['poppies', 2, 2]);
    testAuth.client = fakeClient({
      'GET /me/garden': ok(answer(garden, { woke: true, visitors: came, asking: asks({ waiting, stones: 5 }) })),
      'POST /me/garden/give': ok(answer(garden, { woke: true, visitors: came, asking: asks({ stones: 6 }) }, { gewher: 10, gave: { ask: 6, want: 'poppies', done: true, build: 'oven', stands: false } })),
    });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-bubble')).getAttribute('aria-label')).toBe('Hare would like: Poppies');
    fireEvent.click(screen.getByTestId('garden-visitor-hare'));
    const card = await screen.findByTestId('garden-ask-card');
    expect(within(card).getByTestId('garden-keeper-hare')).toBeTruthy();
    fireEvent.click(within(card).getByTestId('garden-ask-go'));
    expect(await screen.findByText(/Mala te ava!/)).toBeTruthy();
    // It stays on the hill once it has been answered.
    expect(screen.getByTestId('garden-visitor-hare')).toBeTruthy();
  });

  it('keeps an album of the animals, those still to come as shapes with what they like', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { woke: true, visitors: ['butterflies'] })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await takeWay('garden-open-album');
    const album = await screen.findByTestId('garden-album');
    expect(within(album).getByTestId('garden-album-butterflies').getAttribute('aria-label')).toBe('Perperok (Butterflies)');
    expect(within(album).getByTestId('garden-album-hedgehog').getAttribute('aria-label')).toMatch(/^Not met yet\. Likes: /);
    // Keepsakes are earned, never bought: each says what brings it until it stands in the garden.
    fireEvent.click(within(album).getByRole('tab', { name: 'Keepsakes' }));
    expect(within(album).queryByTestId('garden-album-butterflies')).toBeNull();
    const keepsakes = within(album).getAllByTestId(/^garden-keepsake-/);
    expect(keepsakes.map((k) => k.getAttribute('data-testid')!.replace('garden-keepsake-', ''))).toEqual(expect.arrayContaining(['flag', 'sunStone', 'awardCup', 'kilim', 'appleCup', 'fireBowl', ...CIRCLE_WORKS]));
    expect(within(album).getByTestId('garden-keepsake-fireBowl').textContent).toContain('Earned by finishing a lesson during Newroz.');
  });
});

describe('the postcards', () => {
  const kept = [{ card: 'olives' as const, on: '2026-11-02' }];
  const heading = (name: string): Promise<HTMLElement> => screen.findByRole('heading', { name });
  /** The garden with a card waiting, and as it stands once that card has been opened. */
  const waits = (over: Money = {}) => ({
    'GET /me/garden': ok(answer(first(), { woke: true, cards: { kept, waiting: 'cranes' }, ...over })),
    'POST /me/garden/card': ok(answer(first(), { woke: true, cards: { kept: [...kept, { card: 'cranes', on: '2026-11-20' }], waiting: null }, ...over })),
  });

  it('are brought by a pigeon that waits on the hill, is the next step, and leaves once the card is put away', async () => {
    const client = fakeClient(waits());
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect((await screen.findByTestId('garden-step-card')).textContent).toBe('The pigeon brought you a postcard!');
    expect(screen.getByTestId('garden-mail')).toBeTruthy();
    expect(screen.getByTestId('garden-open-mail').getAttribute('aria-label')).toBe('See the card');
    await sensed(async (heard, felt) => {
      fireEvent.click(screen.getByTestId('garden-go'));
      expect(await screen.findByTestId('garden-postcard-cranes')).toBeTruthy();
      expect(heard).toContain('garden-visitor');
      expect(felt.filter((x) => x === 'select')).toHaveLength(1);
    });
    expect(await heading('Quling')).toBeTruthy();
    expect(screen.getByTestId('garden-postcard-cranes').textContent).toContain('In spring and autumn they fly over in long lines, calling.');
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/me/garden/card').map((c) => c.body)).toEqual([{ card: 'cranes' }]));
    // It waits while its card is looked at.
    expect(screen.getByTestId('garden-mail')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    await waitFor(() => expect(screen.queryByTestId('garden-mail')).toBeNull());
    expect(screen.queryByTestId('garden-step-card')).toBeNull();
  });

  it('are kept by month in the album, where each opens large and Back returns to the page', async () => {
    testAuth.client = fakeClient(waits());
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-go'));
    fireEvent.click(within(await screen.findByTestId('garden-postcard-cranes')).getByRole('button', { name: 'Album' }));
    const album = await screen.findByTestId('garden-album');
    expect(within(album).getByRole('tab', { name: 'Postcards' }).getAttribute('aria-selected')).toBe('true');
    expect(within(album).getAllByRole('heading')).toHaveLength(12);
    expect(within(album).getByTestId('garden-card-cranes').getAttribute('aria-label')).toBe('Quling (Cranes)');
    expect(within(album).getByTestId('garden-card-newroz').getAttribute('aria-label')).toBe('March. Still to come');
    fireEvent.click(within(album).getByTestId('garden-card-olives'));
    expect(await heading('Zeytûn')).toBeTruthy();
    expect(within(album).getByTestId('garden-postcard-olives').textContent).toContain('Efrîn is known for its olive trees.');
    // The sheet's own, over the page's.
    fireEvent.click(screen.getAllByRole('button', { name: 'Back' }).at(-1)!);
    expect(await heading('Album')).toBeTruthy();
    expect(within(album).getByTestId('garden-card-olives')).toBeTruthy();
  });

  it('stay with the pigeon when the server could not be told, and are in the album when another phone opened them', async () => {
    const lost = { ...waits(), 'POST /me/garden/card': fail({ kind: 'network', message: '' }) };
    testAuth.client = fakeClient(lost);
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-go'));
    await screen.findByTestId('garden-postcard-cranes');
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    await waitFor(() => expect(screen.queryByTestId('garden-postcard-cranes')).toBeNull());
    expect(screen.getByTestId('garden-mail')).toBeTruthy();
    expect(screen.queryByTestId('garden-failed')).toBeNull();
    cleanup();

    let opened = false;
    const there = waits();
    testAuth.client = fakeClient({
      'GET /me/garden': () => there[opened ? 'POST /me/garden/card' : 'GET /me/garden']!,
      'POST /me/garden/card': () => {
        opened = true;
        return fail({ kind: 'client', status: 409, code: 'GARDEN_NO_CARD', message: '' });
      },
    });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-go'));
    await screen.findByTestId('garden-postcard-cranes');
    fireEvent.click(screen.getAllByRole('button', { name: 'Close' })[0]!);
    await waitFor(() => expect(screen.queryByTestId('garden-mail')).toBeNull());
  });

  it('let a first gift be chosen before them', async () => {
    testAuth.client = fakeClient(waits({ gift: true }));
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    expect(await screen.findByTestId('garden-step-gift')).toBeTruthy();
    expect(screen.getByTestId('garden-mail')).toBeTruthy();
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
        ...filler.map(([u, v]) => ({ id: `f${u}${v}`, kind: 'flag' as const, u, v, growth: 0, harvests: 0, held: 0, level: 1, worn: null })),
        { id: 'k1', kind: 'flag', u: null, v: null, growth: 0, harvests: 0, held: 0, level: 1, worn: null },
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
    expect(await screen.findByTestId('garden-seed-shop')).toBeTruthy();
  });

  it('has Hevalo say the next step under the apple tree, beside the goals, and leads from there to a lesson', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { woke: true })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-orchard'));
    const orchard = await screen.findByTestId('garden-orchard');
    expect(within(orchard).getByTestId('garden-hevalo-says').textContent).toBe('Time to water.');
    expect(within(orchard).getByTestId('garden-goals')).toBeTruthy();
    cleanup();

    // A full well is what Hevalo points to; with nothing else to do, a garden asleep says what wakes it.
    const dry = { ...first(), water: 0 };
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(dry, { gewher: 0, woke: false })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-orchard'));
    const full = await screen.findByTestId('garden-orchard');
    expect(within(full).getByTestId('garden-hevalo-says').textContent).toBe('The well is full.');
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(fetched(dry, 60), { gewher: 0, woke: false })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-orchard'));
    const asleep = await screen.findByTestId('garden-orchard');
    expect(within(asleep).getByTestId('garden-hevalo-says').textContent).toBe('A lesson wakes your garden.');
    fireEvent.click(within(asleep).getByTestId('garden-ask-go'));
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
    const decor = await within(await screen.findByTestId('garden-seed-shop')).findByTestId('garden-seed-things');
    expect(within(decor).getByTestId('garden-shop-anvil')).toBeTruthy();
    expect(within(decor).getByTestId('garden-shop-dahol')).toBeTruthy();
    expect(screen.queryByTestId('garden-newroz')).toBeNull();
  });

  it('stands the gathered wood still, and says the bowl is kept once it is', async () => {
    const state = first();
    const withBowl = { ...state, things: [...state.things, { id: 'bowl', kind: 'fireBowl' as const, u: 4, v: 4, growth: 0, harvests: 0, held: 0, level: 1, worn: null }] };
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
    const decor = await shelf(shop, 'things');
    expect(within(decor).queryByTestId('garden-shop-anvil')).toBeNull();
    expect(within(decor).queryByTestId('garden-shop-dahol')).toBeNull();
  });
});

describe('paying in Zêr', () => {
  it('lets an adult buy a decoration for Zêr instead of gems', async () => {
    const start = first();
    const price = zerPriceOf('tulips')!;
    expect(price).toBe(zerForGems(GARDEN_KINDS.tulips.price));
    const bought: GardenState = { ...start, things: [...start.things, { id: 'tul', kind: 'tulips', u: 3, v: 2, growth: 0, harvests: 0, held: 0, level: 1, worn: null }] };
    const client = fakeClient({
      'GET /me/garden': ok(answer(start, { gewher: 0, zer: 50, zerBuys: true })),
      'POST /me/garden/buy': ok(answer(bought, { gewher: 0, zer: 50 - price, zerBuys: true }, { placed: 'tul' })),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
    const shop = await screen.findByTestId('garden-seed-shop');
    const flowers = await shelf(shop, 'flowers');
    // The shop shows one price; both ways to pay stand by the square, the gems chosen until the learner says otherwise.
    fireEvent.click(within(flowers).getByTestId('garden-buy-tulips'));
    const tray = await screen.findByTestId('garden-placing');
    expect(within(tray).getAllByRole('radio').map((r) => [r.getAttribute('aria-label'), r.getAttribute('aria-checked')])).toEqual([
      [`Gems: ${GARDEN_KINDS.tulips.price}`, 'true'],
      [`Zêr: ${price}`, 'false'],
    ]);
    // Without the gems nothing is paid, whether the button or a square is tapped.
    const missing = `You need ${GARDEN_KINDS.tulips.price} more gems. Learning earns them.`;
    expect(within(tray).getByTestId('garden-placing-says').textContent).toBe(missing);
    fireEvent.click(within(tray).getByTestId('garden-set-down'));
    expect(client.calls.some((c) => c.path === '/me/garden/buy')).toBe(false);
    fireEvent.click(within(tray).getByTestId('garden-pay-zer'));
    expect(screen.getByTestId('garden-placing-price').textContent).toBe(String(price));
    fireEvent.click(screen.getByTestId('garden-set-down'));
    expect(await screen.findByText('Lale is in your garden.')).toBeTruthy();
    const [u, v] = landingSquare(start, 'tulips')!;
    expect(client.calls.find((c) => c.path === '/me/garden/buy')?.body).toEqual({ kind: 'tulips', requestId: expect.any(String), pay: 'zer', u, v });
  });

  it('shows no Zêr price to somebody who may not spend Zêr, nor for what gathers gems', async () => {
    const prices = async (zerBuys: boolean, stall: 'flowers' | 'food', kind: string): Promise<number> => {
      testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(first(), { gewher: 500, zer: 50, zerBuys })) });
      renderWithProviders(<GardenScreen seeds onExit={() => undefined} />);
      fireEvent.click(within(await shelf(await screen.findByTestId('garden-seed-shop'), stall)).getByTestId(`garden-buy-${kind}`));
      const tray = await screen.findByTestId('garden-placing');
      expect(within(tray).getByTestId('garden-placing-price')).toBeTruthy();
      const ways = within(tray).queryAllByRole('radio').length;
      cleanup();
      return ways;
    };
    expect(await prices(false, 'flowers', 'tulips')).toBe(0);
    expect(await prices(true, 'flowers', 'tulips')).toBe(2);
    expect(await prices(true, 'food', 'pumpkin')).toBe(0);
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
      fireEvent.click(within(shop).getByTestId('garden-buy-tulips'));
      fireEvent.click(await screen.findByTestId('garden-pay-zer'));
      fireEvent.click(screen.getByTestId('garden-set-down'));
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
    planted.things.push({ id: 'g1', kind: 'poppies', u: 1, v: 1, growth: 0, harvests: 0, held: 0, level: 1, worn: null });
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
    // The next bucket goes to the flower the line speaks of, not to the first thirsty plant.
    await waitFor(() => expect(screen.getByTestId('garden-go').getAttribute('aria-label')).toContain('Gulala sor'));
  });

  it('says in the flower’s own row when it could not be planted', async () => {
    testAuth.client = fakeClient({
      'GET /me/garden': ok(answer(first(), { gift: true })),
      'POST /me/garden/gift': fail({ kind: 'network', message: 'offline' }),
    });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    await screen.findByTestId('garden-step-gift');
    fireEvent.click(screen.getByTestId('garden-go'));
    const card = await screen.findByTestId('garden-gift');
    fireEvent.click(within(card).getByTestId('garden-gift-narcissus'));
    expect((await within(screen.getByTestId('garden-gift-narcissus')).findByTestId('garden-gift-failed')).textContent).toBe('Can’t reach Hevalo right now. Check your connection and try again.');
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
    // No Zêr by the title yet.
    expect(within(screen.getByTestId('garden-shop-purse')).queryByLabelText(/Zêr/)).toBeNull();
    const flowers = await shelf(shop, 'flowers');
    expect(within(flowers).getByTestId('garden-buy-daisies')).toBeTruthy();
    // What waits for the week to end is shown but not sold.
    expect(within(flowers).queryByTestId('garden-price-roses')).toBeNull();
    expect(within(flowers).getAllByTestId(/^garden-soon-/)).toHaveLength(2);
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
    expect(within(shop).queryAllByTestId(/^garden-soon-/)).toHaveLength(0);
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

describe('what Hevalo asks for', () => {
  const one = (want: GardenWant, n = 1): GardenAsk => ({ n, wants: [want], given: [] });
  /** A garden with nothing left to do but what he asks for, and tulips standing open in it; too plain yet for an animal to come and be greeted. */
  const open = (): GardenState => ({
    ...fetched({ ...first(), water: 0 }, 60),
    things: [...first().things.filter((x) => x.kind === 'well'), { id: 'lale', kind: 'tulips', u: 2, v: 2, growth: GARDEN_KINDS.tulips.drops * 2, harvests: 0, held: 0, level: 1, worn: null }],
  });
  const calm = { gewher: 0 } as const;

  it('shows what he would like over his head and says it, and hands it over with the one green button', async () => {
    const client = fakeClient({
      'GET /me/garden': ok(answer(open(), { ...calm, asking: asks({ waiting: [one('tulips', 4)], stones: 3 }) })),
      'POST /me/garden/give': ok(
        answer(open(), { ...calm, gewher: 10, asking: asks({ stones: 4 }) }, { gewher: 10, gave: { ask: 4, want: 'tulips', done: true, build: 'oven', stands: false } }),
      ),
    });
    testAuth.client = client;
    await sensed(async (heard, felt) => {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      expect((await screen.findByTestId('garden-step-give')).textContent).toBe('Lale heye?\nHevalo would like: Tulips');
      expect(screen.getByTestId('garden-bubble').getAttribute('aria-label')).toBe('Hevalo would like: Tulips');
      expect(screen.getByTestId('garden-bubble-tulips')).toBeTruthy();
      const go = screen.getByTestId('garden-go');
      expect(go.getAttribute('aria-label')).toBe('Here you are!');
      fireEvent.click(go);
      expect((await screen.findByTestId('garden-note')).textContent).toBe('Mala te ava!\nThank you so much!');
      expect(client.calls.find((c) => c.method === 'POST')).toMatchObject({ path: '/me/garden/give', body: { ask: 4, want: 'tulips' } });
      await waitFor(() => expect(screen.queryByTestId('garden-bubble')).toBeNull());
      expect(within(screen.getByTestId('garden-purse')).getByLabelText('Gems: 10')).toBeTruthy();
      expect(heard).toEqual(['garden-lift', 'reward', 'garden-lay']);
      // Felt once as he takes it and once as the stone is set down.
      expect(felt.filter((f) => f === 'correct')).toHaveLength(1);
    });
  });

  it('takes a tap on the plant he asks for as handing it over, and says when what is built stands', async () => {
    const client = fakeClient({
      'GET /me/garden': ok(answer(open(), { ...calm, asking: asks({ waiting: [one('tulips', 8)], stones: 7 }) })),
      'POST /me/garden/give': ok(answer(open(), { ...calm, asking: asks({ stones: 8 }) }, { gewher: 10, gave: { ask: 8, want: 'tulips', done: true, build: 'oven', stands: true } })),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-thing-lale'));
    await waitFor(() => expect(screen.getByTestId('garden-note').textContent).toBe('Tenûr (Clay oven) is finished!'));
    expect(client.calls.filter((c) => c.path === '/me/garden/give')).toHaveLength(1);
  });

  it('ticks one thing of a feast and asks for the next', async () => {
    const feast: GardenAsk = { n: 28, wants: ['tulips', 'bread', 'kulice'], given: [] };
    testAuth.client = fakeClient({
      'GET /me/garden': ok(answer(open(), { ...calm, asking: asks({ waiting: [feast], stones: 24, goods: { bread: 1 } }) })),
      'POST /me/garden/give': ok(
        answer(open(), { ...calm, asking: asks({ waiting: [{ ...feast, given: ['tulips'] }], stones: 24, goods: { bread: 1 } }) }, { gave: { ask: 28, want: 'tulips', done: false, build: null, stands: false } }),
      ),
    });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-go'));
    expect((await screen.findByTestId('garden-note')).textContent).toBe('Spas! Nan jî heye?\nHevalo would like: Bread');
    expect(screen.getByTestId('garden-bubble-given-tulips')).toBeTruthy();
    expect(screen.queryByTestId('garden-bubble-given-bread')).toBeNull();
    expect(screen.getByTestId('garden-over-build-bread')).toBeTruthy();
  });

  it('lights the oven for bread he asks for, seen at once, and hands the bread over with a tap on it', async () => {
    const waiting = [one('bread', 9)];
    const client = fakeClient({
      'GET /me/garden': ok(answer(open(), { ...calm, asking: asks({ waiting, stones: 8 }) })),
      'POST /me/garden/make': ok(answer(open(), { ...calm, asking: asks({ waiting, stones: 8, making: { oven: 'bread' } }) })),
    });
    testAuth.client = client;
    await sensed(async (heard) => {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      const go = await screen.findByTestId('garden-go');
      expect(go.getAttribute('aria-label')).toBe('Light the oven');
      fireEvent.click(go);
      expect(screen.getByTestId('garden-over-build-fire')).toBeTruthy();
      expect((await screen.findByTestId('garden-note')).textContent).toBe('Nan (Bread)\nReady after your next lesson.');
      expect(client.calls.find((c) => c.method === 'POST')).toMatchObject({ path: '/me/garden/make', body: { place: 'oven' } });
      expect(heard).toEqual(['garden-oven']);
    });
    cleanup();

    const baked = fakeClient({
      'GET /me/garden': ok(answer(open(), { ...calm, asking: asks({ waiting, stones: 8, goods: { bread: 1 } }) })),
      'POST /me/garden/give': ok(answer(open(), { ...calm, asking: asks({ stones: 9 }) }, { gewher: 10, gave: { ask: 9, want: 'bread', done: true, build: 'mill', stands: false } })),
    });
    testAuth.client = baked;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-oven'));
    await waitFor(() => expect(screen.queryByTestId('garden-over-build-bread')).toBeNull());
    expect(baked.calls.find((c) => c.method === 'POST')).toMatchObject({ path: '/me/garden/give', body: { ask: 9, want: 'bread' } });
    expect(await screen.findByTestId('garden-place-mill')).toBeTruthy();
  });

  it('opens what the oven is while its stones are still being laid', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': ok(answer(open(), { ...calm, asking: asks({ stones: 3 }) })) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-open-oven'));
    const card = await screen.findByTestId('garden-build-oven');
    expect(within(card).getByRole('progressbar', { name: '3 of 8 stones' })).toBeTruthy();
    expect(within(card).getByText('Help Hevalo and a stone is laid.')).toBeTruthy();
  });

  it('shows the ask on his card with what it brings, and asks for something else in its place', async () => {
    const waiting = [one('bread', 9)];
    const client = fakeClient({
      'GET /me/garden': ok(answer(open(), { ...calm, asking: asks({ waiting, stones: 8, making: { oven: 'bread' } }) })),
      'POST /me/garden/ask/swap': ok(answer(open(), { ...calm, asking: asks({ waiting: [one('tulips', 9)], stones: 8, making: { oven: 'bread' } }) })),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    // The bread is in the oven, so the garden has nothing to do and he waits.
    expect(await screen.findByTestId('garden-step-learn')).toBeTruthy();
    fireEvent.click(screen.getByTestId('garden-bubble'));
    const card = await screen.findByTestId('garden-ask-card');
    expect(within(card).getByTestId('garden-hevalo-says').textContent).toBe('Roj baş! Nan heye?');
    expect(within(card).getByTestId('garden-want-bread').getAttribute('aria-label')).toBe('Nan. Bread. Ready after your next lesson.');
    expect(within(card).getByTestId('garden-ask-pays').getAttribute('aria-label')).toBe('10 gems and a stone');
    expect(within(card).getByTestId('garden-ask-go').textContent).toBe('Start a lesson');
    fireEvent.click(within(card).getByTestId('garden-ask-swap'));
    expect(await within(card).findByTestId('garden-want-tulips')).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')).toMatchObject({ path: '/me/garden/ask/swap', body: { ask: 9 } });
    expect(within(card).getByTestId('garden-ask-go').textContent).toBe('Here you are!');
  });

  it('hands it over from his card once the card has gone', async () => {
    const client = fakeClient({
      'GET /me/garden': ok(answer(open(), { ...calm, asking: asks({ waiting: [one('tulips', 4)], stones: 3 }) })),
      'POST /me/garden/give': ok(answer(open(), { ...calm, asking: asks({ stones: 4 }) }, { gewher: 10, gave: { ask: 4, want: 'tulips', done: true, build: 'oven', stands: false } })),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-hevalo'));
    fireEvent.click(await screen.findByTestId('garden-ask-go'));
    expect((await screen.findByTestId('garden-note')).textContent).toBe('Mala te ava!\nThank you so much!');
    expect(screen.queryByTestId('garden-ask-card')).toBeNull();
    expect(client.calls.filter((c) => c.path === '/me/garden/give')).toHaveLength(1);
  });

  it('puts everything back when handing over fails, and says so', async () => {
    testAuth.client = fakeClient({
      'GET /me/garden': ok(answer(open(), { ...calm, asking: asks({ waiting: [one('bread', 9)], stones: 8, goods: { bread: 1 } }) })),
      'POST /me/garden/give': fail({ kind: 'server', status: 500 }),
    });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-go'));
    expect(await screen.findByTestId('garden-failed')).toBeTruthy();
    expect(screen.getByTestId('garden-over-build-bread')).toBeTruthy();
    expect(screen.getByTestId('garden-bubble-bread')).toBeTruthy();
    expect(screen.queryByTestId('garden-bubble-given-bread')).toBeNull();
  });

  it('shows somebody else’s oven and mill as far as their stones reach, with nothing asked and nothing to tap', () => {
    const { rerender } = renderWithProviders(<ProfileGarden garden={{ ...gardenGlimpse(open()), stones: 12 }} own={false} name="Zelal" />);
    expect(screen.getByTestId('garden-place-oven')).toBeTruthy();
    expect(screen.getByTestId('garden-place-mill')).toBeTruthy();
    expect(screen.queryByTestId('garden-bubble')).toBeNull();
    expect(screen.queryByTestId('garden-open-oven')).toBeNull();
    rerender(<ProfileGarden garden={gardenGlimpse(open())} own={false} name="Zelal" />);
    expect(screen.queryByTestId('garden-place-oven')).toBeNull();
  });
});

describe('the village’s cart', () => {
  const cart = (over: Partial<GardenCart> = {}): GardenCart => ({ n: 1, at: 'here', wants: ['tulips', 'bread'], loaded: [], ...over });
  /** A garden with nothing left to do but the cart, tulips standing open in it. */
  const open = (more: GardenThing[] = []): GardenState => ({
    ...fetched({ ...first(), water: 0 }, 60),
    things: [...first().things.filter((x) => x.kind === 'well'), { id: 'lale', kind: 'tulips', u: 2, v: 2, growth: GARDEN_KINDS.tulips.drops * 2, harvests: 0, held: 0, level: 1, worn: null }, ...more],
  });
  const withCart = (its: GardenCart, over: Partial<GardenAsking> = {}, state = open(), res: Partial<GardenAnswer> = {}) => ok(answer(state, { gewher: res.gewher ?? 0, asking: asks({ stones: 8, cart: its, ...over }) }, res));

  it('stands on the meadow with what the village would like shown pale in it, and is loaded with one press, driving off once it is full', async () => {
    const client = fakeClient({
      'GET /me/garden': withCart(cart(), { goods: { bread: 1 } }),
      'POST /me/garden/cart/load': withCart(cart({ at: 'away', loaded: ['tulips', 'bread'] })),
    });
    testAuth.client = client;
    await sensed(async (heard, felt) => {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      expect((await screen.findByTestId('garden-step-load')).textContent).toBe('The village cart is waiting.');
      expect(screen.getByTestId('garden-over-good-tulips-wished')).toBeTruthy();
      expect(screen.getByTestId('garden-over-good-bread-wished')).toBeTruthy();
      const go = screen.getByTestId('garden-go');
      expect(go.getAttribute('aria-label')).toBe('Load the cart');
      fireEvent.click(go);
      fireEvent.click(go);
      expect((await screen.findByTestId('garden-note')).textContent).toBe('Off to the village! It is back after your next lesson.');
      expect(client.calls.filter((c) => c.method === 'POST')).toEqual([expect.objectContaining({ path: '/me/garden/cart/load', body: { cart: 1 } })]);
      await waitFor(() => expect(screen.queryByTestId('garden-place-cart')).toBeNull());
      expect(screen.queryByTestId('garden-open-cart')).toBeNull();
      // Each thing lands a note higher than the one before it.
      expect(heard[0]).toBe('garden-lift');
      expect(heard.at(-1)).toBe('garden-pick-1');
      expect(felt).toContain('tap');
    });
  });

  it('waits with what is loaded for the rest, and has the oven lit for it', async () => {
    const client = fakeClient({
      'GET /me/garden': withCart(cart()),
      'POST /me/garden/cart/load': withCart(cart({ loaded: ['tulips'] })),
      'POST /me/garden/make': withCart(cart({ loaded: ['tulips'] }), { making: { oven: 'bread' } }),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-go'));
    expect((await screen.findByTestId('garden-note')).textContent).toBe('Loaded! It waits here for the rest.');
    expect(screen.getByTestId('garden-over-good-tulips')).toBeTruthy();
    expect(screen.getByTestId('garden-over-good-bread-wished')).toBeTruthy();
    const go = screen.getByTestId('garden-go');
    expect(go.getAttribute('aria-label')).toBe('Light the oven');
    fireEvent.click(go);
    await waitFor(() => expect(client.calls.at(-1)).toMatchObject({ path: '/me/garden/make', body: { place: 'oven' } }));
  });

  it('opens on a tap with what the village would like, what the cart brings back, and what can be done now', async () => {
    testAuth.client = fakeClient({ 'GET /me/garden': withCart(cart({ n: 3, loaded: ['tulips'] }), { making: { oven: 'bread' } }) });
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    const place = await screen.findByTestId('garden-open-cart');
    expect(place.getAttribute('aria-label')).toBe('Erebeya gund (The village cart)');
    fireEvent.click(place);
    const card = await screen.findByTestId('garden-cart-card');
    expect(within(card).getByTestId('garden-cart-want-tulips').getAttribute('aria-checked')).toBe('true');
    expect(within(card).getByTestId('garden-cart-want-bread').getAttribute('aria-label')).toBe('Nan. Bread. Ready after your next lesson.');
    expect(within(card).getByTestId('garden-cart-gems').getAttribute('aria-label')).toBe('Gems: 15');
    expect(within(card).getByTestId('garden-cart-goal-mesk').textContent).toBe('Meşk2 of 5 carts');
    fireEvent.click(within(card).getByTestId('garden-ask-go'));
    await waitFor(() => expect(navigation.navigate).toHaveBeenLastCalledWith('NextLesson'));
  });

  it('opens what a cart that is back has brought, and says its gems and its keepsake once', async () => {
    const mesk: GardenThing = { id: 'mesk', kind: 'mesk', u: 3, v: 3, growth: 0, harvests: 0, held: 0, level: 1, worn: null };
    const client = fakeClient({
      'GET /me/garden': withCart(cart({ n: 5, at: 'back', loaded: ['tulips', 'bread'] })),
      'POST /me/garden/cart/unpack': withCart(cart({ n: 6 }), {}, open([mesk]), { gewher: 15, arrived: ['mesk'] }),
    });
    testAuth.client = client;
    await sensed(async (heard, felt) => {
      renderWithProviders(<GardenScreen onExit={() => undefined} />);
      expect((await screen.findByTestId('garden-step-unpack')).textContent).toBe('The cart is back with a present!');
      expect(screen.getByTestId('garden-over-cart-bundle')).toBeTruthy();
      const place = screen.getByTestId('garden-open-cart');
      expect(place.getAttribute('aria-label')).toBe('Erebeya gund (The village cart). Open the present');
      fireEvent.click(place);
      expect((await screen.findByTestId('garden-note')).textContent).toBe('+15 gems. A keepsake came to your garden: Meşk.');
      expect(client.calls.filter((c) => c.method === 'POST')).toEqual([expect.objectContaining({ path: '/me/garden/cart/unpack', body: { cart: 5 } })]);
      await waitFor(() => expect(within(screen.getByTestId('garden-purse')).getByLabelText('Gems: 15')).toBeTruthy());
      expect(screen.getByTestId('garden-over-good-tulips-wished')).toBeTruthy();
      expect(heard).toEqual(['reward']);
      expect(felt.filter((x) => x === 'correct' || x === 'celebrate')).toEqual(['correct', 'celebrate']);
    });
  });

  it('reads the garden again when the cart was loaded on another phone', async () => {
    let reads = 0;
    const client = fakeClient({
      'GET /me/garden': () => (reads++ === 0 ? withCart(cart()) : withCart(cart({ at: 'away' }))),
      'POST /me/garden/cart/load': fail({ code: 'GARDEN_CART_NOT_HERE', status: 404 }),
    });
    testAuth.client = client;
    renderWithProviders(<GardenScreen onExit={() => undefined} />);
    fireEvent.click(await screen.findByTestId('garden-go'));
    await waitFor(() => expect(screen.queryByTestId('garden-open-cart')).toBeNull());
    expect(screen.queryByTestId('garden-failed')).toBeNull();
  });
});
