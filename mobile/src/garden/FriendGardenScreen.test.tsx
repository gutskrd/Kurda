// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('../play/testing/native'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('@react-native-community/netinfo', () => import('../reports/testing/netinfo'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { GARDEN_FIRST_PATCH, VISIT_HELPS_GIVEN, VISIT_WATER_GEWHER, gardenGlimpse, newGarden, type FriendGardenAnswer, type GardenVisitNote } from '@kurda/shared';
import { navigation } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { keep } from '../api/kept';
import { FriendGardenScreen } from './FriendGardenScreen';
import { GardenCameBy } from './GardenCameBy';
import { ProfileGarden, VisitGarden } from './ProfileGarden';

/*
 * A friend’s garden on the phone against a stand-in server: the garden under its owner’s name, watering what is thirsty
 * for gems, leaving a kind word, the server’s refusals in the garden’s own words and a garden that may not be visited;
 * then the friends who came by one’s own garden, and the way in from a friend’s profile.
 */

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => navigation.navigate.mockReset());
afterEach(cleanup);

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

const open = (): void => {
  renderWithProviders(<FriendGardenScreen userId="f1" onExit={() => {}} />);
};

describe('a friend’s garden on the phone', () => {
  it('shows the garden under its owner’s name and waters what is thirsty for gems', async () => {
    const client = fakeClient({
      'GET /gardens/f1': ok(visit()),
      'POST /gardens/f1/water': ok(visit({ thirsty: [], watered: true, helpsLeft: VISIT_HELPS_GIVEN - 1, gewher: VISIT_WATER_GEWHER })),
    });
    testAuth.client = client;
    open();
    expect(await screen.findByText(`Tap a plant with a drop to water it. Gems for helping: ${VISIT_WATER_GEWHER}.`)).toBeTruthy();
    expect(screen.getAllByText('Baxçeyê Berîvan').length).toBeGreaterThan(0);
    // Only what is thirsty carries the drop, and nothing here can be moved or bought.
    expect(screen.getAllByTestId('garden-ready-sign')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Seeds|Water everything/ })).toBeNull();

    // A tap on the plant waters it, and so does the green button, for whoever does not find the drop.
    expect(screen.getByTestId('friend-garden-water').getAttribute('aria-label')).toBe('Water Bacansor (Tomatoes)');
    fireEvent.click(screen.getByTestId('friend-garden-water'));
    expect(await screen.findByText(`Thank you for helping! Gems: +${VISIT_WATER_GEWHER}.`)).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/gardens/f1/water', body: patch });
    // Watered today: the drop is gone and the plants are no longer buttons.
    expect(screen.queryAllByTestId('garden-ready-sign')).toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Berû \(Oak\)/ })).toBeNull();
    expect(screen.queryByTestId('friend-garden-water')).toBeNull();
  });

  it('shows the friend’s animals, and only shows them', async () => {
    const seen = visit();
    testAuth.client = fakeClient({ 'GET /gardens/f1': ok({ ...seen, garden: { ...seen.garden, visitors: ['butterflies', 'tortoise'] } }) });
    open();
    expect(await screen.findAllByTestId('garden-guest')).toHaveLength(2);
    expect(screen.queryByTestId('garden-awaited')).toBeNull();
    expect(screen.queryAllByTestId(/^garden-visitor-/)).toHaveLength(0);
  });

  it('shows a garden newer than the app without what the app cannot draw', async () => {
    const plain = visit().garden;
    const garden = { ...plain, theme: 'moonlight', things: [...plain.things, { kind: 'watermill', u: 1, v: 1, stage: 1, ready: false, level: 1 }], tiles: [{ u: 1, v: 2, kind: 'glassTiles' }] };
    testAuth.client = fakeClient({ 'GET /gardens/f1': ok(visit({ garden: garden as unknown as FriendGardenAnswer['garden'] })) });
    open();
    expect(await screen.findByRole('button', { name: /Berû \(Oak\)/ })).toBeTruthy();
    cleanup();

    renderWithProviders(<ProfileGarden garden={garden as unknown as FriendGardenAnswer['garden']} name="Berîvan" />);
    // Counted by what is seen.
    expect(screen.getByLabelText(new RegExp(`\\b${plain.things.length}\\b`))).toBeTruthy();
  });

  it('stands there as their profile shows it while it is read', async () => {
    testAuth.client = fakeClient({ 'GET /gardens/f7': () => new Promise(() => undefined) });
    const drawn = async (): Promise<number> => {
      cleanup();
      renderWithProviders(<FriendGardenScreen userId="f7" onExit={() => {}} />);
      return (await screen.findByTestId('garden-scene')).querySelectorAll('img').length;
    };
    const bare = await drawn();
    keep('profile:f7', { username: 'berivan', displayName: 'Berîvan', garden: gardenGlimpse(newGarden('oak', 'patch', 'well')) });
    expect(await drawn()).toBeGreaterThan(bare);
    expect(screen.getByTestId('friend-garden-profile')).toBeTruthy();
    expect(screen.getByText(/Berîvan/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Tomato|Berû/ })).toBeNull();
  });

  it('says a plant that is not thirsty needs nothing, without asking the server', async () => {
    const client = fakeClient({ 'GET /gardens/f1': ok(visit()) });
    testAuth.client = client;
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Berû (Oak)' }));
    expect(await screen.findByText('This one isn’t thirsty right now.')).toBeTruthy();
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
  });

  it('leaves a kind word and shows it chosen', async () => {
    const client = fakeClient({ 'GET /gardens/f1': ok(visit()), 'POST /gardens/f1/react': ok(visit({ reaction: 'cozy' })) });
    testAuth.client = client;
    open();
    fireEvent.click(await screen.findByTestId('friend-garden-say'));
    fireEvent.click(await screen.findByRole('button', { name: 'So cozy here!' }));
    expect(await screen.findByText('Berîvan will see your kind word.')).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')?.body).toEqual({ reaction: 'cozy' });
    // Opened again, the word left stands ringed.
    fireEvent.click(await screen.findByTestId('friend-garden-say'));
    expect((await screen.findByTestId('friend-garden-word-cozy')).getAttribute('aria-selected')).toBe('true');
  });

  it('says a refused watering in the garden’s own words and reads the garden again', async () => {
    const client = fakeClient({ 'GET /gardens/f1': ok(visit()), 'POST /gardens/f1/water': fail({ status: 409, code: 'GARDEN_HELPS_USED' }) });
    testAuth.client = client;
    open();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Water Bacansor (Tomatoes)' }))[0]!);
    expect((await screen.findByRole('alert')).textContent).toBe('You’ve helped all you can for today. Come back tomorrow.');
    await waitFor(() => expect(client.calls.filter((c) => c.path === '/gardens/f1' && c.method === 'GET')).toHaveLength(2));
  });

  it('shows a garden that may not be visited as gone, with the way back to friends', async () => {
    testAuth.client = fakeClient({ 'GET /gardens/f1': fail({ status: 404, code: 'GARDEN_NOT_FOUND' }) });
    open();
    expect(await screen.findByText('You can’t visit this garden')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'See your friends' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Friends');
  });
});

describe('friends who came by', () => {
  const visits: GardenVisitNote[] = [
    { id: 'f1', username: 'berivan', name: 'Berîvan', avatarUrl: null, reaction: 'lovely', watered: true, at: '2026-12-10T09:00:00.000Z' },
    { id: 'f2', username: 'dilan', name: 'Dîlan', avatarUrl: null, reaction: 'grow', watered: false, at: '2026-12-09T09:00:00.000Z' },
  ];

  it('lists who came and what they did, with a visit back to each', () => {
    const onVisit = vi.fn();
    renderWithProviders(<GardenCameBy visits={visits} onVisit={onVisit} />);
    expect(screen.getByText('Watered one of your plants and said: “What a lovely garden!”')).toBeTruthy();
    expect(screen.getByText('Said: “Keep growing!”')).toBeTruthy();
    fireEvent.click(screen.getByTestId('garden-came-back-f2'));
    expect(onVisit).toHaveBeenCalledWith('f2');
  });

  it('opens a friend’s garden from their profile', () => {
    const onPress = vi.fn();
    renderWithProviders(<VisitGarden garden={gardenGlimpse(newGarden('oak', 'patch', 'well'))} onPress={onPress} />);
    fireEvent.click(screen.getByRole('button', { name: 'Visit garden' }));
    expect(onPress).toHaveBeenCalled();
  });
});
