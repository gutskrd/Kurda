// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('react-native', () => import('react-native-web'));
vi.mock('react-native-svg', () => import('../reports/testing/svg'));
vi.mock('expo-secure-store', () => import('../reports/testing/stubs'));
vi.mock('expo-linear-gradient', () => import('../reports/testing/stubs'));
vi.mock('react-native-safe-area-context', () => import('../reports/testing/stubs'));
vi.mock('../auth/AuthContext', () => import('../reports/testing/auth'));
// A badge earned meanwhile waits on the chest's moment (badges/BadgeCelebrationHost.tsx).
vi.mock('@react-navigation/native', () => import('../play/testing/navigation'));
// The pull to refresh as a button: the web's control has nothing to pull.
vi.mock('../net/usePullRefresh', () => import('../net/testing/pullRefresh'));
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import type { QuestDay, QuestStep } from '@kurda/shared';
import type { ApiResult } from '../api/types';
import { renderWithProviders } from '../reports/testing/harness';
import { patchReactNativeWeb } from '../reports/testing/rnWebPatches';
import { fail, fakeClient, ok, testAuth } from '../reports/testing/auth';
import { onHaptic, resetHaptics } from '../feedback/haptics';
import { QuestsScreen } from './QuestsScreen';

// Full motion here: the bars are seen moving.
patchReactNativeWeb();
beforeEach(resetHaptics);
afterEach(cleanup);

const day: QuestDay = {
  date: '2026-10-29',
  monthDone: 7,
  waiting: [],
  quests: [
    { id: 'q:streak', kind: 'streak', target: 1, progress: 1, chest: 'common', claimable: true, claimed: false },
    { id: 'q:xp', kind: 'xp', target: 40, progress: 25, chest: 'rare', claimable: false, claimed: false },
    { id: 'q:perfect', kind: 'perfect', target: 1, progress: 1, chest: 'epic', claimable: true, claimed: false },
  ],
};
const steps: QuestStep[] = [
  { id: 'q:streak', kind: 'streak', target: 1, chest: 'common', from: 0, to: 1, claimable: true },
  { id: 'q:xp', kind: 'xp', target: 40, chest: 'rare', from: 10, to: 25, claimable: false },
];
const opening = (questId: string, amount: number, balance: number, earnsZer = true) => ok({ questId, tier: 'common', currency: 'zer', amount, balance, earnsZer });
const offline: ApiResult<never> = { ok: false, error: { kind: 'network', message: 'network request failed' } };

/** A route that answers from a list, one reply per call, the last one for ever after. */
function inTurn<T>(...replies: Array<ApiResult<T>>): () => ApiResult<T> {
  let i = 0;
  return () => replies[Math.min(i++, replies.length - 1)]!;
}

describe('the quests after a lesson', () => {
  it('moves each bar from where the lesson found it to where it left it', async () => {
    testAuth.client = fakeClient({ 'GET /me/quests': ok({ ...day, quests: [day.quests[1]!] }) });
    renderWithProviders(<QuestsScreen place="lesson" steps={steps} onDone={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Daily quests' })).toBeTruthy();
    // The count on the bar starts where the lesson found it, and climbs with the fill.
    expect((await screen.findAllByText('\u206610 \u200E/\u200E 40\u2069')).length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getAllByText('\u206625 \u200E/\u200E 40\u2069').length).toBeGreaterThan(0));
    expect(screen.getByLabelText('Earn 40 XP: 25 of 40')).toBeTruthy();
    // The month's tally closes the list, its count climbing to where it stands.
    expect(await screen.findByText(/^7 of \d+ quests done$/)).toBeTruthy();
    // Nothing waits to be opened: on.
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
  });

  it('marks a quest finished by this lesson, and offers its chest or leaves it for later', async () => {
    testAuth.client = fakeClient({ 'GET /me/quests': ok(day) });
    const onDone = vi.fn();
    renderWithProviders(<QuestsScreen place="lesson" steps={steps} onDone={onDone} />);
    expect(await screen.findByText('Quest complete!')).toBeTruthy();
    expect(screen.getByLabelText('Keep your streak going: 1 of 1, Chest ready to open')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open chest' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Later' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('shows the quests the lesson moved on their own when the list does not load', async () => {
    testAuth.client = fakeClient({ 'GET /me/quests': offline });
    renderWithProviders(<QuestsScreen place="lesson" steps={steps} onDone={() => undefined} />);
    expect(await screen.findByLabelText('Keep your streak going: 1 of 1, Chest ready to open')).toBeTruthy();
    expect(screen.getByLabelText('Earn 40 XP: 25 of 40')).toBeTruthy();
    expect(screen.queryByLabelText(/Finish a lesson with no mistakes/)).toBeNull();
    expect(screen.queryByText(/quests done$/)).toBeNull();
  });
});

describe('a chest', () => {
  it('opens to its Zêr, felt once, with the balance counting to the new total; then the next chest, then on', async () => {
    testAuth.client = fakeClient({
      'GET /me/quests': ok(day),
      'POST /me/quests/q%3Astreak/claim': opening('q:streak', 12, 1252),
      'POST /me/quests/q%3Aperfect/claim': opening('q:perfect', 40, 1292),
    });
    const felt: string[] = [];
    const stop = onHaptic((e) => felt.push(e));
    const onDone = vi.fn();
    try {
      renderWithProviders(<QuestsScreen place="lesson" steps={steps} onDone={onDone} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Open chest' }));
      expect(await screen.findByRole('heading', { name: 'Oak chest' })).toBeTruthy();
      expect(screen.getByText('Tap to open')).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));

      expect(await screen.findByRole('heading', { name: '+12 Zêr' })).toBeTruthy();
      expect(screen.getByLabelText('You have 1,252 Zêr')).toBeTruthy();
      // Short in its corner, cut down so it never reads as more than is held.
      await waitFor(() => expect(screen.getByText('1.2K')).toBeTruthy());
      await waitFor(() => expect(felt).toContain('celebrate'));
      expect(felt.filter((e) => e === 'celebrate')).toHaveLength(1);

      // The next chest waiting, and after the last of them the way on.
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
      expect(await screen.findByRole('heading', { name: 'Gold chest' })).toBeTruthy();
      fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
      expect(await screen.findByRole('heading', { name: '+40 Zêr' })).toBeTruthy();
      expect(onDone).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
      expect(onDone).toHaveBeenCalledTimes(1);
    } finally {
      stop();
    }
  });

  it('says plainly when it was already opened, and goes on', async () => {
    testAuth.client = fakeClient({
      'GET /me/quests': ok({ ...day, quests: day.quests.slice(0, 2) }),
      'POST /me/quests/q%3Astreak/claim': fail({ code: 'QUEST_CLAIMED', status: 409, message: 'claimed' }),
    });
    const onDone = vi.fn();
    renderWithProviders(<QuestsScreen place="lesson" steps={steps} onDone={onDone} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open the chest' }));
    expect(await screen.findByText('This chest is already open, and its Zêr is yours.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('stays shut offline, waiting on Learn, with a way to try again and a way on', async () => {
    testAuth.client = fakeClient({
      'GET /me/quests': ok(day),
      'POST /me/quests/q%3Astreak/claim': inTurn(offline, opening('q:streak', 12, 1252)),
    });
    renderWithProviders(<QuestsScreen place="lesson" steps={steps} onDone={() => undefined} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open the chest' }));
    expect(await screen.findByText('You’re offline, so the chest stays shut for now. It will wait for you on Learn.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: '+12 Zêr' })).toBeTruthy();
  });

  it('left shut, ends the run of chests: the next waits on Learn', async () => {
    testAuth.client = fakeClient({ 'GET /me/quests': ok(day), 'POST /me/quests/q%3Astreak/claim': offline });
    const onDone = vi.fn();
    renderWithProviders(<QuestsScreen place="lesson" steps={steps} onDone={onDone} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open the chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe('the quests from Learn', () => {
  it('reads the day’s quests again when pulled down', async () => {
    const client = fakeClient({ 'GET /me/quests': ok(day) });
    testAuth.client = client;
    renderWithProviders(<QuestsScreen place="learn" onDone={() => undefined} />);
    expect(await screen.findByText(/^7 of \d+ quests done$/)).toBeTruthy();
    const count = () => client.calls.filter((c) => c.path === '/me/quests').length;
    const before = count();
    fireEvent.click(screen.getByTestId('pull-to-refresh'));
    await waitFor(() => expect(count()).toBe(before + 1));
  });

  /*
   * Opened from Learn the list fills the screen: the month heads it with its count over the month's possible
   * total (the 29th: three a day), bars fill from empty, and only openable chests shake.
   */
  it('fill each bar from empty under the month’s tally, and shake only the chests that can be opened', async () => {
    testAuth.client = fakeClient({
      'GET /me/quests': ok(day),
      'POST /me/quests/q%3Astreak/claim': opening('q:streak', 12, 1252),
      'POST /me/quests/q%3Aperfect/claim': offline,
    });
    renderWithProviders(<QuestsScreen place="learn" onDone={() => undefined} />);
    expect((await screen.findAllByText('\u20660 \u200E/\u200E 40\u2069')).length).toBeGreaterThan(0);
    expect(await screen.findByText(/^7 of \d+ quests done$/)).toBeTruthy();
    expect(screen.getByLabelText('7 of 87 so far this month')).toBeTruthy();
    await waitFor(() => expect(screen.getAllByText('\u206625 \u200E/\u200E 40\u2069').length).toBeGreaterThan(0));
    expect(screen.getAllByTestId('quest-chest-knocking')).toHaveLength(2);

    // The first chest opens and the next is offered; that one stays shut (offline), which ends the run and returns to the list.
    fireEvent.click(screen.getByRole('button', { name: 'Open chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open the chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: 'Gold chest' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByLabelText('Keep your streak going: 1 of 1, Chest opened')).toBeTruthy();
    // Back from the chests the bars are static, and only the chest still waiting knocks.
    expect(screen.getAllByText('\u206625 \u200E/\u200E 40\u2069').length).toBeGreaterThan(0);
    expect(screen.getAllByTestId('quest-chest-knocking')).toHaveLength(1);
  });

  it('say what each chest not yet opened holds, as a range or one amount, and nothing on an open one', async () => {
    const held: QuestDay = {
      ...day,
      quests: [
        { ...day.quests[0]!, holds: { gems: [15, 25], zer: [6, 10], potion: false } },
        { ...day.quests[1]!, holds: { gems: [40, 40], zer: null, potion: true } },
        { ...day.quests[2]!, claimable: false, claimed: true, holds: { gems: [60, 90], zer: null, potion: true } },
      ],
    };
    testAuth.client = fakeClient({ 'GET /me/quests': ok(held) });
    renderWithProviders(<QuestsScreen place="learn" onDone={() => undefined} />);
    expect(await screen.findByLabelText('Keep your streak going: 1 of 1, Chest ready to open. Its chest holds 15 to 25 gems, 6 to 10 Zêr')).toBeTruthy();
    expect(screen.getByLabelText('Earn 40 XP: 25 of 40. Its chest holds 40 gems, a potion')).toBeTruthy();
    expect(screen.getByText('15–25')).toBeTruthy();
    expect(screen.getAllByTestId('quest-holds')).toHaveLength(2);
    expect(screen.getAllByTestId('quest-holds-potion')).toHaveLength(1);
  });

  it('say when they did not load and ask again, then list today’s quests with a chest to open and a way out', async () => {
    testAuth.client = fakeClient({ 'GET /me/quests': inTurn(offline, ok(day)) });
    const onDone = vi.fn();
    renderWithProviders(<QuestsScreen place="learn" onDone={onDone} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByLabelText('Finish a lesson with no mistakes: 1 of 1, Chest ready to open')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Open chest' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('list an earlier day’s unopened chest under today’s, and open it after today’s', async () => {
    const earlier = { id: '2026-10-27:lessons', kind: 'lessons' as const, target: 2, progress: 2, chest: 'rare' as const, claimable: true, claimed: false };
    const client = fakeClient({
      'GET /me/quests': ok({ ...day, quests: day.quests.slice(0, 2), waiting: [earlier] }),
      'POST /me/quests/q%3Astreak/claim': opening('q:streak', 12, 1252),
      'POST /me/quests/2026-10-27%3Alessons/claim': opening('2026-10-27:lessons', 25, 1277),
    });
    testAuth.client = client;
    renderWithProviders(<QuestsScreen place="learn" onDone={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Earlier' })).toBeTruthy();
    expect(screen.getByLabelText('Finish 2 lessons: 2 of 2, Chest ready to open')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Open chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open the chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByRole('heading', { name: 'Brass chest' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open the chest' }));
    expect(await screen.findByRole('heading', { name: '+25 Zêr' })).toBeTruthy();
    expect(client.calls.filter((c) => c.method === 'POST').map((c) => c.path)).toEqual(['/me/quests/q%3Astreak/claim', '/me/quests/2026-10-27%3Alessons/claim']);
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
    expect(await screen.findByLabelText('Finish 2 lessons: 2 of 2, Chest opened')).toBeTruthy();
  });

  it('go back to the list after the last chest, with it opened', async () => {
    testAuth.client = fakeClient({
      'GET /me/quests': ok({ ...day, quests: day.quests.slice(0, 2) }),
      'POST /me/quests/q%3Astreak/claim': opening('q:streak', 12, 1252),
    });
    const onDone = vi.fn();
    renderWithProviders(<QuestsScreen place="learn" onDone={onDone} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Open chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open the chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByLabelText('Keep your streak going: 1 of 1, Chest opened')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open chest' })).toBeNull();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('end with the potions held and where they are found, read again once a chest has opened', async () => {
    const client = fakeClient({
      'GET /me/quests': ok({ ...day, quests: day.quests.slice(0, 2) }),
      'GET /me/potions': inTurn(ok({ potions: 1 }), ok({ potions: 2 })),
      'POST /me/quests/q%3Astreak/claim': ok({ questId: 'q:streak', tier: 'rare', currency: 'zer', amount: 12, balance: 1252, earnsZer: true, potion: true }),
    });
    testAuth.client = client;
    renderWithProviders(<QuestsScreen place="learn" onDone={() => undefined} />);
    expect(await screen.findByLabelText('Your potions, 1')).toBeTruthy();
    expect(screen.getByText('Found in brass and gold quest chests, and bought with gems.')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Open chest' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Open the chest' }));
    expect(await screen.findByText('+1 potion')).toBeTruthy();
    fireEvent.click(await screen.findByRole('button', { name: 'Continue' }));
    expect(await screen.findByLabelText('Your potions, 2')).toBeTruthy();
  });

  it('leave the potions out when they could not be read, and after a lesson', async () => {
    testAuth.client = fakeClient({ 'GET /me/quests': ok(day), 'GET /me/potions': offline });
    renderWithProviders(<QuestsScreen place="learn" onDone={() => undefined} />);
    expect(await screen.findByLabelText('Keep your streak going: 1 of 1, Chest ready to open')).toBeTruthy();
    expect(screen.queryByTestId('potion-count')).toBeNull();
    cleanup();
    const client = fakeClient({ 'GET /me/quests': ok(day), 'GET /me/potions': ok({ potions: 1 }) });
    testAuth.client = client;
    renderWithProviders(<QuestsScreen place="lesson" steps={steps} onDone={() => undefined} />);
    expect(await screen.findByRole('heading', { name: 'Daily quests' })).toBeTruthy();
    expect(screen.queryByTestId('potion-count')).toBeNull();
    expect(client.calls.some((c) => c.path === '/me/potions')).toBe(false);
  });
});
