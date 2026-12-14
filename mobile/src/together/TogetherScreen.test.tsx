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
import {
  TOGETHER_GEWHER,
  type FriendMilestone,
  type TogetherCircle,
  type TogetherFriend,
  type TogetherGoal,
  type TogetherPerson,
  type TogetherView,
} from '@kurda/shared';
import type { HapticEvent } from '../feedback/hapticPacing';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { onSound, resetSounds } from '../feedback/sounds';
import { navigation } from '../play/testing/navigation';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { onSnack, type Snack } from '../theme/snack';
import { fadeOut } from '../testing/sheets';
import { TogetherCard } from './TogetherCard';
import { TogetherScreen } from './TogetherScreen';

/*
 * Learning together on the phone against a stand-in server: a circle’s weekly goal and collecting its gems, starting a
 * circle from the people picker, cheering a friend’s milestone, answering an ask, leaving, a refusal in the screen’s own
 * words, and the small card on the Learn screen that leads here.
 */

patchReactNativeWeb({ reduceMotion: true });
beforeEach(() => {
  navigation.navigate.mockReset();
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
  it('shows the circle’s goal, each person’s part and who learned this week, never a count', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle()], milestones: [milestone] })) });
    open();
    expect(await screen.findByRole('progressbar', { name: '3 of 8 lessons this week' })).toBeTruthy();
    expect(screen.getByText('Your part: about 4 lessons')).toBeTruthy();
    const how = `Share one small goal each week. Reach it together and everyone who learned collects ${TOGETHER_GEWHER} gems. Miss it and nobody loses a thing.`;
    expect(screen.getByText(how)).toBeTruthy();
    // A tick for who learned, nothing for who has not yet: no numbers and no order between friends.
    expect(screen.getByLabelText('You, Learned this week')).toBeTruthy();
    expect(screen.getByLabelText('Berîvan, Not yet this week')).toBeTruthy();
    expect(screen.getByTestId('together-tick-u1')).toBeTruthy();
    expect(screen.queryByTestId('together-tick-u2')).toBeNull();
    // Room for three more, so one more can be asked; nothing to collect yet.
    expect(screen.getByRole('button', { name: 'Ask someone' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Collect/ })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Aferîn!' })).toBeTruthy();
  });

  it('collects the gems of a goal reached, with a reward and a word of thanks', async () => {
    const reached = goal({ progress: 8, done: true, claimable: true });
    const client = fakeClient({
      'GET /me/together': ok(view({ circles: [circle({ goal: reached })] })),
      'POST /me/together/circles/c1/claim': ok({ ...view({ circles: [circle({ goal: { ...reached, claimable: false, claimed: true } })] }), granted: 40 }),
    });
    testAuth.client = client;
    await noticing(async (felt, heard, snacks) => {
      open();
      expect(await screen.findByText('Goal reached together!')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Collect 40 gems' }));
      expect(await screen.findByText('Gems collected')).toBeTruthy();
      expect(client.calls.find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/me/together/circles/c1/claim', body: { week: '2026-12-14' } });
      expect(screen.queryByRole('button', { name: 'Collect 40 gems' })).toBeNull();
      expect(snacks).toEqual([{ text: 'Gems collected: 40', icon: 'gem' }]);
      expect(felt).toContain('celebrate');
      expect(heard).toContain('reward');
    });
  });

  it('says a refused collection in the screen’s own words, with a buzz', async () => {
    const reached = goal({ progress: 8, done: true, claimable: true });
    testAuth.client = fakeClient({
      'GET /me/together': ok(view({ circles: [circle({ goal: reached })] })),
      'POST /me/together/circles/c1/claim': fail({ status: 409, code: 'TOGETHER_NOTHING_TO_CLAIM' }),
    });
    await noticing(async (felt, heard) => {
      open();
      fireEvent.click(await screen.findByRole('button', { name: 'Collect 40 gems' }));
      expect((await screen.findByRole('alert')).textContent).toBe('There’s nothing to collect for that week.');
      expect(felt).toContain('error');
      expect(heard).not.toContain('reward');
    });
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
    expect(await screen.findByText('Learn alongside someone')).toBeTruthy();
    // The people are asked for only once the picker opens.
    expect(client.calls.some((c) => c.path === '/me/together/people')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Start a circle' }));
    const picker = await screen.findByTestId('together-pick-family');
    const friends = screen.getByTestId('together-pick-friends');
    expect(picker.compareDocumentPosition(friends) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(picker).getByRole('checkbox', { name: 'Dilan' })).toBeTruthy();

    const full = within(friends).getByRole('checkbox', { name: 'Azad, In 3 circles' });
    expect(full.getAttribute('aria-disabled')).toBe('true');
    expect(screen.getByRole('button', { name: 'Start the circle' }).getAttribute('aria-disabled')).toBe('true');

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
    expect(await screen.findByRole('progressbar', { name: '3 of 8 lessons this week' })).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/me/together/circles/c1/join', body: {} });
    expect(screen.queryByText('Berîvan asked you to learn together')).toBeNull();
  });

  it('leaves a circle only once the sheet is answered', async () => {
    const client = fakeClient({
      'GET /me/together': ok(view({ circles: [circle()] })),
      'POST /me/together/circles/c1/leave': ok(view()),
    });
    testAuth.client = client;
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Leave circle' }));
    expect(await screen.findByText('Leave this circle? The others keep learning together.')).toBeTruthy();
    expect(client.calls.some((c) => c.method === 'POST')).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Leave' }));
    expect(await screen.findByText('Learn alongside someone')).toBeTruthy();
    expect(client.calls.find((c) => c.method === 'POST')).toEqual({ method: 'POST', path: '/me/together/circles/c1/leave', body: {} });
  });

  it('says it is at the most circles and offers no start then', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle()], canStart: false })) });
    open();
    expect(await screen.findByText('You’re in 3 circles, the most at once. Leave one to start another.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Start a circle' })).toBeNull();
  });

  it('sends one to find friends from an empty start', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view()) });
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Find friends' }));
    expect(navigation.navigate).toHaveBeenCalledWith('Friends');
  });
});

describe('the Learn screen’s together card', () => {
  it('shows the goal of a circle and opens the circles', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ circles: [circle()] })) });
    renderWithProviders(<TogetherCard />);
    const card = await screen.findByRole('button', { name: 'Learn together, 3 of 8 lessons this week' });
    fireEvent.click(card);
    expect(navigation.navigate).toHaveBeenCalledWith('Together');
  });

  it('shows nothing with nothing to say, even for an answer without its lists', async () => {
    const client = fakeClient({ 'GET /me/together': ok({}) });
    testAuth.client = client;
    renderWithProviders(<TogetherCard />);
    await waitFor(() => expect(client.calls).toHaveLength(1));
    expect(screen.queryByTestId('learn-together-card')).toBeNull();
  });

  it('says a milestone is waiting for a cheer', async () => {
    testAuth.client = fakeClient({ 'GET /me/together': ok(view({ milestones: [milestone] })) });
    renderWithProviders(<TogetherCard />);
    expect(await screen.findByRole('button', { name: 'Learn together, Someone reached a milestone. Cheer them on!' })).toBeTruthy();
  });
});
