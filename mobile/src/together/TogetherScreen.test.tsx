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
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import {
  TOGETHER_GEWHER,
  type FriendMilestone,
  type TogetherCircle,
  type TogetherFriend,
  type TogetherGoal,
  type TogetherPerson,
  type TogetherView,
  type TogetherWork,
  workOffers,
} from '@kurda/shared';
import { keep } from '../api/kept';
import type { HapticEvent } from '../feedback/hapticPacing';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { onSound, resetSounds } from '../feedback/sounds';
import { navigation } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { hostActions, type SheetAction } from '../theme/actionSheet';
import { onSnack, type Snack } from '../theme/snack';
import { fadeOut } from '../testing/sheets';
import { TogetherCard } from './TogetherCard';
import { TogetherScreen } from './TogetherScreen';

/*
 * Learning together on the phone against a stand-in server: choosing what to build, watching it grow and taking it home,
 * starting a circle from the people picker, cheering a friend’s milestone, answering an ask, leaving, a refusal in the
 * screen’s own words, and the small card on the Learn screen that leads here.
 */

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  navigation.navigate.mockReset();
  navigation.popTo.mockReset();
  localStorage.clear();
  resetHaptics();
  resetSounds();
});
afterEach(cleanup);

const person = (id: string, name: string, over: Partial<TogetherPerson> = {}): TogetherPerson => ({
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
  const week = { week: '2026-12-14', kind: 'lessons', target: 8, progress: 3, yourShare: 4 } as const;
  return { ...week, done: false, claimable: false, claimed: false, gems: TOGETHER_GEWHER, ...over };
}

const OFFERS = workOffers('c1', []);

/** What the circle builds: nine pieces make it, four of them laid, unless the test says otherwise. */
function work(over: Partial<TogetherWork> = {}): TogetherWork {
  return { n: 1, offers: OFFERS, choices: [], kind: 'pir', pieces: 4, of: 9, built: false, gems: TOGETHER_GEWHER, ...over };
}

function circle(over: Partial<TogetherCircle> = {}): TogetherCircle {
  return {
    id: 'c1',
    people: [person('u1', 'Rojda', { you: true }), person('u2', 'Berîvan', { helped: false })],
    goal: goal(),
    last: null,
    work: work(),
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

const friend = (id: string, name: string, over: Partial<TogetherFriend> = {}): TogetherFriend => ({
  id,
  username: name.toLowerCase(),
  name,
  avatarUrl: null,
  family: false,
  full: false,
  ...over,
});

const open = (): void => {
  renderWithProviders(<TogetherScreen onExit={() => {}} />);
};

/** Runs `body` while listening for what is felt, heard and confirmed. */
async function noticing(body: (felt: HapticEvent[], heard: string[], snacks: Snack[]) => Promise<void>): Promise<void> {
  const felt: HapticEvent[] = [];
  const heard: string[] = [];
  const snacks: Snack[] = [];
  const stops = [onHaptic((e) => felt.push(e)), onSound((f) => heard.push(f)), onSnack((s) => snacks.push(s))];
  try {
    await body(felt, heard, snacks);
  } finally {
    for (const stop of stops) stop();
  }
}

describe('learning together on the phone', () => {
  it('shows what the circle builds, how far it is and who learned this week, never a count of anyone', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle()], milestones: [milestone] })) });
    open();
    expect(await screen.findByRole('heading', { name: 'Pir' })).toBeTruthy();
    expect(screen.getByText('Stone bridge')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: '4 of 9 pieces' })).toBeTruthy();
    expect(screen.getByTestId('together-site-c1')).toBeTruthy();
    // A tick for who learned, nothing for who has not yet: no numbers and no order between friends.
    expect(screen.getByLabelText('You, Learned this week')).toBeTruthy();
    expect(screen.getByLabelText('Berîvan, Not yet this week')).toBeTruthy();
    expect(screen.getByTestId('together-tick-u1')).toBeTruthy();
    expect(screen.queryByTestId('together-tick-u2')).toBeNull();
    // Room for three more, so one more can be asked; nothing to take home yet.
    expect(screen.getByRole('button', { name: 'Ask someone' })).toBeTruthy();
    expect(screen.queryByTestId('together-take-c1')).toBeNull();
    expect(screen.getByRole('radio', { name: 'Aferîn!' })).toBeTruthy();
  });

  it('is drawn once, as it stood, and not as if nothing of it were built first', async () => {
    localStorage.setItem('hevalo_circle_works_v1', JSON.stringify({ c1: { n: circle().work!.n, parts: 4 } }));
    keep('together', view({ circles: [circle()] }));
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle()] })) });
    renderWithProviders(<TogetherScreen onExit={() => undefined} />);
    const drawn = (): number => screen.getByTestId('together-site-c1').firstElementChild!.childElementCount;
    expect(drawn()).toBe(0);
    await waitFor(() => expect(drawn()).toBe(1));
  });

  it('is felt once when pieces came since last time, and not on the first look or the next', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle()] })) });
    await noticing(async (felt) => {
      open();
      const kept = (): string | null => localStorage.getItem('hevalo_circle_works_v1');
      await waitFor(() => expect(kept()).toContain('c1'));
      cleanup();
      felt.length = 0;
      testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle({ work: work({ pieces: 7 }) })] })) });
      open();
      await waitFor(() => expect(felt).toEqual(['tap']));
      cleanup();
      open();
      expect(await screen.findByRole('progressbar', { name: '7 of 9 pieces' })).toBeTruthy();
      await waitFor(() => expect(kept()).toContain('c1'));
      expect(felt).toEqual(['tap']);
    });
  });

  it('picks what to build with one tap, shown at once, and lets the pick change', async () => {
    const open2 = work({ kind: null, pieces: 0, choices: [{ id: 'u2', kind: OFFERS[1] }] });
    const chosen = (kind: TogetherWork['offers'][number]): TogetherWork => ({ ...open2, choices: [...open2.choices, { id: 'u1', kind }] });
    const client = fakeClient({
      'GET /me/together': ok(view({ circles: [circle({ work: open2 })] })),
      'POST /me/together/circles/c1/choose': ok(view({ circles: [circle({ work: chosen(OFFERS[0]) })] })),
    });
    testAuth.client = client;
    await noticing(async (felt) => {
      open();
      expect(await screen.findByRole('heading', { name: 'What shall we build?' })).toBeTruthy();
      const [first, second] = [screen.getByTestId(`together-choose-${OFFERS[0]}`), screen.getByTestId(`together-choose-${OFFERS[1]}`)];
      expect(second.getAttribute('aria-label')).toContain('picked by Berîvan');
      expect(first.getAttribute('aria-checked')).toBe('false');
      fireEvent.click(first);
      expect(first.getAttribute('aria-checked')).toBe('true');
      expect(first.getAttribute('aria-label')).toContain('picked by You');
      expect(screen.getByText('We start when everyone has picked, or tomorrow.')).toBeTruthy();
      expect(felt).toEqual(['select']);
      await waitFor(() =>
        expect(client.calls.filter((c) => c.method === 'POST')).toEqual([{ method: 'POST', path: '/me/together/circles/c1/choose', body: { n: 1, kind: OFFERS[0] } }]),
      );
      // Tapping what is already picked asks for nothing.
      fireEvent.click(first);
      expect(client.calls.filter((c) => c.method === 'POST')).toHaveLength(1);
    });
  });

  it('puts a refused pick back and says why', async () => {
    testAuth.client = fakeClient({
      'GET /me/together': ok(view({ circles: [circle({ work: work({ kind: null, pieces: 0 }) })] })),
      'POST /me/together/circles/c1/choose': fail({ status: 409, code: 'TOGETHER_SETTLED' }),
    });
    await noticing(async (felt) => {
      open();
      const first = await screen.findByTestId(`together-choose-${OFFERS[0]}`);
      fireEvent.click(first);
      expect((await screen.findByRole('alert')).textContent).toBe('Building has already started.');
      expect(first.getAttribute('aria-checked')).toBe('false');
      expect(felt).toContain('error');
    });
  });

  it('takes a finished work home to the garden, with a reward', async () => {
    const built = work({ pieces: 9, built: true });
    const client = fakeClient({
      'GET /me/together': ok(view({ circles: [circle({ work: built })] })),
      'POST /me/together/circles/c1/collect': ok({ ...view({ circles: [circle({ work: work({ n: 2, kind: null, pieces: 0 }) })] }), kind: 'pir', granted: 40 }),
    });
    testAuth.client = client;
    await noticing(async (felt, heard, snacks) => {
      open();
      expect(await screen.findByRole('heading', { name: 'We built it!' })).toBeTruthy();
      expect(screen.queryByRole('progressbar')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Put it in my garden' }));
      await waitFor(() => expect(navigation.popTo).toHaveBeenCalledWith('Tabs', { screen: 'Garden' }));
      expect(client.calls.find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/me/together/circles/c1/collect', body: { n: 1 } });
      expect(snacks).toEqual([{ text: 'Gems collected: 40', icon: 'gem' }]);
      expect(felt).toContain('celebrate');
      expect(heard).toContain('reward');
      // The next two to choose from are there on coming back.
      expect(screen.getByRole('heading', { name: 'What shall we build?' })).toBeTruthy();
    });
  });

  it('says a refused collection in the screen’s own words, stays, and shows what comes next', async () => {
    let read = 0;
    testAuth.client = fakeClient({
      'GET /me/together': () => ok(view({ circles: [circle({ work: read++ === 0 ? work({ pieces: 9, built: true }) : work({ n: 2, kind: null, pieces: 0 }) })] })),
      'POST /me/together/circles/c1/collect': fail({ status: 409, code: 'TOGETHER_NOTHING_TO_CLAIM' }),
    });
    await noticing(async (felt, heard) => {
      open();
      fireEvent.click(await screen.findByRole('button', { name: 'Put it in my garden' }));
      expect((await screen.findByRole('alert')).textContent).toBe('It’s already in your garden.');
      expect(felt).toContain('error');
      expect(heard).not.toContain('reward');
      expect(navigation.popTo).not.toHaveBeenCalled();
      expect(await screen.findByRole('heading', { name: 'What shall we build?' })).toBeTruthy();
    });
  });

  it('shows one alone in a circle what will be built once someone joins', async () => {
    const people = [person('u1', 'Rojda', { you: true }), person('u2', 'Berîvan', { joined: false })];
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle({ work: null, people })] })) });
    open();
    expect(await screen.findByText('We start when someone joins.')).toBeTruthy();
    expect(screen.queryByRole('radio')).toBeNull();
  });

  it('starts a circle from the picker, family first and someone in too many circles left out', async () => {
    const me = person('u1', 'Rojda', { you: true });
    const client = fakeClient({
      'GET /me/together': ok(view()),
      'GET /me/together/people': ok({ people: [friend('u2', 'Berîvan'), friend('u3', 'Dilan', { family: true }), friend('u4', 'Azad', { full: true })] }),
      'POST /me/together/circles': ok(view({ circles: [circle({ people: [me, person('u2', 'Berîvan', { joined: false })] })] })),
    });
    testAuth.client = client;
    open();
    expect(await screen.findByText('Build something together')).toBeTruthy();
    // The people are asked for only once the picker opens.
    expect(client.calls.some((c) => c.path === '/me/together/people')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Start a circle' }));
    const picker = await screen.findByTestId('together-pick-family');
    const friends = screen.getByTestId('together-pick-friends');
    expect(picker.compareDocumentPosition(friends) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(picker).getByRole('checkbox', { name: 'Dilan' })).toBeTruthy();

    const full = within(friends).getByRole('checkbox', { name: 'Azad, In 3 circles' });
    expect(full.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Start the circle' }));
    expect(screen.getByText('Choose a friend first')).toBeTruthy();
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);

    const berivan = within(friends).getByRole('checkbox', { name: 'Berîvan' });
    fireEvent.click(berivan);
    expect(berivan.getAttribute('aria-checked')).toBe('true');
    expect(screen.getByText('1 of 4 picked')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start the circle' }));

    expect(await screen.findByLabelText('Berîvan, Asked')).toBeTruthy();
    // The ask is said in words under the name, not only by a fainter picture.
    expect(screen.getByText('Asked')).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/me/together/circles', body: { friends: ['u2'] } });
    fadeOut('together-picker');
    expect(screen.queryByTestId('together-pick-family')).toBeNull();
  });

  it('sends a cheer and shows it chosen, from the answer that carries only the chosen word', async () => {
    const client = fakeClient({
      'GET /me/together': ok(view({ milestones: [milestone] })),
      'POST /me/together/milestones/m1/cheer': ok({ mine: 'piroz' }),
    });
    testAuth.client = client;
    open();
    expect(await screen.findByText('Berîvan has learned on 30 days')).toBeTruthy();
    fireEvent.click(screen.getByRole('radio', { name: 'Pîroz be!' }));
    expect(await screen.findByText('You said Pîroz be!')).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/me/together/milestones/m1/cheer', body: { cheer: 'piroz' } });
    expect(screen.getByRole('radio', { name: 'Pîroz be!' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('radio', { name: 'Bijî!' }).getAttribute('aria-checked')).toBe('false');
  });

  it('writes the cheer words in Arabic script for a Soranî reader', async () => {
    localStorage.setItem('kurda_locale_v1', 'ckb');
    try {
      testAuth.client = fakeClient({ 'GET /me/together': ok(view({ milestones: [milestone] })) });
      open();
      expect(await screen.findByRole('radio', { name: 'پیرۆز بێت!' })).toBeTruthy();
      expect(screen.queryByRole('radio', { name: 'Pîroz be!' })).toBeNull();
    } finally {
      localStorage.removeItem('kurda_locale_v1');
    }
  });

  it('joins a circle someone asked one into', async () => {
    const asked = circle({ asked: true, askedBy: 'Berîvan', people: [person('u1', 'Rojda', { you: true, joined: false }), person('u2', 'Berîvan')] });
    const client = fakeClient({
      'GET /me/together': ok(view({ circles: [asked] })),
      'POST /me/together/circles/c1/join': ok(view({ circles: [circle()] })),
    });
    testAuth.client = client;
    open();
    expect(await screen.findByText('Berîvan asked you to learn together')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Not now' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Join' }));
    expect(await screen.findByRole('progressbar', { name: '4 of 9 pieces' })).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/me/together/circles/c1/join', body: {} });
    expect(screen.queryByText('Berîvan asked you to learn together')).toBeNull();
  });

  it('leaves a circle from its menu, only once the sheet is answered', async () => {
    const actions: SheetAction[] = [];
    const stop = hostActions((request) => actions.push(...request.actions));
    const client = fakeClient({
      'GET /me/together': ok(view({ circles: [circle()] })),
      'POST /me/together/circles/c1/leave': ok(view()),
    });
    testAuth.client = client;
    try {
      open();
      fireEvent.click(await screen.findByTestId('together-more-c1'));
      expect(actions.map((a) => a.label)).toEqual(['Leave circle']);
      act(() => actions[0]!.onPress());
      expect(await screen.findByText('Leave this circle? The others keep learning together.')).toBeTruthy();
      expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
      fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
      expect(await screen.findByText('Build something together')).toBeTruthy();
      expect(client.calls.find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/me/together/circles/c1/leave', body: {} });
    } finally {
      stop();
    }
  });

  it('offers another circle while there is room for one, and none at the most', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle()] })) });
    open();
    expect(await screen.findByRole('button', { name: 'Start a circle' })).toBeTruthy();
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle()], canStart: false })) });
    open();
    expect(await screen.findByRole('heading', { name: 'Pir' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start a circle' })).toBeNull();
  });

  it('sends one without friends to find some from the picker', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view()), 'GET /me/together/people': ok({ people: [] }) });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Start a circle' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Find friends' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Friends');
  });
});

describe('the Learn screen’s together card', () => {
  it('shows what a circle builds and opens the circles', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle()] })) });
    renderWithProviders(<TogetherCard />);
    const card = await screen.findByRole('button', { name: 'Learn together, 4 of 9 pieces' });
    fireEvent.click(card);
    expect(navigation.navigate).toHaveBeenCalledWith('Together');
  });

  it('puts a finished work before one still growing', async () => {
    const growing = circle({ id: 'c0' });
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [growing, circle({ work: work({ pieces: 9, built: true }) })] })) });
    renderWithProviders(<TogetherCard />);
    expect(await screen.findByRole('button', { name: 'Learn together, We built it!' })).toBeTruthy();
  });

  it('shows nothing with nothing to say, even for an answer without its lists', async () => {
    const client = fakeClient({ 'GET /me/together': ok({}) });
    testAuth.client = client;
    renderWithProviders(<TogetherCard />);
    await waitFor(() => expect(client.calls).toHaveLength(1));
    expect(screen.queryByTestId('learn-together-card')).toBeNull();
  });

  it('opens as it last stood, telling the page at once, and follows the answer', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle()] })) });
    renderWithProviders(<TogetherCard />);
    await screen.findByRole('button', { name: 'Learn together, 4 of 9 pieces' });
    await waitFor(() => expect(localStorage.getItem('hevalo_together_last_v1')).toContain('uncheered'));
    cleanup();

    let answer = (_: unknown): void => {};
    testAuth.client = fakeClient({ 'GET /me/together': () => new Promise((done) => (answer = done)) as never });
    const told = vi.fn();
    renderWithProviders(<TogetherCard onAnswered={told} />);
    expect(await screen.findByRole('button', { name: 'Learn together, 4 of 9 pieces' })).toBeTruthy();
    expect(told).toHaveBeenCalled();
    act(() => answer(ok(view({ circles: [circle({ work: work({ pieces: 5 }) })] }))));
    expect(await screen.findByRole('button', { name: 'Learn together, 5 of 9 pieces' })).toBeTruthy();
  });

  it('keeps that there was nothing to see too, so the page waits for nothing', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view()) });
    renderWithProviders(<TogetherCard />);
    await waitFor(() => expect(localStorage.getItem('hevalo_together_last_v1')).toContain('"news":null'));
    cleanup();
    testAuth.client = fakeClient({ 'GET /me/together': () => new Promise(() => {}) as never });
    const told = vi.fn();
    renderWithProviders(<TogetherCard onAnswered={told} />);
    await waitFor(() => expect(told).toHaveBeenCalled());
    expect(screen.queryByTestId('learn-together-card')).toBeNull();
  });

  it('says a milestone is waiting for a cheer', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ milestones: [milestone] })) });
    renderWithProviders(<TogetherCard />);
    expect(await screen.findByRole('button', { name: 'Learn together, Someone reached a milestone. Cheer them on!' })).toBeTruthy();
  });
});
